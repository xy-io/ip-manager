// Inventory is authoritative. Observations can add context but never replace a managed name.
export function deviceRows(entries, network, overview, now = Date.now()) {
  const rows = new Map();
  for (const entry of entries) {
    if (entry.assetName === 'Free' || entry.assetName === 'Reserved') continue;
    rows.set(entry.ip, { ...entry, managed: true, sources: ['Inventory'] });
  }
  function observe(device, source) {
    const { ip, mac, hostname } = device;
    if (!ip?.startsWith(network.subnet + '.') || ip.split('.').length !== 4) return;
    if (ip.split('.').some(part => !/^\d{1,3}$/.test(part) || Number(part) > 255)) return;
    const row = rows.get(ip) || { ip, sources: [], managed: false };
    const key = value => value.toLowerCase().replace(/[:-]/g, '');
    row.observations ||= row.mac ? [{source:'Inventory', mac:row.mac}] : [];
    if (mac) {
      if (row.mac && key(mac) !== key(row.mac)) row.macConflict = true;
      if (!row.observations.some(o => o.source === source && key(o.mac) === key(mac))) {
        row.observations.push({ source, mac });
      }
    }
    if (device.inStaticRange) row.inStaticRange = true;
    row.mac ||= mac;
    row.hostname ||= hostname;
    row.vendor ||= device.vendor;
    if (!row.sources.includes(source)) row.sources.push(source);
    rows.set(ip, row);
  }
  for (const lease of overview.leases || []) {
    if (lease.expires > 0 && lease.expires * 1000 <= now) continue;
    observe(lease, 'DHCP');
  }
  for (const device of overview.arp || []) {
    if (device.networkId === network.id) observe(device, 'ARP');
  }
  return Array.from(rows.values());
}
