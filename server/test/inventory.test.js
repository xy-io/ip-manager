const test = require('node:test');
const assert = require('node:assert/strict');
process.env.DB_PATH = ':memory:';
const { dbSet } = require('../lib/db');
const { snapshot, commit } = require('../lib/inventory');
const save = body => commit.immediate({ body }, () => {});
const row = { ip: '192.0.2.1', assetName: 'NAS', networkId: 'net-1' };
const networks = [{ id: 'net-1' }];
const merge = async (...args) => (await import('../../src/shared/reconcile.js')).reconcile(...args);

test('a web save cannot undo a newer API update, and retry preserves independent edits', async () => {
  const initial = save({ ...snapshot(), data: [row], networks }).body;
  const web = { ...initial, data: [{ ...initial.data[0], maintenance: true }] };
  dbSet('ip_data', [{ ...row, assetName: 'Storage' }]);
  const conflict = save(web);
  assert.equal(conflict.status, 409);
  const update = await merge(initial, web, conflict.body, assert.fail);
  const result = save({ ...update, revision: conflict.body.revision });
  assert.equal(result.status, 200);
  assert.equal(result.body.data[0].assetName, 'Storage');
  assert.equal(result.body.data[0].maintenance, true);
  assert.ok(result.body.data[0].lastModified);
});

test('same-field edits and deletion conflicts require an explicit choice', async () => {
  const base = { data: [row], networks };
  const local = { data: [{ ...row, assetName: 'Mine' }], networks };
  const remote = { data: [{ ...row, assetName: 'Saved' }], networks };
  const result = await merge(base, local, remote, (id, field, mine) => {
    assert.equal(field, 'assetName');
    return mine;
  });
  assert.deepEqual(result, local);
  assert.deepEqual(await merge(base, local, { data: [], networks }, () => undefined), { data: [], networks });
});

test('invalid maintenance flag rejects the whole transaction', () => {
  const current = snapshot();
  assert.equal(save({ ...current, networks, data: [{ ...row, maintenance: 'false' }] }).status, 400);
  assert.deepEqual(snapshot(), current);
});

test('a stale network edit cannot erase another network', () => {
  const old = snapshot();
  dbSet('networks', [...networks, { id: 'net-2' }]);
  assert.equal(save(old).status, 409);
  assert.equal(snapshot().networks.length, 2);
});
