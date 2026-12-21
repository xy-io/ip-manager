'use strict';
const { db, dbGet, dbSet } = require('./db');
const { normaliseMac: mac, isRandomisedMac } = require('./watch');
const { valid } = require('./monitorChecks');
const M = require('./monitoring');
const key = 'discovery_review_v1';
const defaults = {
  baseline: true,
  excludePrivate: true,
  newDevice: false,
  changed: false,
  failed: false,
  expired: false,
};
const load = () => ({
  rules: { ...defaults },
  decisions: {},
  baselineMac: {},
  seen: [],
  changes: [],
  history: [],
  revision: 0,
  ...dbGet(key),
});
const watching = () => dbGet('watch_config')?.enabled === true;
const ledger = () => (watching() ? dbGet('watch_ledger') || [] : []);
const index = (network, ip) => JSON.stringify([network || 'default', ip]);
function identities(s, m, now = Date.now()) {
  const observations = new Map(),
    claimed = new Set(),
    rows = [];
  const lastSeen=dbGet("last_seen_data")||{};
  const entries = new Map((dbGet('ip_data') || []).map((x) => [index(x.networkId, x.ip), x]));
  for (const x of dbGet('discovery_snapshot')?.lastResults || []) {
    const key = index(x.networkId, x.ip);
    if (mac(x.mac)) observations.set(key, x);
  }
  function add(row, initial) {
    const choice = s.decisions[row.id],
      guestUntil = choice?.until > now ? choice.until : null;
    const chosen = choice?.until && !guestUntil ? null : choice;
    const expected = row.mac || s.baselineMac[row.id];
    const changed = expected && row.observed && expected !== row.observed;
    const mismatch = chosen?.identity && row.observed && chosen.identity !== row.observed;
    const status =
      row.duplicate || mismatch || (changed && chosen?.identity !== row.observed)
        ? 'Suspicious'
        : chosen?.status || initial;
    const token = M.hash(
      JSON.stringify([
        row.id,
        row.ip,
        row.name,
        expected,
        row.observed,
        row.mac,
        row.duplicate,
        row.policyRevision,
        status,
        choice?.revision,
      ]),
    ).slice(0, 24);
    rows.push({ ...row, status, token, guestUntil, previous: chosen?.identity || expected });
  }
  for (const d of M.devices(m)) {
    const address = index(d.networkId, d.ip),
      x = observations.get(address);
    const known = mac(entries.get(address)?.mac),
      observed = mac(x?.mac);
    if (observed) claimed.add(observed);
    add(
      {
        id: d.id,
        ip: d.ip,
        networkId: d.networkId,
        name: d.name,
        managed: true,
        mac: known,
        random: !!observed && isRandomisedMac(observed),
        lastSeen:lastSeen[d.ip]||null,
        observed,
        duplicate: !!x?.duplicate,
        policyRevision: d.policy.revision,
        profile: d.policy.profile,
      },
      d.policy.trusted ? 'Trusted' : 'Known',
    );
  }
  for (const x of ledger()) {
    const observed = mac(x.mac);
    if (!observed || claimed.has(observed)) continue;
    add(
      {
        id: 'watch-' + M.hash(observed).slice(0, 24),
        name: x.name || x.hostname || x.vendor || 'Unknown device',
        ip: x.ips[0],
        managed: false,
        observed,
        random: !!x.random,
        lastSeen: x.lastSeen,
      },
      'Unrecognised',
    );
  }
  return rows;
}
function snapshot(admin) {
  const s = load(),
    m = M.get();
  return {
    revision: s.revision,
    devices: identities(s, m),
    history: s.history,
    watch: watching(),
    baselineAt: s.baselineAt || null,
    ...(admin
      ? {
          rules: s.rules,
          ntfy: m.providers.some((p) => p.kind === 'ntfy'),
          deliveries: dbGet('delivery_log') || [],
        }
      : {}),
  };
}
function decide({ items, status, hours }) {
  valid(
    Array.isArray(items) &&
      items.length &&
      items.length <= 100 &&
      ['Trusted', 'Ignored', 'Guest', 'Reset'].includes(status),
    'Choose 1–100 devices and a review action',
  );
  if (status === 'Guest') valid([4, 24, 168].includes(hours), 'Choose a guest period');
  const s = load(),
    m = M.get(),
    rows = new Map(identities(s, m).map((x) => [x.id, x]));
  const policies = new Map(M.devices(m).map((d) => [d.id, d.policy]));
  const seen = new Set();
  for (const item of items) {
    const d = rows.get(item?.id);
    valid(d && !seen.has(d.id) && d.token === item.token, 'Identity changed. Refresh and review again.', 409);
    seen.add(d.id);
    valid(d.status !== 'Suspicious' || items.length === 1, 'Review changed devices individually');
    valid(!(d.duplicate && status === 'Trusted'), 'Resolve the duplicate address before approving');
    // Changing trust must never create a check, reset incident state or change cadence.
    if (d.managed) {
      const policy = policies.get(d.id);
      m.policies[d.id] = { ...policy, revision: policy.revision + 1, trusted: status === 'Trusted' };
    }
    if (status === 'Reset') delete s.decisions[d.id];
    else
      s.decisions[d.id] = {
        status: status === 'Guest' ? 'Ignored' : status,
        identity: d.observed || d.mac,
        revision: (s.decisions[d.id]?.revision || 0) + 1,
        ...(status === 'Guest' ? { until: Date.now() + hours * 3600000 } : {}),
      };
  }
  db.transaction(() => {
    M.save(m);
    dbSet(key, s);
  })();
  return { updated: items.length };
}
// Existing clients can still edit trust through the monitoring policy endpoint.
function syncPolicy(id, b) {
  if (!Object.hasOwn(b, 'trusted')) return;
  const s = load(),
    c = s.decisions[id];
  if (c && (c.status === 'Trusted') !== b.trusted) {
    delete s.decisions[id];
    dbSet(key, s);
  }
}
function rules({ revision, rules }) {
  const s = load();
  valid(revision === s.revision, 'Rules changed elsewhere. Refresh first.', 409);
  for (const k of Object.keys(defaults)) valid(typeof rules?.[k] === 'boolean', 'Missing rule ' + k);
  s.rules = Object.fromEntries(Object.keys(defaults).map((k) => [k, rules[k]]));
  s.revision++;
  dbSet(key, s);
  return { revision: s.revision };
}
function notify(message) {
  require('./inbox').push('Discovery',message);
  const p = M.get().providers.find((p) => p.kind === 'ntfy');
  if (p)
    void M.send(p, 'Discovery · ' + message, false, 'Discovery').catch(() =>
      console.warn('Discovery delivery failed'),
    );
}
function expire(now = Date.now()) {
  const s = load(),
    expired = Object.keys(s.decisions).filter((id) => s.decisions[id].until <= now);
  if (!expired.length) return;
  for (const id of expired) delete s.decisions[id];
  dbSet(key, s);
  if (s.rules.expired) notify(expired.length + ' guest review period(s) ended');
}
function finish({ ok, manual, results = [], warning = false }, now = M.iso()) {
  const s = load(),
    messages = [],
    run = { at: now, manual, ok, warning, count: ok ? results.length : 0, added: 0, changed: 0 };
  if (ok && watching() && results.length) {
    const rows = identities(s, M.get()),
      old = new Set(s.seen),
      changes = new Set(s.changes);
    const validIds = new Set(rows.map((d) => d.id));
    for (const id of Object.keys(s.decisions)) if (!validIds.has(id)) delete s.decisions[id];
    const active = new Set(results.map((x) => mac(x.mac)));
    for (const id of Object.keys(s.baselineMac)) if (!validIds.has(id)) delete s.baselineMac[id];
    for (const row of rows)
      if (row.managed && row.observed && !row.duplicate) s.baselineMac[row.id] ||= row.observed;
    const candidates = rows.filter(
      (x) =>
        x.observed && active.has(x.observed) && (!s.rules.excludePrivate || !isRandomisedMac(x.observed)),
    );
    const fresh = candidates.filter((x) => x.status === 'Unrecognised' && !old.has(x.id));
    const changed = candidates.filter((x) => x.status === 'Suspicious');
    const alerts = changed.filter((x) => !changes.has(x.id + x.observed));
    run.baseline = !s.baselineAt && s.rules.baseline;
    run.added = fresh.length;
    run.changed = alerts.length;
    if (!run.baseline) {
      if (fresh.length && s.rules.newDevice) messages.push(fresh.length + ' new device(s)');
      if (alerts.length && s.rules.changed) messages.push(alerts.length + ' identity change(s)');
    }
    s.baselineAt ||= now;
    s.seen = rows.filter((x) => old.has(x.id) || active.has(x.observed)).map((x) => x.id);
    s.changes = changed.map((x) => x.id + x.observed);
  }
  if (!ok && s.rules.failed && s.history[0]?.ok !== false) messages.push('Scan failed. Check scan history.');
  s.history = [run, ...s.history].slice(0, 100);
  dbSet(key, s);
  if (messages.length) notify(messages.join(' · '));
}
function clear() {
  const s = load();
  s.baselineMac = {};
  s.seen = [];
  s.changes = [];
  s.baselineAt = null;
  for (const id of Object.keys(s.decisions)) if (id.startsWith('watch-')) delete s.decisions[id];
  dbSet(key, s);
}
function reviewCount() {
  return identities(load(), M.get()).filter(
    (d) => d.status === 'Suspicious' || (d.status === 'Unrecognised' && !d.random),
  ).length;
}
module.exports = { reviewCount, snapshot, decide, rules, finish, clear, expire, syncPolicy };
