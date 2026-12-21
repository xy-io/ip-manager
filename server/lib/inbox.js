'use strict';
const { dbGet, dbSet } = require('./db');
const { randomUUID } = require('crypto');
const { check } = require('./accounts');
const defaults = {
  Monitoring: true,
  Recoveries: true,
  Discovery: true,
  Domains: true,
  Reports: true,
  Security: true,
  quiet: false,
  from: '22:00',
  to: '07:00',
};
const groups = {
  'device.offline': 'Monitoring',
  'health.down': 'Monitoring',
  'device.online': 'Recoveries',
  'health.up': 'Recoveries',
  'domain.expiring': 'Domains',
  'backup.failed': 'Reports',
  'update.completed': 'Reports',
  'auth.login.failed': 'Security',
  'auth.login.success': 'Security',
  'auth.password_changed': 'Security',
};
function push(category, title, message = '', owner = null, admin = false) {
  try {
    const items = dbGet('activity_feed') || [];
    items.unshift({ id: randomUUID(), at: new Date().toISOString(), category, title, message, owner, admin });
    dbSet('activity_feed', items.slice(0, 500));
  } catch {
    console.warn('Notification history unavailable');
  }
}
function record(event, id) {
  const category = groups[event.type];
  if (!category) return;
  const personal = category === 'Security' && id;
  push(
    category,
    event.message,
    '',
    personal ? id : null,
    !!(!personal && ['Reports', 'Security'].includes(category)),
  );
}
function centre(user, b) {
  const key = 'inbox:' + user.id;
  const state = dbGet(key) || { items: {}, preferences: defaults };
  const items = (dbGet('activity_feed') || []).filter(
    (x) =>
      (!x.owner || x.owner === user.id) &&
      (!x.admin || user.role === 'Administrator') &&
      (!user.createdAt || x.at >= user.createdAt),
  );
  const now = Date.now();
  if (b) {
    const map = {};
    for (const x of items) if (state.items[x.id]) map[x.id] = state.items[x.id];
    if (b.preferences) {
      const p = b.preferences;
      check(
        Object.keys(defaults).every((k) =>
          typeof defaults[k] === 'boolean'
            ? typeof p[k] === 'boolean'
            : typeof p[k] === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(p[k]),
        ),
        'Invalid notification preferences',
      );
      state.preferences = Object.fromEntries(Object.keys(defaults).map((k) => [k, p[k]]));
    } else if (b.action === 'all') {
      for (const x of items) if (state.preferences[x.category]) map[x.id] = { ...map[x.id], read: true };
    } else {
      check(
        items.some((x) => x.id === b.id),
        'Notification no longer available',
        404,
      );
      const v = map[b.id] || {};
      if (b.action === 'snooze') {
        check([0, 15, 60, 1440].includes(b.minutes));
        v.until = b.minutes ? now + b.minutes * 60000 : 0;
        v.read = false;
      } else if (b.action === 'ack') {
        v.ack = !v.ack;
        v.read = true;
        v.until = 0;
      } else {
        check(['read', 'unread'].includes(b.action));
        v.read = b.action === 'read';
        if (!v.read) v.until = 0;
      }
      map[b.id] = v;
    }
    state.items = map;
    dbSet(key, state);
  }
  const p = state.preferences,
    t = new Date().toTimeString().slice(0, 5);
  const quiet = p.quiet && (p.from <= p.to ? t >= p.from && t < p.to : t >= p.from || t < p.to);
  const rows = items
    .filter((x) => p[x.category])
    .map(({ owner, admin, ...x }) => ({
      ...x,
      ...state.items[x.id],
      snoozed: state.items[x.id]?.until > now,
    }));
  return { rows, preferences: p, quiet, unread: rows.filter((x) => !x.read && !x.snoozed).length };
}
module.exports = { push, record, centre };
