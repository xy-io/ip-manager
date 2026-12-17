const test = require('node:test');
const assert = require('node:assert/strict');
process.env.DB_PATH = ':memory:';
const { dbSet, dbGet } = require('../lib/db');
const { expireMaintenance, snapshot, validDeadline, stampEntries } = require('../lib/inventory');
const now = Date.parse('2026-12-17T13:00:00Z');
const row = {ip:'192.0.2.10', maintenance:true, maintenanceUntil:new Date(now).toISOString()};

test('scheduled expiry is idempotent, advances revisions and keeps unrelated edits', () => {
  const events = [];
  dbSet('ip_data', [{...row, notes:'phone'}, {ip:'192.0.2.11',maintenance:true}]);
  const before = snapshot();
  for (const time of [now-1, now, now+1]) {
    expireMaintenance.immediate(e=>events.push(e),time);
    assert.equal(snapshot().data[0].maintenance,time<now);
  }
  assert.notEqual(snapshot().revision, before.revision);
  assert.equal(dbGet('ip_data')[0].notes,'phone');
  assert.equal(dbGet('ip_data')[0].maintenanceUntil,undefined);
  assert.equal(dbGet('ip_data')[1].maintenance,true);
  assert.deepEqual(events.map(e=>e.type),['entry.maintenance.off']);
});

test('legacy rows preserve a deadline unless explicitly cleared', () => {
  const save = value=>stampEntries([row],[{ip:row.ip, maintenance:true, ...value}],()=>{})[0];
  assert.equal(save({notes:'changed'}).maintenanceUntil,row.maintenanceUntil);
  assert.equal(save({maintenanceUntil:null}).maintenanceUntil,null);
  assert.equal(save({maintenance:false}).maintenanceUntil,undefined);
  for (const value of [true,0,'tomorrow','2026-12-17']) assert.equal(validDeadline(value),false);
  assert.ok(validDeadline(row.maintenanceUntil));
});

test('possible conflicts identify sources and normalise MAC separators', async () => {
  const { deviceRows } = await import('../../src/shared/devices.js');
  const { attentionFor } = await import('../../src/shared/dashboard.js');
  const data = {leases:[{ip:row.ip,mac:'AA-BB'}],arp:[{ip:row.ip,networkId:'n',mac:'cc:dd'}]};
  const rows = deviceRows([{ip:row.ip,mac:'aa:bb'}],{id:'n',subnet:'192.0.2'},data);
  assert.match(attentionFor(rows,{},{},false,now)[0].reasons[0],/Inventory aa:bb.*DHCP AA-BB.*ARP cc:dd/);
  assert.equal(deviceRows([{ip:row.ip,mac:'aa:bb'}],{id:'n',subnet:'192.0.2'},{leases:data.leases})[0].macConflict,undefined);
});

test('attention separates VM state, ping, unknowns, stale observations and maintenance',async()=>{
  const {attentionFor} = await import('../../src/shared/dashboard.js');
  const state = {managed:true,ip:row.ip};
  const issues = (entry,status,stale=false)=>attentionFor([entry],{[row.ip]:status},{[row.ip]:{status:'running'}},stale,now);
  assert.equal(issues(state,undefined).length,0);
  assert.match(issues(state,'down')[0].reasons[0],/VM running/);
  assert.equal(issues({...state,maintenance:true},'down').length,0);
  assert.equal(issues({inStaticRange:true},null,true).length,0);
  assert.equal(issues({inStaticRange:true},null).length,1);
  assert.match(issues({...state,maintenance:true,maintenanceUntil:new Date(now+60000)},'down')[0].reasons[0],/1 min/);
});

test('scan and recent edit labels have distinct empty, failed and stale states',async()=>{
  const {scanLabel,recentlyChanged} = await import('../../src/shared/dashboard.js');
  assert.match(scanLabel({}),/No completed scan.*Schedule off/);
  const scan = {scannedAt:new Date(now),arp:[]};
  assert.match(scanLabel(scan),/No ARP results/);
  assert.match(scanLabel({...scan,failed:true,stale:true}),/Scan failed.*Stale/);
  assert.ok(recentlyChanged({lastModified:new Date(now-1000)},now));
  assert.equal(recentlyChanged({lastModified:new Date(now-86400000)},now),false);
});
