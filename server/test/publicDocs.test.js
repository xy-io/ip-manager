const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.resolve(__dirname,'../..',file),'utf8');
const version = 'v' + require('../../package.json').version;

const publication = process.env.IP_MANAGER_PUBLISH_DIR;
test('the README features exactly the three newest releases', () => {
  const recent = [...read('CHANGELOG.md').matchAll(/^## (v[\d.]+)$/gm)].slice(0,3).map(m=>m[1]);
  assert.equal(recent[0],version);
  assert.deepEqual([...read('README.md').matchAll(/^### (v[\d.]+)/gm)].map(m=>m[1]), recent);
});

test('the pinned publication matches the release', {skip: !publication}, () => {
  const recent = [...read('CHANGELOG.md').matchAll(/^## (v[\d.]+)$/gm)].slice(0,3).map(m=>m[1]);
  const external = file => fs.readFileSync(path.join(publication,file),'utf8');
  for (const file of ['Home.md','Whats-New.md','API.md','iOS-Client-Handover.md','Testing.md']) {
    assert.ok(external(file).includes(version),file);
  }
  assert.ok(external('Whats-New.md').includes(read('server/release-notes.md').trim()));
  const pages = external('site/index.html').split('<!-- Latest release highlight -->')[1].split('</ul>')[0];
  assert.deepEqual(pages.match(/v\d+\.\d+\.\d+/g),recent);
});

test('the release version matches the roadmap, dashboard and client documentation', () => {
  const roadmap = read('ROADMAP.md');
  assert.ok(roadmap.includes('**Current release ['+version+']'));
  assert.ok(roadmap.split('## Completed')[1].includes('| '+version+' |'));
  for (const file of ['server/release-notes.md','src/shared/common.js']) {
    assert.ok(read(file).includes(version),file);
  }
});
