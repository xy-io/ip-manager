'use strict';
const { test, after } = require('node:test'),
  a = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ip-monitor-'));
process.env.DB_PATH = path.join(dir, 'test.db');
const { db, dbSet, dbGet } = require('../lib/db');
const M = require('../lib/monitoring');
const { review } = require('../routes/monitoring');
const { probe, validate } = require('../lib/monitorChecks');
const { providers, deliver, quiet } = require('../lib/monitorDelivery');
after(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
const rows = [
  { ip: '192.0.2.1', networkId: 'lan', assetName: 'NAS' },
  { ip: '192.0.2.2', networkId: 'lan', assetName: 'Free' },
];
dbSet('ip_data', rows);
const d = M.devices(M.get())[0];
const base = {
  deviceID: d.id,
  kind: 'https',
  name: 'Test',
  target: 'https://example.test/',
  intervalSeconds: 60,
  failures: 2,
  enabled: true,
};
const down = { state: 'down', detail: 'HTTP 503', responseMs: 24 };
const up = { state: 'up', detail: 'HTTP 200', responseMs: 9 };
test('migration starts inert, preserves inventory, requires policy revisions', () => {
  const s = M.get();
  a.equal(s.services.length, 0);
  a.equal(M.devices(s).length, 1);
  a.equal(d.policy.profile, 'ignore');
  a.equal(s.page.published, false);
  M.configure(s, d.id, { revision: 0, profile: 'intermittent', trusted: true });
  a.throws(() => M.configure(s, d.id, { revision: 0, profile: 'always' }), { status: 409 });
  const m = s.services[0];
  for (let n = 0; n < 4; n++) M.record(s, m, M.devices(s)[0], down);
  a.equal(s.incidents.length, 0);
  a.deepEqual(dbGet('ip_data'), rows);
});
test('incident threshold, acknowledgement, silence, maintenance and recovery', () => {
  const s = M.get();
  M.put(s, base);
  const m = s.services[0];
  M.record(s, m, d, down);
  a.equal(s.incidents.length, 0);
  M.record(s, m, { ...d, maintenance: true }, down);
  a.equal(s.incidents.length, 0);
  const { i } = M.record(s, m, d, down);
  a.equal(i.state, 'open');
  M.action(s, i.id, {
    revision: i.revision,
    action: 'silence',
    silencedUntil: new Date(Date.now() + 60000).toISOString(),
  });
  a.equal(M.record(s, m, d, down), undefined);
  M.action(s, i.id, { revision: i.revision, action: 'resume' });
  const revision = i.revision;
  M.action(s, i.id, { revision, action: 'acknowledge' });
  a.throws(() => M.action(s, i.id, { revision, action: 'resume' }), { status: 409 });
  a.equal(M.record(s, m, d, down), undefined);
  a.equal(s.incidents.length, 1);
  M.record(s, m, d, up);
  a.equal(i.state, 'resolved');
  for (const r of ['1h', '24h', '7d', '30d', '90d', '1yr']) a.ok(M.history(m.id, r).total);
  a.throws(() => M.history(m.id, 'bad'));
});
test('service revisions, cycles, duplicates and parent suppression', () => {
  const s = M.get(),
    first = M.put(s, base);
  const next = M.put(s, { ...base, kind: 'tcp', target: '443', parentID: first.id });
  a.throws(() => M.put(s, { revision: 0 }, s.services[0]), { status: 409 });
  a.throws(() => M.put(s, { revision: 1, parentID: next.id }, s.services[0]), /loop/);
  a.throws(() => M.put(s, base), { status: 409 });
  M.record(s, s.services[0], d, down);
  for (let n = 0; n < 2; n++) a.equal(M.record(s, s.services[1], d, down), undefined);
  a.equal(s.incidents[0].suppressed, true);
  M.record(s, s.services[0], d, up);
  a.ok(M.record(s, s.services[1], d, down));
  a.equal(M.snapshot(s, false).services[0].target, undefined);
});
test('Kuma review never carries secrets and blocks conflicts', () => {
  const s = M.get(),
    x = { type: 'http', url: 'https://192.0.2.1/', name: 'Private' };
  const list = review(s, [
    x,
    x,
    { ...x, headers: 'SECRET' },
    { ...x, url: 'https://192.0.2.1/?token=SECRET' },
    { type: 'unsupported' },
  ]);
  a.equal(list[0].m.enabled, false);
  a.equal(list[1].reason, 'Duplicate');
  a.ok(list.slice(2).every((x) => x.reason));
  a.ok(!JSON.stringify(list).includes('SECRET'));
  M.put(s, list[0].m);
  a.equal(review(s, [x])[0].reason, 'Duplicate');
});
test('HTTP, keyword, JSON, TLS validation, heartbeat and Docker opt-in', async () => {
  const mock = async () => new Response('{"check":{"ok":true}}');
  for (const [kind, condition] of [
    ['https', ''],
    ['keyword', 'ok'],
    ['json', 'check.ok=true'],
  ])
    a.equal((await probe({ ...base, kind, condition }, d.ip, mock)).state, 'up');
  a.equal((await probe({ ...base, kind: 'json', condition: 'check.ok=false' }, d.ip, mock)).state, 'down');
  a.equal((await probe({ ...base, kind: 'heartbeat', beatAt: M.iso() }, d.ip)).state, 'up');
  a.throws(() => validate({ ...base, target: 'file:///etc/hosts' }));
  a.throws(() => validate({ ...base, kind: 'ping', target: '-a' }));
  a.throws(() => validate({ ...base, kind: 'tcp', target: '65536' }));
  a.throws(() => validate({ ...base, kind: 'tls', target: 'example.test', condition: '-1' }));
  a.throws(() => validate({ ...base, kind: 'docker', target: 'A B' }));
});
test('all eight delivery adapters with stub transports, no outbound requests', async () => {
  let count = 0;
  for (const kind of providers) {
    const config = {
      kind,
      server: kind === 'SMTP' ? 'mail.example' : 'https://notify.example',
      token: 'token',
      topic: kind === 'SMTP' ? 'a@example.test' : 'alerts',
      user: 'login',
      sender: 'b@example.test',
    };
    await deliver(
      config,
      'test',
      true,
      async (url, o) => {
        a.equal(o.redirect, 'error');
        a.equal(o.method, 'POST');
        if (kind === 'ntfy') {
          a.equal(url, 'https://notify.example/alerts');
          a.equal(o.headers.Authorization, 'Bearer token');
          a.equal(o.headers.Priority, 'high');
        }
        count++;
        return new Response('');
      },
      {
        createTransport: (o) => ({
          sendMail: async (msg) => {
            a.equal(o.secure, true);
            a.equal(msg.text, 'test');
            count++;
          },
        }),
      },
    );
  }
  a.equal(count, 8);
  const r = { quiet: true, start: 22, end: 7 };
  a.ok(quiet(r, 22));
  a.ok(quiet(r, 6));
  a.ok(!quiet(r, 7));
});
test('encrypted provider config and one-time heartbeat token', () => {
  const s = M.get();
  M.provider(s, {
    revision: 0,
    kind: 'ntfy',
    server: 'https://notify.example',
    topic: 'alerts',
    token: 'very-secret',
    rule: {
      route: 'all',
      quiet: true,
      start: 22,
      end: 7,
      daily: false,
      override: false,
      recover: true,
      repeat: 0,
    },
  });
  const { secret } = M.put(s, { ...base, kind: 'heartbeat' });
  a.ok(secret);
  a.ok(!JSON.stringify(s).includes(secret));
  a.ok(!JSON.stringify(s).includes('very-secret'));
  a.ok(!JSON.stringify(M.snapshot(s, true)).includes('beatHash'));
  a.equal(M.snapshot(s, false).providers, undefined);
});
test('in-flight changes invalidate stale results', async () => {
  const s = M.get();
  M.put(s, base);
  M.save(s);
  await M.tick(async () => {
    const fresh = M.get();
    M.put(fresh, { revision: 1, enabled: false }, fresh.services[0]);
    M.save(fresh);
    return down;
  });
  a.equal(M.snapshot(M.get(), true).services[0].state, 'paused');
  a.equal(M.get().incidents.length, 0);
});

test('hourly compaction preserves counts and weighted latency and expires old history', () => {
  const now = Date.now(),
    q = db.prepare('INSERT INTO monitor_samples VALUES(?,?,?,?)');
  q.run('roll', now - 9 * 86400000, 'down', 20);
  q.run('roll', now - 9 * 86400000 + 1, 'up', 40);
  q.run('roll', now - 366 * 86400000, 'down', 1);
  M.compact(now);
  M.compact(now);
  const h = M.history('roll', '30d');
  a.equal(h.total, 2);
  a.equal(h.uptime, 50);
  a.equal(h.samples[0].responseMs, 30);
  a.equal(M.history('roll', '1yr').total, 2);
});
test('concurrent checks suppress child notification when parent responds last', async () => {
  const s = M.get();
  s.services = [];
  s.incidents = [];
  const parent = M.put(s, { ...base, failures: 1 });
  const child = M.put(s, { ...base, target: 'https://other.example/', parentID: parent.id, failures: 1 });
  M.save(s);
  await M.tick(async (m) => {
    if (m.id === parent.id) await new Promise((r) => setTimeout(r, 5));
    return down;
  });
  a.equal(M.get().incidents.find((x) => x.serviceID === child.id).suppressed, true);
});

test('loopback HTTP and TCP probes, no redirect follow and JSON mismatch', async (t) => {
  const http = require('node:http');
  let visits = 0;
  const app = http.createServer((req, res) => {
    if (req.url === '/redirect') {
      res.writeHead(302, { Location: '/' });
      res.end();
      return;
    }
    visits++;
    res.end(JSON.stringify({ ok: true }));
  });
  await new Promise((resolve) => app.listen(0, '127.0.0.1', resolve));
  t.after(() => app.close());
  const port = String(app.address().port),
    target = 'http://127.0.0.1:' + port;
  a.equal((await probe({ ...base, kind: 'tcp', target: port }, '127.0.0.1')).state, 'up');
  a.equal((await probe({ ...base, kind: 'http', target }, '127.0.0.1')).state, 'up');
  a.equal((await probe({ ...base, kind: 'http', target: target + '/redirect' }, '127.0.0.1')).state, 'down');
  a.equal(visits, 1);
  a.equal((await probe({ ...base, kind: 'json', target, condition: 'ok=false' }, '127.0.0.1')).state, 'down');
});
test('ping, DNS, TLS expiry and Docker adapt correctly to stubbed local tools', async (t) => {
  const { EventEmitter } = require('node:events');
  const tls = require('node:tls'),
    dns = require('node:dns').promises;
  t.mock.method(dns.Resolver.prototype, 'resolve4', async () => ['192.0.2.12']);
  a.equal((await probe({ ...base, kind: 'dns', target: 'host.example' }, d.ip)).state, 'up');
  t.mock.method(tls, 'connect', () => {
    const socket = Object.assign(new EventEmitter(), {
      setTimeout() {},
      destroy() {},
      getPeerCertificate: () => ({ valid_to: new Date(Date.now() + 25 * 86400000).toUTCString() }),
    });
    queueMicrotask(() => socket.emit('secureConnect'));
    return socket;
  });
  for (const [days, state] of [
    ['30', 'down'],
    ['10', 'up'],
  ])
    a.equal(
      (await probe({ ...base, kind: 'tls', target: 'host.example', condition: days }, d.ip)).state,
      state,
    );
  const old = process.env.PATH,
    enabled = process.env.IP_MANAGER_DOCKER_CHECKS;
  try {
    process.env.IP_MANAGER_DOCKER_CHECKS = '1';
    process.env.PATH = dir + path.delimiter + old;
    for (const tool of ['fping', 'docker'])
      fs.writeFileSync(path.join(dir, tool), '#!/bin/sh\necho true\n', { mode: 0o700 });
    for (const kind of ['ping', 'docker'])
      a.equal((await probe({ ...base, kind, target: 'demo' }, d.ip)).state, 'up');
  } finally {
    process.env.PATH = old;
    if (enabled === undefined) delete process.env.IP_MANAGER_DOCKER_CHECKS;
    else process.env.IP_MANAGER_DOCKER_CHECKS = enabled;
  }
});
