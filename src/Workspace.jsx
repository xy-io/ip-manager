import {guardDraft} from './shared/navigation';
import React, { useEffect, useState } from 'react';
import { ArrowLeft, ChevronRight, Moon, Sun, Search } from 'lucide-react';
import { APP_VERSION } from './shared/common';
import './modals/monitoring.css';
import './workspace.css';

export function BrandIcon({ size = 32 }) {
  return <img src="/favicon.svg" width={size} height={size} alt="" style={{ flexShrink: 0 }} />;
}
export function confirmLeave(dirty) {
  return !dirty || window.confirm('Discard your unsaved changes?');
}
export function useDraftWarning(dirty) {
  useEffect(() => {
    if (!dirty) return;
    function warn(e) {
      e.preventDefault();
      e.returnValue = '';
    }
    const unregister = guardDraft(warn);
    window.addEventListener('beforeunload', warn);
    return () => { unregister(); window.removeEventListener('beforeunload', warn); };
  }, [dirty]);
}

export default function Workspace({
  title,
  sections,
  active,
  select,
  onClose,
  dark,
  toggle,
  searchable = false,
  tools,
  children,
  closeLabel = 'Close',
  menuLabel = 'Screen',
  backLabel,
}) {
  const [query, setQuery] = useState('');
  const current = sections.find((item) => item.id === active);
  const matches = sections.filter((item) =>
    (item.label + ' ' + (item.keywords || '')).toLowerCase().includes(query.trim().toLowerCase()),
  );
  function navigate(item) {
    if (item.id === active) return;
    if (select(item.id) !== false) setQuery('');
  }
  return (
    <div className="shell">
      <aside className="rail">
        <div className="brand">
          <BrandIcon />
          IP Address Manager
        </div>
        {searchable && (
          <label className="workspace-search fl">
            <Search size={16} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find a setting"
              aria-label="Find a setting"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && matches.length) navigate(matches[0]);
              }}
            />
          </label>
        )}
        <nav aria-label={title}>
          {matches.map(({ id, label, group, icon: Icon, badge }, i) => (
            <React.Fragment key={id}>
              {group !== matches[i - 1]?.group && <div className="kicker">{group}</div>}
              <button
                type="button"
                className={'navitem ' + (active === id ? 'active' : '')}
                aria-current={active === id ? 'page' : undefined}
                onClick={() => navigate(matches[i])}
              >
                <Icon size={17} />
                {label}
                {badge && <span className="update-dot" title="Update available" />}
              </button>
            </React.Fragment>
          ))}
          {!matches.length && (
            <p className="mut mt" role="status">
              No matching settings
            </p>
          )}
        </nav>
        <div className="railfoot">
          <div className="mut">{APP_VERSION}</div>
        </div>
      </aside>
      <main style={{ minWidth: 0 }}>
        <header className="topbar">
          <div className="crumb">
            {backLabel?.replace(/^Back to /,'') || title}
            <ChevronRight size={14} />
            <b>{current?.label}</b>
          </div>
          <select
            className="mobilemenu input"
            aria-label={menuLabel}
            value={active}
            onChange={(e) => navigate(sections[e.target.selectedIndex])}
          >
            {sections.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          <div className="fl">
            {tools}
            <button aria-label="Switch theme" onClick={toggle}>
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button type="button" className="nx" aria-label={backLabel||closeLabel} onClick={onClose}>
              <ArrowLeft size={15} />
              {backLabel || 'Dashboard'}
            </button>
          </div>
        </header>
        <div className="frame">{children}</div>
      </main>
    </div>
  );
}
