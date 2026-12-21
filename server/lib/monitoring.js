'use strict';
const { db, dbGet, dbSet, DB_PATH } = require('./db');
const { randomUUID, createHash } = require('node:crypto');
const { isIPv4 } = require('node:net');
const { valid, validate, probe, ranges } = require('./monitorChecks');
const { seal, open } = require('./registrar');
const { deliver, quiet, checkDestination } = require('./monitorDelivery');
const rules = require('./alertRules');
const { alertText } = require('./alertText.mjs');
const iso = () => new Date().toISOString();
const hash = (x) => createHash('sha256').update(x).digest('hex');
const store = 'monitoring_v1',
  keyFile = DB_PATH + '.registrar-key';
const get = () =>
  dbGet(store) || {
    policies: {},
    services: [],
    incidents: [],
    providers: [],
    revision: 0,
    page: { title: 'Service status', aliases: [], notice: '', published: false, slug: randomUUID() },
  };
const save = (s) => dbSet(store, s);
const revision = (a, b) => valid(a.revision === b.revision, 'Changed elsewhere. Refresh before saving.', 409);
const find = (list, id) => {
  const a = list.find((x) => x.id === id);
  valid(a, 'Item no longer available', 404);
  return a;
};
function devices(s) {
  return (dbGet('ip_data') || [])
    .filter((x) => isIPv4(x.ip) && !['Free', 'Reserved'].includes(x.assetName))
    .map((x) => {
      const networkId = String(x.networkId || 'default');
      const id = hash(JSON.stringify([networkId, x.ip, x.mac?.trim?.().toLowerCase() || ''])).slice(0, 24);
      const policy = s.policies[id] || {
        revision: 0,
        profile: 'ignore',
        trusted: false,
        maintenance: false,
        intervalSeconds: 60,
        failures: 3,
      };
      return {
        id,
        networkId,
        ip: x.ip,
        name: x.assetName || x.hostname || x.ip,
        policy,
        maintenance: !!(policy.maintenance || x.maintenance),
      };
    });
}
function configure(s, deviceID, b) {
  const d = find(devices(s), deviceID);
  revision(d.policy, b);
  const p = { ...d.policy };
  for (const k of Object.keys(p)) if (Object.hasOwn(b, k)) p[k] = b[k];
  valid(
    ['always', 'intermittent', 'ignore'].includes(p.profile) &&
      typeof p.trusted === 'boolean' &&
      typeof p.maintenance === 'boolean',
  );
  const id = 'presence-' + d.id,
    old = s.services.find((x) => x.id === id);
  const m = {
    ...old,
    id,
    name: d.name.slice(0, 80),
    kind: 'ping',
    target: d.ip,
    automatic: true,
    deviceID,
    intervalSeconds: p.intervalSeconds,
    failures: p.failures,
    enabled: p.profile !== 'ignore',
    parentID: null,
    revision: ++p.revision,
  };
  validate(m);
  s.policies[deviceID] = p;
  if (old) Object.assign(old, m);
  else if (m.enabled) {
    valid(s.services.length < 500, 'Monitor limit reached');
    s.services.push(m);
  }
  if (p.profile !== 'always') close(s, m, 'Device alerts disabled');
  return p;
}
function duplicate(a, b) {
  return (
    a.id !== b.id &&
    !a.automatic &&
    a.kind === b.kind &&
    a.deviceID === b.deviceID &&
    a.target === b.target &&
    a.condition === b.condition
  );
}
function prepare(s, b, old) {
  const m = { id: old?.id || randomUUID(), revision: (old?.revision || 0) + 1 };
  if (old) {
    valid(!old.automatic);
    revision(old, b);
  }
  for (const k of [
    'name',
    'deviceID',
    'kind',
    'target',
    'condition',
    'intervalSeconds',
    'failures',
    'parentID',
    'enabled',
    'critical',
    'slowMs',
    'windows',
  ])
    m[k] = Object.hasOwn(b, k) ? b[k] : old?.[k];
  m.windows = rules.schedule(m.windows ?? []);
  m.slowMs ??= 0;
  valid(
    Number.isInteger(m.slowMs) && m.slowMs >= 0 && m.slowMs <= 600000,
    'Choose a response limit between 0 and 600000 ms',
  );
  if (m.kind === 'heartbeat') m.slowMs = 0;
  m.target ??= '';
  m.condition ??= '';
  m.parentID ??= null;
  m.critical ??= false;
  valid(typeof m.condition === 'string' && typeof m.critical === 'boolean');
  if (m.kind === 'heartbeat') m.target = '';
  validate(m);
  if (['http', 'https', 'json', 'keyword'].includes(m.kind)) m.target = new URL(m.target).href;
  if (!['json', 'keyword', 'tls'].includes(m.kind)) m.condition = '';
  const d = find(devices(s), m.deviceID);
  if (m.parentID !== null) {
    const seen = new Set([m.id]);
    for (let parent = m.parentID; parent != null; parent = find(s.services, parent).parentID) {
      valid(!seen.has(parent), 'Parent checks cannot form a loop');
      seen.add(parent);
    }
  }
  valid(!s.services.some((x) => duplicate(x, m)), 'Already monitored', 409);
  if (m.kind === 'heartbeat') {
    m.beatHash = old?.beatHash;
    m.beatAt = old?.beatAt;
    if (!m.beatHash) {
      m.secret = randomUUID();
      m.beatHash = hash(m.secret);
    }
  }
  return { m, d };
}
function put(s, b, old) {
  const { m } = prepare(s, b, old);
  const { secret, ...saved } = m;
  if (old) {
    if (['deviceID', 'kind', 'target', 'condition', 'enabled'].every((k) => old[k] === saved[k])) {
      Object.assign(old, saved);
      return { id: old.id, revision: old.revision };
    }
    close(s, old, 'Monitor reconfigured');
    s.services[s.services.indexOf(old)] = saved;
  } else {
    valid(s.services.length < 500, 'Monitor limit reached');
    s.services.push(saved);
  }
  saved.createdAt = iso();
  return { id: m.id, revision: m.revision, secret };
}
function view(m, admin) {
  const { beatHash, beatAt, target, condition, ...out } = m;
  return {
    ...out,
    scheduledMaintenance: rules.maintenance(m),
    state: !m.enabled ? 'paused' : m.state || 'pending',
    responseMs: m.responseMs ?? null,
    checkedAt: m.checkedAt || null,
    ...(admin ? { target, condition } : {}),
  };
}
const providerView = (p) => ({ kind: p.kind, rule: p.rule, lastResult: p.lastResult });
function snapshot(s, admin) {
  return {
    observedAt: iso(),
    devices: devices(s),
    services: s.services.map((m) => view(m, admin)),
    incidents: s.incidents.map(({ accepted, grouped, ...incident }) => incident),
    admin,
    ...(admin
      ? {
          revision: s.revision,
          page: s.page,
          providers: s.providers.map(providerView),
          docker: process.env.IP_MANAGER_DOCKER_CHECKS === '1',
        }
      : {}),
  };
}
function event(i, message) {
  i.events.unshift({ at: iso(), message });
  i.events.length = Math.min(40, i.events.length);
  i.revision++;
}
const active = (s, m) => s.incidents.find((i) => i.serviceID === m.id && i.state === 'open');
function close(s, m, message) {
  const i = active(s, m);
  if (!i) return;
  i.state = 'resolved';
  i.resolvedAt = iso();
  event(i, message);
  return i;
}
function action(s, id, b) {
  const i = find(s.incidents, id);
  revision(i, b);
  valid(i.state === 'open', 'Incident has closed', 409);
  if (b.action === 'acknowledge') i.acknowledgedAt = iso();
  else if (b.action === 'resume') i.silencedUntil = null;
  else {
    valid(
      b.action === 'silence' &&
        Date.parse(b.silencedUntil) > Date.now() &&
        Date.parse(b.silencedUntil) <= Date.now() + 30 * 86400000,
      'Silence must end within 30 days',
    );
    i.silencedUntil = new Date(b.silencedUntil).toISOString();
  }
  event(
    i,
    { acknowledge: 'Acknowledged', resume: 'Alerts resumed', silence: 'Reminders silenced' }[b.action],
  );
  return i;
}
db.exec(
  'CREATE TABLE IF NOT EXISTS monitor_samples (service TEXT, t INTEGER, state TEXT, ms INTEGER, PRIMARY KEY(service,t)) WITHOUT ROWID',
);
// Retain one week at full precision. Keep counts for longer ranges without
// retaining a year of per-minute rows on small LXC volumes.
db.exec(`CREATE INDEX IF NOT EXISTS monitor_age ON monitor_samples(t);
CREATE TABLE IF NOT EXISTS monitor_hours(
service TEXT, t INTEGER, good INTEGER, failures INTEGER, n INTEGER, duration REAL, measured INTEGER,
PRIMARY KEY(service,t)) WITHOUT ROWID`);
const compact = db.transaction((now) => {
  const cutoff = Math.floor((now - 604800000) / 3600000) * 3600000;
  db.prepare(
    `INSERT OR REPLACE INTO monitor_hours
 SELECT service,CAST(t/3600000 AS INTEGER)*3600000,sum(state='up'),sum(state='down'),count(*),sum(ms),count(ms)
 FROM monitor_samples WHERE t<? GROUP BY service,CAST(t/3600000 AS INTEGER)`,
  ).run(cutoff);
  db.prepare('DELETE FROM monitor_samples WHERE t<?').run(cutoff);
  db.prepare('DELETE FROM monitor_hours WHERE t<?').run(now - 31536000000);
});
function history(id, range) {
  valid(Object.hasOwn(ranges, range), 'Invalid time range');
  const from = Date.now() - ranges[range] * 1000;
  const rows = db
    .prepare(
      `SELECT max(t) t,sum(duration)*1.0/nullif(sum(measured),0) ms,sum(measured) measured,sum(failures) failures,sum(n) n,sum(good) good FROM (
 SELECT t,ms duration,ms IS NOT NULL measured,state='down' failures,1 n,state='up' good FROM monitor_samples WHERE service=? AND t>=?
 UNION ALL SELECT t,duration,measured,failures,n,good FROM monitor_hours WHERE service=? AND t>=?
 ) GROUP BY CAST((t-?)/? AS INTEGER) ORDER BY t`,
    )
    .all(id, from, id, from, from, Math.ceil((ranges[range] * 1000) / 200));
  const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
  const failures = sum('failures'),
    up = sum('good');
  return {
    range,
    total: sum('n'),
    meanMs: sum('measured')
      ? Math.round(rows.reduce((a, r) => a + r.ms * r.measured, 0) / sum('measured'))
      : null,
    failures,
    uptime: up + failures ? +((100 * up) / (up + failures)).toFixed(3) : null,
    samples: rows.map((r) => ({
      at: new Date(r.t).toISOString(),
      state: r.failures ? 'down' : r.good ? 'up' : 'unknown',
      responseMs: r.ms == null ? null : Math.round(r.ms),
    })),
  };
}
function suppressed(s, m) {
  const seen = new Set();
  while (m.parentID && !seen.has(m.id)) {
    seen.add(m.id);
    m = s.services.find((p) => p.id === m.parentID);
    if (!m || !m.enabled) break;
    if (m.state === 'down') return true;
  }
  return false;
}
function record(s, m, d, result) {
  Object.assign(m, result, { checkedAt: iso() });
  db.prepare('INSERT OR REPLACE INTO monitor_samples VALUES (?,?,?,?)').run(
    m.id,
    Date.now(),
    m.state,
    m.responseMs,
  );
  const paused = d.maintenance || rules.maintenance(m);
  const slow = !!(m.slowMs && m.state === 'up' && m.responseMs > m.slowMs);
  const changedType = !!m.slow !== slow;
  m.slow = slow;
  if (changedType) m.misses = 0;
  m.misses = slow || m.state === 'down' ? (m.misses || 0) + 1 : 0;
  if (m.state === 'up' && !slow) {
    const i = close(s, m, 'Recovered');
    if (i && !paused && !i.suppressed && !(Date.parse(i.silencedUntil) > Date.now()))
      {require('./inbox').push('Recoveries',m.name+' recovered','Back online after '+Math.max(1,Math.round((Date.now()-Date.parse(i.openedAt))/60000))+' min.')
      return { i, type: 'recovery' };}
    return;
  }
  if (m.misses < m.failures || paused || (m.automatic && d.policy.profile !== 'always')) return;
  let i = active(s, m);
  if (!i) {
    i = {
      id: randomUUID(),
      revision: 0,
      serviceID: m.id,
      name: m.name,
      state: 'open',
      openedAt: iso(),
      slow,
      acknowledgedAt: null,
      silencedUntil: null,
      resolvedAt: null,
      events: [],
    };
    event(i, slow ? 'Slow response · ' + m.responseMs + ' ms' : 'Opened · ' + m.detail);
    s.incidents.unshift(i);
    if(!suppressed(s,m))require('./inbox').push('Monitoring',m.name+(slow?' is responding slowly':' is offline'),m.detail);
    let resolved = 0;
    s.incidents = s.incidents.filter((x) => x.state === 'open' || ++resolved <= 200);
  }
  if (!i.slow && slow) {
    i.slow = true;
    event(i, 'Responding slowly');
  }
  if (i.slow && m.state === 'down') {
    i.slow = false;
    i.sent = {};
    event(i, 'Service stopped responding');
  }
  if (i.acknowledgedAt || Date.parse(i.silencedUntil) > Date.now()) return;
  const muted = suppressed(s, m);
  if (i.suppressed !== muted) {
    if (muted || i.suppressed) event(i, muted ? 'Parent down · delivery paused' : 'Parent recovered');
    i.suppressed = muted;
  }
  if (!muted) return { i, type: 'failure' };
}
// Only the signed-in notification editor needs subscription details.
function destination(p) {
  const result = { kind: p.kind, name: p.name || (p.kind === 'ntfy' ? 'IP Manager' : p.kind) };
  if (p.kind !== 'ntfy') return result;
  try {
    const data = JSON.parse(open(keyFile, 'monitor:' + p.kind, p.data));
    checkDestination(data);
    return { ...result, server: data.server, topic: data.topic, hasToken: !!data.token };
  } catch {
    return { ...result, locked: true };
  }
}
function provider(s, b) {
  revision(s, b);
  const { kind, rule: r } = b;
  const old = s.providers.find((x) => x.kind === kind);
  valid(
    r &&
      ['all', 'critical', 'recovery'].includes(r.route) &&
      [0, 15, 30, 60].includes(r.repeat) &&
      [r.start, r.end].every((h) => Number.isInteger(h) && h >= 0 && h <= 23) &&
      ['quiet', 'daily', 'recover', 'override'].every((k) => typeof r[k] === 'boolean'),
  );
  const rule = {
    ...rules.options(r, old?.rule),
    route: r.route,
    repeat: r.repeat,
    start: r.start,
    end: r.end,
    quiet: r.quiet,
    daily: r.daily,
    recover: r.recover,
    override: r.override,
  };
  let data = old?.data;
  if (!b.reuse) {
    const p = { kind };
    for (const k of ['server', 'token', 'user', 'topic', 'sender']) p[k] = b[k] ?? '';
    checkDestination(p);
    data = seal(keyFile, 'monitor:' + kind, JSON.stringify(p));
  }
  valid(data, 'Set up the destination first');
  const name = b.name ?? old?.name ?? '';
  valid(typeof name === 'string' && name.length <= 60, 'Use a name up to 60 characters');
  const row = { ...(b.reuse ? old : {}), kind, rule, data, name: name.trim() };
  s.providers = s.providers.filter((x) => x.kind !== kind).concat(row);
  s.revision++;
  return providerView(row);
}
async function send(p, text, urgent, category = 'Monitoring') {
  let ok = false;
  try {
    await deliver(JSON.parse(open(keyFile, 'monitor:' + p.kind, p.data)), text, urgent);
    ok = true;
  } catch {}
  const s = get(),
    current = s.providers.find((x) => x.kind === p.kind && x.data === p.data);
  if (current) {
    current.lastResult = { ok, at: iso() };
    dbSet(
      'delivery_log',
      [{ ...current.lastResult, kind: p.kind, category }, ...(dbGet('delivery_log') || [])].slice(0, 100),
    );
    save(s);
  }
  return ok;
}
function dispatch(s, m, { i, type }) {
  const now = new Date(),
    recovery = type === 'recovery';
  for (const p of s.providers) {
    const r = p.rule;
    if (
      (r.route === 'critical' && !m.critical) ||
      (!recovery && r.route === 'recovery') ||
      (recovery && !r.recover && r.route !== 'recovery') ||
      (quiet(r, now.getHours()) && !(r.override && m.critical))
    )
      continue;
    const id = hash(p.data),
      accepted = i.accepted?.[p.kind] === id;
    const recent =
      r.group && !m.critical
        ? s.incidents.filter((x) => x.serviceID === m.id && +now - Date.parse(x.openedAt) < 600000)
        : [];
    const group = recent.length >= 3 && !(recovery && accepted);
    if (group && recent.some((x) => x.grouped?.[p.kind]) && !(recovery && accepted)) continue;
    if (recovery && !accepted && !group && !(r.route === 'recovery' && rules.ready(r, m, i, +now))) continue;
    if (!recovery && !rules.ready(r, m, i, +now)) continue;
    const last = i.sent?.[p.kind];
    if (!recovery && last && (!r.repeat || now - last < r.repeat * 60000)) continue;
    i.sent ??= {};
    i.sent[p.kind] = +now;
    if (group) {
      i.grouped ??= {};
      i.grouped[p.kind] = true;
    }
    const card = alertText(
      { hideIP: true, ...r },
      m,
      i,
      devices(s).find((x) => x.id === m.deviceID)?.ip,
      group ? 'group' : type,
      +now,
    );
    // Persist the attempt before a fast failure can update the delivery log.
    void Promise.resolve()
      .then(() => send(p, card, !!m.critical && !recovery))
      .then((ok) => {
        const next = get(),
          inc = next.incidents.find((x) => x.id === i.id);
        if (!inc) return;
        event(inc, p.kind + (ok ? ' accepted delivery' : ' delivery failed'));
        if (ok && !recovery) {
          inc.accepted ??= {};
          inc.accepted[p.kind] = id;
          inc.notified = true;
        }
        if (!ok) {
          if (inc.sent) delete inc.sent[p.kind];
          if (inc.grouped) delete inc.grouped[p.kind];
        }
        save(next);
      });
  }
}
let busy = false,
  pruned = 0;
