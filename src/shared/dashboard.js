export function recentlyChanged(row, now) {
  const age = now - Date.parse(row.lastModified || row.updatedAt);
  return age >= 0 && age < 86400000;
}

export function attentionFor(rows, ping, vm, stale, now) {
  return rows.flatMap(row => {
    const reasons = [];
    if (row.macConflict) reasons.push('Possible IP conflict · ' +
      row.observations.map(o => o.source + ' ' + o.mac).join(' / ') + (stale ? ' (check scan age)' : ''));
    if (!row.managed) {
      if (!stale && row.inStaticRange) reasons.push('Unmanaged device in static range');
    } else if (row.maintenance) {
      const remaining = Date.parse(row.maintenanceUntil) - now;
      if (remaining > 0 && remaining <= 3600000) reasons.push('Maintenance ends in ' + Math.ceil(remaining / 60000) + ' min');
    } else {
      const state = vm[row.ip]?.status;
      if (ping[row.ip] === 'down') reasons.push(state === 'running' ? 'VM running · ping unreachable' : 'Ping unreachable');
      if (state === 'stopped' && ping[row.ip] === 'up') reasons.push('VM stopped · IP responding');
    }
    return reasons.length ? [{ row, reasons }] : [];
  });
}

export function scanLabel(scan) {
  if (scan.error) return 'Discovery unavailable';
  if (scan.loading) return 'Checking discovery…';
  const time = date => new Date(date).toLocaleString(undefined, {dateStyle:'short', timeStyle:'short'});
  const last = scan.scannedAt ? 'Last scan ' + time(scan.scannedAt) : 'No completed scan';
  const status = scan.running ? 'Scanning' : scan.failed ? 'Scan failed' :
    scan.scannedAt && !scan.arp?.length ? 'No ARP results' : '';
  return [last, status, scan.stale && 'Stale results',
    scan.nextScanAt ? 'Next ' + time(scan.nextScanAt) : 'Schedule off'].filter(Boolean).join(' · ');
}
