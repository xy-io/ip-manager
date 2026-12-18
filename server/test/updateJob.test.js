'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { progress, finish, preflight } = require('../lib/updateJob');
const fixture = () => ({ id: 'this-run', status: 'running', step: 1, events: [] });
const summary =
  'API responding. Node v22.24.0. Checkout and shortcut verified. Installation 373M including private runtime 187M.';
const result = { runId: 'this-run', status: 'success', message: summary };

test('preflight rejects a legacy service account, missing prerequisites and stale versions', () => {
  assert.match(preflight(33, true, '2.21.5', '2.22.0'), /permissions/);
  assert.match(preflight(0, false, '2.21.5', '2.22.0'), /systemd/);
  for (const target of ['2.21.4', '2.21.5', 'x', '2.21.6-beta', undefined]) {
    assert.match(preflight(0, true, '2.21.5', target), /newer/);
  }
  assert.equal(preflight(0, true, '2.9.0', '2.10.0'), undefined);
});

test('progress is monotonic and never relays arbitrary child output', () => {
  const j = fixture();
  assert.ok(progress(j, 'STAGE:2'));
  for (const line of [
    'STAGE:1',
    'STAGE:7',
    'LOG:secret',
    'LOG:API responding secret',
    'constructor',
    '[ERROR] private',
  ]) {
    assert.equal(progress(j, line), false);
  }
  assert.equal(j.step, 2);
  assert.equal(j.events.length, 1);
  assert.ok(progress(j, 'OK:App built'));
});

test('only a matching, verified result following all six stages succeeds', () => {
  for (const [code, record] of [
    [1, result],
    [0, null],
    [0, { ...result, runId: 'other' }],
    [0, { ...result, message: 'secret' }],
  ]) {
    const j = fixture();
    j.step = 6;
    finish(j, code, record);
    assert.equal(j.status, 'failed');
    assert.ok(!JSON.stringify(j).includes('secret'));
  }
  const incomplete = fixture();
  finish(incomplete, 0, result);
  assert.equal(incomplete.status, 'failed');
  const j = fixture();
  for (let i = 2; i <= 6; i++) progress(j, 'STAGE:' + i);
  finish(j, 0, result);
  assert.equal(j.status, 'success');
  assert.equal(j.message, summary);
});

test('a lock, early exit, failed recovery and successful recovery are distinct', () => {
  for (const [code, message, status, pattern] of [
    [75, '', 'failed', /already running/],
    [1, 'Local changes detected.', 'failed', /Preserve/],
    [1, 'Build failed. Previous version restored.', 'rolledback', /restored/],
    [1, 'Build failed. Recovery failed. Check /private', 'failed', /Recovery failed/],
    [1, 'Release mismatch. Previous version restored.', 'rolledback', /differs/],
  ]) {
    const j = fixture();
    finish(j, code, { runId: j.id, status: 'failed', message });
    assert.equal(j.status, status);
    assert.match(j.message, pattern);
    assert.doesNotMatch(j.message, /private/);
  }
});
