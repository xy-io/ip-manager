const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.resolve(__dirname,'../..',file),'utf8');
const version = 'v' + require('../../package.json').version;

test('the README and Pages feature exactly the three newest releases', () => {
  const recent = [...read('CHANGELOG.md').matchAll(/^## (v[\d.]+)$/gm)].slice(0,3).map(m=>m[1]);
  assert.equal(recent[0],version);
  assert.deepEqual([...read('README.md').matchAll(/^### (v[\d.]+)/gm)].map(m=>m[1]), recent);
  const pages = read('marketing/index.html').split('<!-- Latest release highlight -->')[1].split('</ul>')[0];
  assert.deepEqual(pages.match(/v\d+\.\d+\.\d+/g),recent);
});

test('the release version matches the roadmap, dashboard and client documentation', () => {
  const roadmap = read('ROADMAP.md');
  assert.ok(roadmap.includes('**Current release ['+version+']'));
  assert.ok(roadmap.split('## Completed')[1].includes('| '+version+' |'));
  for (const file of ['wiki/Home.md','wiki/Whats-New.md','wiki/API.md','wiki/iOS-Client-Handover.md','wiki/Testing.md','src/shared/common.js']) {
    assert.ok(read(file).includes(version),file);
  }
});
