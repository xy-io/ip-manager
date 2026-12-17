import React, { useState } from 'react';
import { Star, Clock, AlertCircle, SlidersHorizontal } from 'lucide-react';

export default function DashboardTools({ issues, inspect, recent, toggleRecent, entries, pins,
  savePins, views, saveViews, current, apply, theme, setTheme, source, setSource, allDevices }) {
  const [panel, setPanel] = useState('');
  const [name, setName] = useState('');
  const [find, setFind] = useState('');
  function toggle(id) { setPanel(panel === id ? '' : id); }
  const tab = (id, Icon, label) => <button type="button" aria-expanded={panel === id}
    onClick={() => toggle(id)}><Icon size={14}/>{label}</button>;
  return <div className="dashboard-tools">
    <div className="flex flex-wrap items-center gap-2">
      {issues.length > 0 && tab('issues', AlertCircle, 'Needs attention · ' + issues.length)}
      <button aria-pressed={recent} onClick={toggleRecent}><Clock size={14}/>Changed in 24h</button>
      {tab('pins', Star, 'Favourites' + (pins.length ? ' · ' + pins.length : ''))}
      {tab('views', SlidersHorizontal, 'Saved views')}
      {allDevices && <select aria-label="Observation source" value={source} onChange={e=>setSource(e.target.value)}>
        <option value="">All sources</option>
        {['Inventory','ARP','DHCP'].map(s=><option key={s}>{s}</option>)}
      </select>}
      <select className="sm:ml-auto" aria-label="Appearance" value={theme} onChange={e=>setTheme(e.target.value)}>
        <option value="system">Follow system</option><option value="light">Light</option><option value="dark">Dark</option>
      </select>
    </div>
    {panel === 'issues' && issues.length > 0 && <div className="dash-panel">
      {issues.map(({row,reasons})=><button key={row.ip} onClick={()=>{inspect(row);setPanel('')}}>
        <b>{row.ip} {row.assetName || row.hostname}</b> {reasons.join(' · ')}
      </button>)}
    </div>}
    {panel === 'pins' && <div className="dash-panel">
      <input type="search" aria-label="Find a favourite" placeholder="Find a managed address to pin…" value={find} onChange={e=>setFind(e.target.value)}/>
      {entries.filter(row=>(row.ip+' '+row.assetName).toLowerCase().includes(find.toLowerCase())).map(row=>
        <button key={row.ip} aria-pressed={pins.includes(row.ip)}
          onClick={()=>savePins(pins.includes(row.ip) ? pins.filter(ip=>ip!==row.ip) : [...pins,row.ip])}>
          <Star size={14} fill={pins.includes(row.ip)?'currentColor':'none'}/>{row.ip} {row.assetName}
        </button>)}
    </div>}
    {panel === 'views' && <div className="dash-panel">
      <form className="flex flex-wrap gap-2" onSubmit={e=>{
        e.preventDefault();
        if (!name.trim()) return;
        saveViews([...views.filter(v=>v.name!==name.trim()),{name:name.trim(),...current}]);setName('');
      }}>
        <input placeholder="Name this view" aria-label="View name" maxLength={50} value={name} onChange={e=>setName(e.target.value)}/>
        <button disabled={!name.trim()}>{views.some(v=>v.name===name.trim())?'Update view':'Save current view'}</button>
      </form>
      {views.map(v=><div className="flex gap-2" key={v.name}>
        <button onClick={()=>{apply(v);setPanel('')}}>{v.name}</button>
        <button aria-label={'Remove '+v.name} onClick={()=>saveViews(views.filter(x=>x!==v))}>Remove</button>
      </div>)}
    </div>}
  </div>;
}
