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
