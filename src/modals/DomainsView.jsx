import React, { useState, useEffect } from 'react';
import {
  Globe,
  Cloud,
  Plus,
  Settings2,
  RotateCw,
  Search,
  Clock,
  ShieldCheck,
  ChevronRight,
  X,
  Trash2,
  Lock,
  CalendarDays,
  ArrowLeft,
  Download,
} from 'lucide-react';
import { useModalA11y } from '../shared/common';

const endpoint = '/api/registrar/cloudflare';
async function request(url, method = 'GET', data) {
  const response = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Request failed');
  return result;
}
function Provider({ cloud }) {
  return (
    <span className={'provider ' + (cloud ? 'orange' : 'blue')}>
      {cloud ? <Cloud fill="currentColor" /> : <Globe />}
      {cloud ? 'Cloudflare' : 'Manual · RDAP'}
    </span>
  );
}
function date(value) {
  return new Date(value).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
function when(value) {
  return value
    ? new Date(value).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })
    : 'Never';
}
function days(row) {
  return row.expiry ? Math.ceil((Date.parse(row.expiry) - Date.now()) / 86400000) : null;
}
const groups = [
  ['All domains', () => true],
  ['Within 30 days', (d) => d !== null && d <= 30],
  ['31–60 days', (d) => d > 30 && d <= 60],
  ['Over 60 days', (d) => d > 60],
];

