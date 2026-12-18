'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { list } = require('../lib/registrarProviders');
const cf = require('../lib/registrar');
const account = 'sample_account';
const key = 'sample-key-for-tests';
const creds = JSON.stringify({ apiKey: key, ip: '192.0.2.8' });
test('Route 53 follows markers and normalises SDK Date values without guessing missing registration dates', async () => {
  const calls = [];
  let closed = false;
  const rows = await list('route53', account, key, {
    aws: () => ({
      list: async (marker) => {
        calls.push(marker);
        return {
          Domains: [
            {
              DomainName: marker ? 'two.example' : 'one.example',
              Expiry: new Date('2030-02-10'),
              AutoRenew: false,
              TransferLock: true,
            },
          ],
          NextPageMarker: marker ? undefined : 'next',
        };
      },
      close() {
        closed = true;
      },
    }),
  });
  assert.deepEqual(calls, [undefined, 'next']);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].expiry, '2030-02-10T00:00:00.000Z');
  assert.equal(rows[0].autoRenew, false);
  assert.equal(rows[0].locked, true);
  assert.equal(rows[0].registered, null);
  assert.ok(closed);
});
test('Route 53 rejects a looping marker without saving partial results', async () => {
  await assert.rejects(
    list('route53', account, key, {
      aws: () => ({
        list: async () => ({ Domains: [{ DomainName: 'same.test' }], NextPageMarker: 'repeat' }),
        close() {},
      }),
    }),
    /Incomplete/,
  );
});
test('Porkbun uses the list operation, UTC dates and offsets on full pages', async () => {
  const offsets = [];
  const result = await list('porkbun', account, key, {
    request: async (url, opt) => {
      assert.equal(url, 'https://api.porkbun.com/api/json/v3/domain/listAll');
      assert.equal(opt.redirect, 'error');
      assert.equal(opt.method, 'POST');
      const { start } = JSON.parse(opt.body);
      offsets.push(start);
      const domains = Array.from({ length: start === 0 ? 1000 : 1 }, (_, i) => ({
        domain: 'D' + (start + i) + '.example',
        createDate: '2025-01-10 10:00:00',
        expireDate: '2029-04-09 01:15:00',
        autoRenew: 1,
        securityLock: 0,
        status: 'ACTIVE',
      }));
      return Response.json({ status: 'SUCCESS', count: domains.length, domains });
    },
  });
  assert.deepEqual(offsets, [0, 1000]);
  assert.equal(result.length, 1001);
  assert.equal(result[0].domain, 'd0.example');
  assert.equal(result[0].expiry, '2029-04-09T01:15:00.000Z');
  assert.equal(result[0].autoRenew, true);
  assert.equal(result[0].locked, false);
});
test('Namecheap posts credentials in the body, checks XML page numbers and parses US dates', async () => {
  const pages = [];
  const rows = await list('namecheap', account, creds, {
    request: async (url, opt) => {
      assert.equal(url, 'https://api.namecheap.com/xml.response');
      assert.equal(opt.method, 'POST');
      assert.equal(opt.redirect, 'error');
      const form = new URLSearchParams(opt.body);
      assert.equal(form.get('Command'), 'namecheap.domains.getList');
      assert.equal(form.get('ClientIp'), '192.0.2.8');
      const page = form.get('Page');
      pages.push(page);
      return new Response(
        '<ApiResponse Status="OK" xmlns="http://api.namecheap.com/xml.response"><CommandResponse><DomainGetListResult><Domain Name="d' +
          page +
          '.example" Expires="02/15/2030" AutoRenew="false" IsLocked="true"/></DomainGetListResult><Paging><TotalItems>2</TotalItems><CurrentPage>' +
          page +
          '</CurrentPage></Paging></CommandResponse></ApiResponse>',
      );
    },
  });
  assert.deepEqual(pages, ['1', '2']);
  assert.equal(rows[0].expiry, '2030-02-15T00:00:00.000Z');
  assert.equal(rows[1].locked, true);
  assert.equal(rows[0].autoRenew, false);
});
test('Namecheap declines malformed XML, DTDs, invalid IPs and upstream errors without disclosing credentials', async () => {
  for (const xml of [
    '<!DOCTYPE foo><foo/>',
    '<ApiResponse Status="ERROR"><Errors>' + key + '</Errors></ApiResponse>',
    '<ApiResponse Status="OK"/>',
  ]) {
    await assert.rejects(
      list('namecheap', account, creds, { request: async () => new Response(xml) }),
      (e) => !e.message.includes(key),
    );
  }
  await assert.rejects(
    list('namecheap', account, JSON.stringify({ apiKey: key, ip: 'bad' }), { request: assert.fail }),
    /IPv4/,
  );
});
test('Porkbun rejects unexpected counts and invalid names', async () => {
  for (const data of [
    { count: 1, domains: [] },
    { count: 1, domains: [{ domain: 'invalid/name.example' }] },
  ])
    await assert.rejects(
      list('porkbun', account, key, {
        request: async () => Response.json({ status: 'SUCCESS', ...data }),
      }),
      /Incomplete/,
    );
});
test('a second registrar cannot adopt any of 17 existing Cloudflare links during automatic import', () => {
  const initial = Array.from({ length: 17 }, (_, i) => ({
    domain: 'site' + i + '.test',
    source: 'cloudflare',
    accountRef: 'existing',
    id: String(i),
    locked: true,
  }));
  const items = initial.map(({ domain }) => ({ domain, locked: false }));
  for (const provider of ['porkbun', 'route53', 'namecheap']) {
    assert.deepEqual(cf.matches(initial, items), []);
    assert.deepEqual(
      cf.merge(initial, items, 'other', new Set(items.map((i) => i.domain)), 'now', provider),
      initial,
    );
    assert.throws(() =>
      cf.link(initial, { provider, items, lastSync: 'now', owner: 'other' }, ['1'], 'now'),
    );
  }
});
