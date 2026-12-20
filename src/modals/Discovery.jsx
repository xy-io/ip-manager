import React, { useEffect, useState, useRef } from 'react';
import {
  Activity,
  Bell,
  CheckCircle2,
  ChevronRight,
  Clock,
  GitFork,
  Globe,
  History,
  Monitor,
  Radio,
  ScanLine,
  Server,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Smartphone,
  Wifi,
} from 'lucide-react';
import Workspace, { useDraftWarning } from '../Workspace';
import { rememberSection } from '../shared/navigation';
import { useModalA11y } from '../shared/common';
import { scanLabel } from '../shared/dashboard';
import './discovery.css';
const sections = [
  ['overview', 'Discovery', Radio, 'Inventory'],
  ['review', 'Device trust', ShieldCheck, 'Inventory'],
  ['history', 'Scan history', History, 'Inventory'],
  ['dependencies', 'Dependencies', GitFork, 'Monitoring'],
  ['alerts', 'Notifications', Bell, 'Monitoring'],
  ['presence', 'Discovery & Presence', ScanLine, 'Settings'],
  ['watch', 'Network Watch', Wifi, 'Settings'],
  ['registrar', 'Domain Registrars', Globe, 'Settings'],
  ['settings', 'Settings', Settings, 'Settings'],
].map(([id, label, icon, group]) => ({ id, label, icon, group }));
const options = ['Known', 'Unrecognised', 'Suspicious', 'Trusted', 'Ignored'];
const color = (s) =>
  ({ Trusted: 'good', Unrecognised: 'warn', Suspicious: 'bad', Known: '', Ignored: '' })[s] || '';