async function tick(check = probe) {
  if (busy) return;
  busy = true;
  try {
    const s = get(),
      now = new Date();
    if (+now - pruned > 3600000) {
      compact(+now);
      pruned = +now;
    }
    if(now.getHours()===8 && dbGet('inbox_digest')!==now.toDateString()){
      dbSet('inbox_digest',now.toDateString())
      require('./inbox').push('Reports','Daily summary',s.services.filter(m=>m.enabled&&m.state==='up').length+' services up · '+s.incidents.filter(i=>i.state==='open').length+' open incidents')
    }
    for (const p of s.providers)
      if (
        p.rule.daily &&
        now.toTimeString().slice(0, 5) >= (p.rule.reportTime || '08:00') &&
        now.getHours() === Number((p.rule.reportTime || '08:00').slice(0, 2)) &&
        p.digest !== now.toDateString()
      ) {
        p.digest = now.toDateString();
        save(s);
        void send(p, rules.report(s, p.rule, dbGet, +now), false);
      }
    if (!s.services.length) return;
    const hosts = devices(s);
    const due = s.services
      .filter(
        (m) =>
          m.enabled &&
          !(
            m.kind === 'heartbeat' &&
            !m.beatAt &&
            now - Date.parse(m.createdAt) < m.intervalSeconds * 1000
          ) &&
          (!m.checkedAt || now - Date.parse(m.checkedAt) >= m.intervalSeconds * 1000),
      )
      .sort((a, b) => (Date.parse(a.checkedAt) || 0) - (Date.parse(b.checkedAt) || 0))
      .slice(0, 24);
    // Complete a batch before evaluating children, irrespective of response order.
    const results = [];
    async function worker() {
      while (due.length) {
        const m = due.shift(),
          d = hosts.find((x) => x.id === m.deviceID);
        const result = d
          ? await check(m, d.ip)
          : { state: 'unknown', detail: 'Device removed', responseMs: null };
        results.push({ m, result });
      }
    }
    await Promise.all(Array.from({ length: 4 }, worker));
    if (!results.length) return;
    const fresh = get(),
      latest = devices(fresh),
      pending = [];
    const accepted = results.flatMap(({ m, result }) => {
      const current = fresh.services.find((x) => x.id === m.id);
      if (!current || current.revision !== m.revision || current.beatAt !== m.beatAt) return [];
      current.state = result.state;
      return [{ current, result }];
    });
    db.transaction(() => {
      for (const { current, result } of accepted) {
        const host = latest.find((x) => x.id === current.deviceID);
        const outcome = record(fresh, current, host || { maintenance: true }, result);
        if (outcome) pending.push({ current, outcome });
      }
      save(fresh);
    })();
    for (const { current, outcome } of pending) dispatch(fresh, current, outcome);
    if (pending.length) save(fresh);
  } finally {
    busy = false;
  }
}
module.exports = {
  dispatch,
  compact,
  get,
  save,
  revision,
  find,
  configure,
  prepare,
  put,
  snapshot,
  action,
  history,
  record,
  provider,
  destination,
  send,
  tick,
  hash,
  iso,
  devices,
  duplicate,
  close,
};
