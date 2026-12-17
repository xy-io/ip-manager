'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cf = require('../lib/registrar');
const account = 'a'.repeat(32);
const token = 'fixture-only';
const manual = {
  id: 'old',
  domain: 'SITE.Example',
  registrar: 'Independent',
  nameservers: ['ns1.example'],
};
const items = [{ domain: 'site.example' }, { domain: 'another.example', autoRenew: false }];
const selected = new Set(items.map((i) => i.domain));

test('Cloudflare only reads registrations, follows cursors and keeps the domain response shape', async () => {
  const calls = [];
  const rows = await cf.registrations(account, token, async (url, options) => {
    assert.equal(url.origin, 'https://api.cloudflare.com');
    assert.equal(url.pathname, '/client/v4/accounts/' + account + '/registrar/registrations');
    assert.equal(options.redirect, 'error');
    assert.equal(options.method || 'GET', 'GET');
    assert.equal(options.headers.Authorization, 'Bearer ' + token);
    calls.push(url.searchParams.get('cursor'));
    return Response.json({
      success: true,
      result: [
        {
          domain_name: items[calls.length - 1].domain,
          expires_at: null,
          auto_renew: false,
          locked: true,
          status: 'registration_pending',
          contacts: ['private'],
        },
      ],
      result_info: { cursor: calls.length === 1 ? 'next/1' : '' },
    });
  });
  assert.deepEqual(calls, [null, 'next/1']);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0].status, ['registration_pending']);
  assert.equal(rows[0].expiry, null);
  assert.equal(rows[0].autoRenew, false);
  assert.equal(rows[0].contacts, undefined);
});
test('a partial or failed registration list is not accepted', async () => {
  for (const status of [401, 403, 429, 500]) {
    await assert.rejects(
      cf.registrations(account, token, async () => Response.json({}, { status })),
      (err) => !err.message.includes(token),
    );
  }
  await assert.rejects(
    cf.registrations(account, token, async () =>
      Response.json({ success: true, result: [], result_info: { cursor: 'loop' } }),
    ),
    /Incomplete/,
  );
  await assert.rejects(
    cf.registrations(account, token, async () => Response.json({ success: false })),
    /Unexpected/,
  );
  await assert.rejects(cf.registrations('../invalid', token, assert.fail), /account ID/);
});
test('connect, selective import, repeated auto-import and removal never adopt a manual entry', () => {
  assert.deepEqual(cf.merge([manual], items, 'one', new Set(), 'first'), [manual]);
  const imported = cf.merge([manual], items, 'one', selected, 'second');
  assert.equal(imported.length, 2);
  assert.equal(imported[0], manual);
  const updated = cf.merge(
    imported,
    items.map((i) => ({ ...i, autoRenew: true })),
    'one',
    selected,
    'third',
  );
  assert.equal(updated.length, 2);
  assert.equal(updated[0], manual);
  assert.equal(updated[1].id, imported[1].id);
  assert.equal(updated[1].autoRenew, true);
  assert.deepEqual(cf.merge(updated, items, 'different', selected, 'fourth'), updated);
  const missing = cf.merge(updated, [], 'one', new Set(), 'fifth');
  assert.equal(missing[0], manual);
  assert.equal(missing[1].lastChecked, 'third');
  assert.match(missing[1].error, /Missing/);
});
test('case, trailing dot and internationalised domains share a lookup identity', () => {
  assert.equal(cf.canonical('BÜCHER.example.'), cf.canonical('xn--bcher-kva.example'));
});
test('tokens are encrypted with a separate owner-only key and bound to the account', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ip-registrar-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const key = path.join(dir, 'key'),
    encrypted = cf.seal(key, account, token);
  assert.equal(fs.statSync(key).mode & 0o777, 0o600);
  assert.ok(!encrypted.includes(token));
  assert.notEqual(encrypted, cf.seal(key, account, token));
  assert.equal(cf.open(key, account, encrypted), token);
  assert.throws(() => cf.open(key, 'another', encrypted));
  assert.throws(() => cf.open(key, account, encrypted.slice(4)));
});

