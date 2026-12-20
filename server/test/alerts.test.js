'use strict';
const { test, after } = require('node:test'),
  a = require('node:assert/strict'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ip-alerts-'));
process.env.DB_PATH = path.join(dir, 'data.db');
const M = require('../lib/monitoring'),
  R = require('../lib/alertRules'),
  { alertText } = require('../lib/alertText.mjs'),
  { db, dbSet } = require('../lib/db');
const original = global.fetch;
after(() => {
  global.fetch = original;
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
dbSet('ip_data', [{ ip: '192.0.2.14', assetName: 'Camera' }]);
const row = {
  name: 'Camera',
  kind: 'ping',
  target: '192.0.2.14',
  enabled: true,
  failures: 1,
  intervalSeconds: 60,
};
const fail = { state: 'down', detail: 'Check failed', responseMs: 3000 },
  up = { state: 'up', detail: 'Check passed', responseMs: 10 };
function setup(rule = {}) {
  dbSet('monitoring_v1', null);
  const s = M.get(),
    d = M.devices(s)[0];
  M.put(s, { ...row, deviceID: d.id });
  M.provider(s, {
    kind: 'ntfy',
    server: 'https://example.invalid',
    topic: 'alerts',
    token: 'fixture',
    revision: 0,
    rule: {
      route: 'all',
      repeat: 0,
      quiet: false,
      start: 22,
      end: 7,
      daily: false,
      override: false,
      recover: true,
      ...rule,
    },
  });
  const m = s.services[0];
  M.save(s);
  return { m, d, s };
}
function captures(ok = true) {
  const records = [];
  global.fetch = async (url, { headers, body }) => {
    records.push({ url, headers, body });
    return { ok };
  };
  return records;
}
async function probe(result, age) {
  const s = M.get();
  s.services[0].checkedAt = null;
  if (age) s.incidents[0].openedAt = new Date(Date.now() - age * 1000).toISOString();
  M.save(s);
  await M.tick(async () => result);
  await new Promise((r) => setImmediate(r));
}
test('upgraded routes keep immediate delivery and do not expose credentials', async () => {
  const { s } = setup(),
    wire = captures();
  a.equal(s.providers[0].rule.delay, 0);
  await probe(fail);
  await probe(up);
  a.equal(wire.length, 2);
  a.match(wire[0].headers.Title, /Camera is unreachable/);
  a.match(wire[1].headers.Title, /Camera recovered/);
  a.doesNotMatch(JSON.stringify(M.snapshot(M.get(), false)), /fixture|accepted":|example.invalid/);
});
test('a short outage stays in history without a stray recovery', async () => {
  setup({ delay: 120 });
  const wire = captures();
  await probe(fail);
  await probe(up, 60);
  a.equal(wire.length, 0);
  a.equal(M.get().incidents[0].state, 'resolved');
});
test('sustained incident, accepted delivery and elapsed time', async () => {
  setup({ delay: 120, format: 'detailed', appUrl: 'https://example.org', hideIP: false });
  const wire = captures();
  await probe(fail);
  await probe(fail, 121);
  await probe(fail);
  await probe(up, 300);
  a.equal(wire.length, 2);
  a.match(wire[0].body, /192.0.2.14/);
  a.match(wire[0].headers.Click, /^https:\/\/example.org\/#monitoring\/6\//);
  a.match(wire[1].body, /5 min/);
  a.equal(wire[1].headers.Tags, 'green_circle');
});
test('rejected outage cannot trigger a recovery', async () => {
  setup();
  const wire = captures(false);
  await probe(fail);
  await probe(up);
  a.equal(wire.length, 1);
});
test('delivery is tracked separately for each provider', async () => {
  const { s } = setup();
  M.provider(s, {
    revision: s.revision,
    kind: 'Gotify',
    token: 'test',
    server: 'https://example.invalid',
    rule: { ...s.providers[0].rule, delay: 300 },
  });
  M.save(s);
  const wire = captures();
  await probe(fail);
  await probe(up);
  a.equal(wire.length, 2);
  a.ok(wire.every((x) => x.url.endsWith('/alerts')));
});
test('critical bypass, repeat interval and quiet windows', async () => {
  const { s, m } = setup({ delay: 120, repeat: 15 });
  m.critical = true;
  M.save(s);
  const wire = captures();
  await probe(fail);
  await probe(fail);
  a.equal(wire.length, 1);
  a.equal(wire[0].headers.Priority, 'high');
  const later = M.get();
  later.incidents[0].sent.ntfy -= 901000;
  M.save(later);
  await probe(fail);
  a.equal(wire.length, 2);
  const quiet = M.get();
  Object.assign(quiet.providers[0].rule, { quiet: true, start: 0, end: 0 });
  M.save(quiet);
  await probe(up);
  a.equal(wire.length, 2);
});
test('three brief outages produce one grouped message', async () => {
  setup({ delay: 120, group: true });
  const wire = captures();
  for (let i = 0; i < 4; i++) {
    await probe(fail);
    await probe(up);
  }
  a.equal(wire.length, 1);
  a.match(wire[0].headers.Title, /unstable/);
});
test('slow success remains available and recovers', async () => {
  const { s, m } = setup();
  m.slowMs = 100;
  M.save(s);
  const wire = captures();
  await probe({ ...up, responseMs: 110 });
  a.equal(M.get().services[0].state, 'up');
  a.equal(M.get().incidents[0].slow, true);
  await probe(up);
  a.match(wire[0].body, /110 ms/);
  a.equal(wire[1].headers.Tags, 'green_circle');
});
test('maintenance preserves history and respects weekly boundaries', () => {
  const { s, m, d } = setup(),
    now = Date.now(),
    start = new Date(now - 1000).toISOString(),
    end = new Date(now + 1000).toISOString();
  M.put(s, { revision: m.revision, windows: [{ start, end, weekly: true }] }, m);
  a.equal(R.maintenance(m, now + 604800000), true);
  a.equal(R.maintenance(m, Date.parse(end)), false);
  M.record(s, m, d, fail);
  a.equal(s.incidents.length, 0);
  a.equal(M.history(m.id, '24h').total, 1);
  a.throws(() => R.schedule([{ start: end, end: start, weekly: false }]));
});
test('settings survive older partial updates and stale revisions are rejected', () => {
  const { s, m } = setup({ delay: 60 });
  const p = s.providers[0];
  const { delay, ...rule } = p.rule;
  M.provider(s, { revision: s.revision, kind: 'ntfy', reuse: true, rule });
  a.equal(s.providers[0].rule.delay, 60);
  a.equal(s.providers[0].data, p.data);
  a.throws(() => M.put(s, { revision: 0, slowMs: 0 }, m), { status: 409 });
  a.throws(() => M.put(s, { revision: m.revision, slowMs: -1 }, m));
  for (const bad of [
    { appUrl: 'http://invalid.example' },
    { delay: -1 },
    { reportTime: '25:00' },
    { daily: true, sections: [] },
    { format: 'raw' },
  ])
    a.throws(() => R.options(bad));
});
test('privacy redacts embedded addresses and keeps probe URLs out', () => {
  const msg = alertText(
    { hideIP: true, format: 'detailed' },
    { ...row, name: 'Camera 192.0.2.14', misses: 3 },
    { openedAt: new Date().toISOString() },
    row.target,
    'failure',
  );
  a.doesNotMatch(JSON.stringify(msg), /192\.0\.2/);
  a.match(msg.body, /3 pings/);
});
test('summary honours the selected sections', () => {
  const { s } = setup();
  const summary = R.report(
    s,
    { sections: ['renewals'] },
    () => [{ expiry: new Date(Date.now() + 86400000).toISOString() }],
    Date.now(),
  );
  a.match(summary, /1 domain due/);
  a.doesNotMatch(summary, /checks|incidents/);
});
