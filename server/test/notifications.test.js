'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ip-alerts-'));
process.env.DB_PATH = path.join(dir, 'test.db');
const { db, dbSet } = require('../lib/db');
const M = require('../lib/monitoring');
const { dispatchNotification, getNotificationConfig } = require('../lib/events');
after(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
const event = { type: 'device.offline', message: 'Fixture offline' };
test('existing direct URL remains selected and disabled tests wait for HTTP acceptance', async (t) => {
  const cfg = { url: 'https://example.invalid/topic', enabled: false, events: { 'device.offline': false } };
  dbSet('notification_config', cfg);
  assert.equal(getNotificationConfig().provider, '');
  let status = 403,
    calls = 0;
  t.mock.method(require('node:https'), 'request', (opts, cb) => {
    calls++;
    assert.equal(opts.path, '/topic');
    return {
      on() {},
      end() {
        cb({ statusCode: status, resume() {} });
      },
    };
  });
  assert.equal(await dispatchNotification(event), false);
  assert.equal(calls, 0);
  assert.equal(await dispatchNotification(event, true), false);
  status = 202;
  assert.equal(await dispatchNotification(event, true), true);
  assert.equal(calls, 2);
});
test('shared destination keeps tokens private and rule edits preserve delivery history', async (t) => {
  const s = M.get();
  const rule = {
    route: 'all',
    repeat: 0,
    start: 22,
    end: 7,
    quiet: false,
    daily: false,
    recover: true,
    override: false,
  };
  const kind = 'ntfy',
    server = 'https://example.invalid',
    topic = 'alerts';
  M.provider(s, { revision: s.revision, kind, server, topic, token: 'secretfixture', rule });
  M.save(s);
  assert.deepEqual(M.destination(s.providers[0]), {
    kind,
    name: 'IP Manager',
    server,
    topic,
    hasToken: true,
  });
  assert(!JSON.stringify(M.snapshot(s, true)).includes('secretfixture'));
  assert(!JSON.stringify(M.snapshot(s, false)).includes('example.invalid'));
  let calls = 0;
  t.mock.method(global, 'fetch', async (url, opts) => {
    calls++;
    assert.equal(url, server + '/alerts');
    assert.equal(opts.headers.Authorization, 'Bearer secretfixture');
    return new Response('ok');
  });
  dbSet('notification_config', { provider: kind, enabled: true, events: { 'device.offline': true } });
  assert.equal(await dispatchNotification(event), true);
  const saved = M.get(),
    old = saved.providers[0];
  M.provider(saved, { kind, revision: saved.revision, rule: { ...rule, quiet: true }, reuse: true });
  assert.equal(saved.providers[0].data, old.data);
  assert.equal(saved.providers[0].lastResult.ok, true);
  assert.equal(calls, 1);
  M.provider(saved, { kind, revision: saved.revision, rule, server, topic: 'other' });
  assert.equal(M.destination(saved.providers[0]).hasToken, false);
  assert.equal(saved.providers[0].lastResult, undefined);
});
