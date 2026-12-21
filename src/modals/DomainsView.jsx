import { rememberSection } from '../shared/navigation';
import Workspace, { useDraftWarning } from '../Workspace';
import React, { useState, useEffect } from 'react';
import {
  Globe,
  Server,
  Tag,
  KeyRound,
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

const registrars = {
  cloudflare: {
    name: 'Cloudflare',
    account: 'Account ID',
    secret: 'API token',
    guide: 'https://dash.cloudflare.com/profile/api-tokens',
    intro: 'Connect with a read-only token. Only domains registered through Cloudflare will appear.',
  },
  route53: {
    name: 'Route 53 Domains',
    account: 'Access key ID',
    secret: 'Secret access key',
    guide: 'https://console.aws.amazon.com/iam/',
    intro: 'List domains registered through Amazon Route 53. Hosted zones alone do not count.',
    steps: [
      'In AWS IAM, create a dedicated identity with only route53domains:ListDomains on resource *.',
      'Create an access key for that identity. Use its access key ID and secret below. Temporary session keys are unsupported.',
    ],
  },
  namecheap: {
    name: 'Namecheap',
    account: 'Username',
    secret: 'API key',
    guide: 'https://www.namecheap.com/support/api/intro/',
    intro: 'Requires Namecheap API access and an allowed public IPv4 address.',
    steps: [
      'Open Profile → Tools → Namecheap API Access. Check eligibility and enable production API access.',
      'Allow the public IPv4 address your server uses to reach the internet. Enter that same address below.',
      'This key may grant write access. IP Manager only requests your domain list. Use manual tracking if you prefer not to share a broad key.',
    ],
  },
  porkbun: {
    name: 'Porkbun',
    account: 'API key',
    secret: 'Secret API key',
    guide: 'https://porkbun.com/account/api',
    intro: 'Connect a key with read access to your Porkbun domain list.',
    steps: [
      'In Porkbun API settings, create a dedicated read-only key with access to the domains you want to track.',
      'Copy both keys below. No DNS or purchase permissions are needed.',
    ],
  },
};
const keys = Object.keys(registrars);
const endpoint = (key) => '/api/registrar/' + key;
const manual = 'Manual · Public lookup';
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
function BrandIcon({ name }) {
  if (name === registrars.route53.name) return <Server />;
  if (name === registrars.namecheap.name) return <Tag />;
  if (name === registrars.porkbun.name) return <KeyRound />;
  return <Cloud fill="currentColor" />;
}
function Provider({ cloud, name }) {
  return (
    <span className={'provider ' + (cloud ? 'orange' : 'blue')}>
      {cloud ? <BrandIcon name={name} /> : <Globe />}
      {cloud ? name : manual}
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

const Inline = ({ children }) => children;
export default function DomainsView({ readOnly=false,
  embedded = false,
  mark,
  backLabel,
  onClose,
  dark,
  toggle,
  initialSettings = false,
}) {
  const [settings, page] = useState(initialSettings),
    [rows, update] = useState([]),
    [accounts, setAccounts] = useState({}),
    [provider, selectProvider] = useState('cloudflare'),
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
  const Frame = embedded ? Inline : Workspace;
  React.useEffect(() => {
    mark?.(!!dialog);
    return () => mark?.(false);
  }, [dialog, mark]);
  useDraftWarning(!embedded && !!dialog);
  const ref = useModalA11y(dialog ? close : onClose, !embedded || !!dialog);
  const cfg = accounts[provider] || {};
  const info = registrars[provider];
  const active = Object.values(accounts).some((c) => c.syncing || c.enriching);
  const { connected: online, pending = [], matches = [], daily: sync, auto } = cfg;
  const reset = () => {
    search('');
    filter(0);
    source('All sources');
  };
  const generation = React.useRef(0);
  async function load() {
    const current = ++generation.current;
    const [a, ...states] = await Promise.allSettled([
      request('/api/domains'),
      ...keys.map((k) => readOnly?Promise.resolve({}):request(endpoint(k))),
    ]);
    if (current !== generation.current) return;
    if (a.status === 'fulfilled') update(a.value.data);
    setAccounts(Object.fromEntries(keys.map((k, i) => [k, states[i].value || { failed: true }])));
    setLoading(false);
    if (a.status === 'rejected') warn('Unable to load tracked domains.');
    else if (states.some((s) => s.status === 'rejected'))
      warn('Registrar settings unavailable. Manual tracking is still available.');
  }
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    if (busy || dialog || !active) return;
    const timer = setTimeout(load, 3000);
    return () => clearTimeout(timer);
  }, [accounts, busy, dialog, active]);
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
      await load();
      warn(e.message);
    } finally {
      setBusy(false);
    }
  }
  const command = (action, fields = {}, after) =>
    run(
      () =>
        request(endpoint(action === 'unlink' ? dialog.unlink.source : provider), 'POST', {
          action,
          ...fields,
        }),
      after,
    );
  const savePrefs = (daily, auto) => command('preferences', { daily, auto });
  const review = () => {
    pick([]);
    show('review');
  };
  const chooseMatches = (all) => {
    pick(all ? matches.map((m) => m.id) : []);
    show('chooseLinks');
  };
  const confirmLinks = () =>
    show({ link: matches.filter((m) => checked.includes(m.id)), lastSync: cfg.lastSync });
  const shown = rows
    .filter(
      (r) =>
        groups[status][1](days(r)) &&
        (src === 'All sources' || src === (registrars[r.source]?.name || manual)) &&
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
      className={embedded ? 'domains-page embedded-registrars' : 'monRoot monModal domains-page'}
      ref={ref}
      role={embedded ? 'region' : 'dialog'}
      aria-label={embedded ? 'Domain Registrars' : 'Domain Tracker'}
      aria-modal={embedded ? undefined : true}
      tabIndex={-1}
    >
      <div inert={dialog ? '' : undefined}>
        <Frame
          title="Domains"
          active={settings ? 'registrars' : 'tracker'}
          select={(id) => {
            if (busy) return false;
            rememberSection(id);
            page(id === 'registrars');
            ref.current?.scrollTo(0, 0);
          }}
          backLabel={backLabel || (settings ? 'Back to Domain Tracker' : undefined)}
          onClose={
            settings && !backLabel
              ? () => {
                  rememberSection('tracker');
                  page(false);
                }
              : onClose
          }
          closeLabel={backLabel || (settings ? 'Back to Domain Tracker' : 'Close Domain Tracker')}
          dark={dark}
          toggle={toggle}
          sections={[
            { id: 'tracker', label: 'Domain Tracker', group: 'Domains', icon: Globe },
            ...(readOnly?[]:[{ id: 'registrars', label: 'Registrar settings', group: 'Domains', icon: Settings2 }]),
          ]}
        >
          <div className="domain-app">
            <div className="heading">
              <div>
                <h1>{embedded ? 'Domain Registrars' : settings ? 'Registrar settings' : 'Domain Tracker'}</h1>
                <p>
                  {settings
                    ? 'Connect an account to discover domains and monitor renewals.'
                    : 'Track registration expiry across manual entries and connected accounts.'}
                </p>
              </div>
              <div className="actions">
                {!readOnly && !settings && (
                  <button className="primary" onClick={() => show('add')}>
                    <Plus />
                    Add domain
                  </button>
                )}
              </div>
            </div>
            {!dialog && notice}
            {settings && (
              <nav className="registrars" aria-label="Registrar accounts">
                {keys.map((k) => (
                  <button
                    key={k}
                    disabled={busy}
                    aria-pressed={provider === k}
                    onClick={() => {
                      selectProvider(k);
                      warn('');
                    }}
                  >
                    {registrars[k].name}
                    {accounts[k]?.connected && <span aria-label="connected"> • {accounts[k].tracked}</span>}
                  </button>
                ))}
              </nav>
            )}
            {keys
              .filter((k) => accounts[k]?.error && (!settings || provider === k))
              .map((k) => (
                <p className="notice" key={k}>
                  {registrars[k].name} · {accounts[k].error}
                </p>
              ))}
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
                    <select aria-label="Domain source" value={src} onChange={(e) => source(e.target.value)}>
                      {['All sources', manual, ...keys.map((k) => registrars[k].name)].map((x) => (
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
                    Manual entries checked daily
                  </span>
                </div>
                <div className="grid">
                  {shown.map((r) => {
                    const { domain, id } = r,
                      d = days(r),
                      connectedSource = registrars[r.source]?.name,
                      paused = connectedSource && !accounts[r.source]?.linked?.includes(id);
                    return (
                      <article
                        key={id}
                        className={d == null ? 'grey' : d <= 30 ? 'red' : d <= 60 ? 'gold' : 'green'}
                      >
                        <div className="line">
                          <Provider cloud={connectedSource} name={connectedSource} />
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
                            {connectedSource ? (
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
                            : connectedSource && accounts[r.source]?.enriching && !paused
                              ? 'Checking nameservers…'
                              : 'Nameservers unavailable'}
                        </div>
                        <details>
                          <summary>Registration details</summary>
                          <div>Registered {r.registered ? date(r.registered) : 'date unknown'}</div>
                          {connectedSource && (
                            <div>Transfer lock {r.locked == null ? 'unknown' : r.locked ? 'on' : 'off'}</div>
                          )}
                          {Array.isArray(r.status) && r.status.length > 0 && (
                            <div>Status · {r.status.join(', ')}</div>
                          )}
                          {!readOnly && connectedSource && (
                            <button disabled={busy} onClick={() => show({ unlink: r })}>
                              Unlink from {connectedSource}
                            </button>
                          )}
                        </details>
                        {r.error && (
                          <p className="notice">{r.error.replace(/RDAP/g, 'public registry lookup')}</p>
                        )}
                        <footer hidden={readOnly} style={readOnly?{display:"none"}:{}}>
                          <span>Checked {when(r.lastChecked)}</span>
                          <button
                            title={
                              connectedSource
                                ? 'Refresh ' + connectedSource + ' registrations'
                                : 'Refresh public registration details'
                            }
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
                    <p>Add a domain manually or connect a registrar to get started.</p>
                  ))}
                <div className="tip">
                  <Globe />
                  Manual tracking works without a registrar account.
                  {keys
                    .filter((k) => accounts[k]?.pending?.length)
                    .map((k) => (
                      <button
                        key={k}
                        disabled={busy || !!accounts[k].error}
                        onClick={() => {
                          selectProvider(k);
                          review();
                        }}
                      >
                        Review new {registrars[k].name} domains ({accounts[k].pending.length}){' '}
                        <ChevronRight />
                      </button>
                    ))}
                </div>
              </>
            ) : (
              <div className="columns">
                <div className="stack">
                  <section>
                    <div className="line">
                      <div className="brand">
                        <div className="logo">
                          <BrandIcon name={info.name} />
                        </div>
                        <div>
                          <h2>
                            {info.name}
                            {provider === 'cloudflare' ? ' Registrar' : ''}
                          </h2>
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
                            ['Discovered', cfg.discovered],
                            ['Linked', cfg.tracked],
                            ['Manual matches', matches.length],
                            ['New domains', pending.length],
                          ].map(([a, b]) => (
                            <div key={a}>
                              <small>{a}</small>
                              <strong>{b}</strong>
                            </div>
                          ))}
                        </div>
                        <p className="space">Last successful sync · {when(cfg.lastSync)}</p>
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
                          {info.intro} Manual entries keep using public lookups unless you link them.
                        </p>
                        <button className="primary" onClick={() => show('connect')}>
                          Connect {info.name}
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
                        Disconnect {info.name}
                      </button>
                    )}
                  </section>
                </div>
                <div className="stack">
                  <section className="manual">
                    <Provider cloud={false} />
                    <h2>Manual tracking</h2>
                    <p>
                      We check the public domain registry every 24 hours for expiry dates and nameservers. No
                      account or API token is needed.
                    </p>
                    <details>
                      <summary>How do public lookups work?</summary>
                      <p>
                        IP Manager asks the registry for your domain’s public details using the Registration
                        Data Access Protocol (RDAP). Some registries omit dates or nameservers. You can still
                        track the domain without connecting a registrar.
                      </p>
                    </details>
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
                        Automatic import only adds new domains. Matching entries stay manual until you confirm
                        a link.
                      </p>
                      {matches.length > 0 && (
                        <div className="link-options">
                          <button disabled={busy || !!cfg.error} onClick={() => chooseMatches(false)}>
                            Choose matches ({matches.length})
                          </button>
                          <button disabled={busy || !!cfg.error} onClick={() => chooseMatches(true)}>
                            Link all ({matches.length})
                          </button>
                        </div>
                      )}
                      {cfg.skipped?.length > matches.length && (
                        <p className="space">
                          Other matches belong to another account or have duplicate records. These are
                          skipped.
                        </p>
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
                    Credentials are encrypted on the server. Disconnecting removes the stored credential and
                    keeps tracked domains.
                  </section>
                </div>
              </div>
            )}
          </div>
        </Frame>
      </div>
      {dialog && (
        <div className="domain-app">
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
                        rememberSection('tracker');
                        page(false);
                      },
                    );
                  }}
                >
                  <Provider cloud={false} />
                  <h2>Add domain manually</h2>
                  <p>Enter a registered domain. We’ll check its public registration details daily.</p>
                  <label>
                    <Globe />
                    <input autoFocus required name="domain" placeholder="example.org" />
                  </label>
                  <button disabled={busy} className="primary">
                    Add domain
                  </button>
                </form>
              ) : dialog === 'chooseLinks' ? (
                <>
                  <h2>Link existing domains</h2>
                  <p>
                    Choose the records to refresh through {info.name}. Leave others unchecked to keep manual
                    tracking.
                  </p>
                  {matches.map((m) => (
                    <label className="choose" key={m.id}>
                      <input
                        type="checkbox"
                        checked={checked.includes(m.id)}
                        onChange={(e) =>
                          pick(e.target.checked ? [...checked, m.id] : checked.filter((id) => id !== m.id))
                        }
                      />
                      {m.domain}
                    </label>
                  ))}
                  <button className="primary" disabled={busy || !checked.length} onClick={confirmLinks}>
                    Review links ({checked.length})
                  </button>
                </>
              ) : Array.isArray(dialog.link) ? (
                <>
                  <h2>Link to {info.name}?</h2>
                  <p className="space">
                    {info.name} will supply registration details for these records. Their IDs stay the same.
                    You can unlink them under Registration details.
                  </p>
                  {dialog.link.map((m) => (
                    <p key={m.id}>{m.domain}</p>
                  ))}
                  <div className="link-options">
                    <button disabled={busy} onClick={close}>
                      Keep manual
                    </button>
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() =>
                        command('link', {
                          ids: dialog.link.map((m) => m.id),
                          lastSync: dialog.lastSync,
                          confirm: true,
                        })
                      }
                    >
                      Confirm links ({dialog.link.length})
                    </button>
                  </div>
                </>
              ) : dialog.unlink ? (
                <>
                  <h2>Return to manual tracking?</h2>
                  <p className="space">
                    {dialog.unlink.domain} will use public registry lookups again. The record stays in place.
                    Registrar renewal and transfer lock fields will be removed. Automatic import won’t relink
                    it.
                  </p>
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() =>
                      command('unlink', {
                        id: dialog.unlink.id,
                        accountRef: dialog.unlink.accountRef,
                        confirm: true,
                      })
                    }
                  >
                    Confirm unlink
                  </button>
                </>
              ) : dialog === 'review' ? (
                <>
                  <Provider cloud name={info.name} />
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
                        rememberSection('tracker');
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
                      ip: form.get('ip')?.trim(),
                    });
                  }}
                >
                  <Provider cloud name={info.name} />
                  <h2>Connect {info.name}</h2>
                  {info.steps ? (
                    <>
                      <p>
                        <a href={info.guide} target="_blank" rel="noopener noreferrer">
                          Open {info.name} settings or guide ↗
                        </a>
                      </p>
                      <ol className="setup">
                        {info.steps.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ol>
                    </>
                  ) : (
                    <ol className="setup">
                      <li>
                        In the{' '}
                        <a href="https://dash.cloudflare.com/" target="_blank" rel="noopener noreferrer">
                          Cloudflare dashboard
                        </a>
                        , choose your account. Press ⌘/Ctrl + K and search for{' '}
                        <strong>Copy account ID</strong>.
                      </li>
                      <li>
                        Open{' '}
                        <a
                          href="https://dash.cloudflare.com/profile/api-tokens"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          API Tokens
                        </a>
                        , choose <strong>Create Token</strong> and start from scratch.
                      </li>
                      <li>
                        Choose <strong>Account → Registrar Domains → Read</strong>. Select only this account,
                        create the token and paste it below. No DNS or write access is needed.
                      </li>
                    </ol>
                  )}
                  <p>Review matches before linking. New domains require approval by default.</p>
                  {!window.isSecureContext && (
                    <p className="notice">
                      This connection is not secure. Use HTTPS before sending credentials.
                    </p>
                  )}
                  <label>
                    {info.account}
                    <input
                      required
                      autoFocus
                      name="account"
                      autoComplete="off"
                      type={provider === 'porkbun' ? 'password' : 'text'}
                      pattern={provider === 'cloudflare' ? '[A-Fa-f0-9]{32}' : undefined}
                      placeholder={provider === 'cloudflare' ? '32 characters' : undefined}
                    />
                  </label>
                  <label>
                    {info.secret}
                    <input name="token" type="password" required autoComplete="off" />
                  </label>
                  {provider === 'namecheap' && (
                    <label>
                      Allowed public IPv4
                      <input name="ip" required placeholder="203.0.113.10" />
                    </label>
                  )}
                  <button className="primary" disabled={busy || !window.isSecureContext}>
                    Connect account
                  </button>
                </form>
              ) : (
                <>
                  <h2>
                    {dialog === 'disconnect'
                      ? 'Disconnect ' + info.name + '?'
                      : 'Remove ' + dialog.domain + '?'}
                  </h2>
                  <p className="space">
                    {dialog === 'disconnect'
                      ? info.name +
                        ' updates pause. Public lookups for manual entries continue and existing records stay visible.'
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
        </div>
      )}
    </div>
  );
}
