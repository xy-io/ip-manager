const crypto = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { db, dbGet, dbSet } = require('./db');

function validDeadline(value) {
  return value == null || (typeof value === 'string' &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(value) &&
    Number.isFinite(Date.parse(value)));
}

// Never retain an old deadline when a client clears maintenance.
function normaliseMaintenance(row) {
  if (row.maintenance === true || !('maintenanceUntil' in row)) return row;
  const { maintenanceUntil, ...rest } = row;
  return rest;
}

const expireMaintenance = db.transaction((recordEvent, now = Date.now()) => {
  const rows = dbGet('ip_data');
  if (!Array.isArray(rows)) return;
  let changed = false;
  const next = rows.map(row => {
    if (row.maintenance !== true || !(Date.parse(row.maintenanceUntil) <= now)) return row;
    changed = true;
    return { ...row, maintenance: false };
  });
  if (changed) dbSet('ip_data', stampEntries(rows, next, recordEvent));
});

function snapshot() {
  const data = dbGet('ip_data');
  const networks = dbGet('networks');
  const revision = crypto.createHash('sha256').update(JSON.stringify([data, networks])).digest('hex');
  return { data, networks, revision };
}

function stampEntries(previous, rows, recordEvent, req) {
  const key = row => JSON.stringify([row.networkId || 'net-1', row.ip]);
  const old = new Map(previous.map(row => [key(row), row]));
  return rows.map(row => {
    const before = old.get(key(row));
    if (row.maintenance && before?.maintenanceUntil && !('maintenanceUntil' in row)) {
      row = { ...row, maintenanceUntil: before.maintenanceUntil };
    }
    row = normaliseMaintenance(row);
    if (isDeepStrictEqual(before, row)) return before;
    const enabled = row.maintenance === true;
    if (enabled !== (before?.maintenance === true)) {
      recordEvent({
        type: enabled ? 'entry.maintenance.on' : 'entry.maintenance.off',
        message: row.ip + (enabled ? ' entered maintenance' : ' left maintenance'),
        meta: { ip: row.ip }, req,
      });
    }
    const timestamp = Math.max(Date.now(), (Date.parse(before?.lastModified) || 0) + 1);
    return { ...row, lastModified: new Date(timestamp).toISOString() };
  });
}

// Compare and write both collections under one SQLite lock, including initial migration.
const commit = db.transaction((req, recordEvent) => {
  const current = snapshot();
  const { revision, data, networks } = req.body;
  if (current.revision !== revision) return { status: 409, body: current };
  if (!Array.isArray(networks) || !networks.length || networks.some(n => !n?.id) ||
      !Array.isArray(data) || data.some(row => !row?.ip || !validDeadline(row.maintenanceUntil) ||
        ('maintenance' in row && typeof row.maintenance !== 'boolean'))) {
    return { status: 400, body: { error: 'Invalid inventory or network configuration' } };
  }
  dbSet('ip_data', stampEntries(current.data || [], data, recordEvent, req));
  if (!isDeepStrictEqual(current.networks, networks)) {
    dbSet('networks', networks);
    recordEvent({ type: 'config.networks_updated', message: 'Networks updated', req });
  }
  return { status: 200, body: snapshot() };
});

module.exports = { snapshot, commit, stampEntries, validDeadline, normaliseMaintenance, expireMaintenance };
