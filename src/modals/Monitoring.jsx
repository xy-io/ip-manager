import { alertText, elapsed } from '../../server/lib/alertText.mjs';
import { Diagnostics } from './Discovery';
import { rememberSection } from '../shared/navigation';
import Workspace, { confirmLeave, useDraftWarning } from '../Workspace';
import React, { useState, useEffect, useRef } from 'react';
import {
  Smartphone,
  Camera,
  Server,
  Box,
  Shield,
  HardDrive,
  Wifi,
  Globe,
  Monitor,
  Cpu,
  Check,
  CircleDot,
  Plus,
  Wrench,
  Tag,
  MapPin,
  Terminal,
  Copy,
  Edit3,
  AlertTriangle,
  Activity,
  Network,
  SlidersHorizontal,
  LineChart,
  Bell,
  Radio,
  Download,
  LayoutGrid,
  Moon,
  Sun,
  ChevronRight,
  RotateCcw,
  Clock,
  HeartPulse,
  CheckCircle,
  Pause,
  Send,
  Lock,
  ArrowRight,
  Layers,
  Router,
  Eye,
  RefreshCw,
  Settings,
  Edit,
  Trash2,
  X,
} from 'lucide-react';

const names = [
  'Overview',
  'Network Watch',
  'Device settings',
  'Service editor',
  'Service history',
  'Notifications',
  'Incidents',
  'Status pages',
  'Import from Kuma',
  'IP dashboard',
];
const icons = [
  Activity,
  Radio,
  SlidersHorizontal,
  Layers,
  LineChart,
  Bell,
  AlertTriangle,
  Globe,
  Download,
  LayoutGrid,
];
const desc = [
  'Monitor devices and services',
  'See which devices need attention and how they’re monitored.',
  'Set availability expectations separately from device trust.',
  'Monitor several services on one address, each with its own rules.',
  'Explore response times, availability and individual checks.',
  'Choose where alerts go and when they should reach you.',
  'Investigate failures, silence reminders and follow recovery.',
  'Choose exactly what visitors can see. Everything starts private.',
  'Review matches before adding paused monitors.',
  'Home network  /  192.168.0.0/24',
];
const B = ({ children, onClick, main, disabled }) => (
  <button className={'nx ' + (main ? 'mainbtn' : '')} disabled={disabled} onClick={onClick}>
    {children}
  </button>
);
const Chip = ({ children, c = '' }) => (
  <span className={'chip ' + c}>
    <i className="dt" />
    {children}
  </span>
);
const F = ({ l, v, set, opts, placeholder }) => (
  <label className="field">
    {l}
    {opts ? (
      <select value={v} onChange={(e) => set(e.target.value)}>
        {opts.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    ) : (
      <input value={v} placeholder={placeholder} onChange={(e) => set(e.target.value)} />
    )}
  </label>
);
const T = ({ l, d, v, set }) => (
  <div className="kv">
    <div>
      <b>{l}</b>
      <div className="mut">{d}</div>
    </div>
    <button role="switch" aria-checked={!!v} aria-label={l} className="sw" onClick={() => set(!v)} />
  </div>
);
const Tabs = ({ opts, v, set }) => (
  <div className="tabs wrap">
    {opts.map((x) => (
      <button key={x} className={x === v ? 'active' : ''} onClick={() => set(x)}>
        {x}
      </button>
    ))}
  </div>
);
const P = ({ l, r, children }) => (
  <section className="panel">
    <div className="bt">
      <h2>{l}</h2>
      {r}
    </div>
    <div className="mt">{children}</div>
  </section>
);
const Stats = ({ items }) => (
  <div className="stats">
    {items.map(([n, l, I, c]) => (
      <div className="stat" key={l}>
        <span className={'ic ' + c}>
          <I size={20} />
        </span>
        <div>
          <strong>{n}</strong>
          <div className="mut">{l}</div>
        </div>
      </div>
    ))}
  </div>
);
const row = (I, a, b, click, right, c = '') => (
  <button key={a} className="rowlink" onClick={click}>
    <span className={'ic sm ' + c}>
      <I size={17} />
    </span>
    <div className="grow">
      <b>{a}</b>
      <div className="mut">{b}</div>
    </div>
    {right}
    <ChevronRight size={16} />
  </button>
);
const periods = ['1h', '24h', '7d', '30d', '90d', '1yr'];

const root = '/api/monitoring';
async function api(path, method = 'GET', body, base = root) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data)
    throw Error(data?.error || 'Monitoring unavailable. Check your connection and sign in again.');
  return data;
}
const date = (x) => (x ? new Date(x).toLocaleString() : 'No checks yet');
const state = (m) =>
  m.scheduledMaintenance ? (
    <Chip c="grey">Maintenance</Chip>
  ) : m.slow && m.enabled ? (
    <Chip c="warn">Slow</Chip>
  ) : (
    <Chip c={{ up: 'good', down: 'bad', pending: 'warn' }[m.state] || 'grey'}>{m.state}</Chip>
  );
