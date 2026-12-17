const test = require('node:test');
const assert = require('node:assert/strict');
const network = { id: 'one', subnet: '192.0.2' };
const ip = '192.0.2.10';

test('inventory names win and mismatched MACs remain visible', async () => {
  const { deviceRows } = await import('../../src/shared/devices.js');
  const entries = [{ ip, assetName: 'Printer', mac: 'AA' }];
  const rows = deviceRows(entries, network, {
    leases: [{ ip, hostname: 'DHCP-name', mac: 'bb' }],
    arp: [{ ip, networkId: 'one', mac: 'aa' }],
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].assetName, 'Printer');
  assert.deepEqual(rows[0].sources, ['Inventory', 'DHCP', 'ARP']);
  assert.equal(rows[0].macConflict, true);
  assert.equal(entries[0].hostname, undefined);
});

test('discovery excludes expired leases, other networks and unused placeholders', async () => {
  const { deviceRows } = await import('../../src/shared/devices.js');
  const rows = deviceRows([{ ip, assetName: 'Free' }], network, {
    leases: [{ ip, expires: 100 }, { ip: '192.0.20.4' }, { ip: '192.0.2.4', expires: 0 }],
    arp: [{ ip, networkId: 'two' }],
  }, 200000);
  assert.deepEqual(rows.map(row => row.ip), ['192.0.2.4']);
  assert.equal(rows[0].managed, false);
});

test('a /16 with ARP only includes devices across third octets', async () => {
  const { deviceRows } = await import('../../src/shared/devices.js');
  const rows = deviceRows([], { ...network, subnet: '192.0' }, {
    arp: [ip, '192.0.3.10'].map(ip => ({ ip, networkId: 'one' })),
  });
  assert.equal(rows.length, 2);
});
