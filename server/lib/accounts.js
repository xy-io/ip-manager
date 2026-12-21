'use strict';
const { dbGet, dbSet } = require('./db');
const bcrypt = require('bcryptjs');
const { randomUUID } = require('crypto');
const sessions = require('./sessions');
const { getCredentials, BCRYPT_ROUNDS } = require('./credentials');
const { isDeepStrictEqual } = require('util');
const roles = ['Administrator', 'Editor', 'Read-only'];
const list = () => dbGet('named_accounts') || [];
const primary = () => ({
  ...getCredentials(),
  id: 'owner',
  role: roles[0],
  name: dbGet('owner_name') || getCredentials().username,
});
const users = () => [primary(), ...list()];
function find(id) {
  return id === 'owner' ? primary() : list().find((u) => u.id === id);
}
const lookup = (name) => users().find((u) => u.username.toLowerCase() === String(name).toLowerCase());
const view = ({ id, name, username, role, disabled }) => ({ id, name, username, role, disabled: !!disabled });
const validName = (x) => typeof x === 'string' && /^[\w.-]{1,64}$/.test(x);
const validPassword = (x) => typeof x === 'string' && x.length >= 12 && Buffer.byteLength(x) <= 72;
const check = (ok, message = 'Invalid request', status = 400) => {
  if (!ok) throw Object.assign(new Error(message), { status });
};
function password(user, value) {
  return (
    typeof value === 'string' &&
    !!user &&
    (user.password.startsWith('$2') ? bcrypt.compareSync(value, user.password) : value === user.password)
  );
}
function revoke(id, keys = false) {
  sessions.revoke(id);
  if (keys) {
    const { getApiKeys, setApiKeys } = require('./apikeys');
    setApiKeys(getApiKeys().filter(k => (k.owner || 'owner') !== id));
    dbSet(
      'passkeys',
      passkeys().filter((p) => p.owner !== id),
    );
  }
}
const passkeys = () => dbGet('passkeys') || [];
function manage(actor, id, b, remove = false) {
  const rows = list(),
    u = id ? rows.find((x) => x.id === id) : { id: randomUUID(), createdAt: new Date().toISOString() };
  check(
    actor.role === roles[0] && actor.id !== id && id !== 'owner',
    'You cannot change this account here.',
    403,
  );
  check(u, 'Account no longer exists', 404);
  if (remove) {
    revoke(id, true);
    dbSet(
      'named_accounts',
      rows.filter((x) => x.id !== id),
    );
    for (const key of ['totp_config:', 'inbox:', 'login:']) dbSet(key + id, null);
    return u;
  }
  const { name, username, role, disabled = false } = b;
  check(
    typeof name === 'string' &&
      name.trim() &&
      name.length <= 80 &&
      validName(username) &&
      roles.includes(role) &&
      typeof disabled === 'boolean',
    'Enter a name, valid username and role.',
  );
  check(
    !users().some((v) => v.id !== id && v.username.toLowerCase() === username.toLowerCase()),
    'Username in use',
    409,
  );
  if (!id || b.password) {
    check(validPassword(b.password), 'Use at least 12 characters and at most 72 bytes.');
    u.password = bcrypt.hashSync(b.password, BCRYPT_ROUNDS);
  }
  if (id && (disabled || role !== u.role || b.password || username !== u.username)) revoke(id, !!b.password);
  Object.assign(u, { name: name.trim(), username, role, disabled });
  if (!id) rows.push(u);
  dbSet('named_accounts', rows);
  return u;
}
function attach(req, res, next) {
  const token = req.cookies[sessions.SESSION_COOKIE];
  if (sessions.isValidSession(token)) {
    const u = find(sessions.info(token).owner);
    if (!u || u.disabled) sessions.destroySession(token);
    else req.user = u;
  }
  if (/^\/proxmox\/discover\/?$/i.test(req.path) && req.user && req.user.role !== roles[0])
    return res.sendStatus(403);
  next();
}
const areas = {
  Inventory: /^\/(ips|networks|config|ping-status|service-health|topology|ha\/devices)(\/|$)/,
  Monitoring: /^\/monitoring(\/|$)/,
  Domains: /^\/(?:domains|ha\/domains)(\/|$)/,
};
function allowed(req, u, key) {
  if (!u || u.disabled) return false;
  let path = req.path.toLowerCase().replace(/\/$/, '');
  const read = ['GET', 'HEAD'].includes(req.method);
  if (key) {
    if (key.expiresAt && !(Date.parse(key.expiresAt) > Date.now())) return false;
    if (
      key.area &&
      key.area !== 'All' &&
      !['/health', '/capabilities'].includes(path) &&
      !areas[key.area]?.test(path)
    )
      return false;
    if (/^\/(account|inbox|keys|users|auth|ha\/key)(\/|$)/.test(path)) return false;
  }
  if (u.role === roles[0]) return true;
  if (!key && /^\/(account|inbox)(\/|$)/.test(path)) return true;
  if (read)
    return /^\/(health|capabilities|ips|config|networks|ping-status|service-health|domains|topology|dns-status|proxmox-vm-status|arp-presence\/status|ha\/(devices|summary|domains)|monitoring\/(snapshot|services\/[^/]+\/history))(\/|$)/.test(
      path,
    );
  if (u.role !== roles[1]) return false;
  if (path === '/ips' && req.method === 'PUT') {
    return (
      !key &&
      req.query?.sync === '1' &&
      !Array.isArray(req.body) &&
      isDeepStrictEqual(req.body?.networks, dbGet('networks'))
    );
  }
  if (/^\/monitoring\/incidents\/[^/]+\/actions$/.test(path)) return req.body?.action === 'acknowledge';
  return /^\/(ips(\/[^/]+)?|monitoring\/(devices\/[^/]+\/policy|services(\/[^/]+)?))$/.test(path);
}
function authorize(req, res, next) {
  const key = req.apiKey;
  const u = key ? find(key.owner || 'owner') : req.user;
  if (!allowed(req, u, key))
    return res
      .status(403)
      .json({ error: 'Permission denied', message: 'Your account or API key cannot perform this action.' });
  req.user = u;
  next();
}
module.exports = {
  users,
  find,
  lookup,
  view,
  validName,
  validPassword,
  check,
  password,
  revoke,
  passkeys,
  manage,
  attach,
  allowed,
  authorize,
  areas,
};
