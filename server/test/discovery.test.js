'use strict';
const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict'),
  os = require('node:os'),
  fs = require('node:fs'),
  path = require('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ip-review-'));
process.env.DB_PATH = path.join(dir, 'test.db');
const { db, dbGet, dbSet } = require('../lib/db'),
  M = require('../lib/monitoring'),
  D = require('../lib/discovery');
const entries = [
  { ip: '192.0.2.1', networkId: 'lan', assetName: 'Server' },
  { ip: '192.0.2.2', networkId: 'lan', assetName: 'Gateway' },
  { ip: '192.0.2.3', assetName: 'Reserved' },
];
const full = () => D.snapshot(true),
  devices = () => full().devices;
const obs = (i, ip = i) => ({ ip: '192.0.2.' + ip, mac: '00:01:02:03:04:0' + i, networkId: 'lan' });
function run(...results) {
  dbSet('discovery_snapshot', { lastResults: results });
  dbSet(
    'watch_ledger',
    results.map((x) => ({ mac: x.mac, ips: [x.ip] })),
  );
  D.finish({ ok: true, manual: true, results });
}
let messages = [];
beforeEach((t) => {
  db.exec('DELETE FROM store');
  dbSet('ip_data', entries);
  dbSet('watch_config', { enabled: true });
  const m = M.get();
  m.providers = [{ kind: 'ntfy' }];
  M.save(m);
  messages = [];
  t.mock.method(M, 'send', async (p, text) => {
    messages.push(text);
    return true;
  });
});
after(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
test('review separates unmanaged sightings and preserves existing trust', () => {
  const s = M.get();
  M.configure(s, devices()[0].id, { revision: 0, trusted: true });
  M.save(s);
  run(obs(1), obs(4));
  assert.deepEqual(
    devices().map((x) => x.status),
    ['Trusted', 'Known', 'Unrecognised'],
  );
  assert.equal(D.reviewCount(), 1);
  assert.equal(full().history[0].baseline, true);
});
test('bulk decision is atomic and detects an intervening policy edit', () => {
  const items = devices(),
    m = M.get();
  M.configure(m, items[1].id, { revision: 0, profile: 'always' });
  M.save(m);
  assert.throws(() => D.decide({ items, status: 'Trusted' }), { status: 409 });
  assert.equal(devices()[0].status, 'Known');
  const old = M.get().services;
  D.decide({ items: devices(), status: 'Trusted' });
  assert.deepEqual(M.get().services, old);
  assert.equal(devices()[1].profile, 'always');
  assert.deepEqual(dbGet('ip_data'), entries);
});
test('guests expire once and never grant access', () => {
  run(obs(4));
  D.rules({ revision: 0, rules: { ...full().rules, expired: true } });
  const item = devices()[2];
  assert.throws(() => D.decide({ items: [item], status: 'Guest', hours: 999 }), { status: 400 });
  D.decide({ items: [item], status: 'Guest', hours: 4 });
  assert.equal(D.reviewCount(), 0);
  D.expire(devices()[2].guestUntil + 1);
  D.expire();
  assert.equal(messages.length, 1);
  assert.equal(D.reviewCount(), 1);
});
test('a moved unmanaged MAC retains its choice and rejects a stale approval', () => {
  run(obs(4));
  const item = devices()[2];
  D.decide({ items: [item], status: 'Trusted' });
  const old = devices()[2];
  run(obs(4, 9));
  assert.equal(devices()[2].status, 'Trusted');
  assert.throws(() => D.decide({ items: [old], status: 'Ignored' }), { status: 409 });
});
test('baseline is quiet, changed identity needs individual review, repeats are deduplicated', () => {
  D.rules({ revision: 0, rules: { ...full().rules, newDevice: true, changed: true } });
  run(obs(1), obs(4));
  assert.equal(messages.length, 0);
  run(obs(5, 1), obs(6));
  assert.equal(messages.length, 1);
  assert.match(messages[0], /new device.*identity change/);
  run(obs(5, 1), obs(6));
  assert.equal(messages.length, 1);
  assert.equal(devices()[0].status, 'Suspicious');
  assert.throws(() => D.decide({ items: devices(), status: 'Trusted' }), { status: 400 });
  D.decide({ items: [devices()[0]], status: 'Trusted' });
  assert.equal(devices()[0].status, 'Trusted');
  run({ ...obs(5, 1), duplicate: true });
  assert.throws(() => D.decide({ items: [devices()[0]], status: 'Trusted' }), { status: 400 });
});
test('rule revisions, private addresses, disabled watch and history bounds', () => {
  D.rules({ revision: 0, rules: { ...full().rules, newDevice: true, failed: true, baseline: false } });
  assert.throws(() => D.rules({ revision: 0, rules: full().rules }), { status: 409 });
  run({ ...obs(7), mac: '02:01:02:03:04:05' });
  assert.equal(messages.length, 0);
  dbSet('watch_config', { enabled: false });
  D.clear();
  run(obs(4));
  assert.equal(devices().length, 2);
  assert.equal(messages.length, 0);
  for (let i = 0; i < 110; i++) D.finish({ manual: false, ok: false });
  assert.equal(messages.length, 1);
  assert.equal(full().history.length, 100);
});
test('API clients never receive destinations, rules or provider delivery history', () => {
  dbSet('delivery_log', [{ kind: 'ntfy', ok: true }]);
  assert.equal(full().deliveries.length, 1);
  const x = D.snapshot(false);
  for (const k of ['deliveries', 'rules', 'ntfy', 'providers']) assert.equal(x[k], undefined);
});
