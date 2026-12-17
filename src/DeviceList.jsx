import React from 'react';

export default function DeviceList({ rows, overview, ping = {}, vm = {}, sort, icon, add, copy, copied }) {
  const scan = overview.scannedAt && new Date(overview.scannedAt).toLocaleString();
  return (
    <section aria-label="All devices" className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="flex flex-wrap gap-x-5 gap-y-1 px-4 py-3 text-xs text-slate-500 bg-slate-50">
        {overview.loading ? 'Loading discovery data…' : overview.error ? (
          <span role="alert">Discovery unavailable. Showing inventory only.</span>
        ) : <>
          <span>{scan ? 'Last ARP scan · ' + scan : 'No ARP scan available'}</span>
          <span>{overview.leaseError ? 'DHCP leases unavailable' : overview.enabled ? 'Pi-hole DHCP' : 'Pi-hole DHCP off'}</span>
          {overview.warning && <span className="text-amber-700">{overview.warning}</span>}
        </>}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 px-4 py-3 font-medium text-xs text-slate-500">
        {['ip', 'assetName'].map(field => <button key={field} onClick={() => sort(field)} className="flex items-center gap-2">
          {field === 'ip' ? 'IP address' : 'Device'} {icon(field)}
        </button>)}
        <span className="hidden md:block">Source</span>
      </div>
      {rows.map(row => (
        <div key={row.ip} className="grid grid-cols-2 md:grid-cols-4 items-center gap-3 px-4 py-3 border-t border-slate-100 text-sm">
          <button onClick={() => copy(row.ip)} title="Copy IP" className="text-left font-mono text-slate-700">
            {copied === row.ip ? 'Copied' : row.ip}
          </button>
          <div className="min-w-0 break-words">
            <div className="font-medium text-slate-800">{row.assetName || row.hostname || row.vendor || 'Unnamed device'}</div>
            {row.hostname && <button className="text-xs text-slate-500 break-all" title="Copy hostname" onClick={() => copy(row.hostname)}>
              {copied === row.hostname ? 'Copied' : row.hostname}
            </button>}
            <div className="text-xs text-slate-500 break-all">{row.mac}</div>
            <div className="text-xs text-slate-500">
              {row.maintenance ? 'Maintenance' : ping[row.ip] === 'down' ? 'Ping unreachable' :
                ping[row.ip] === 'up' ? 'Responding' : 'Reachability unknown'}
              {vm[row.ip]?.status && ' · VM ' + vm[row.ip].status}
            </div>
          </div>
          <div className="flex flex-wrap gap-1">
            {row.sources.map(source => <span key={source} className="text-xs text-slate-600 bg-slate-100 rounded px-2 py-1">{source}</span>)}
            {row.macConflict && <span className="text-xs text-amber-700">MAC mismatch
              {row.observations.map(o=><span className="block" key={o.source+o.mac}>{o.source} {o.mac}</span>)}
            </span>}
          </div>
          {!row.managed && <button className="justify-self-end rounded-lg px-3 py-2 text-xs font-medium text-white bg-teal-700" onClick={() => add(row)}>Add to inventory</button>}
        </div>
      ))}
    </section>
  );
}