const cfg = { items, lastSync: 'snapshot', owner: 'account' };
test('linking all 17 matches preserves IDs, spelling, local fields and unselected entries', () => {
  const rows = Array.from({ length: 17 }, (_, i) => ({
    ...manual,
    id: String(i),
    domain: 'Site' + i + '.example',
    note: 'local',
  }));
  const snapshot = {
    ...cfg,
    items: rows.map((r) => ({ domain: r.domain.toLowerCase(), locked: true })),
  };
  const ids = cf.matches(rows, snapshot.items).map((m) => m.id);
  assert.equal(ids.length, 17);
  const subset = cf.link(rows, snapshot, [ids[0]], cfg.lastSync);
  assert.deepEqual(subset.slice(1), rows.slice(1));
  const linked = cf.link(rows, snapshot, ids, cfg.lastSync);
  assert.deepEqual(
    linked.map((r) => r.id),
    ids,
  );
  for (const [i, r] of linked.entries()) {
    assert.equal(r.source, 'cloudflare');
    assert.equal(r.domain, rows[i].domain);
    assert.equal(r.note, 'local');
    assert.equal(r.locked, true);
  }
});
test('rejected bulk links cannot change unrelated, ambiguous or stale rows', () => {
  for (const ids of [[], ['old', 'gone'], ['old', 'old'], null])
    assert.throws(() => cf.link([manual], cfg, ids, cfg.lastSync));
  assert.throws(() => cf.link([manual], cfg, ['old'], 'stale'));
  assert.throws(() => cf.link([manual], { ...cfg, error: 'offline' }, ['old'], cfg.lastSync));
  assert.deepEqual(cf.matches([manual, { ...manual, id: 'other', domain: 'site.example.' }], items), []);
  assert.deepEqual(cf.matches([{ ...manual, source: 'cloudflare', accountRef: 'other' }], items), []);
});
test('unlink clears provider flags and automatic import never takes the record back', () => {
  const linked = cf.link([manual], cfg, ['old'], cfg.lastSync)[0];
  const row = cf.unlink({ ...linked, locked: true, autoRenew: false, fallback: true });
  for (const field of ['source', 'locked', 'autoRenew', 'fallback', 'accountRef'])
    assert.ok(!(field in row));
  assert.deepEqual(cf.merge([row], items, cfg.owner, selected, 'later')[0], row);
});
test('fallback preserves missing dates, lock and last-known data and clears on recovery', () => {
  const row = { ...cf.link([manual], cfg, ['old'], cfg.lastSync)[0], expiry: 'prior', locked: true };
  const cached = cf.fallbackData(row, null);
  assert.equal(cached.expiry, 'prior');
  assert.match(cached.error, /unavailable/);
  assert.equal(cf.fallbackData(row, { expiry: null }).expiry, 'prior');
  const fresh = cf.fallbackData(row, { expiry: 'new', lastChecked: 'now' });
  assert.equal(fresh.expiry, 'new');
  assert.equal(fresh.locked, true);
  assert.equal(fresh.fallback, true);
  const fixed = cf.merge(
    [fresh],
    [{ ...items[0], expiry: 'returned' }],
    cfg.owner,
    new Set(),
    'later',
  )[0];
  assert.equal(fixed.fallback, false);
  assert.equal(fixed.error, null);
  assert.equal(fixed.expiry, 'returned');
});
test('sync retains the previous expiry until RDAP can fill a missing Cloudflare date', () => {
  const linked = { ...manual, source: 'cloudflare', accountRef: 'one', expiry: 'previous' };
  const row = cf.merge([linked], [{ ...items[0], expiry: null }], 'one', new Set(), 'later')[0];
  assert.equal(row.expiry, 'previous');
  assert.match(row.error, /no expiry/);
});
