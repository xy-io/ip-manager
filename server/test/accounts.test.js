const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  dir = fs.mkdtempSync(require('os').tmpdir() + '/ipma-');
Object.assign(process.env, {
  DB_PATH: dir + '/db',
  IP_MANAGER_USERNAME: 'Owner',
  IP_MANAGER_PASSWORD: require('crypto').randomUUID(),
});
const { db, dbGet, dbSet } = require('../lib/db');
const A = require('../lib/accounts'),
  S = require('../lib/sessions'),
  T = require('../lib/twoFactor'),
  I = require('../lib/inbox');
const owner = A.find('owner'),
  viewer = { id: 'v', role: 'Read-only' },
  editor = { id: 'e', role: 'Editor' };
after(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
const req = (path, method = 'GET', body = {}) => ({ path, method, body, query: { sync: '1' } });
test('legacy owner uses the original credentials and TOTP record', () => {
  assert.equal(A.lookup('owner').role, 'Administrator');
  assert(A.password(owner, process.env.IP_MANAGER_PASSWORD));
  dbSet('totp_config', { enabled: true });
  assert(T.forUser('owner', T.isEnabled));
  assert(!T.forUser('v', T.isEnabled));
  T.forUser('v', () => T.beginSetup('another'));
  assert(!T.getConfig().pendingSecret);
});
test('owner and self cannot be removed, including by another admin', () => {
  assert.throws(() => A.manage({ id: 'a', role: 'Administrator' }, 'owner', {}, true));
  assert.throws(() => A.manage(owner, 'owner', {}, true));
  assert.throws(() => A.manage(owner, null, { ...owner, username: 'OWNER' }));
});
test('reader can view inventory and cannot change it or access administration', () => {
  assert(A.allowed(req('/ips'), viewer));
  for (const path of [
    '/keys',
    '/backup/config',
    '/registrar/cloudflare',
    '/users',
    '/support/bundle',
    '/ha/key',
    '/audit-log',
  ])
    assert(!A.allowed(req(path), viewer));
  for (const path of ['/ips', '/config', '/update/start', '/monitoring/services'])
    assert(!A.allowed(req(path, 'POST'), viewer));
});
test('editor cannot replace network configuration or silence shared alerts', () => {
  dbSet('networks', [{ id: '1' }]);
  assert(A.allowed(req('/ips', 'PUT', { networks: [{ id: '1' }] }), editor));
  assert(!A.allowed(req('/ips', 'PUT', { networks: [] }), editor));
  assert(!A.allowed(req('/monitoring/incidents/1/actions', 'POST', { action: 'silence' }), editor));
  assert(A.allowed(req('/monitoring/incidents/1/actions', 'POST', { action: 'acknowledge' }), editor));
});
test('API key permissions intersect role, expiry and feature area', () => {
  assert(A.allowed(req('/ips'), owner, { scope: 'read' }));
  assert(!A.allowed(req('/ips'), owner, { expiresAt: '2000-01-01' }));
  assert(!A.allowed(req('/ips'), owner, { area: 'Monitoring' }));
  assert(!A.allowed(req('/ips'), { ...owner, disabled: true }, {}));
  assert(!A.allowed(req('/account'), owner, {}));
  assert(!A.allowed(req('/ips/1', 'PATCH'), viewer, { scope: 'write' }));
});
test('disable invalidates sessions and reset removes the affected credentials only', () => {
  const u = A.manage(owner, null, {
    name: 'User',
    username: 'user',
    password: 'long sample password',
    role: 'Editor',
  });
  const t = S.createSession(u.id),
    a = S.createSession();
  dbSet('api_keys', [{ id: 1 }, { id: 2, owner: u.id }]);
  dbSet('passkeys', [{ owner: u.id }, { owner: 'owner' }]);
  A.manage(owner, u.id, { ...A.view(u), disabled: true });
  assert(!S.isValidSession(t));
  assert(S.isValidSession(a));
  A.manage(owner, u.id, { ...A.view(u), password: 'different test password' });
  assert.deepEqual(dbGet('api_keys'), [{ id: 1 }]);
  assert.deepEqual(A.passkeys(), [{ owner: 'owner' }]);
  A.manage(owner, u.id, {}, true);
  assert(!A.find(u.id));
});
test('one account cannot revoke sessions of another account', () => {
  const a = S.createSession(),
    b = S.createSession('v');
  S.revoke('v', S.info(a).id);
  assert(S.isValidSession(a));
  assert(S.isValidSession(b));
  S.revoke('v');
  assert(!S.isValidSession(b));
});
test('notification state, security events and quiet hours stay personal', () => {
  I.push('Discovery', 'New device');
  I.push('Security', 'Signed in', '', 'v');
  const id = I.centre(owner).rows[0].id;
  assert.equal(I.centre(owner).rows.length, 1);
  assert.equal(I.centre(viewer).unread, 2);
  assert.equal(I.centre(owner, { action: 'ack', id }).unread, 0);
  assert.equal(I.centre(viewer).unread, 2);
  assert.equal(I.centre(viewer, { action: 'snooze', id, minutes: 60 }).unread, 1);
  assert.throws(() => I.centre(viewer, { action: 'snooze', id, minutes: -1 }));
  const prefs = { ...I.centre(viewer).preferences, Discovery: false };
  assert.equal(I.centre(viewer, { preferences: prefs }).rows.length, 1);
  assert.equal(I.centre(owner).rows[0].ack, true);
  assert.throws(() => I.centre(viewer, { preferences: { ...prefs, from: '29:63' } }));
});

test('rolling back exposes only legacy keys to the previous server', () => {
 const keys = require('../lib/apikeys')
 const legacy = {id:'old',scope:'read',key:'legacy'}
 const limited = {id:'new',scope:'write',key:'restricted',owner:'owner',area:'Inventory'}
 keys.setApiKeys([legacy,limited])
 assert.deepEqual(dbGet('api_keys'),[legacy])
 assert.deepEqual(keys.findApiKey('restricted'),limited)
 keys.touchApiKey('new')
 assert.deepEqual(dbGet('api_keys'),[legacy])
})