const time = (t) => (t ? new Date(t).toLocaleString() : '—');
async function api(path, method = 'GET', body) {
  const response = await fetch('/api/' + path, {
    method,
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const x = await response.json();
  if (!response.ok) throw Error(x.message || x.error || 'Could not load discovery');
  return x;
}
function Line({ icon: Icon, title, detail, children, c = '' }) {
  return (
    <div className="discLine">
      {Icon && (
        <span className={'discIcon ' + c}>
          <Icon size={18} />
        </span>
      )}
      <div className="discText">
        <strong>{title}</strong>
        <p className="hint">{detail}</p>
      </div>
      {children}
    </div>
  );
}
function Panel({ title, children }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
function Switch({ label, value, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      aria-label={label}
      className="discToggle"
      onClick={() => onChange(!value)}
    >
      <i />
    </button>
  );
}
function Rules({ data, refresh, mark, report }) {
  const [draft, set] = useState(null),
    rules = draft?.rules || data.rules;
  useDraftWarning(!!draft);
  useEffect(() => {
    mark(!!draft);
    return () => mark(false);
  }, [draft, mark]);
  const fields = [
    [
      'baseline',
      'Quiet first scan',
      data.baselineAt
        ? 'Baseline recorded ' + time(data.baselineAt)
        : 'Learn existing devices before sending identity alerts.',
    ],
    [
      'excludePrivate',
      'Exclude private MACs',
      'Keep locally administered addresses visible without alerting.',
    ],
    ['newDevice', 'New devices', 'New unmanaged identities seen by Network Watch.'],
    ['changed', 'MAC address changes', 'Review an unexpected identity or duplicate reply.'],
    ['failed', 'Scan failures', 'Once per failure until a scan succeeds.'],
    ['expired', 'Guest period ends', 'Return temporary devices to review.'],
  ];
  return (
    <Panel title="Discovery event rules">
      <p className="hint">
        {data.ntfy
          ? 'Send via the saved ntfy destination. These rules are independent of service incident filters.'
          : 'Set up ntfy in Destinations before expecting alerts.'}
      </p>
      {!data.watch && (
        <p className="notice warn">Enable Network Watch to collect identities and send discovery alerts.</p>
      )}
      {fields.map(([k, l, h]) => (
        <Line key={k} title={l} detail={h}>
          <Switch
            label={l}
            value={rules[k]}
            onChange={(v) => set({ revision: draft?.revision ?? data.revision, rules: { ...rules, [k]: v } })}
          />
        </Line>
      ))}
      <div className="fl wrap mt">
        <button
          className="nx mainbtn"
          disabled={!draft}
          onClick={async () => {
            try {
              await api('discovery/rules', 'PUT', draft);
              set(null);
              report('Rules saved');
              refresh();
            } catch (e) {
              report(e.message);
            }
          }}
        >
          Save rules
        </button>
        <button
          className="nx"
          disabled={!draft}
          onClick={() => {
            set(null);
            refresh();
          }}
        >
          Discard
        </button>
      </div>
    </Panel>
  );
}
export function Diagnostics({ mark }) {
  const [data, set] = useState(),
    [message, report] = useState('');
  const refresh = () =>
    api('discovery/review')
      .then(set)
      .catch((e) => report(e.message));
  useEffect(() => {
    refresh();
  }, []);
  return (
    <div className="pile discovery">
      {message && (
        <div role="status" className="notice">
          {message}
        </div>
      )}
      {data?.rules && (
        <div className="split">
          <Rules {...{ data, refresh, mark, report }} />
          <div className="pile">
            <Panel title="Delivery diagnostics">
              {data.deliveries.length === 0 && (
                <p className="hint">No attempts since the upgrade. Send a test from Destinations.</p>
              )}
              {data.deliveries.slice(0, 1).map((x) => (
                <Line key={x.at} icon={Bell} title={x.kind + ' · ' + x.category} detail={time(x.at)}>
                  <span className={'chip ' + (x.ok ? 'good' : 'bad')}>{x.ok ? 'Accepted' : 'Failed'}</span>
                </Line>
              ))}
              <Line
                icon={Smartphone}
                title="Phone receipt unconfirmed"
                detail="Acceptance only confirms the provider received the message."
              />
              <details>
                <summary>Check your iPhone</summary>
                <p>
                  Check the server and topic in ntfy. Use a single reader login for this server with access to
                  each subscribed topic. Keep publisher tokens off the phone.
                </p>
                <p>
                  Open the topic. If messages appear only while the app is open, check notification
                  permissions, Focus and the server’s upstream push configuration.
                </p>
              </details>
            </Panel>
            <Panel title="Delivery history">
              <button className="tx" onClick={refresh}>
                Refresh
              </button>
              <div className="discList">
                {data.deliveries.map((x, i) => (
                  <Line key={i} title={x.kind + ' · ' + x.category} detail={time(x.at)}>
                    <span className={'chip ' + (x.ok ? 'good' : 'bad')}>{x.ok ? 'Accepted' : 'Failed'}</span>
                  </Line>
                ))}
              </div>
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
function Dependencies({ services, open }) {
  const [simulation, set] = useState(''),
    [group, setGroup] = useState(true);
  const byId = new Map(services.map((x) => [x.id, x]));
  function parents(x) {
    const a = [];
    while (x?.parentID && byId.has(x.parentID) && !a.includes(x.parentID)) {
      a.push(x.parentID);
      x = byId.get(x.parentID);
    }
    return a;
  }
  const list = services
    .map((x) => ({ ...x, parents: parents(x) }))
    .sort((a, b) =>
      [...a.parents]
        .reverse()
        .concat(a.id)
        .join('/')
        .localeCompare([...b.parents].reverse().concat(b.id).join('/')),
    );
  const affected = list.filter((x) => x.parents.includes(simulation) && x.enabled);
  return (
    <div className="split">
      <Panel title="Service map">
        {list.length === 0 && <p>No checks configured.</p>}
        {list.map((x) => {
          const simulated = simulation === x.id,
            child = affected.includes(x);
          return (
            <div key={x.id} style={{ marginLeft: Math.min(4, x.parents.length) * 14 }}>
              <Line
                icon={x.parentID ? ChevronRight : Server}
                title={x.name}
                detail={byId.get(x.parentID)?.name || 'Independent check'}
              >
                <span className={'chip ' + (simulated || child ? 'warn' : x.state === 'up' ? 'good' : '')}>
                  {simulated ? 'Simulated down' : child ? 'Affected' : x.state}
                </span>
              </Line>
            </div>
          );
        })}
      </Panel>
      <div className="pile">
        <Panel title="Preview an outage">
          <p className="hint">Simulation only. Live checks, dependencies and notifications stay unchanged.</p>
          <select
            className="input mt"
            aria-label="Simulate outage"
            value={simulation}
            onChange={(e) => set(e.target.value)}
          >
            <option value="">Select a service</option>
            {list
              .filter((x) => x.enabled)
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
          </select>
          <Line title="Group downstream alerts" detail="Compare potential alert counts.">
            <Switch label="Group downstream alerts" value={group} onChange={setGroup} />
          </Line>
          {simulation && (
            <div className="notice warn">
              {affected.length} dependent checks · {group ? 1 : 1 + affected.length} potential alerts{' '}
              <button className="tx" onClick={() => set('')}>
                End simulation
              </button>
            </div>
          )}
        </Panel>
        <Panel title="Live routing">
          <p className="hint">
            A failed parent pauses downstream alerts. Edit a service to assign its parent.
          </p>
          <button className="nx mt" onClick={() => open('monitoring', '3', true)}>
            Service editor →
          </button>
        </Panel>
      </div>
    </div>
  );
}
function Countdown({ scan, refresh }) {
  const [now, tick] = useState(Date.now);
  const due = Date.parse(scan.nextScanAt);
  useEffect(() => {
    if (!due) return;
    const timer = setInterval(() => tick(Date.now()), 1000);
    const update = setTimeout(refresh, Math.max(3000, due - Date.now() + 2000));
    return () => {
      clearInterval(timer);
      clearTimeout(update);
    };
  }, [scan.nextScanAt]);
  if (!due || scan.running) return scanLabel(scan);
  const seconds = Math.ceil((due - now) / 1000);
  return (
    <>
      {scanLabel(scan)} ·{' '}
      {seconds > 0 ? 'Next scan in ' + Math.floor(seconds / 60) + 'm ' + (seconds % 60) + 's' : 'Scan due'}
    </>
  );
}
function Setup({ data, nav, scanButton }) {
  return (
    <details className="panel guide" open={!data.baselineAt}>
      <summary>Discovery setup</summary>
      <Line
        title="1. Check Network Watch"
        detail={
          data.watch
            ? 'Network Watch is recording device identities.'
            : 'Enable Network Watch to record identities across scans.'
        }
      >
        <button className="nx" onClick={() => nav('watch')}>
          Network Watch
        </button>
      </Line>
      <Line
        title="2. Check alert preferences"
        detail={
          data.rules?.baseline
            ? 'The first scan records devices without sending new device alerts.'
            : 'Check your alert rules before scanning.'
        }
      >
        <button className="nx" onClick={() => nav('alerts')}>
          Notifications
        </button>
      </Line>
      <Line
        title="3. Record a baseline"
        detail={
          data.baselineAt
            ? 'Recorded ' + time(data.baselineAt)
            : 'Run a scan on your configured networks. The first non-empty scan with Network Watch on sets the baseline.'
        }
      >
        {scanButton}
      </Line>
      <Line
        title="4. Choose a schedule"
        detail={
          data.scan.nextScanAt
            ? 'Scheduled scans are on.'
            : 'Scheduled scans are off. You can continue scanning manually.'
        }
      >
        <button className="nx" onClick={() => nav('presence')}>
          Scan settings
        </button>
      </Line>
    </details>
  );
}

export default function Discovery({ initial, open, backLabel, onClose, dark, toggle }) {
  const [page, setPage] = useState(
      ['overview', 'review', 'history', 'dependencies'].includes(initial) ? initial : 'overview',
    ),
    [data, set] = useState(),
    [error, fail] = useState(''),
    [notice, tell] = useState(''),
    [filter, choose] = useState('Known'),
    [q, query] = useState(''),
    [selected, pick] = useState([]),
    [offset, skip] = useState(0),
    [detail, inspect] = useState(null),
    [hours, duration] = useState(24),
    [lens, setLens] = useState('All'),
    [busy, lock] = useState(false);
  const seq = useRef(0);
  const ref = useModalA11y(detail ? () => inspect(null) : onClose);
  async function refresh() {
    const n = ++seq.current;
    try {
      const [review, monitor, scan] = await Promise.all([
        api('discovery/review'),
        api('monitoring/snapshot'),
        api('watch/devices?overview=1'),
      ]);
      if (n === seq.current) {
        set({ ...review, monitor, scan });
        fail('');
      }
    } catch (e) {
      if (n === seq.current) fail(e.message);
    }
  }
  useEffect(() => {
    refresh();
    return () => {
      seq.current++;
    };
  }, []);
  useEffect(() => {
    if (!data?.scan.running) return;
    const t = setTimeout(refresh, 1800);
    return () => clearTimeout(t);
  }, [data]);
  const rows = data?.devices || [],
    counts = (s) => rows.filter((x) => x.status === s).length;
  function reset() {
    setLens('All');
    pick([]);
    skip(0);
    inspect(null);
    query('');
  }
  function nav(id) {
    if (id === 'alerts') return open('monitoring', '5', true);
    if (id === 'registrar') return open('settings', 'registrar', true);
    if (['presence', 'watch', 'settings'].includes(id))
      return open('settings', id === 'settings' ? 'network' : id, true);
    reset();
    tell('');
    setPage(id);
    rememberSection(id);
    ref.current?.scrollTo(0, 0);
  }
  function review(s) {
    choose(s);
    nav('review');
  }
  async function action(fn) {
    if (busy) return;
    lock(true);
    fail('');
    tell('');
    try {
      await fn();
      await refresh();
    } catch (e) {
      fail(e.message);
    } finally {
      lock(false);
    }
  }
  const stale = (x) => Date.parse(x.lastSeen) < Date.now() - 30 * 86400000;
  const macCount = new Map();
  for (const x of rows)
    for (const id of new Set([x.mac, x.observed])) if (id) macCount.set(id, (macCount.get(id) || 0) + 1);
  const suggested = (x) =>
    x.managed &&
    x.observed &&
    x.observed === x.mac &&
    !x.random &&
    !x.duplicate &&
    !stale(x) &&
    !data.scan.stale &&
    macCount.get(x.mac) === 1;
  const filtered = rows.filter(
      (x) =>
        x.status === filter &&
        (lens === 'All' ||
          (lens === 'Suggested' && suggested(x)) ||
          (lens === 'Private' && x.random) ||
          (lens === 'Stale' && stale(x))) &&
        [x.name, x.mac, x.observed, x.ip].join(' ').toLowerCase().includes(q.toLowerCase()),
    ),
    shown = filtered.slice(offset, offset + 10);
  function decide(status) {
    const items = detail ? [detail] : selected;
    if (
      !items.length ||
      !window.confirm(
        (status === 'Guest' ? 'Mark guest for ' + hours + ' hours' : status) +
          ' · ' +
          items.map((x) => x.name).join(', ') +
          '? This only changes review status. Network access stays unchanged.',
      )
    )
      return;
    action(async () => {
      await api('discovery/review', 'POST', {
        items: items.map(({ id, token }) => ({ id, token })),
        status,
        hours,
      });
      reset();
      tell('Updated ' + items.length + ' device(s)');
    });
  }
  const buttons = (
    <div className="fl wrap">
      <select
        aria-label="Guest duration"
        className="input"
        style={{ width: 'auto' }}
        value={hours}
        onChange={(e) => duration(+e.target.value)}
      >
        {[4, 24, 168].map((t) => (
          <option key={t} value={t}>
            {t === 168 ? '7 days' : t + ' hours'}
          </option>
        ))}
      </select>
      {['Guest', 'Ignored', 'Reset', 'Trusted'].map((s, i) => (
        <button
          key={s}
          disabled={busy || (!detail && !selected.length) || (detail?.duplicate && s === 'Trusted')}
          className={'nx ' + (i === 3 ? 'mainbtn' : '')}
          onClick={() => decide(s)}
        >
          {['Guest', 'Ignore', 'Reset', 'Trust'][i]}
        </button>
      ))}
    </div>
  );
  const scanButton = (
    <button
      className="nx mainbtn"
      disabled={busy || data?.scan.running}
      onClick={() =>
        action(async () => {
          const result = await api('arp-presence/scan', 'POST', {});
          tell(result.message);
        })
      }
    >
      <ScanLine size={16} />
      {data?.scan.running ? 'Scanning…' : 'Scan now'}
    </button>
  );
  const queue = (s, i) => (
    <Line
      key={s}
      icon={[Server, ShieldQuestion, ShieldAlert, ShieldCheck, Monitor][i]}
      title={s}
      detail={
        [
          'Managed inventory',
          'Seen outside inventory',
          'Unexpected identity or duplicate',
          'Approved identities',
          'Includes temporary guests',
        ][i]
      }
      c={color(s)}
    >
      <button className="nx" onClick={() => review(s)}>
        {counts(s)} <ChevronRight size={14} />
      </button>
    </Line>
  );
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Discovery"
      className="monRoot monModal discovery"
    >
      <Workspace
        title="Inventory"
        sections={sections}
        active={page}
        select={nav}
        backLabel={backLabel}
        {...{ dark, toggle, onClose }}
        tools={
          <button
            aria-label="Refresh"
            onClick={() => {
              reset();
              refresh();
            }}
          >
            <Activity size={17} />
          </button>
        }
      >
        <div className="heading bt wrap">
          <div>
            <h1>{detail ? 'Device details' : sections.find((x) => x.id === page).label}</h1>
            <p className="hint">
              {
                [
                  'Review changes across your configured networks.',
                  'Approval is separate from availability and network access.',
                  'Last 100 discovery attempts. Failed scans keep the previous complete results.',
                  'Trace service relationships and preview downstream impact.',
                ][sections.findIndex((x) => x.id === page)]
              }
            </p>
          </div>
          {(page === 'history' || (page === 'overview' && data?.baselineAt)) && scanButton}
        </div>
        {error && (
          <p role="alert" className="notice bad">
            {error}{' '}
            <button
              className="tx"
              onClick={() => {
                reset();
                refresh();
              }}
            >
              Refresh
            </button>
          </p>
        )}
        {notice && (
          <p role="status" className="notice">
            {notice}
          </p>
        )}
        {!data && !error && 'Loading…'}
        {data && page === 'overview' && (
          <div className="pile">
            <Setup data={data} nav={nav} scanButton={scanButton} />
            <div className="stats">
              {[
                [data.monitor.devices.length, 'Managed', Server],
                [counts('Trusted'), 'Trusted', ShieldCheck],
                [counts('Unrecognised'), 'Unrecognised', ShieldQuestion],
                [counts('Suspicious'), 'Suspicious', ShieldAlert],
              ].map(([n, label, I]) => (
                <div key={label} className="discStat">
                  <span className={'discIcon ' + color(label)}>
                    <I size={20} />
                  </span>
                  <div>
                    <h2>{n}</h2>
                    <span className="mut">{label}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="split">
              <div className="pile">
                <Panel title="Network discovery">
                  {data.history.length > 0 ? (
                    <>
                      <div className="discChart">
                        {data.history
                          .slice(0, 36)
                          .reverse()
                          .map((x, i) => (
                            <i
                              key={i}
                              title={time(x.at) + ' · ' + (x.ok ? x.count + ' observations' : 'Failed')}
                              style={{
                                height:
                                  Math.max(
                                    6,
                                    (x.count / Math.max(1, ...data.history.map((y) => y.count))) * 100,
                                  ) + '%',
                                background: x.ok ? 'var(--pulse)' : 'var(--amber)',
                              }}
                            />
                          ))}
                      </div>
                      <small className="mut">Observations per scan · latest on the right</small>
                    </>
                  ) : (
                    <p className="notice">Run a scan to start recording history.</p>
                  )}
                  <Line
                    icon={Clock}
                    title="Background discovery"
                    detail={<Countdown scan={data.scan} refresh={refresh} />}
                  >
                    <button className="tx" onClick={() => nav('presence')}>
                      Configure →
                    </button>
                  </Line>
                  {data.scan.warning && <p className="notice warn">{data.scan.warning}</p>}
                  <Line icon={Activity} title="Service checks" detail="Independent of discovery">
                    <button className="nx" onClick={() => open('monitoring', '0', true)}>
                      {data.monitor.services.filter((x) => x.state === 'up').length} up
                    </button>
                  </Line>
                </Panel>
                <Panel title="Recent sightings">
                  {!data.scan.arp?.length && <p className="hint">No observations in the latest scan.</p>}

                  {data.scan.arp?.slice(0, 4).map((x, i) => (
                    <Line key={i} icon={Wifi} title={x.ip} detail={x.mac} />
                  ))}
                  <button className="tx mt" onClick={() => nav('history')}>
                    Scan history →
                  </button>
                </Panel>
              </div>
              <div className="pile">
                <Panel title="Review queue">
                  <p className="notice">
                    Managed devices start as Known. Only approve identities you recognise.
                  </p>
                  {options.slice(0, 3).map(queue)}
                  <button className="nx mainbtn mt" onClick={() => review('Unrecognised')}>
                    Review devices →
                  </button>
                </Panel>
                <Panel title="New device alerts">
                  <Line
                    icon={Bell}
                    title={data.rules.newDevice && data.ntfy && data.watch ? 'Enabled' : 'Inactive'}
                    detail={
                      !data.watch
                        ? 'Network Watch is off.'
                        : data.baselineAt
                          ? 'Baseline recorded ' + time(data.baselineAt)
                          : 'Review your first scan preferences.'
                    }
                  >
                    <button className="tx" onClick={() => nav('alerts')}>
                      Manage →
                    </button>
                  </Line>
                  <button className="tx" onClick={() => nav('watch')}>
                    Network Watch settings →
                  </button>
                </Panel>
              </div>
            </div>
          </div>
        )}
        {data &&
          page === 'review' &&
          (detail ? (
            <div className="pile">
              <button className="nx" onClick={() => inspect(null)}>
                ← Back to review
              </button>
              <Panel title={detail.name}>
                <Line title="IP address" detail={detail.ip} />
                <Line title="Recorded or approved MAC" detail={detail.previous || 'No recorded MAC'} />
                <Line title="Observed MAC" detail={detail.observed || 'No recent observation'} />
                {detail.status === 'Suspicious' && (
                  <p className="notice warn">
                    {detail.duplicate
                      ? 'Resolve duplicate replies first.'
                      : 'Verify the new identity before approving. Approval leaves the inventory MAC unchanged.'}
                  </p>
                )}
                {detail.managed && (
                  <Line title="Availability profile" detail={detail.profile}>
                    <button className="tx" onClick={() => open('monitoring', '1', true)}>
                      Device monitoring →
                    </button>
                  </Line>
                )}
                {buttons}
              </Panel>
            </div>
          ) : (
            <div className="pile">
              <div className="fl wrap">
                {options.map((s) => (
                  <button
                    key={s}
                    className={'nx ' + (s === filter ? 'mainbtn' : '')}
                    onClick={() => {
                      reset();
                      choose(s);
                    }}
                  >
                    {s} · {counts(s)}
                  </button>
                ))}
              </div>
              <Panel title={filter}>
                <div className="fl wrap">
                  {['All', ...(filter === 'Known' ? ['Suggested'] : []), 'Private', 'Stale'].map((x) => (
                    <button
                      key={x}
                      className={'nx ' + (lens === x ? 'mainbtn' : '')}
                      onClick={() => {
                        reset();
                        setLens(x);
                      }}
                    >
                      {x}
                    </button>
                  ))}
                </div>
                <p className="hint">
                  {lens === 'Suggested'
                    ? 'The recorded MAC address matches the latest scan. Check the names before trusting these devices.'
                    : lens === 'Stale'
                      ? 'Last seen over 30 days ago. Entries with no date are excluded.'
                      : lens === 'Private'
                        ? 'Phones can change their private MAC address. Several records may belong to the same device.'
                        : 'Search within this review group.'}
                </p>
                <input
                  type="search"
                  className="input mt"
                  placeholder="Search name, IP or MAC"
                  value={q}
                  onChange={(e) => {
                    query(e.target.value);
                    skip(0);
                    pick([]);
                  }}
                />
                {filter !== 'Suspicious' ? (
                  <div className="bt wrap mt">
                    <button className="tx" onClick={() => pick(selected.length ? [] : shown)}>
                      {selected.length ? 'Clear selection · ' + selected.length : 'Select this page'}
                    </button>
                    {buttons}
                  </div>
                ) : (
                  <p className="notice warn">Review identity changes individually.</p>
                )}
                {shown.map((x) => (
                  <div className="discLine" key={x.id}>
                    {filter !== 'Suspicious' && (
                      <input
                        type="checkbox"
                        aria-label={'Select ' + x.name}
                        checked={selected.some((v) => v.id === x.id)}
                        onChange={(e) =>
                          pick(e.target.checked ? [...selected, x] : selected.filter((v) => v.id !== x.id))
                        }
                      />
                    )}
                    <div className="discText">
                      <b>{x.name}</b>
                      <p className="hint">
                        {x.ip} · {x.observed || x.mac || 'No MAC recorded'} {x.random ? '· Private MAC' : ''}{' '}
                        {x.lastSeen ? ' · Last seen ' + time(x.lastSeen) : ''}
                      </p>
                    </div>
                    <span className={'chip ' + color(filter)}>
                      {x.guestUntil ? 'Guest until ' + time(x.guestUntil) : filter}
                    </span>
                    <button className="nx" aria-label={'Review ' + x.name} onClick={() => inspect(x)}>
                      <ChevronRight size={16} />
                    </button>
                  </div>
                ))}
                {!shown.length && <p className="hint mt">No matching devices.</p>}
                <div className="bt mt">
                  <button
                    className="nx"
                    disabled={!offset}
                    onClick={() => {
                      skip(offset - 10);
                      pick([]);
                    }}
                  >
                    Previous
                  </button>
                  <small>
                    {shown.length ? offset + 1 : 0}–{offset + shown.length} of {filtered.length}
                  </small>
                  <button
                    className="nx"
                    disabled={offset + 10 >= filtered.length}
                    onClick={() => {
                      skip(offset + 10);
                      pick([]);
                    }}
                  >
                    Next
                  </button>
                </div>
              </Panel>
            </div>
          ))}
        {data && page === 'history' && (
          <Panel title="Discovery attempts">
            {!data.history.length && <p>No attempts since the upgrade.</p>}
            {data.history.map((x, i) => (
              <Line
                key={i}
                icon={x.ok ? CheckCircle2 : ShieldAlert}
                title={time(x.at) + ' · ' + (x.manual ? 'Manual' : 'Scheduled')}
                detail={
                  !x.ok
                    ? 'Check the selected interface, subnet and ARP permissions, then retry.'
                    : x.count +
                      ' observations · ' +
                      x.added +
                      ' new · ' +
                      x.changed +
                      ' changes' +
                      (x.warning ? ' · Check scan warnings' : '')
                }
              >
                <span className={'chip ' + (x.ok ? 'good' : 'warn')}>
                  {x.ok ? (x.baseline ? 'Baseline' : 'Complete') : 'Failed'}
                </span>
              </Line>
            ))}
          </Panel>
        )}
        {data && page === 'dependencies' && <Dependencies services={data.monitor.services} open={open} />}
      </Workspace>
    </div>
  );
}