export default function DomainsView({ onClose, initialSettings = false }) {
  const [settings, page] = useState(initialSettings),
    [rows, update] = useState([]),
    [cfg, setCfg] = useState({}),
    [q, search] = useState(''),
    [status, filter] = useState(0),
    [src, source] = useState('All sources');
  const [dialog, show] = useState(null),
    [checked, pick] = useState([]),
    [error, warn] = useState(''),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true);
  const close = React.useCallback(() => {
    show(null);
    warn('');
  }, []);
  const ref = useModalA11y(dialog ? close : onClose);
  const { connected: online, pending = [], daily: sync, auto } = cfg;
  const reset = () => {
    search('');
    filter(0);
    source('All sources');
  };
  const generation = React.useRef(0);
  async function load() {
    const current = ++generation.current;
    const [a, b] = await Promise.allSettled([request('/api/domains'), request(endpoint)]);
    if (current !== generation.current) return;
    if (a.status === 'fulfilled') update(a.value.data);
    if (b.status === 'fulfilled') setCfg(b.value);
    setLoading(false);
    if (a.status === 'rejected') warn('Unable to load tracked domains.');
    else if (b.status === 'rejected')
      warn('Registrar settings unavailable. Manual tracking is still available.');
  }
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    if (busy || dialog || !(cfg.enriching || cfg.syncing)) return;
    const timer = setTimeout(load, 3000);
    return () => clearTimeout(timer);
  }, [cfg, busy, dialog]);
  async function run(task, after) {
    if (busy) return;
    generation.current++;
    setBusy(true);
    warn('');
    try {
      await task();
      close();
      await load();
      after?.();
    } catch (e) {
      warn(e.message);
    } finally {
      setBusy(false);
    }
  }
  const command = (action, fields = {}, after) =>
    run(() => request(endpoint, 'POST', { action, ...fields }), after);
  const savePrefs = (daily, auto) => command('preferences', { daily, auto });
  const review = () => {
    pick([]);
    show('review');
  };
  const shown = rows
    .filter(
      (r) =>
        groups[status][1](days(r)) &&
        (src === 'All sources' || (src === 'Cloudflare') === (r.source === 'cloudflare')) &&
        [r.domain, r.registrar].join(' ').toLowerCase().includes(q.toLowerCase()),
    )
    .sort((a, b) => (days(a) ?? Infinity) - (days(b) ?? Infinity));
  const notice = error && (
    <p role="alert" className="notice">
      {error}
    </p>
  );
  return (
    <div
      className="domain-app"
      ref={ref}
      role="dialog"
      aria-label="Domain Tracker"
      aria-modal="true"
      tabIndex={-1}
    >
      <div inert={dialog ? '' : undefined}>
        <main>
          <div className="heading">
            <div>
              <h1>{settings ? 'Registrar settings' : 'Domain Tracker'}</h1>
              <p>
                {settings
                  ? 'Connect an account to discover domains and monitor renewals.'
                  : 'Track registration expiry across manual entries and connected accounts.'}
              </p>
            </div>
            <div className="actions">
              {settings ? (
                <button onClick={() => page(false)}>
                  <ArrowLeft />
                  Domain Tracker
                </button>
              ) : (
                <>
                  <button onClick={() => page(true)}>
                    <Settings2 />
                    Registrar settings
                  </button>
                  <button className="primary" onClick={() => show('add')}>
                    <Plus />
                    Add domain
                  </button>
                </>
              )}
              <button aria-label="Close Domain Tracker" onClick={onClose}>
                <X />
              </button>
            </div>
          </div>
          {!dialog && notice}
          {cfg.error && <p className="notice">{cfg.error}</p>}
          {busy && !dialog && <p role="status">Updating…</p>}
          {loading ? (
            <p>Loading domains…</p>
          ) : !settings ? (
            <>
              <div className="bar">
                <div className="filters">
                  {groups.map(([label, match], i) => (
                    <button key={label} aria-pressed={i === status} onClick={() => filter(i)}>
                      {i > 0 && <i className={['', 'red', 'gold', 'green'][i]} />}
                      {label}
                      <b>{rows.filter((r) => match(days(r))).length}</b>
                    </button>
                  ))}
                </div>
                <div className="controls">
                  <label>
                    <Search />
                    <input
                      type="search"
                      value={q}
                      onChange={(e) => search(e.target.value)}
                      placeholder="Search domains"
                      aria-label="Search domains"
                    />
                  </label>
                  <select
                    aria-label="Domain source"
                    value={src}
                    onChange={(e) => source(e.target.value)}
                  >
                    {['All sources', 'Manual · RDAP', 'Cloudflare'].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="line summary">
                <span>
                  {shown.length} of {rows.length} domains · Earliest expiry first
                </span>
                <span>
                  <Clock />
                  Manual lookups every 24h
                </span>
              </div>
              <div className="grid">
                {shown.map((r) => {
                  const { domain, id } = r,
                    d = days(r),
                    isCF = r.source === 'cloudflare',
                    paused = isCF && !cfg.linked?.includes(id);
                  return (
                    <article
                      key={id}
                      className={d == null ? 'grey' : d <= 30 ? 'red' : d <= 60 ? 'gold' : 'green'}
                    >
                      <div className="line">
                        <Provider cloud={isCF} />
                        <span className="badge">
                          {d == null
                            ? 'Unknown'
                            : d < 0
                              ? 'Expired ' + -d + 'd ago'
                              : d === 0
                                ? 'Expires today'
                                : d + ' days left'}
                        </span>
                      </div>
                      <h2>{domain}</h2>
                      <div className="line meta">
                        <span>
                          <CalendarDays />
                          {d == null ? 'Expiry unavailable' : date(r.expiry)}
                        </span>
                        <span>
                          {isCF ? (
                            paused ? (
                              'Disconnected'
                            ) : r.autoRenew == null ? (
                              'Auto-renew unknown'
                            ) : (
                              'Auto-renew ' + (r.autoRenew ? 'on' : 'off')
                            )
                          ) : /^https?:\/\//i.test(r.registrarUrl || '') ? (
                            <a href={r.registrarUrl} target="_blank" rel="noopener noreferrer">
                              {r.registrar}
                            </a>
                          ) : (
                            r.registrar
                          )}
                        </span>
                      </div>
                      <div className="dns">
                        {r.nameservers?.length
                          ? r.nameservers.map((ns) => <div key={ns}>{ns}</div>)
                          : isCF && cfg.enriching && !paused
                            ? 'Checking nameservers…'
                            : 'Nameservers unavailable'}
                      </div>
                      <details>
                        <summary>Registration details</summary>
                        <div>Registered {r.registered ? date(r.registered) : 'date unknown'}</div>
                        {isCF && <div>Transfer lock {r.locked == null ? 'unknown' : r.locked ? 'on' : 'off'}</div>}
                        {Array.isArray(r.status) && r.status.length > 0 && <div>Status · {r.status.join(', ')}</div>}
                      </details>
                      {r.error && <p className="notice">{r.error}</p>}
                      <footer>
                        <span>Checked {when(r.lastChecked)}</span>
                        <button
                          title={isCF ? 'Refresh Cloudflare registrations' : 'Refresh RDAP'}
                          aria-label={'Refresh ' + domain}
                          disabled={busy || paused}
                          onClick={() =>
                            run(() =>
                              request('/api/domains/' + encodeURIComponent(id) + '/refresh', 'POST'),
                            )
                          }
                        >
                          <RotateCw />
                        </button>
                        <button aria-label={'Remove ' + domain} onClick={() => show(r)}>
                          <Trash2 />
                        </button>
                      </footer>
                    </article>
                  );
                })}
              </div>
              {!shown.length &&
                (rows.length ? (
                  <button onClick={reset}>No matches · Clear filters</button>
                ) : (
                  <p>Add a domain manually or connect Cloudflare Registrar to get started.</p>
                ))}
              <div className="tip">
                <Globe />
                Manual tracking works without a registrar account.
                {online && pending.length > 0 && (
                  <button disabled={busy || !!cfg.error} onClick={review}>
                    Review new Cloudflare domains ({pending.length}) <ChevronRight />
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="columns">
              <div className="stack">
                <section>
                  <div className="line">
                    <div className="brand">
                      <div className="logo">
                        <Cloud fill="currentColor" />
                      </div>
                      <div>
                        <h2>Cloudflare Registrar</h2>
                        <p>{online ? 'Account · •••• ' + cfg.suffix : 'Optional integration'}</p>
                      </div>
                    </div>
                    <span className={'badge ' + (online ? 'green' : 'grey')}>
                      {online ? 'Connected' : 'Disconnected'}
                    </span>
                  </div>
                  {online ? (
                    <>
                      <div className="metrics">
                        {[
                          ['Tracked', cfg.tracked],
                          ['New domains', pending.length],
                          ['Last sync', when(cfg.lastSync)],
                        ].map(([a, b]) => (
                          <div key={a}>
                            <small>{a}</small>
                            <strong>{b}</strong>
                          </div>
                        ))}
                      </div>
                      <div className="line">
                        <span className="green">
                          <ShieldCheck />
                          Read-only requests
                        </span>
                        <button disabled={busy} onClick={() => command('sync')}>
                          <RotateCw />
                          Sync now
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="space">
                        Existing records stay visible. Connect to discover registered domains or resume
                        updates.
                      </p>
                      <button className="primary" onClick={() => show('connect')}>
                        Connect Cloudflare
                      </button>
                    </>
                  )}
                </section>
                <section>
                  <h2>Sync preferences</h2>
                  {[
                    [
                      sync,
                      () => savePrefs(!sync, auto),
                      'Daily sync',
                      'Refresh linked domains every 24 hours.',
                    ],
                    [
                      auto,
                      () => savePrefs(sync, !auto),
                      'Import new domains automatically',
                      'When off, you review new domains before adding them.',
                    ],
                  ].map(([v, set, t, desc]) => (
                    <div key={t} className="line pref">
                      <div>
                        <strong>{t}</strong>
                        <p>{desc}</p>
                      </div>
                      <button
                        role="switch"
                        aria-label={t}
                        aria-checked={!!v}
                        disabled={!online || busy}
                        onClick={set}
                      >
                        <em />
                      </button>
                    </div>
                  ))}
                  {online && (
                    <button className="danger" disabled={busy} onClick={() => show('disconnect')}>
                      Disconnect Cloudflare
                    </button>
                  )}
                </section>
              </div>
              <div className="stack">
                <section className="manual">
                  <Provider cloud={false} />
                  <h2>Manual tracking</h2>
                  <p>
                    Manual domains are checked every 24 hours using public RDAP data. No account or API
                    token required.
                  </p>
                  <button onClick={() => show('add')}>
                    <Plus />
                    Add domain manually
                  </button>
                </section>
                {online && (
                  <section>
                    <div className="brand">
                      <Download />
                      <h2>Import review</h2>
                    </div>
                    <p className="space">
                      Existing manual entries stay manual. Matching domains are skipped to prevent
                      duplicates.
                    </p>
                    {!!cfg.skipped?.length && (
                      <details>
                        <summary>Already tracked ({cfg.skipped.length})</summary>
                        {cfg.skipped.map((d) => (
                          <p key={d}>{d}</p>
                        ))}
                      </details>
                    )}
                    <button
                      className="primary"
                      disabled={busy || !pending.length || !!cfg.error}
                      onClick={review}
                    >
                      {pending.length ? 'Review new domains (' + pending.length + ')' : 'No new domains'}
                      <ChevronRight />
                    </button>
                  </section>
                )}
                <section className="note">
                  <Lock />
                  Tokens are encrypted on the server. Disconnecting removes the stored credential and
                  keeps tracked domains.
                </section>
              </div>
            </div>
          )}
        </main>
      </div>
      {dialog && (
        <div className="shade">
          <section role="dialog" aria-label="Domain action">
            <button className="close" onClick={close} aria-label="Cancel">
              <X />
            </button>
            {dialog === 'add' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const domain = e.target.domain.value.trim();
                  run(
                    () => request('/api/domains', 'POST', { domain }),
                    () => {
                      reset();
                      page(false);
                    },
                  );
                }}
              >
                <Provider cloud={false} />
                <h2>Add domain manually</h2>
                <p>Enter a registered domain for daily RDAP checks.</p>
                <label>
                  <Globe />
                  <input autoFocus required name="domain" placeholder="example.org" />
                </label>
                <button disabled={busy} className="primary">
                  Add domain
                </button>
              </form>
            ) : dialog === 'review' ? (
              <>
                <Provider cloud />
                <h2>Review new domains</h2>
                <p>Select the registrations to track. Existing entries are left alone.</p>
                {pending.map((r) => (
                  <label className="choose" key={r}>
                    <input
                      type="checkbox"
                      checked={checked.includes(r)}
                      onChange={(e) =>
                        pick(e.target.checked ? [...checked, r] : checked.filter((x) => x !== r))
                      }
                    />
                    {r}
                  </label>
                ))}
                <button
                  className="primary"
                  disabled={busy || !checked.length}
                  onClick={() =>
                    command('import', { domains: checked }, () => {
                      reset();
                      page(false);
                    })
                  }
                >
                  Import selected ({checked.length})
                </button>
              </>
            ) : dialog === 'connect' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = new FormData(e.target);
                  command('connect', {
                    account: form.get('account').trim(),
                    token: form.get('token').trim(),
                  });
                }}
              >
                <Provider cloud />
                <h2>Connect Cloudflare</h2>
                <p>
                  Use a token with only Registrar Domains Read for this account. Only registrations are
                  listed. Manual entries stay on RDAP.
                </p>
                {!window.isSecureContext && (
                  <p className="notice">
                    This connection is not secure. Use HTTPS before sending a token.
                  </p>
                )}
                <label>
                  Account ID
                  <input
                    required
                    autoFocus
                    name="account"
                    pattern="[A-Fa-f0-9]{32}"
                    placeholder="32 characters"
                  />
                </label>
                <label>
                  API token
                  <input name="token" type="password" required autoComplete="off" />
                </label>
                <button className="primary" disabled={busy}>
                  Connect account
                </button>
              </form>
            ) : (
              <>
                <h2>
                  {dialog === 'disconnect' ? 'Disconnect Cloudflare?' : 'Remove ' + dialog.domain + '?'}
                </h2>
                <p className="space">
                  {dialog === 'disconnect'
                    ? 'Cloudflare updates pause. Manual RDAP checks continue and existing records stay visible.'
                    : 'This only removes the local record. Automatic import can add a linked domain again.'}
                </p>
                <button
                  className="danger"
                  disabled={busy}
                  onClick={() =>
                    dialog === 'disconnect'
                      ? command('disconnect')
                      : run(() => request('/api/domains/' + encodeURIComponent(dialog.id), 'DELETE'))
                  }
                >
                  Confirm
                </button>
              </>
            )}
            {busy && <p role="status">Updating…</p>}
            {notice}
          </section>
        </div>
      )}
    </div>
  );
}