const select = (title, v, items, set) => (
  <label className="field">
    {title}
    <select aria-label={title} value={v || ''} onChange={(e) => set(e.target.value)}>
      {items.map((x) => (
        <option key={x.id} value={x.id}>
          {x.name}
        </option>
      ))}
    </select>
  </label>
);
const kinds = {
  http: 'HTTP',
  https: 'HTTPS',
  ping: 'Ping',
  tcp: 'TCP',
  dns: 'DNS',
  tls: 'TLS expiry',
  keyword: 'Keyword',
  json: 'JSON',
  heartbeat: 'Heartbeat',
  docker: 'Docker',
};
function Chart({ id, stamp }) {
  const [range, set] = useState('24h'),
    [result, load] = useState(null);
  useEffect(() => {
    let alive = true;
    if (id)
      api('/services/' + id + '/history?range=' + range)
        .then((r) => {
          if (alive) load({ ...r, id });
        })
        .catch(() => {
          if (alive) load({ error: true });
        });
    return () => {
      alive = false;
    };
  }, [id, range, stamp]);
  const r = result?.range === range && result.id === id ? result : null;
  const points = r?.samples || [],
    max = Math.max(1, ...points.map((p) => p.responseMs || 0));
  const scale = [3600, 86400, 604800, 2592000, 7776000, 31536000][periods.indexOf(range)] * 1000;
  return (
    <P l="Service performance" r={<Tabs opts={periods} v={range} set={set} />}>
      {points.length ? (
        <>
          <div className="bt">
            <b>{r.uptime ?? '—'}% uptime</b>
            <span className="mut">
              {r.failures} failed / {r.total} observations
            </span>
          </div>
          {r.meanMs != null && <p className="mut">Mean response {r.meanMs} ms</p>}
          <div className="chart">
            <svg viewBox="0 0 680 160" aria-label="Response time by time of check">
              {[0, 0.5, 1].map((j) => (
                <g key={j}>
                  <path d={'M44 ' + (145 - 130 * j) + 'h620'} stroke="var(--edge)" strokeDasharray="4 4" />
                  <text x="0" y={149 - 130 * j}>
                    {Math.round(max * j)}
                  </text>
                </g>
              ))}
              {points.map((p) => {
                const x = 664 - ((Date.now() - Date.parse(p.at)) / scale) * 620;
                return (
                  <rect
                    key={p.at}
                    x={Math.max(44, x)}
                    y={145 - (130 * p.responseMs) / max}
                    width={3}
                    height={Math.max(3, (130 * p.responseMs) / max)}
                    fill={p.state === 'down' ? 'var(--red)' : 'var(--accent)'}
                  >
                    <title>
                      {date(p.at)} · {p.state} · {p.responseMs ?? '—'} ms
                    </title>
                  </rect>
                );
              })}
            </svg>
            <div className="axis">
              <span>{range} ago · mean ms</span>
              <span>Now</span>
            </div>
          </div>
          {points
            .slice(-3)
            .reverse()
            .map((p) => (
              <div key={p.at} className="kv">
                <span className="mut">{date(p.at)}</span>
                {state(p)}
                {p.responseMs ?? '—'} ms
              </div>
            ))}
        </>
      ) : (
        <div className="slab">
          {result?.error
            ? 'Could not load history'
            : r
              ? 'Waiting for the first observation in this period.'
              : 'Loading history…'}
        </div>
      )}
    </P>
  );
}
function Phone({ url, info, copy }) {
  const [qr, set] = useState('');
  useEffect(() => {
    let live = true;
    set('');
    import('qrcode')
      .then((m) => m.default.toDataURL(url, { width: 400, margin: 4 }))
      .then((x) => {
        if (live) set(x);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [url]);
  return (
    <P
      l={
        <span className="fl">
          <span className="ic">
            <Smartphone size={19} />
          </span>
          Connect your phone
        </span>
      }
    >
      {qr && (
        <div className="ncqr">
          <img src={qr} alt="QR code for the ntfy web feed" />
          <div className="mut">Scan to open the web feed</div>
        </div>
      )}
      <p className="slab mt">
        On iPhone, check ntfy Settings → Users first. One login covers all topics on the same server. If it’s
        already listed, give that user read access to this topic.
      </p>
      <ol className="ncsteps">
        <li>
          Open <b>ntfy</b> and tap <b>+</b>.{' '}
          {info.server !== 'https://ntfy.sh' && (
            <>
              Select <b>Use another server</b> and enter the server shown.
            </>
          )}
        </li>
        <li>
          Enter the topic and tap <b>Subscribe</b>. Send a test and check your phone.
        </li>
      </ol>
      <B onClick={() => copy('Server: ' + info.server + '\nTopic: ' + info.topic)}>
        <Copy size={15} /> Copy subscription details
      </B>
    </P>
  );
}
function Events({ data, run, reload, changed }) {
  const [draft, edit] = useState(null);
  useEffect(() => {
    changed(!!draft);
    return () => changed(false);
  }, [draft, changed]);
  const cfg = draft || data.config;
  const patch = (x) => edit({ ...cfg, ...x });
  return (
    <div className="split">
      <P l="Application events" r={<Chip c={cfg.enabled ? 'good' : ''}>{cfg.enabled ? 'On' : 'Off'}</Chip>}>
        <T
          l="Send application alerts"
          d="Independent of incident quiet hours and repeat rules."
          v={cfg.enabled}
          set={(enabled) => patch({ enabled })}
        />
        {select(
          'Send to',
          cfg.provider,
          [
            { id: '', name: 'Separate URL' },
            ...data.destinations.map((p) => ({ id: p.kind, name: p.kind + ' · ' + p.name })),
          ],
          (provider) => patch({ provider }),
        )}
        {!cfg.provider && (
          <div className="pile mt">
            <F l="Delivery method" opts={['ntfy', 'webhook']} v={cfg.type} set={(type) => patch({ type })} />
            <label className="field">
              {cfg.type === 'ntfy' ? 'Full topic URL' : 'Webhook URL'}
              <input
                type="password"
                autoComplete="off"
                value={cfg.url}
                onChange={(e) => patch({ url: e.target.value })}
              />
            </label>
          </div>
        )}
        <div className="mt">
          {Object.entries(data.catalogue).map(([k, l]) => (
            <T key={k} l={l} v={cfg.events[k]} set={(x) => patch({ events: { ...cfg.events, [k]: x } })} />
          ))}
        </div>
        <F
          l="Failed ping cycles before alerting"
          opts={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}
          v={cfg.minOfflineCycles}
          set={(x) => patch({ minOfflineCycles: Number(x) })}
        />
        <div className="fl mt wrap">
          <B
            main
            onClick={() =>
              run(async () => {
                await api('/config', 'POST', cfg, '/api/notifications');
                edit(null);
                await reload();
                return 'Application events saved';
              })
            }
          >
            Save application events
          </B>
          <B
            disabled={!!draft || !(cfg.provider || cfg.url)}
            onClick={() =>
              run(async () => {
                await api('/test', 'POST', {}, '/api/notifications');
                return 'Destination accepted the test';
              })
            }
          >
            Test saved settings
          </B>
        </div>
      </P>
      <P l="Which alerts do I need?">
        <p>
          Use delivery rules for monitored services and incidents. Choose application events here for backups,
          domains, logins and updates.
        </p>
        <p className="mt">
          If a device is already monitored, enabling ping or health alerts here can send a second alert.
        </p>
        <p className="mt">
          A saved destination shares its credentials. Your separate URL stays available if you switch back.
        </p>
      </P>
    </div>
  );
}

function Provider({ s, run, mark }) {
  const [dirty, changed] = useState(false);
  useDraftWarning(dirty);
  useEffect(() => {
    mark(dirty);
    return () => mark(false);
  }, [dirty, mark]);

  const [data, update] = useState(),
    [error, fail] = useState(''),
    [tab, go] = useState('Destinations');
  async function reload() {
    const next = await api('/config', 'GET', undefined, '/api/notifications');
    update(next);
  }
  useEffect(() => {
    reload().catch((e) => fail(e.message));
  }, []);
  if (!data) return <div role="status">{error || 'Loading notification settings…'}</div>;
  return (
    <div className="pile">
      <Tabs
        opts={['Destinations', 'Application events', 'Discovery & delivery']}
        v={tab}
        set={(x) => {
          if (x !== tab && confirmLeave(dirty)) go(x);
        }}
      />
      {tab === 'Discovery & delivery' ? (
        <Diagnostics mark={changed} />
      ) : tab === 'Application events' ? (
        <Events {...{ data, run, reload, changed }} />
      ) : (
        <Destination {...{ data, s, run, reload, changed }} />
      )}
    </div>
  );
}
function MessageOptions({ rule, r, kind }) {
  const [example, choose] = useState('5'),
    [screen, show] = useState('Lock screen');
  useEffect(() => {
    if (!rule.group && example === 'drops') choose('1');
  }, [rule.group, example]);
  const delay = rule.criticalNow && example === 'critical' ? 0 : rule.delay;
  const minutes = example === 'drops' ? 1 : example === 'critical' ? 1 : example === 'slow' ? 5 : +example;
  const isSlow = example === 'slow',
    isCritical = example === 'critical';
  const m = {
    name: isCritical ? 'Primary DNS' : isSlow ? 'Home Assistant' : 'Office camera',
    kind: isCritical ? 'dns' : isSlow ? 'https' : 'ping',
    detail: 'DNS lookup failed',
    misses: 3,
    slowMs: 1000,
    responseMs: isSlow ? 2450 : 12,
  };
  const t = Date.UTC(2026, 11, 20, 9, 14);
  const cards = [];
  if (
    (minutes * 60 > delay || (example === 'drops' && rule.group)) &&
    (!rule.quiet ||
      (rule.override && isCritical) ||
      !(rule.start < rule.end ? 9 >= rule.start && 9 < rule.end : 9 >= rule.start || 9 < rule.end)) &&
    (rule.route !== 'critical' || isCritical)
  ) {
    const add = (type, s) => {
      const dt = new Date(t + s * 1000),
        up = type === 'recovery' || type === 'group';
      const card = alertText(
        rule,
        { ...m, ...(up ? { responseMs: 12 } : {}) },
        { openedAt: new Date(t).toISOString(), resolvedAt: up ? dt.toISOString() : null, slow: isSlow },
        '192.0.2.14',
        type,
        +dt,
      );
      cards.unshift({ ...card, time: dt.toISOString().slice(11, 16) });
    };
    if (example === 'drops' && rule.group) {
      add('group', 360);
    } else {
      if (rule.route !== 'recovery') {
        add('failure', delay);
        if (rule.repeat)
          for (let n = delay + rule.repeat * 60; n < minutes * 60; n += rule.repeat * 60) add('failure', n);
      }
      if (rule.recover || rule.route === 'recovery') add('recovery', minutes * 60);
    }
  }
  return (
    <div className="pile mt">
      <div className="fields">
        {select(
          'Alert delay',
          String(rule.delay),
          [0, 60, 120, 300].map((n) => ({ id: String(n), name: n ? n / 60 + ' min' : 'Immediately' })),
          r('delay', true).set,
        )}
        {select(
          'Message style',
          rule.format,
          ['compact', 'standard', 'detailed'].map((id) => ({ id, name: id[0].toUpperCase() + id.slice(1) })),
          r('format').set,
        )}
      </div>
      <p className="mut">
        The delay starts after the failure threshold. If the service recovers in time, you’ll see the incident
        in history without an alert.
      </p>
      <T l="Skip the delay for critical services" {...r('criticalNow')} />
      <T
        l="Group repeated outages"
        d="From the third outage in 10 minutes, send one update for non-critical services."
        {...r('group')}
      />
      <T
        l="Hide IP addresses"
        d="Omit device addresses from service alerts. Check the monitor name for other private details."
        {...r('hideIP')}
      />
      <F
        l="IP Manager URL for incident links (optional)"
        placeholder="https://ip.example.org"
        {...r('appUrl')}
      />
      <details className="msgPreview" open>
        <summary>Message preview</summary>
        {select(
          'Example',
          example,
          [
            { id: '1', name: 'Office camera · 1 min' },
            { id: '5', name: 'Office camera · 5 min' },
            { id: '32', name: 'Office camera · 32 min' },
            { id: 'critical', name: 'Critical DNS · 1 min' },
            { id: 'slow', name: 'Slow response · 5 min' },
            ...(rule.group ? [{ id: 'drops', name: 'Three brief drops in 10 minutes' }] : []),
          ],
          choose,
        )}
        {kind === 'ntfy' && <Tabs opts={['Lock screen', 'ntfy inbox']} v={screen} set={show} />}
        <div className={kind === 'ntfy' && screen === 'Lock screen' ? 'pushSample' : 'inboxSample'}>
          {!cards.length && <div>No alerts for this example.</div>}
          {cards.map((c) => (
            <div key={c.time}>
              <small>
                {kind} · {c.time}
              </small>
              <b>
                {{ red_circle: '🔴', orange_circle: '🟠', green_circle: '🟢' }[c.tag]} {c.title}
              </b>
              {c.body}
              {rule.appUrl && <div>View incident ↗</div>}
            </div>
          ))}
        </div>
        <small className="mut">Example messages at 09:14 server time. Nothing is sent.</small>
      </details>
    </div>
  );
}
function Windows({ windows = [], set }) {
  const [start, begin] = useState(''),
    [end, finish] = useState(''),
    [weekly, repeat] = useState(false);
  const a = Date.parse(start),
    b = Date.parse(end);
  const ok = b > a && b > Date.now() && (!weekly || b - a < 604800000) && windows.length < 20;
  return (
    <details className="msgPreview" open={windows.length > 0}>
      <summary>Maintenance windows ({windows.length})</summary>
      <p className="mut">
        Checks continue while alerts are paused. Times are local to this browser. Weekly windows repeat every
        seven days at the same UTC time.
      </p>
      {windows.map((w, i) => (
        <div className="kv" key={i}>
          <span>
            {date(w.start)} – {date(w.end)} {w.weekly ? '· Weekly' : ''}
          </span>
          <button className="tx" onClick={() => set(windows.filter((x) => x !== w))}>
            Remove
          </button>
        </div>
      ))}
      <div className="fields">
        <label className="field">
          Starts
          <input type="datetime-local" value={start} onChange={(e) => begin(e.target.value)} />
        </label>
        <label className="field">
          Ends
          <input type="datetime-local" value={end} onChange={(e) => finish(e.target.value)} />
        </label>
      </div>
      <T l="Repeat weekly" v={weekly} set={repeat} />
      {start && end && !ok && (
        <p className="notice warn">
          Choose an end after the start and in the future. Weekly windows must be shorter than seven days.
          Limit 20 windows.
        </p>
      )}
      <button
        className="nx"
        disabled={!ok}
        onClick={() => {
          set([...windows, { start: new Date(a).toISOString(), end: new Date(b).toISOString(), weekly }]);
          begin('');
          finish('');
        }}
      >
        Add window
      </button>{' '}
      <small className="mut">Save the monitor to apply changes.</small>
    </details>
  );
}

function Destination({ s, run, data, reload, changed: markDraft }) {
  const [feedback, note] = useState('');
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      note('Copied');
    } catch {
      window.prompt('Copy subscription details', text);
    }
  }

  const [kind, choose] = useState('ntfy');
  const old = s.providers.find((p) => p.kind === kind);
  const [v, set] = useState({}),
    [changed, change] = useState(false);
  const dirty = Object.keys(v).some((k) => v[k] !== undefined);
  useEffect(() => {
    markDraft(dirty);
    return () => markDraft(false);
  }, [dirty, markDraft]);
  const rule = {
    route: 'all',
    quiet: false,
    start: 22,
    end: 7,
    daily: false,
    recover: true,
    override: false,
    repeat: 0,
    delay: old ? 0 : 120,
    criticalNow: true,
    group: false,
    format: 'standard',
    hideIP: true,
    appUrl: '',
    reportTime: '08:00',
    sections: ['availability', 'incidents'],
    ...old?.rule,
    ...v.rule,
  };
  function field(k, l, def = '') {
    return (
      <label className="field">
        {l}
        <input
          type={
            ['token', 'server', 'user'].includes(k) &&
            !(k === 'server' && !['Discord', 'Webhook'].includes(kind))
              ? 'password'
              : 'text'
          }
          autoComplete="off"
          value={v[k] ?? def}
          onChange={(e) => set({ ...v, [k]: e.target.value })}
        />
      </label>
    );
  }
  const r = (k, n = false) => ({
    v: rule[k],
    set: (x) => set({ ...v, rule: { ...rule, [k]: n ? Number(x) : x } }),
  });
  const reuse = !!old && !changed;
  const info = data.destinations.find((p) => p.kind === kind);
  const phone = reuse && kind === 'ntfy' && info?.server;
  const url = phone ? info.server.replace(/\/+$/, '') + '/' + info.topic : '';
  const options = ['ntfy', 'Gotify', 'Pushover', 'Telegram', 'Discord', 'Webhook', 'SMTP', 'Home Assistant'];
  return (
    <div className="split nc">
      <div className="pile">
        <P
          l={
            <span className="fl">
              <span className="ic good">
                <Bell size={20} />
              </span>
              <select
                aria-label="Destination"
                className="ncselect"
                value={kind}
                onChange={(e) => {
                  if (!confirmLeave(dirty)) return;
                  choose(e.target.value);
                  set({});
                  change(false);
                  note('');
                }}
              >
                {options.map((x) => (
                  <option key={x} value={x}>
                    {x}
                    {s.providers.some((p) => p.kind === x) && x !== kind ? ' ✓' : ''}
                  </option>
                ))}
              </select>
            </span>
          }
          r={
            <Chip c={reuse && !info?.locked ? 'good' : ''}>
              {info?.locked ? 'Locked' : reuse ? 'Configured' : old ? 'Editing' : 'New'}
            </Chip>
          }
        >
          {reuse && (
            <div className="mut">
              {phone ? (info.server === 'https://ntfy.sh' ? 'Hosted' : 'Self-hosted') + ' · ' : ''}
              {info?.name}
            </div>
          )}
          {phone && (
            <>
              <div className="slab mt">
                <div className="kv">
                  <span>Server</span>
                  <b>{info.server}</b>
                </div>
                <div className="kv">
                  <span>Topic</span>
                  <b className="mono">{info.topic}</b>
                  <B onClick={() => copy(info.topic)}>
                    <Copy size={14} /> Copy
                  </B>
                </div>
              </div>
              {!info.hasToken && (
                <div className="notice warn mt">
                  <Shield size={17} />
                  <span>
                    <b>No token configured.</b> Check who can read and publish to this topic before sending
                    sensitive details.
                  </span>
                </div>
              )}
            </>
          )}
          {info?.locked && (
            <p>Unable to read credentials. Check the encryption key before replacing this destination.</p>
          )}
          {feedback && <div role="status">{feedback}</div>}
          {!reuse && (
            <div className="pile mt">
              {field('name', 'Display name', info?.name || 'IP Manager')}
              {old && (
                <div className="notice warn">
                  Re-enter credentials to replace this destination. A blank optional token removes it.
                  {data.config.provider === kind ? ' This also changes application event delivery.' : ''}
                </div>
              )}
              {kind === 'ntfy' && (
                <Tabs
                  opts={['Self-hosted', 'ntfy.sh']}
                  v={v.server === 'https://ntfy.sh' ? 'ntfy.sh' : 'Self-hosted'}
                  set={(x) => set({ ...v, server: x === 'ntfy.sh' ? 'https://ntfy.sh' : '' })}
                />
              )}
              {!['Telegram', 'Pushover'].includes(kind) &&
                field(
                  'server',
                  kind === 'SMTP'
                    ? 'SMTP host · TLS port 465'
                    : ['Discord', 'Webhook'].includes(kind)
                      ? 'Webhook URL'
                      : 'Server URL · HTTPS',
                  info?.server || '',
                )}
              {['Pushover', 'SMTP'].includes(kind) && field('user', kind === 'SMTP' ? 'Login' : 'User key')}
              {kind === 'SMTP' && field('sender', 'From email')}
              {['ntfy', 'Telegram', 'SMTP'].includes(kind) &&
                field(
                  'topic',
                  { ntfy: 'Topic', Telegram: 'Chat ID', SMTP: 'Recipient email' }[kind],
                  info?.topic || '',
                )}
              {kind === 'ntfy' && (
                <B
                  onClick={() =>
                    set({
                      ...v,
                      topic:
                        'ip-manager-' +
                        Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) =>
                          x.toString(16).padStart(2, '0'),
                        ).join(''),
                    })
                  }
                >
                  Generate random topic
                </B>
              )}
              {kind !== 'Discord' &&
                field(
                  'token',
                  kind === 'SMTP'
                    ? 'Password'
                    : ['ntfy', 'Webhook'].includes(kind)
                      ? 'Bearer token · optional'
                      : 'API token',
                )}
              <div className="slab">
                Credentials are encrypted on the server. Use a private topic for sensitive alerts. Saving
                enables delivery.
              </div>
            </div>
          )}
          {old && (
            <div className="fl mt wrap">
              <B
                onClick={() => {
                  if (changed && !confirmLeave(Object.keys(v).some((k) => k !== 'rule'))) return;
                  set({ rule: v.rule });
                  change(!changed);
                }}
              >
                {changed ? 'Cancel edit' : 'Edit destination'}
              </B>
              {reuse && (
                <B
                  main
                  onClick={() =>
                    run(async () => {
                      const result = await api(
                        '/providers/' + encodeURIComponent(kind) + '/test',
                        'POST',
                        {},
                      );
                      if (!result.ok) throw Error('Delivery failed. Check the saved destination.');
                      return 'Provider accepted the test';
                    })
                  }
                >
                  <Send size={15} />
                  Send test notification
                </B>
              )}
            </div>
          )}
        </P>
        <P l="Delivery rules" r={<span className="mut">Server time</span>}>
          <div className="fields">
            {select(
              'Send alerts for',
              rule.route,
              [
                { id: 'all', name: 'All incidents' },
                { id: 'critical', name: 'Critical only' },
                { id: 'recovery', name: 'Recovery only' },
              ],
              r('route').set,
            )}
            {select(
              'Repeat while down',
              String(rule.repeat),
              [0, 15, 30, 60].map((n) => ({ id: String(n), name: n ? 'Every ' + n + ' minutes' : 'Never' })),
              r('repeat', true).set,
            )}
          </div>
          <MessageOptions rule={rule} r={r} kind={kind} />
          <T l="Recovery messages" {...r('recover')} />
          <T l="Quiet hours" d="Server local time" {...r('quiet')} />
          {rule.quiet && (
            <>
              <div className="fields">
                {['start', 'end'].map((k) => (
                  <F key={k} l={k + ' hour'} opts={Array.from({ length: 24 }, (_, i) => i)} {...r(k, true)} />
                ))}
              </div>
              <T l="Allow critical alerts through" {...r('override')} />
            </>
          )}
          <T l="Daily summary" d={rule.reportTime + ' server time'} {...r('daily')} />
          {rule.daily && (
            <div className="slab">
              <label className="field">
                Send at
                <input
                  type="time"
                  value={rule.reportTime}
                  onChange={(e) => r('reportTime').set(e.target.value)}
                />
              </label>
              {Object.entries({
                availability: 'Checks up now',
                incidents: 'Open and resolved incidents',
                discovery: 'New devices in the last 24 hours',
                renewals: 'Domains due in 30 days',
              }).map(([key, label]) => (
                <T
                  key={key}
                  l={label}
                  v={rule.sections.includes(key)}
                  set={(on) =>
                    r('sections').set(on ? [...rule.sections, key] : rule.sections.filter((x) => x !== key))
                  }
                />
              ))}
              <p className="mut">Daily reports follow their own schedule, even during quiet hours.</p>
            </div>
          )}
          <div className="mt">
            <B
              main
              onClick={() =>
                run(async () => {
                  await api('/providers', 'PUT', {
                    kind,
                    revision: s.revision,
                    ...(!reuse ? { server: info?.server, topic: info?.topic } : {}),
                    ...v,
                    rule,
                    reuse,
                  });
                  await reload();
                  set({});
                  change(false);
                  return 'Destination saved';
                })
              }
            >
              {reuse ? 'Save changes' : 'Save destination'}
            </B>
          </div>
        </P>
      </div>
      <div className="pile">
        {phone && <Phone {...{ url, info, copy }} />}
        {old ? (
          <P l="Last delivery">
            {old.lastResult ? (
              <>
                <Chip c={old.lastResult.ok ? 'good' : 'bad'}>
                  {old.lastResult.ok ? 'Accepted by ' + kind : 'Delivery failed'}
                </Chip>
                <p className="mt">{date(old.lastResult.at)}</p>
              </>
            ) : (
              <span>No deliveries yet</span>
            )}
            <p className="mut mt">Device receipt is unconfirmed. Send a test and check your device.</p>
            <div className="mt">
              <B
                onClick={() =>
                  confirm('Disconnect ' + kind + '?') &&
                  run(async () => {
                    await api('/providers/' + encodeURIComponent(kind), 'DELETE', { revision: s.revision });
                    set({});
                    change(false);
                    await reload();
                    return 'Disconnected';
                  })
                }
              >
                Disconnect {kind}
              </B>
            </div>
          </P>
        ) : (
          <P l="Getting started">
            Choose a service from the destination menu. Saving turns on monitoring alerts for that service.{' '}
            {kind === 'ntfy' && 'Save a topic to see phone setup instructions and a QR code.'}
          </P>
        )}
      </div>
    </div>
  );
}
function Status({ p }) {
  return (
    <section className="sheet">
      <div className="publichead">
        <div className="big">{p.title}</div>
        <div className="mt">
          <Chip c={p.services.some((x) => x.state === 'down') ? 'warn' : 'good'}>
            {p.services.some((x) => x.state === 'down')
              ? 'Partial outage'
              : p.services.length && p.services.every((x) => x.state === 'up')
                ? 'All services operational'
                : 'Awaiting checks'}
          </Chip>
        </div>
      </div>
      <div className="sheethead">
        {p.notice && <div className="notice warn">{p.notice}</div>}
        {p.services.map((m, i) => (
          <div className="kv" key={i}>
            <b>{m.name}</b>
            {state(m)}
          </div>
        ))}
      </div>
    </section>
  );
}
export function PublicStatus({ slug }) {
  const [p, set] = useState(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch('/api/status/' + slug)
        .then((r) => (r.ok ? r.json() : false))
        .then((x) => alive && set(x))
        .catch(() => alive && set(false));
    load();
    const t = setInterval(load, 60000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [slug]);
  return (
    <div className="monRoot">
      <div className="frame" style={{ maxWidth: 780 }}>
        {p ? <Status p={p} /> : p === false ? 'Status page unavailable' : 'Loading…'}
      </div>
    </div>
  );
}
function Pages({ s, run }) {
  const [p, set] = useState({ ...s.page, revision: s.revision });
  const update = (x) => set({ ...p, ...x });
  const field = (k, l) => <F l={l} v={p[k]} set={(x) => update({ [k]: x })} />;
  return (
    <div className="duo">
      <P l="Page settings">
        <div className="pile">
          {field('title', 'Public title')}
          {field('notice', 'Maintenance notice')}
        </div>
        <T
          l="Publish publicly"
          d="Anyone with the link can read the selected aliases and states."
          v={p.published}
          set={(published) => update({ published })}
        />
        {s.services.map((m) => {
          const a = p.aliases.find((x) => x.id === m.id);
          return (
            <div key={m.id}>
              <T
                l={m.name}
                v={!!a}
                set={(v) =>
                  update({
                    aliases: v ? [...p.aliases, { id: m.id, name: '' }] : p.aliases.filter((x) => x !== a),
                  })
                }
              />
              {a && (
                <F
                  l="Public alias"
                  v={a.name}
                  set={(name) => update({ aliases: p.aliases.map((x) => (x === a ? { ...a, name } : x)) })}
                />
              )}
            </div>
          );
        })}
        <div className="mt">
          <B
            main
            onClick={() => {
              if (!p.published || confirm('Publish these aliases, title and notice publicly?'))
                run(async () => {
                  const page = await api('/page', 'PUT', p);
                  set({ ...page, revision: p.revision + 1 });
                  return 'Page saved';
                });
            }}
          >
            Save page
          </B>
        </div>
      </P>
      <div className="pile">
        <Status
          p={{
            ...p,
            services: p.aliases.map((a) => ({
              ...a,
              state: s.services.find((m) => m.id === a.id)?.state || 'unknown',
            })),
          }}
        />
        <div className="slab">Visitor preview · Keep private details out of public names and notices.</div>
        {s.page.published && (
          <a className="tx" target="_blank" rel="noreferrer" href={'/#status/' + s.page.slug}>
            Open published page ↗
          </a>
        )}
      </div>
    </div>
  );
}
function Importer({ run }) {
  const [p, set] = useState(null),
    [selected, choose] = useState([]);
  return (
    <P l="Review a Kuma JSON export">
      <p className="bodycopy">
        Review up to 200 monitors. Only matching IPs can be imported. Secrets, notifications and history stay
        behind. Imported monitors start paused.
      </p>
      <input
        className="mt"
        type="file"
        accept=".json"
        onChange={(e) => {
          const f = e.target.files[0];
          if (!f) return;
          set(null);
          choose([]);
          run(async () => {
            if (f.size > 2000000) throw Error('Choose an export under 2 MB');
            let data;
            try {
              data = JSON.parse(await f.text());
            } catch {
              throw Error('Choose a valid JSON file');
            }
            const rows = data?.monitorList || data?.monitors;
            if (!Array.isArray(rows)) throw Error('No monitor list found');
            const monitorList = rows.map((x) => {
              let url = x?.url;
              try {
                const u = new URL(url);
                if (u.username || u.password || u.search) url = 'https://invalid.invalid/?redacted';
              } catch {
                url = undefined;
              }
              return {
                name: x?.name,
                type: x?.type,
                url,
                hostname: x?.hostname,
                port: x?.port,
                method: x?.method,
                keyword: x?.keyword,
                interval: x?.interval,
                maxretries: x?.maxretries,
                headers: !!(
                  x?.headers ||
                  x?.password ||
                  x?.authPass ||
                  x?.authUser ||
                  x?.body ||
                  (x?.authMethod && x.authMethod !== 'none')
                ),
              };
            });
            set(await api('/imports/preview', 'POST', { monitorList }));
            return 'Review the matches below';
          });
        }}
      />
      {p?.rows?.map((x) =>
        x.reason ? (
          <div className="kv" key={x.index}>
            {x.name}
            <Chip c="warn">{x.reason}</Chip>
          </div>
        ) : (
          <T
            key={x.index}
            l={x.name}
            d={x.m.kind + ' · ' + x.host}
            v={selected.includes(x.index)}
            set={(v) => choose(v ? [...selected, x.index] : selected.filter((i) => i !== x.index))}
          />
        ),
      )}
      {p?.rows && (
        <div className="mt">
          <B
            main
            disabled={!selected.length}
            onClick={() =>
              run(async () => {
                set(await api('/imports/' + p.id + '/commit', 'POST', { selected }));
                return 'Import complete';
              })
            }
          >
            Import {selected.length} paused
          </B>
        </div>
      )}
      {p?.added && (
        <div className="notice good mt">
          {p.added.length} added. Open Overview to review and enable each check.
        </div>
      )}
    </P>
  );
}
import { useModalA11y } from '../shared/common';
const sections = names.map((label, id) => ({
  id,
  label,
  icon: icons[id],
  group: id < 5 ? 'Monitoring' : id < 8 ? 'Response' : 'Tools',
}));
export default function Monitoring({ onClose, ...props }) {
  const [dirty, mark] = useState(false);
  const close = () => {
    if (confirmLeave(dirty)) onClose();
  };
  const ref = useModalA11y(close);
  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label="Monitoring"
      tabIndex={-1}
      className="monRoot monModal"
    >
      <MonitoringContent {...props} dirty={dirty} mark={mark} container={ref} onClose={close} />
    </div>
  );
}
export function NotificationSettings({ mark }) {
  return <MonitoringContent embedded initialPage={5} mark={mark} />;
}
function MonitoringContent({
  onClose,
  dark,
  toggle,
  initialPage = 0,
  backLabel,
  open: openWorkspace,
  container: ref,
  embedded,
  dirty,
  mark,
}) {
  const [s, load] = useState(),
    [page, show] = useState(initialPage),
    [error, fail] = useState(''),
    [message, notify] = useState(''),
    [busy, wait] = useState(false);
  const [trust, setTrust] = useState({});
  useEffect(() => {
    let active = true;
    if (!embedded && page === 1)
      api('/review', 'GET', undefined, '/api/discovery')
        .then((x) => {
          if (active) setTrust(Object.fromEntries(x.devices.map((d) => [d.id, d.status])));
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [page, embedded]);
  const [deviceID, pick] = useState(''),
    [serviceID, selectService] = useState(''),
    [incidentID, focus] = useState(
      () => globalThis.location?.hash.match(/^#monitoring\/6\/([a-f0-9-]{36})$/)?.[1] || '',
    );
  const [q, query] = useState(''),
    [filter, filterBy] = useState('All'),
    [policy, change] = useState(),
    [draft, setMonitorDraft] = useState(),
    [beat, secret] = useState('');
  const seq = useRef(0),
    locked = useRef(false);
  async function refresh() {
    const n = ++seq.current;
    try {
      const x = await api('/snapshot');
      if (n === seq.current) load(x);
    } catch (e) {
      if (n === seq.current) fail(e.message);
    }
  }
  useEffect(() => {
    refresh();
    const t = setInterval(() => {
      if (!document.hidden && !locked.current && [0, 1, 4, 6].includes(page)) refresh();
    }, 30000);
    return () => clearInterval(t);
  }, [page]);
  async function run(fn) {
    if (locked.current) return;
    locked.current = true;
    wait(true);
    fail('');
    notify('');
    try {
      const result = await fn();
      notify(typeof result === 'string' ? result : 'Saved');
      await refresh();
    } catch (e) {
      fail(e.message);
    } finally {
      locked.current = false;
      wait(false);
    }
  }
  const devices = s?.devices || [],
    services = s?.services || [],
    incidents = s?.incidents || [];
  const host = (id) => devices.find((x) => x.id === id);
  const d = host(deviceID) || devices[0],
    m = services.find((x) => x.id === serviceID) || services.find((x) => !x.automatic) || services[0];
  const open = incidents.filter((i) => i.state === 'open'),
    incident = incidentID ? incidents.find((i) => i.id === incidentID) : open[0] || incidents[0];
  const checks = (id) => services.filter((m) => m.deviceID === id);
  const go = (i) => {
    if (i === 9) return onClose();
    if (i !== 3) mark(false);
    notify('');
    fail('');
    if (!embedded) rememberSection(i);
    show(i);
    ref.current?.scrollTo(0, 0);
  };
  const device = (x) => {
    pick(x.id);
    change(x.policy);
    go(2);
  };
  const history = (x) => {
    selectService(x.id);
    go(4);
  };
  const review = (x) => {
    focus(x.id);
    go(6);
  };
  const edit = (value) => {
    mark(true);
    setMonitorDraft(value);
  };
  useDraftWarning(!embedded && page === 3 && dirty);
  const editor = (x) => {
    mark(false);
    setMonitorDraft(
      x || {
        name: '',
        kind: 'https',
        target: '',
        deviceID: d?.id || '',
        intervalSeconds: 60,
        failures: 3,
        critical: false,
        enabled: true,
        condition: '',
        parentID: null,
      },
    );
    go(3);
  };
  useEffect(() => {
    if (page === 3 && !draft && d) editor();
  }, [page, d?.id]);
  const nav = (i) => (i === 2 && d ? device(d) : i === 3 ? editor() : go(i));
  function field(k, num = false) {
    return { v: draft[k], set: (x) => edit({ ...draft, [k]: num ? Number(x) : x }) };
  }
  const entries = services.map((x) => ({
    ...x,
    name: x.name + ' · ' + (host(x.deviceID)?.ip || 'Missing device'),
  }));
  const hosts = devices.map((x) => ({ ...x, name: x.name + ' · ' + x.ip + ' / ' + x.networkId }));
  const deviceSelect = (id, fn) => select('Device', id, hosts, fn);
  const list = (xs) =>
    xs.map((x) =>
      row(
        Activity,
        x.name,
        kinds[x.kind] + ' · ' + (host(x.deviceID)?.ip || 'Missing device'),
        () => history(x),
        state(x),
        x.state === 'down' ? 'bad' : '',
      ),
    );
  const issue = (i) =>
    row(
      AlertTriangle,
      i.name,
      date(i.openedAt) + ' · ' + elapsed((Date.parse(i.resolvedAt) || Date.now()) - Date.parse(i.openedAt)),
      () => review(i),
      <Chip c={i.state === 'resolved' ? 'good' : 'bad'}>
        {i.state === 'resolved'
          ? 'Resolved'
          : i.suppressed
            ? 'Grouped'
            : i.acknowledgedAt
              ? 'Acknowledged'
              : 'Open'}
      </Chip>,
      i.state === 'open' ? 'bad' : 'good',
    );
  const add = (
    <B
      main
      onClick={() => {
        if (confirmLeave(dirty)) editor();
      }}
      disabled={!devices.length}
    >
      <Plus size={16} />
      Add monitor
    </B>
  );
  const empty = <div className="slab">Add a device to your IP inventory to start monitoring.</div>;
  const noChecks = (
    <div className="slab">
      No checks configured. Select a device in Network Watch or add a service monitor.
    </div>
  );
  const alerts = services.filter((x) => x.state === 'down');

  const found = devices.filter(
    (x) =>
      (x.name + ' ' + x.ip).toLowerCase().includes(q.toLowerCase()) &&
      (filter === 'All' ||
        (filter === 'Attention' && alerts.some((a) => a.deviceID === x.id)) ||
        (filter === 'Not approved' && (trust[x.id] ? trust[x.id] !== 'Trusted' : !x.policy.trusted)) ||
        filter.toLowerCase() === x.policy.profile),
  );
  const p = policy || d?.policy;
  const canPage=i=>!s||s.admin||[0,1,4,6,9].includes(i)||(s.editor&&[2,3].includes(i));
  function body() {
    if(!canPage(page))return <div className="notice">This section needs additional permissions. <button className="tx" onClick={()=>go(0)}>Overview</button></div>
    switch (page) {
      case 0:
        return (
          <>
            <Stats
              items={[
                [services.filter((x) => x.state === 'up').length, 'Checks up', HeartPulse, 'good'],
                [open.length, 'Open incidents', AlertTriangle, open.length ? 'bad' : 'good'],
                [services.filter((x) => x.state === 'pending').length, 'Pending', Clock, 'warn'],
                [devices.length, 'Devices', Network, ''],
              ]}
            />
            <div className="split mt">
              <div className="pile">
                {m ? (
                  <>
                    {select('Service', m.id, entries, selectService)}
                    <Chart id={m.id} stamp={m.checkedAt} />
                  </>
                ) : (
                  <P l="Start monitoring">
                    {devices.length ? noChecks : empty}
                    <div className="mt">
                      <B onClick={() => go(1)}>Network Watch →</B>
                    </div>
                  </P>
                )}
              </div>
              <P l="Needs attention" r={<Chip c={open.length ? 'bad' : 'good'}>{open.length} open</Chip>}>
                {open.slice(0, 4).map(issue)}
                {!open.length && <div className="notice good">No open incidents</div>}
                {row(Shield, 'Review device trust', 'Known, new and changed identities', () =>
                  openWorkspace('discovery', 'review', true),
                )}
                {row(Activity, 'Dependencies', 'Trace impact and preview outages', () =>
                  openWorkspace('discovery', 'dependencies', true),
                )}
                {s.admin&&row(Bell, 'Notification settings', s.providers.length + ' destinations', () => go(5))}
              </P>
            </div>
            <P
              l="Service health"
              r={
                <button className="tx" onClick={() => go(1)}>
                  Network Watch →
                </button>
              }
            >
              {services.length ? list(services) : noChecks}
            </P>
          </>
        );
      case 1:
        return (
          <section className="sheet">
            <div className="sheethead bt wrap">
              <Tabs
                opts={['All', 'Attention', 'Not approved', 'Intermittent', 'Ignore']}
                v={filter}
                set={filterBy}
              />
              <input
                aria-label="Find device"
                className="input"
                placeholder="Find a name or IP"
                value={q}
                onChange={(e) => query(e.target.value)}
              />
            </div>
            <div className="list">
              <table>
                <thead>
                  <tr>
                    {['Device', 'State', 'Profile', 'Trust', 'Checks', 'Last check', ''].map((l) => (
                      <th key={l}>{l}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {found.map((x) => {
                    const a = checks(x.id),
                      last = a
                        .map((j) => j.checkedAt)
                        .filter(Boolean)
                        .sort()
                        .pop();
                    return (
                      <tr key={x.id} className="click" onClick={() => device(x)}>
                        <td>
                          <b>{x.name}</b>
                          <div className="mono mut">
                            {x.ip} · {x.networkId}
                          </div>
                        </td>
                        <td>
                          {x.maintenance ? (
                            <Chip>Maintenance</Chip>
                          ) : (
                            state(
                              a.find((j) => j.state === 'down') ||
                                a.find((j) => j.automatic && j.enabled) ||
                                a.find((j) => j.enabled) || { state: 'unmonitored' },
                            )
                          )}
                        </td>
                        <td>{x.policy.profile}</td>
                        <td>{trust[x.id] || (x.policy.trusted ? 'Trusted' : 'Known')}</td>
                        <td>{a.length}</td>
                        <td>{date(last)}</td>
                        <td>
                          <button className="tx">Manage →</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="sheethead mut">
              {found.length} of {devices.length} inventory devices · Discovery remains available in Tools →
              Network Watch.
            </div>
          </section>
        );
      case 2:
        return !d ? (
          empty
        ) : (
          <div className="split">
            <P l="Monitoring profile" r={<Chip>{d.ip}</Chip>}>
              {deviceSelect(d.id, (id) => device(host(id)))}
              {['always', 'intermittent', 'ignore'].map((mode, i) => (
                <button
                  key={mode}
                  className={'choice mt ' + (p.profile === mode ? 'active' : '')}
                  onClick={() => change({ ...p, profile: mode })}
                >
                  <span>
                    {['Always on', 'Intermittent', 'Ignore'][i]}
                    <small>
                      {
                        [
                          'Alert after consecutive ping failures.',
                          'Record presence without offline alerts.',
                          'Skip device checks. Service checks continue.',
                        ][i]
                      }
                    </small>
                  </span>
                </button>
              ))}
              {p.profile !== 'ignore' && (
                <div className="fields mt">
                  <F
                    l="Interval · seconds"
                    opts={[30, 60, 300, 900]}
                    v={p.intervalSeconds}
                    set={(x) => change({ ...p, intervalSeconds: +x })}
                  />
                  <F
                    l="Consecutive failures"
                    opts={[1, 2, 3, 5, 10]}
                    v={p.failures}
                    set={(x) => change({ ...p, failures: +x })}
                  />
                </div>
              )}
              <T
                l="Trusted device"
                d="Keep trust separate from availability."
                v={p.trusted}
                set={(trusted) => change({ ...p, trusted })}
              />
              <T
                l="Maintenance mode"
                d="Pause alerts while continuing checks. Inventory maintenance also applies."
                v={p.maintenance}
                set={(maintenance) => change({ ...p, maintenance })}
              />
              <div className="fl mt wrap">
                <B
                  main
                  onClick={() =>
                    run(async () => {
                      change(await api('/devices/' + d.id + '/policy', 'PATCH', p));
                      return 'Preferences saved';
                    })
                  }
                >
                  Save preferences
                </B>
                <B
                  onClick={async () => {
                    const x = await api('/snapshot').catch(() => null);
                    if (x) {
                      load(x);
                      change(x.devices.find((y) => y.id === d.id)?.policy);
                    }
                  }}
                >
                  Reload saved
                </B>
              </div>
            </P>
            <div className="pile">
              <P l={d.name}>
                {list(checks(d.id))}
                <div className="mt">{add}</div>
              </P>
              <P l="Alert delivery">
                {s.admin&&row(Bell, 'Routing rules', s.providers.length + ' destinations', () => go(5))}
              </P>
            </div>
          </div>
        );
      case 3:
        return !devices.length ? (
          empty
        ) : !draft ? null : (
          <div className="split">
            <P
              l={draft.id ? 'Edit monitor' : 'New service'}
              r={
                <button
                  className="tx"
                  onClick={() => {
                    if (confirmLeave(dirty)) editor();
                  }}
                >
                  Start new
                </button>
              }
            >
              <div className="fields">
                <F l="Monitor name" {...field('name')} />
                {deviceSelect(draft.deviceID, field('deviceID').set)}
              </div>
              <div className="providers mt">
                {Object.keys(kinds).map((k) => (
                  <button
                    key={k}
                    disabled={k === 'docker' && !s.docker}
                    className={'pick ' + (draft.kind === k ? 'active' : '')}
                    onClick={() =>
                      edit({
                        ...draft,
                        kind: k,
                        target: k === 'ping' ? host(draft.deviceID)?.ip || '' : '',
                        condition: k === 'tls' ? '14' : '',
                      })
                    }
                  >
                    {kinds[k]}
                  </button>
                ))}
              </div>
              <div className="pile mt">
                {draft.kind === 'heartbeat' ? (
                  <div className="slab">
                    A new heartbeat issues a bearer token once. Send a POST before each interval expires.
                  </div>
                ) : (
                  <F
                    l={
                      {
                        tcp: 'Port on linked device',
                        ping: 'Hostname or IPv4',
                        dns: 'Name to resolve using the linked device',
                        tls: 'Hostname · port 443',
                        docker: 'Local container name',
                      }[draft.kind] || 'URL · no credentials or query parameters'
                    }
                    {...field('target')}
                  />
                )}
                {['keyword', 'tls', 'json'].includes(draft.kind) && (
                  <F
                    l={
                      {
                        tls: 'Minimum days remaining',
                        keyword: 'Required text',
                        json: 'JSON path=value · e.g. status=ok',
                      }[draft.kind]
                    }
                    {...field('condition')}
                  />
                )}
                <b>Check profile</b>
                <Tabs
                  opts={['Sensitive', 'Standard', 'Tolerant']}
                  v={['Sensitive', 'Standard', 'Tolerant'].find(
                    (_, i) => draft.intervalSeconds === [30, 60, 120][i] && draft.failures === [2, 3, 5][i],
                  )}
                  set={(v) => {
                    const i = ['Sensitive', 'Standard', 'Tolerant'].indexOf(v);
                    edit({
                      ...draft,
                      intervalSeconds: [30, 60, 120][i],
                      failures: [2, 3, 5][i],
                      slowMs: draft.slowMs ? [500, 1000, 2000][i] : 0,
                    });
                  }}
                />
                <div className="fields">
                  <F l="Interval · seconds" {...field('intervalSeconds', true)} />
                  <F l="Consecutive failures" {...field('failures', true)} />
                </div>
                {select(
                  'Suppress alerts when parent is down',
                  draft.parentID,
                  [{ id: '', name: 'None' }, ...entries.filter((x) => x.id !== draft.id)],
                  (x) => field('parentID').set(x || null),
                )}
              </div>
              {draft.kind !== 'heartbeat' && (
                <>
                  <T
                    l="Slow response warning"
                    d="Successful checks still count towards uptime."
                    v={draft.slowMs === '' || !!draft.slowMs}
                    set={(v) => field('slowMs').set(v ? 1000 : 0)}
                  />
                  {(draft.slowMs === '' || !!draft.slowMs) && (
                    <label className="field">
                      Warn above (ms)
                      <input
                        type="number"
                        min="1"
                        max="600000"
                        value={draft.slowMs}
                        onChange={(e) => field('slowMs').set(e.target.value)}
                      />
                    </label>
                  )}
                </>
              )}
              <Windows key={draft.id || 'new'} windows={draft.windows} set={field('windows').set} />
              <T l="Critical service" {...field('critical')} />
              <T l="Enabled" {...field('enabled')} />
            </P>
            <P l="Check preview" r={<Chip>{kinds[draft.kind]}</Chip>}>
              <div className="slab">
                <b>{draft.name || 'New service'}</b>
                <br />
                {host(draft.deviceID)?.ip} · Every {draft.intervalSeconds} seconds
                <br />
                Alert after {draft.failures} failures
              </div>
              <div className="pile mt">
                {draft.kind !== 'heartbeat' && (
                  <B
                    onClick={() =>
                      run(async () => {
                        const r = await api('/services/test', 'POST', draft);
                        return r.detail + ' · ' + (r.responseMs ?? '—') + ' ms';
                      })
                    }
                  >
                    Run check now
                  </B>
                )}
                <B
                  main
                  onClick={() =>
                    run(async () => {
                      const r = await api(
                        '/services' + (draft.id ? '/' + draft.id : ''),
                        draft.id ? 'PATCH' : 'POST',
                        { ...draft, slowMs: Number(draft.slowMs || 0) },
                      );
                      if (r.secret)
                        secret('POST /api/heartbeat/' + r.id + ' · Authorization: Bearer ' + r.secret);
                      history(r);
                      return 'Monitor saved';
                    })
                  }
                >
                  Save monitor
                </B>
                {draft.id && (
                  <B
                    onClick={() =>
                      confirm('Delete this monitor and its history?') &&
                      run(async () => {
                        await api('/services/' + draft.id, 'DELETE', { revision: draft.revision });
                        go(0);
                        return 'Monitor deleted';
                      })
                    }
                  >
                    Delete monitor
                  </B>
                )}
              </div>
            </P>
          </div>
        );
      case 4:
        return !m ? (
          noChecks
        ) : (
          <div className="pile">
            {select('Service', m.id, entries, selectService)}
            <div className="split">
              <Chart id={m.id} stamp={m.checkedAt} />
              <P l="Latest result" r={state(m)}>
                <div className="slab">
                  {m.responseMs != null && m.responseMs + ' ms · '}
                  {m.detail || 'No result yet'} · {date(m.checkedAt)}
                </div>
                {m.windows?.map((w, i) => (
                  <p key={i} className="mut">
                    Maintenance · {date(w.start)} – {date(w.end)} {w.weekly ? '· Weekly' : ''}
                  </p>
                ))}
                {host(m.deviceID) &&
                  row(Server, host(m.deviceID).name, host(m.deviceID).ip, () => device(host(m.deviceID)))}
                {canPage(3)&&!m.automatic && row(Settings, 'Edit monitor', kinds[m.kind], () => editor(m))}
                {incidents
                  .filter((i) => i.serviceID === m.id)
                  .slice(0, 5)
                  .map(issue)}
              </P>
            </div>
          </div>
        );
      case 5:
        return <Provider s={s} run={run} mark={mark} />;
      case 6:
        return !incident ? (
          <P l="Incidents">
            <div className="slab">
              {incidentID ? 'This incident is no longer available.' : 'No incidents recorded.'}
              {incidentID && (
                <button className="tx" onClick={() => focus('')}>
                  View recent incidents
                </button>
              )}
            </div>
          </P>
        ) : (
          <div className="split">
            <div className="pile">
              <P
                l={incident.name}
                r={<Chip c={incident.state === 'open' ? 'bad' : 'good'}>{incident.state}</Chip>}
              >
                <p className="mut">
                  {incident.slow ? 'Slow response' : 'Service incident'} ·{' '}
                  {elapsed((Date.parse(incident.resolvedAt) || Date.now()) - Date.parse(incident.openedAt))} ·{' '}
                  {date(incident.openedAt)}
                </p>
                {(s.admin||s.editor)&&incident.state === 'open' && (
                  <div className="fl wrap">
                    {[
                      'acknowledge',
                      Date.parse(incident.silencedUntil) > Date.now() ? 'resume' : 'silence',
                    ].filter(action=>s.admin||action==='acknowledge').map((action) => (
                      <B
                        key={action}
                        main={action === 'acknowledge'}
                        disabled={action === 'acknowledge' && incident.acknowledgedAt}
                        onClick={() =>
                          run(() =>
                            api('/incidents/' + incident.id + '/actions', 'POST', {
                              revision: incident.revision,
                              action,
                              silencedUntil: new Date(Date.now() + 3600000).toISOString(),
                            }),
                          )
                        }
                      >
                        {action === 'acknowledge'
                          ? incident.acknowledgedAt
                            ? 'Acknowledged'
                            : 'Acknowledge'
                          : action === 'resume'
                            ? 'Resume alerts'
                            : 'Silence 1 hour'}
                      </B>
                    ))}
                  </div>
                )}
                {services.some((x) => x.id === incident.serviceID) &&
                  row(LineChart, 'Service history', 'View checks', () => history({ id: incident.serviceID }))}
              </P>
              <P l="Incident timeline">
                {incident.events.map((e, i) => (
                  <div key={i} className="timeline">
                    <span className="ic sm">
                      <Activity size={16} />
                    </span>
                    <div>
                      <b>{e.message}</b>
                      <div className="mut">{date(e.at)}</div>
                    </div>
                  </div>
                ))}
              </P>
            </div>
            <P l="All incidents">{incidents.map(issue)}</P>
          </div>
        );
      case 7:
        return <Pages s={s} run={run} />;
      case 8:
        return <Importer run={run} />;
    }
  }
  const content = (
    <>
      {' '}
      <div className="heading bt wrap">
        <div>
          <h1>
            {
              [
                'Monitoring overview',
                'Network Watch',
                'Device monitoring',
                'Service monitor',
                'Service history',
                'Notifications',
                'Incident details',
                'Status pages',
                'Import from Uptime Kuma',
              ][page]
            }
          </h1>
          <p className="hint">{page === 0 ? 'Last refreshed · ' + date(s?.observedAt) : desc[page]}</p>
        </div>
        {canPage(3)&&[0, 1].includes(page) && add}
      </div>
      {beat && (
        <div className="notice warn mt" style={{ overflowWrap: 'anywhere' }}>
          Save this token now. It is shown once. {beat}{' '}
          <button className="tx" onClick={() => secret('')}>
            Dismiss
          </button>
        </div>
      )}
      {s ? (
        <fieldset disabled={busy} style={{ minWidth: 0 }}>
          {body()}
        </fieldset>
      ) : (
        !error && 'Loading…'
      )}
      {(busy || message || error) && (
        <div
          role="status"
          className={'notice mt ' + (error ? 'bad' : 'good')}
          style={{ position: 'sticky', bottom: 10, zIndex: 2 }}
        >
          {busy ? 'Working…' : error || message}{' '}
          {!busy && (
            <button
              className="tx"
              onClick={() => {
                notify('');
                fail('');
                refresh();
              }}
            >
              Dismiss
            </button>
          )}
        </div>
      )}
    </>
  );
  if (embedded) return content;
  return (
    <Workspace
      title="Monitoring"
      backLabel={backLabel}
      sections={[
        ...sections.filter(x=>canPage(x.id)),
        { id: 'review', group: 'Discovery', label: 'Device trust', icon: Shield },
        { id: 'dependencies', group: 'Discovery', label: 'Dependencies', icon: Activity },
      ].filter(item=>s?.admin||typeof item.id!=='string')}
      active={page}
      select={(i) => {
        if (i !== 9 && !confirmLeave(dirty)) return false;
        if (typeof i === 'string') return openWorkspace('discovery', i, true);
        nav(i);
      }}
      onClose={onClose}
      dark={dark}
      toggle={toggle}
      tools={
        <button aria-label="Refresh" onClick={refresh}>
          <RefreshCw size={17} />
        </button>
      }
    >
      {content}
    </Workspace>
  );
}
