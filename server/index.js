// ============================================================
//  IP Address Manager — SQLite API Server
//  Listens on 127.0.0.1:3001 (proxied by Nginx at /api/)
// ============================================================

const express = require('express');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const https = require('https');
const http  = require('http');
const path = require('path');
const fs = require('fs');
const { exec, execFile } = require('child_process');

// Installed version, read once from package.json (the single source of truth).
const APP_VERSION = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')).version || 'unknown';
  } catch {
    return 'unknown';
  }
})();

const app = express();
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

// ── Credentials ───────────────────────────────────────────────────────────────
// See lib/credentials.js — loading, the bcrypt migration, and the live pair.

const {
  BCRYPT_ROUNDS, CREDENTIALS_FILE, reloadCredentials,
  getCredentials, setCredentials, isDefaultCreds,
} = require('./lib/credentials');

// ── Sessions and login rate limiting ──────────────────────────────────────────
// See lib/sessions.js — in-memory session store with sliding expiry, and a
// per-address failed-login throttle.

const {
  SESSION_COOKIE, createSession, isValidSession, destroySession, clearAllSessions,
  loginThrottleStatus, recordLoginFailure, clearLoginFailures,
} = require('./lib/sessions');

// ── Auth middleware ───────────────────────────────────────────────────────────
// Applied to all /api/* routes except /api/auth/*

const { apiError, toEpochSeconds, toSecondsRemaining } = require('./lib/http');
const { getDomains, saveDomains } = require('./lib/domainStore');
const {
  normaliseSubnetToCidr, isValidInterface, buildArpScanArgs, buildDiscoveryScanArgs,
  ipSortKey, sortEntriesByIp, findEntryIndex, haPingStatus, decorateEntry, describeScanFailure,
  inMaintenance, countsAsOffline,
  parseArpScanOutput,
} = require('./lib/net');
const { redactSecrets } = require('./lib/redact');
const twoFactor = require('./lib/twoFactor');
const deviceHistory = require('./lib/deviceHistory');
const { buildTopology, impactOf } = require('./lib/topology');
const mdns = require('./lib/mdns');
const watch = require('./lib/watch');
const pihole = require('./lib/pihole');
const releaseNotes = require('./lib/releaseNotes');

function requireAuth(req, res, next) {
  if (isValidSession(req.cookies[SESSION_COOKIE])) return next();
  // The blanket /api middleware validates API keys and sets req.apiKey before
  // any route handler runs. Honouring it here is what makes key authentication
  // work on the ~48 routes that apply requireAuth directly — without this,
  // a valid key passes the blanket check and is then rejected by the route.
  if (req.apiKey) return next();
  return apiError(res, 401, 'Unauthorised',
    'Sign in, or supply a valid API key in the X-API-Key header.');
}

// ── Default-credentials lockout (safety net) ──────────────────────────────────
// If the live credentials are still admin/admin, every API route except
// /api/auth/* returns 423 Locked until the password is changed.
// This catches old installs that haven't yet migrated away from the default.

function requireNotDefault(req, res, next) {
  if (isDefaultCreds()) {
    return apiError(res, 423, 'Default credentials in use',
      'The default credentials must be changed before the API becomes available. Sign in through a browser to set a new password.');
  }
  next();
}

const accounts = require('./lib/accounts');
const accountRoutes = require('./routes/accounts');
app.use('/api', accounts.attach);
app.use('/api/auth/totp', (req,res,next)=>twoFactor.forUser(req.user?.id,next));
accountRoutes.publicEndpoints(app);
// ── Auth routes (unprotected) ─────────────────────────────────────────────────

app.post('/api/auth/login', (req, res) => {
  // Refuse early when throttled — before the bcrypt comparison, which is the
  // expensive part and would otherwise make this a cheap way to load the CPU.
  const throttled = loginThrottleStatus(req);
  if (throttled) {
    res.setHeader('Retry-After', String(throttled.retryAfterSeconds));
    return apiError(res, 429, 'Too many attempts',
      `Too many failed sign-in attempts. Try again in ${Math.ceil(throttled.retryAfterSeconds / 60)} minute(s).`);
  }

  // Reload credentials on each login attempt so changes to credentials.env
  // take effect without restarting the server
  reloadCredentials();
  const { username, password } = req.body || {};
  if(typeof username!=='string'||typeof password!=='string')return res.status(400).json({error:'Enter your username and password.'});
  const credentials = accounts.lookup(username);
  const matched = accounts.password(credentials || getCredentials(), password);
  if (credentials && !credentials.disabled && matched) {
    req.user = credentials;
    // ── Second factor, when the user has switched it on ──────────────────────
    // The password is re-sent with the code rather than the server holding a
    // half-authenticated state, so there is no partial session to leak or
    // expire. No session cookie is issued until both factors have passed.
    if (twoFactor.forUser(credentials.id, twoFactor.isEnabled)) {
      const { totpCode } = req.body || {};
      if (!totpCode) {
        // Not a failure: the client now knows to ask for a code. Deliberately
        // not counted against the throttle — the password was correct.
        return res.json({ ok: false, totpRequired: true });
      }

      const check = twoFactor.forUser(credentials.id,()=>twoFactor.verifySecondFactor(totpCode));
      if (!check.ok) {
        // A wrong code counts towards the throttle: six digits is only a
        // million possibilities, which is brute-forceable without one.
        recordLoginFailure(req);
        recordEvent({
          type: 'auth.totp.failed',
          message: check.replay
            ? 'Two-factor code rejected — already used'
            : 'Incorrect two-factor code',
          req,
        });
        return apiError(res, 401, 'Incorrect code',
          check.replay
            ? 'That code has already been used. Wait for your authenticator to show the next one.'
            : 'That two-factor code was not correct. You can also enter one of your recovery codes.');
      }

      if (check.usedRecoveryCode) {
        recordEvent({
          type: 'auth.totp.recovery_used',
          message: `Signed in with a recovery code — ${check.recoveryCodesRemaining} remaining`,
          meta: { remaining: check.recoveryCodesRemaining },
          req,
        });
      }

      accountRoutes.signIn(req,res,credentials);

      clearLoginFailures(req);
      recordEvent({ type: 'auth.login.success', message: `Signed in as ${credentials.username} (two-factor)`, req });
      return res.json({
        ok: true,
        mustChangePassword: isDefaultCreds(),
        usedRecoveryCode: check.usedRecoveryCode,
        recoveryCodesRemaining: check.recoveryCodesRemaining,
      });
    }

    accountRoutes.signIn(req,res,credentials);
    // httpOnly prevents JS access; sameSite=strict prevents CSRF

    clearLoginFailures(req);
    recordEvent({ type: 'auth.login.success', message: `Signed in as ${credentials.username}`, req });
    return res.json({ ok: true, mustChangePassword: isDefaultCreds() });
  }
  recordLoginFailure(req);
  recordEvent({
    type: 'auth.login.failed',
    message: `Failed sign-in attempt for "${String(username || '').slice(0, 40)}"`,
    meta: { username: String(username || '').slice(0, 40) },
    req,
  });
  apiError(res, 401, 'Invalid credentials', 'That username and password combination was not recognised.');
});

app.post('/api/auth/logout', (req, res) => {
  const token = req.cookies[SESSION_COOKIE];
  if (token) destroySession(token);
  res.clearCookie(SESSION_COOKIE);
  res.json({ ok: true });
});

app.get('/api/auth/status', (req, res) => {
  const authenticated = isValidSession(req.cookies[SESSION_COOKIE]);
  res.setHeader('X-IP-Manager-Version', APP_VERSION);
  res.json({ authenticated, ...(authenticated ? {user:accounts.view(req.user)} : {}), mustChangePassword: authenticated && isDefaultCreds() });
});

// Change credentials — requires a valid session AND the current password
app.post('/api/auth/change-password', (req, res) => {
  if (!isValidSession(req.cookies[SESSION_COOKIE])) {
    return res.status(401).json({ error: 'Unauthorised' });
  }
  const { currentPassword, newUsername, newPassword } = req.body || {};
  if (!currentPassword || !newUsername || !newPassword) {
    return res.status(400).json({ error: 'currentPassword, newUsername and newPassword are required' });
  }
  // Reload to pick up any manual edits to credentials.env
  const credentials = req.user.id==='owner'?reloadCredentials():req.user;
  if(typeof currentPassword!=='string')return res.status(400).json({error:'Invalid password'});
  const currentMatch = credentials.password.startsWith('$2')
    ? bcrypt.compareSync(currentPassword, credentials.password)
    : currentPassword === credentials.password; // fallback for admin/admin pre-migration path
  if (!currentMatch) {
    return res.status(401).json({ error: 'Current password is incorrect' });
  }
  if (typeof newUsername!=='string'||newUsername!==newUsername.trim() || !newUsername.trim() || /[\r\n=]/.test(newUsername) || typeof newPassword!=='string' || !newPassword.trim() || Buffer.byteLength(newPassword)>72)
    return res.status(400).json({error:'Enter a valid username and password (up to 72 bytes).'});
  if (accounts.users().some(x=>x.id!==req.user.id&&x.username.toLowerCase()===newUsername.trim().toLowerCase()))
    return res.status(409).json({error:'Username in use'});
  if (req.user.id!=='owner'){
    if(!accounts.validPassword(newPassword)||!accounts.validName(newUsername))return res.status(400).json({error:'Choose a valid username and at least 12 password characters.'});
    dbSet('named_accounts',dbGet('named_accounts').map(u=>u.id===req.user.id?{...u,username:newUsername,password:bcrypt.hashSync(newPassword,BCRYPT_ROUNDS)}:u));
    accounts.revoke(req.user.id);
    recordEvent({type:'auth.password_changed',message:'Password changed',req});
    res.clearCookie(SESSION_COOKIE);
    return res.json({ok:true});
  }
  // Hash the new password before writing — disk never stores plaintext from v2.0.0 onwards
  const hashedNew = bcrypt.hashSync(newPassword, BCRYPT_ROUNDS);
  const envFile = CREDENTIALS_FILE;
  const content = `# IP Manager credentials — password is bcrypt-hashed (v2.0.0+)\nIP_MANAGER_USERNAME=${newUsername}\nIP_MANAGER_PASSWORD=${hashedNew}\n`;
  try {
    fs.writeFileSync(envFile, content, 'utf8');
    setCredentials({ username: newUsername, password: hashedNew });
    recordEvent({ type: 'auth.password_changed', message: `Credentials changed (username: ${newUsername})`, req });
    // End sessions for this account only
    accounts.revoke(req.user.id);
    res.clearCookie(SESSION_COOKIE);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Could not write credentials file: ' + err.message });
  }
});



// ── Two-factor authentication ─────────────────────────────────────────────────
// Optional, off by default, and session-only: an API key can never enable,
// disable or inspect it.

// GET /api/auth/totp — current state, with no secrets in the response
app.get('/api/auth/totp', requireAuth, (req, res) => {
  res.json(twoFactor.getStatus());
});

// POST /api/auth/totp/setup — begin enrolment, returns the QR payload
app.post('/api/auth/totp/setup', requireAuth, (req, res) => {
  if (twoFactor.isEnabled()) {
    return apiError(res, 409, 'Already enabled',
      'Two-factor authentication is already on. Turn it off first if you want to enrol a different authenticator.');
  }
  const { secret, uri } = twoFactor.beginSetup(req.user.username);
  recordEvent({ type: 'auth.totp.setup_started', message: 'Two-factor setup started', req });
  res.json({ secret, uri });
});

// POST /api/auth/totp/enable — verify a code, then switch it on
app.post('/api/auth/totp/enable', requireAuth, (req, res) => {
  const { code } = req.body || {};
  const result = twoFactor.completeSetup(code);
  if (!result.ok) return apiError(res, 400, result.error, result.message);

  recordEvent({ type: 'auth.totp.enabled', message: 'Two-factor authentication enabled', req });
  // The recovery codes are returned exactly once and never stored in plaintext.
  res.json({ ok: true, recoveryCodes: result.recoveryCodes });
});

// POST /api/auth/totp/cancel — abandon a half-finished enrolment
app.post('/api/auth/totp/cancel', requireAuth, (req, res) => {
  twoFactor.cancelSetup();
  res.json({ ok: true });
});

// POST /api/auth/totp/disable — requires the account password, not just a session
app.post('/api/auth/totp/disable', requireAuth, (req, res) => {
  const { password } = req.body || {};
  const credentials = req.user.id==='owner'?reloadCredentials():req.user;
  const matches = credentials.password.startsWith('$2')
    ? bcrypt.compareSync(String(password || ''), credentials.password)
    : password === credentials.password;
  if (!matches) {
    return apiError(res, 401, 'Password required',
      'Enter your account password to turn off two-factor authentication.');
  }
  twoFactor.disable();
  recordEvent({ type: 'auth.totp.disabled', message: 'Two-factor authentication disabled', req });
  res.json({ ok: true });
});

// POST /api/auth/totp/recovery-codes — issue a fresh set, invalidating the old
app.post('/api/auth/totp/recovery-codes', requireAuth, (req, res) => {
  const { password } = req.body || {};
  const credentials = req.user.id==='owner'?reloadCredentials():req.user;
  const matches = credentials.password.startsWith('$2')
    ? bcrypt.compareSync(String(password || ''), credentials.password)
    : password === credentials.password;
  if (!matches) {
    return apiError(res, 401, 'Password required', 'Enter your account password to generate new recovery codes.');
  }
  const codes = twoFactor.regenerateRecoveryCodes();
  if (!codes) {
    return apiError(res, 409, 'Not enabled', 'Two-factor authentication is not switched on.');
  }
  recordEvent({ type: 'auth.totp.recovery_regenerated', message: 'Recovery codes regenerated', req });
  res.json({ ok: true, recoveryCodes: codes });
});

// ── Proxmox integration ───────────────────────────────────────────────────────

// Low-level helper: makes a single GET request to the Proxmox API.
// Returns the parsed `data` field of the JSON response.
function proxmoxFetch(host, port, apiPath, token, ignoreTls) {
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: host,
      port,
      path: `/api2/json${apiPath}`,
      method: 'GET',
      headers: { Authorization: `PVEAPIToken=${token}` },
      rejectUnauthorized: !ignoreTls,
      timeout: 8000,
    }, (res) => {
      let raw = '';
      res.on('data', c => raw += c);
      res.on('end', () => {
        try {
          const body = JSON.parse(raw);
          resolve(body.data ?? body);
        } catch {
          reject(new Error('Invalid JSON from Proxmox'));
        }
      });
    });
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timed out')); });
    req.on('error', reject);
    req.end();
  });
}

// Extract valid IPv4 addresses from a list, skipping loopback and link-local.
function filterIPs(ips) {
  return ips.filter(ip =>
    ip &&
    /^\d{1,3}(\.\d{1,3}){3}$/.test(ip) &&
    !ip.startsWith('127.') &&
    !ip.startsWith('169.254.')
  );
}

// Discover all VMs and LXCs across all nodes on a Proxmox host.
// Returns { entries: [...], noIp: [...] }
async function discoverProxmox(host, port, token, ignoreTls) {
  const entries = [];
  const noIp    = [];
  const nodes   = await proxmoxFetch(host, port, '/nodes', token, ignoreTls);

  for (const { node } of nodes) {
    // ── LXC containers ──────────────────────────────────────────────────────
    let lxcs = [];
    try { lxcs = await proxmoxFetch(host, port, `/nodes/${node}/lxc`, token, ignoreTls); }
    catch { /* node may have no LXC service */ }

    for (const lxc of lxcs) {
      let ips = [];
      try {
        const ifaces = await proxmoxFetch(host, port, `/nodes/${node}/lxc/${lxc.vmid}/interfaces`, token, ignoreTls);
        if (Array.isArray(ifaces)) {
          ips = filterIPs(ifaces.map(i => (i.inet || '').split('/')[0]));
        }
      } catch { /* container may be stopped */ }

      const base = {
        assetName:    lxc.name || `CT-${lxc.vmid}`,
        hostname:     lxc.name || '',
        type:         'LXC',
        location:     node,
        apps:         '',
        tags:         ['proxmox'],
        updatedAt:    new Date().toISOString(),
        // Dedicated Proxmox metadata — kept separate from user-editable notes
        proxmoxVmid: String(lxc.vmid),
        proxmoxNode:  node,
        proxmoxKind:  'lxc',
      };
      if (ips.length) {
        // Auto-group multi-IP containers with a shared hostId (Option A)
        const hostId = ips.length > 1 ? `host-${lxc.vmid}-${node}` : undefined;
        entries.push({ ...base, ip: ips[0], ...(hostId ? { hostId, isPrimary: true } : {}) });
        ips.slice(1).forEach(ip => entries.push({ ...base, ip, assetName: `${base.assetName} (${ip})`, ...(hostId ? { hostId, isPrimary: false } : {}) }));
      } else {
        noIp.push({ ...base, ip: '', _vmid: lxc.vmid, _node: node });
      }
    }

    // ── QEMU virtual machines ───────────────────────────────────────────────
    let vms = [];
    try { vms = await proxmoxFetch(host, port, `/nodes/${node}/qemu`, token, ignoreTls); }
    catch { /* node may have no QEMU service */ }

    for (const vm of vms) {
      let ips = [];
      try {
        // Guest agent required — silently skipped if unavailable
        const agent = await proxmoxFetch(host, port, `/nodes/${node}/qemu/${vm.vmid}/agent/network-get-interfaces`, token, ignoreTls);
        if (agent?.result && Array.isArray(agent.result)) {
          ips = filterIPs(
            agent.result.flatMap(iface =>
              (iface['ip-addresses'] || [])
                .filter(a => a['ip-address-type'] === 'ipv4')
                .map(a => a['ip-address'])
            )
          );
        }
      } catch { /* no guest agent installed */ }

      const base = {
        assetName:   vm.name || `VM-${vm.vmid}`,
        hostname:    vm.name || '',
        type:        'Virtual',
        location:    node,
        apps:        '',
        tags:        ['proxmox'],
        updatedAt:   new Date().toISOString(),
        // Dedicated Proxmox metadata — kept separate from user-editable notes
        proxmoxVmid: String(vm.vmid),
        proxmoxNode:  node,
        proxmoxKind:  'qemu',
      };
      if (ips.length) {
        const hostId = ips.length > 1 ? `host-${vm.vmid}-${node}` : undefined;
        entries.push({ ...base, ip: ips[0], ...(hostId ? { hostId, isPrimary: true } : {}) });
        ips.slice(1).forEach(ip => entries.push({ ...base, ip, assetName: `${base.assetName} (${ip})`, ...(hostId ? { hostId, isPrimary: false } : {}) }));
      } else {
        noIp.push({ ...base, ip: '', _vmid: vm.vmid, _node: node });
      }
    }
  }

  return { entries, noIp };
}

// POST /api/proxmox/discover — proxies to Proxmox API (avoids browser CORS/TLS issues)
// NOTE: this route is registered above the blanket app.use('/api', …) auth
// middleware, so it must apply the middleware itself. Without this it is
// reachable by anyone who can talk to the server, and it will connect to an
// arbitrary host on their behalf.
app.post('/api/proxmox/discover', requireNotDefault, requireAuth, async (req, res) => {
  const { host: rawHost, apiToken, ignoreTls } = req.body || {};
  if (!rawHost || !apiToken) {
    return res.status(400).json({ error: 'host and apiToken are required' });
  }

  // Normalise host: strip protocol, extract optional port
  let host = rawHost.replace(/^https?:\/\//i, '').trim().replace(/\/+$/, '');
  let port = 8006;
  const colonIdx = host.lastIndexOf(':');
  if (colonIdx > 0 && !host.includes(']')) { // ignore IPv6 colons
    const maybePort = parseInt(host.slice(colonIdx + 1));
    if (!isNaN(maybePort)) { port = maybePort; host = host.slice(0, colonIdx); }
  }

  try {
    const result = await discoverProxmox(host, port, apiToken, !!ignoreTls);
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: `Could not connect to Proxmox: ${err.message}` });
  }
});

// ── Database ──────────────────────────────────────────────────────────────────
// See lib/db.js — a single key/value store table holding JSON values.

const { db, dbGet, dbSet, DB_PATH } = require('./lib/db');

// ── One-time data migration ───────────────────────────────────────────────────
// Extracts the "VMID: X | Node: Y | Status: Z" system metadata that was
// previously embedded in the user-editable notes field into dedicated
// proxmoxVmid / proxmoxNode / proxmoxKind fields.  Runs once on startup;
// safe to repeat (already-migrated entries are skipped).
(function migrateProxmoxNotes() {
  const ipData = dbGet('ip_data');
  if (!Array.isArray(ipData)) return;

  let changed = 0;
  for (const entry of ipData) {
    // Already migrated
    if (entry.proxmoxVmid) continue;
    // Only applies to proxmox-tagged entries with the known notes pattern
    if (!(entry.tags || []).includes('proxmox')) continue;
    const parsed = parseProxmoxNotes(entry.notes);
    if (!parsed) continue;

    entry.proxmoxVmid = String(parsed.vmid);
    entry.proxmoxNode = parsed.node;
    // Determine kind from type field set at import time
    entry.proxmoxKind = entry.type === 'LXC' ? 'lxc' : 'qemu';

    // Strip the system metadata line from notes, leaving any real user notes
    // The full pattern is the entire string "VMID: X | Node: Y | Status: Z"
    const cleaned = (entry.notes || '')
      .replace(/VMID:\s*\d+\s*\|\s*Node:\s*[^\|]+\s*\|\s*Status:\s*\S+/gi, '')
      .trim();
    entry.notes = cleaned;
    changed++;
  }

  if (changed > 0) {
    dbSet('ip_data', ipData);
    console.log(`[migration] Extracted Proxmox metadata from notes for ${changed} entr${changed === 1 ? 'y' : 'ies'}`);
  }
})();

// ── Events: audit log and outbound notifications ──────────────────────────────
// See lib/events.js — recordEvent() writes to the audit log and dispatches
// notifications for the event types the user has enabled.

const {
  AUDIT_LIMIT, NOTIFY_EVENTS, getNotificationConfig, getAuditLog,
  recordEvent, dispatchNotification,
} = require('./lib/events');


// ── API keys ──────────────────────────────────────────────────────────────────
// See lib/apikeys.js — the named key store, scope enforcement, and the
// one-time migration of the standalone Home Assistant key.

const {
  API_KEY_SESSION_ONLY, getApiKeys, setApiKeys, generateApiKey,
  touchApiKey, checkApiKey,
} = require('./lib/apikeys');


// ── Protected routes ──────────────────────────────────────────────────────────
// Everything below requires either a valid session cookie or a valid API key.

const monitoring = require('./routes/monitoring');
monitoring.publicEndpoints(app);

// Lockout: block all non-/auth/ routes when default credentials are in use.
// /auth/ routes are registered above this point and are unaffected.
app.use('/api', (req, res, next) => {
  if (['/ha/summary','/ha/devices','/ha/domains'].includes(req.path.toLowerCase().replace(/\/$/,''))) return next(); // HA API uses its own key auth
  return requireNotDefault(req, res, next);
});
app.use('/api', (req, res, next) => {
  if (['/ha/summary','/ha/devices','/ha/domains'].includes(req.path.toLowerCase().replace(/\/$/,''))) return next(); // HA API uses its own key auth

  // A browser session always takes precedence.
  if (isValidSession(req.cookies[SESSION_COOKIE])) return accounts.authorize(req,res,next);

  // Account and maintenance routes are deliberately session-only: an API key
  // must never be able to mint another key, change the password, trigger an
  // update, or download a support bundle.
  const sessionOnly = API_KEY_SESSION_ONLY.some((p) => req.path.toLowerCase().startsWith(p));
  const outcome = checkApiKey(req);

  if (outcome && sessionOnly) {
    return apiError(res, 403, 'Session required',
      'This route manages the account or the server itself and cannot be used with an API key. Sign in with a browser session.');
  }
  if (outcome) {
    if (!outcome.ok) return apiError(res, outcome.status, outcome.error, outcome.message);
    req.apiKey = outcome.key;
    touchApiKey(outcome.key.id);
    return accounts.authorize(req,res,next);
  }

  return apiError(res, 401, 'Unauthorised',
    'Sign in, or supply a valid API key in the X-API-Key header.');
});

accountRoutes.mount(app);
monitoring.mount(app);
const discoveryReview = require('./lib/discovery');
setInterval(() => {
  try { discoveryReview.expire(); } catch { console.warn('Guest review sweep failed'); }
}, 60000).unref();

// Health check — used by the React app to detect API mode
app.get('/api/health', (req, res) => {
  res.json({ ok: true, mode: 'sqlite' });
});

// ── Capabilities ──────────────────────────────────────────────────────────────
// Lets a client tell "this server does not support that" apart from "that
// endpoint is broken or I am not authorised". Bump apiVersion's minor for
// additive changes, major for anything a client must be updated to handle.
app.get('/api/capabilities', (req, res) => {
  res.json({
    // Bumped for the additive endpoints added since v2.3.0: topology, device
    // history, mDNS, Network Watch, Pi-hole DHCP and release notes. Nothing
    // existing changed shape, so this stays a minor bump — but a client that
    // pinned "1.0" had no way to tell a v2.3.0 server from a v2.15.1 one.
    // `capabilities` remains the reliable feature test.
    apiVersion: '1.5',
    serverVersion: APP_VERSION,
    capabilities: {
      monitoring:        true,
      namedAccounts: true,
      passkeys: true,
      notificationCentre: true,
      discoveryReview:   true,
      incidents:         true,
      inventory:         true,
      networks:          true,
      ping:              true,
      serviceHealth:     true,
      domains:           true,
      domainWrite:       true,
      arpScan:           true,
      arpPresence:       true,
      dns:               true,
      subnetBlocks:      true,
      proxmox:           true,
      notifications:     true,
      activityLog:       true,
      deviceHistory:     true,
      topology:          true,
      mdns:              true,
      networkWatch:      true,
      piholeDhcp:        true,
      whatsNew:          true,
      maintenanceMode:   true,
      pushNotifications: false, // APNs not implemented — see the roadmap
    },
  });
});

// The web client opts into atomic saves. Existing API key clients keep the original contract.
const inventory = require('./lib/inventory');
function clearExpiredMaintenance() {
  try { inventory.expireMaintenance.immediate(recordEvent); }
  catch (err) { console.error('[maintenance] Expiry check failed:', err.message); }
}
clearExpiredMaintenance();
setInterval(clearExpiredMaintenance, 15000).unref();
app.get('/api/ips', (req, res) => {
  if (!req.apiKey && req.query.sync === '1') return res.json(inventory.snapshot());
  const data = dbGet('ip_data');
  if (data && req.apiKey) return res.json({ data: data.map(decorateEntry) });
  res.json({ data }); // null if not yet saved — client falls back to hardcoded defaults
});

app.put('/api/ips', (req, res) => {
  if (!req.apiKey && req.query.sync === '1') {
    const result = inventory.commit.immediate(req, recordEvent);
    return res.status(result.status).json(result.body);
  }
  if (!Array.isArray(req.body)) {
    return res.status(400).json({ error: 'Expected an array of IP entries' });
  }
  if (req.body.some(row => !row?.ip || !inventory.validDeadline(row.maintenanceUntil) || ('maintenance' in row && typeof row.maintenance !== 'boolean'))) {
    return res.status(400).json({ error: 'Invalid IP entry or maintenance flag' });
  }
  dbSet('ip_data', inventory.stampEntries(dbGet('ip_data') || [], req.body, recordEvent, req));
  res.json({ ok: true });
});

// ── Device history and topology ───────────────────────────────────────────────

// GET /api/ips/:ip/history — this device's recent transitions
app.get('/api/ips/:ip/history', (req, res) => {
  const data = dbGet('ip_data') || [];
  if (!data.some((e) => e.ip === req.params.ip)) {
    return apiError(res, 404, 'Not found', `No entry exists for ${req.params.ip}.`);
  }
  const days = Math.min(365, Math.max(1, parseInt(req.query.days, 10) || 30));
  const summary = deviceHistory.summarise(req.params.ip, days);
  res.json({
    ip: req.params.ip,
    lastSeen: lastSeenData[req.params.ip] || null,
    currentStatus: haPingStatus(pingCache.results[req.params.ip]),
    ...summary,
  });
});

// GET /api/topology — nodes and edges derived from the current inventory
app.get('/api/topology', (req, res) => {
  const entries  = dbGet('ip_data') || [];
  const networks = dbGet('networks') || [];
  const inferGateway = req.query.gateway === '1' || req.query.gateway === 'true';
  res.json({
    ...buildTopology(entries, networks, pingCache.results || {}, serviceHealthCache.results || {}, { inferGateway }),
    generatedAt: new Date().toISOString(),
  });
});

// GET /api/topology/impact/:ip — what else would be affected if this went down
app.get('/api/topology/impact/:ip', (req, res) => {
  const entries  = dbGet('ip_data') || [];
  const networks = dbGet('networks') || [];
  const inferGateway = req.query.gateway === '1' || req.query.gateway === 'true';
  // Impact must be computed over the same graph the user is looking at,
  // otherwise turning gateway links on would highlight devices that the
  // diagram shows no path to.
  const { edges, nodes } = buildTopology(entries, networks, {}, {}, { inferGateway });
  const affectedIps = impactOf(req.params.ip, edges);
  const byIp = new Map(nodes.map((n) => [n.id, n]));
  res.json({
    ip: req.params.ip,
    affected: affectedIps.map((ip) => byIp.get(ip)).filter(Boolean),
    count: affectedIps.length,
  });
});

// ── Network Watch (phase 1: observe only) ─────────────────────────────────────
// A ledger of device identities seen on the network. It raises no alerts and
// sends no notifications — that is phase 2 — and it is off until switched on.
//
// NOTE: like the routes below, these must stay under the `app.use('/api', …)`
// authentication middleware. A ledger of every device that has ever joined the
// network is more sensitive than the inventory itself.

const getWatchConfig = () => ({ ...watch.DEFAULT_CONFIG, ...(dbGet('watch_config') || {}) });
const getWatchLedger = () => dbGet('watch_ledger') || [];

/**
 * Fold a set of observations into the ledger.
 *
 * Returns immediately when the feature is off — before reading the database,
 * so a disabled Network Watch costs nothing and, more importantly, stores
 * nothing. That property is asserted by a smoke test.
 */
async function recordWatchSightings(observations) {
  const config = getWatchConfig();
  if (!config.enabled) return null;
  if (!Array.isArray(observations) || observations.length === 0) return null;

  const entries = dbGet('ip_data') || [];
  const current = getWatchLedger();

  // mDNS names, where a scan has been run, so the ledger can say "Kitchen
  // HomePod" rather than just a MAC and a vendor.
  const mdnsByIp = new Map((mdnsCache.devices || []).map((d) => [d.ip, d]));

  const sightings = observations.map((device) => {
    const discovered = mdnsByIp.get(device.ip);
    return {
      mac: device.mac,
      ip: device.ip,
      // parseArpScanOutput now returns null when arp-scan did not recognise the
      // OUI, so this falls through to the bundled IEEE database — which knows
      // plenty that arp-scan's does not.
      vendor: device.vendor || lookupVendor(device.mac),
      hostname: discovered ? discovered.hostname : (device.hostname || null),
      name: discovered ? discovered.suggestedName : null,
      services: discovered ? discovered.services : [],
      // arp-scan saw more than one reply for this address. Usually benign — a
      // host with two interfaces on the same segment — but it is also what ARP
      // spoofing looks like, so it is recorded rather than discarded.
      duplicate: device.duplicate === true,
    };
  });

  // Pi-hole's DHCP leases, where the user has enabled that. This is the signal
  // that turns "an unrecognised MAC" into "living-room-hue" — the device told
  // the DHCP server its name when it took its lease.
  let enriched = sightings;
  try {
    const { leases } = await getPiholeLeases();
    if (leases.length) enriched = pihole.enrichSightings(sightings, leases);
  } catch (e) {
    // Never let a Pi-hole problem fail the sweep: the scan is useful without it.
    console.warn(`[pihole] Skipping lease enrichment: ${e.message}`);
  }

  const next = watch.recordSightings(current, enriched, {
    config,
    protectedMacs: watch.protectedMacsFor(current, entries),
  });

  if (!getWatchConfig().enabled || JSON.stringify(current) !== JSON.stringify(getWatchLedger())) return null;
  dbSet('watch_ledger', next);
  return next;
}

// GET /api/watch/status — configuration and headline counts
app.get('/api/watch/status', (req, res) => {
  const config = getWatchConfig();
  const ledger = config.enabled ? getWatchLedger() : [];
  res.json({
    ...config,
    lastDiscoveryRun: getArpPresenceConfig().lastDiscoveryRun || null,
    discoveryEnabled: getArpPresenceConfig().discoveryEnabled === true,
    reviewCount: config.enabled ? discoveryReview.reviewCount() : 0,
    summary: watch.summarise(ledger, dbGet('ip_data') || []),
    limits: watch.LIMITS,
  });
});

// GET /api/watch/devices — the ledger, matched against the inventory
app.get('/api/watch/devices', async (req, res, next) => {
  if (!req.apiKey && req.query.overview === '1') {
    try {
      const result = await getPiholeLeases();
      return res.json({
        enabled: !result.skipped,
        leases: result.leases,
        leaseError: !!result.error,
        arp: discoveryState.lastResults,
        scannedAt: discoveryState.lastRun,
        nextScanAt: nextDiscoveryAt,
        running: discoveryState.running,
        failed: !!discoveryState.lastError,
        stale: !!discoveryState.lastRun && (!!discoveryState.lastError ||
          Date.now() - Date.parse(discoveryState.lastRun) > (discoveryIntervalMs || 3600000) + 60000),
        warning: discoveryState.lastError || discoveryState.warnings?.join(' '),
      });
    } catch (error) {
      return next(error);
    }
  }
  const config = getWatchConfig();
  if (!config.enabled) {
    return res.json({ enabled: false, devices: [], summary: watch.summarise([], []) });
  }
  const entries = dbGet('ip_data') || [];
  const ledger = getWatchLedger();
  res.json({
    enabled: true,
    devices: watch.describeLedger(ledger, entries),
    summary: watch.summarise(ledger, entries),
    pihole: {
      enabled: getPiholeConfig().enabled === true,
      error: piholeLeaseCache.error,
      leaseCount: piholeLeaseCache.leases.length,
    },
  });
});

// PUT /api/watch/config — turn it on or off, and set retention
app.put('/api/watch/config', (req, res) => {
  const body = req.body || {};
  const current = getWatchConfig();

  const clampDays = (value, fallback) => {
    const n = parseInt(value, 10);
    return Number.isFinite(n) ? Math.min(3650, Math.max(1, n)) : fallback;
  };

  const next = {
    enabled: body.enabled === true,
    retainRandomDays: clampDays(body.retainRandomDays, current.retainRandomDays),
    retainKnownDays: clampDays(body.retainKnownDays, current.retainKnownDays),
    maxIdentities: Math.min(
      watch.LIMITS.MAX_IDENTITIES,
      Math.max(50, parseInt(body.maxIdentities, 10) || current.maxIdentities)
    ),
  };

  dbSet('watch_config', next);

  // Turning it off discards the ledger rather than leaving it on disk. Keeping
  // a record of every device that has ever joined the network, for a feature
  // the user has switched off, is not a defensible default.
  if (!next.enabled && current.enabled) {
    dbSet('watch_ledger', []); discoveryReview.clear();
  }

  recordEvent({
    type: 'watch.config',
    message: `Network Watch ${next.enabled ? 'enabled' : 'disabled'}`,
    meta: { enabled: next.enabled },
    req,
  });

  res.json({ ...next, summary: watch.summarise(getWatchLedger(), dbGet('ip_data') || []) });
});

// POST /api/watch/scan — run discovery now and fold the results in
app.post('/api/watch/scan', async (req, res) => {
  const config = getWatchConfig();
  if (!config.enabled) {
    return apiError(res, 409, 'Network Watch is off',
      'Switch Network Watch on in Settings before running a scan.');
  }
  try {
    await runDiscoveryScan({ force: true });
  } catch (err) {
    return apiError(res, 500, 'Scan failed', err.message);
  }
  const entries = dbGet('ip_data') || [];
  const ledger = getWatchLedger();
  res.json({
    devices: watch.describeLedger(ledger, entries),
    summary: watch.summarise(ledger, entries),
    scannedAt: discoveryState.lastRun,
    error: discoveryState.lastError,
    warnings: discoveryState.warnings || [],
    found: (discoveryState.lastResults || []).length,
    pihole: {
      enabled: getPiholeConfig().enabled === true,
      error: piholeLeaseCache.error,
      leaseCount: piholeLeaseCache.leases.length,
    },
  });
});

// POST /api/watch/prune — apply retention now rather than waiting for a scan
app.post('/api/watch/prune', (req, res) => {
  const config = getWatchConfig();
  const entries = dbGet('ip_data') || [];
  const before = getWatchLedger();
  const after = watch.recordSightings(before, [], {
    config,
    protectedMacs: watch.protectedMacsFor(before, entries),
  });
  dbSet('watch_ledger', after);
  res.json({
    removed: before.length - after.length,
    summary: watch.summarise(after, entries),
  });
});

// DELETE /api/watch/ledger — forget everything and start again
app.delete('/api/watch/ledger', (req, res) => {
  const removed = getWatchLedger().length;
  dbSet('watch_ledger', []); discoveryReview.clear();
  recordEvent({ type: 'watch.cleared', message: `Network Watch ledger cleared (${removed} devices)`, req });
  res.json({ removed, summary: watch.summarise([], []) });
});

// ── What's new ────────────────────────────────────────────────────────────────
// Shown once after an update. The content comes from server/release-notes.md so there
// is one set of notes to maintain rather than two that drift.

const getWhatsNewState = () => dbGet('whats_new_state') || { lastSeenVersion: null, suppressed: false };

// GET /api/whats-new
app.get('/api/whats-new', (req, res) => {
  const state = getWhatsNewState();
  const current = APP_VERSION;
  const notes = releaseNotes.notesSince(releaseNotes.readNotesFile(), state.lastSeenVersion, current);

  // No recorded version means one of two very different things: a brand-new
  // install, or an existing one updating into this feature for the first time.
  // Treating both as "new" made the dialog invisible on the release that
  // introduced it — the one occasion it most needs to work.
  //
  // An established install is distinguishable: it already has an inventory.
  if (!state.lastSeenVersion) {
    const entries = dbGet('ip_data');
    const established = Array.isArray(entries) && entries.some(
      (e) => e && e.assetName && e.assetName !== 'Free' && e.assetName !== 'Reserved');

    if (!established) {
      // Genuinely new. Nothing is "new" on day one, and first run is already
      // busy asking for a password change. Record silently.
      dbSet('whats_new_state', { lastSeenVersion: current, suppressed: state.suppressed === true });
      return res.json({ show: false, version: current, suppressed: state.suppressed === true, releases: [] });
    }
    // Established: fall through and show the current release.
  }

  res.json({
    show: state.suppressed !== true && notes.length > 0,
    version: current,
    suppressed: state.suppressed === true,
    releases: notes,
  });
});

// POST /api/whats-new/seen — dismiss, optionally for good
app.post('/api/whats-new/seen', (req, res) => {
  const state = getWhatsNewState();
  const suppressed = req.body?.suppress === true ? true : state.suppressed === true;
  dbSet('whats_new_state', { lastSeenVersion: APP_VERSION, suppressed });
  res.json({ ok: true, suppressed });
});

// POST /api/whats-new/reset — undo "do not show again", so it is not one-way
app.post('/api/whats-new/reset', (req, res) => {
  // Clearing the recorded version as well as the suppression means the current
  // release is shown again on the next load, so this doubles as "show me it
  // now" rather than only "stop hiding future ones".
  dbSet('whats_new_state', { lastSeenVersion: null, suppressed: false });
  res.json({ ok: true, suppressed: false });
});

// ── Pi-hole DHCP lease lookup ─────────────────────────────────────────────────
// Optional, off by default. When Pi-hole is the DHCP server it already knows
// what each device calls itself, which turns an unrecognised MAC in Network
// Watch into a name without anyone typing one.

const piholeClient = pihole.createClient();

const getPiholeConfig = () => ({ ...pihole.DEFAULT_CONFIG, ...(dbGet('pihole_config') || {}) });

// What a client is allowed to see. The application password is never returned,
// in any form — only whether one has been set. Same rule as the Proxmox token.
const publicPiholeConfig = (cfg) => ({
  enabled: cfg.enabled === true,
  url: cfg.url || '',
  verifyTls: cfg.verifyTls !== false,
  passwordConfigured: !!cfg.password,
});

// Leases change slowly and a scan is frequent, so a short cache keeps the
// session and the request count down without going stale in any way that
// matters for naming a device.
let piholeLeaseCache = { leases: [], fetchedAt: 0, error: null };
const PIHOLE_LEASE_TTL = 60 * 1000;

async function getPiholeLeases({ force = false } = {}) {
  const config = getPiholeConfig();
  if (!config.enabled) return { leases: [], error: null, skipped: true };
  if (!force && Date.now() - piholeLeaseCache.fetchedAt < PIHOLE_LEASE_TTL) {
    return { leases: piholeLeaseCache.leases, error: piholeLeaseCache.error, cached: true };
  }
  try {
    const leases = await piholeClient.fetchLeases(config);
    piholeLeaseCache = { leases, fetchedAt: Date.now(), error: null };
    return { leases, error: null };
  } catch (err) {
    // A Pi-hole that is unreachable must not fail a network scan — the scan is
    // useful without it. The reason is recorded and surfaced instead.
    piholeLeaseCache = { leases: [], fetchedAt: Date.now(), error: err.message };
    console.warn(`[pihole] Could not fetch DHCP leases: ${err.message}`);
    return { leases: [], error: err.message };
  }
}

// GET /api/pihole/config
app.get('/api/pihole/config', (req, res) => {
  res.json({
    ...publicPiholeConfig(getPiholeConfig()),
    lastError: piholeLeaseCache.error,
    leaseCount: piholeLeaseCache.leases.length,
  });
});

// PUT /api/pihole/config
app.put('/api/pihole/config', async (req, res) => {
  const body = req.body || {};
  const current = getPiholeConfig();

  if (body.enabled === true && body.url) {
    if (!pihole.normaliseBaseUrl(body.url)) {
      return apiError(res, 400, 'Invalid address',
        'Enter the Pi-hole address as a host or an http(s) URL, for example http://192.168.0.2.');
    }
  }

  const next = {
    enabled: body.enabled === true,
    url: typeof body.url === 'string' ? body.url.trim().slice(0, 255) : current.url,
    verifyTls: body.verifyTls !== false,
    // An empty password means "leave it as it is", so the form can be saved
    // without the browser ever having to hold the secret.
    password: typeof body.password === 'string' && body.password.length
      ? body.password.slice(0, 255)
      : current.password,
  };
  if (body.clearPassword === true) next.password = '';

  // Any change invalidates the cached session; leaving it open would hold a
  // Pi-hole session slot for a server we may no longer be talking to.
  await piholeClient.logout(current);
  piholeLeaseCache = { leases: [], fetchedAt: 0, error: null };

  dbSet('pihole_config', next);
  recordEvent({
    type: 'pihole.config',
    message: `Pi-hole DHCP lookup ${next.enabled ? 'enabled' : 'disabled'}`,
    meta: { enabled: next.enabled },
    req,
  });
  res.json(publicPiholeConfig(next));
});

// POST /api/pihole/test — try the supplied settings without saving them
app.post('/api/pihole/test', async (req, res) => {
  const body = req.body || {};
  const stored = getPiholeConfig();
  const config = {
    url: typeof body.url === 'string' && body.url ? body.url : stored.url,
    verifyTls: body.verifyTls !== undefined ? body.verifyTls !== false : stored.verifyTls,
    password: typeof body.password === 'string' && body.password ? body.password : stored.password,
  };
  if (!pihole.normaliseBaseUrl(config.url)) {
    return apiError(res, 400, 'Invalid address', 'Enter a Pi-hole address first.');
  }
  if (!config.password) {
    return apiError(res, 400, 'No password', 'Enter a Pi-hole application password first.');
  }

  // A throwaway client, so a failed test never disturbs the live session.
  const probe = pihole.createClient();
  try {
    const leases = await probe.fetchLeases(config);
    const named = leases.filter((l) => l.hostname).length;
    await probe.logout(config);
    res.json({ ok: true, leaseCount: leases.length, namedCount: named });
  } catch (err) {
    try { await probe.logout(config); } catch { /* nothing to release */ }
    res.json({ ok: false, error: err.message });
  }
});

// ── mDNS discovery ────────────────────────────────────────────────────────────
// NOTE: these must stay below the `app.use('/api', …)` authentication
// middleware above. Registered any higher they would be public, which for a
// route that enumerates the network is not a small mistake.

// The last scan, held in memory only. It is a cache of something the network
// will happily tell us again, so it is not worth a database row, and it must
// not outlive a restart — stale names are worse than no names.
let mdnsCache = { devices: [], scannedAt: null, running: false, error: null, recordCount: 0 };

// GET /api/mdns/status — the most recent scan, matched against the inventory
app.get('/api/mdns/status', (req, res) => {
  const entries = dbGet('ip_data') || [];
  res.json({
    running:     mdnsCache.running,
    scannedAt:   mdnsCache.scannedAt,
    error:       mdnsCache.error,
    deviceCount: mdnsCache.devices.length,
    suggestions: mdns.suggestionsFor(mdnsCache.devices, entries),
  });
});

// POST /api/mdns/scan — ask the network what it is called
app.post('/api/mdns/scan', async (req, res) => {
  if (mdnsCache.running) {
    return apiError(res, 409, 'Scan in progress', 'An mDNS scan is already running. Wait for it to finish.');
  }

  const timeoutMs = Math.min(15000, Math.max(1000, parseInt(req.body?.timeoutMs, 10) || 4000));
  mdnsCache = { ...mdnsCache, running: true, error: null };

  try {
    const result = await mdns.scan({
      timeoutMs,
      logger: (message) => console.log(message),
    });
    mdnsCache = {
      devices:     result.devices,
      scannedAt:   new Date().toISOString(),
      running:     false,
      error:       result.error || null,
      recordCount: result.recordCount,
    };
  } catch (err) {
    // A scan that fails must not leave `running` stuck true, or the endpoint
    // returns 409 forever and the only fix is a restart.
    mdnsCache = { ...mdnsCache, running: false, error: err.message };
  }

  const entries = dbGet('ip_data') || [];
  res.json({
    scannedAt:   mdnsCache.scannedAt,
    error:       mdnsCache.error,
    deviceCount: mdnsCache.devices.length,
    recordCount: mdnsCache.recordCount,
    suggestions: mdns.suggestionsFor(mdnsCache.devices, entries),
  });
});

// ── Per-entry endpoints ───────────────────────────────────────────────────────
// PUT /api/ips replaces the whole dataset, which is fine for the web UI (it
// holds the entire list in memory) but unusable for an external client: editing
// one device would mean sending every other device back, and a concurrent
// Proxmox sync would silently discard one side of the change. These operate on
// a single entry and are the endpoints external clients should use.

// GET /api/ips/:ip — fetch a single entry
app.get('/api/ips/:ip', (req, res) => {
  const data = dbGet('ip_data') || [];
  const entry = data.find((e) => e.ip === req.params.ip);
  if (!entry) return apiError(res, 404, 'Not found', `No entry exists for ${req.params.ip}.`);
  res.json(req.apiKey ? decorateEntry(entry) : entry);
});

// POST /api/ips — create a single entry
app.post('/api/ips', (req, res) => {
  const entry = req.body || {};
  if (!entry.ip || typeof entry.ip !== 'string') {
    return apiError(res, 400, 'Missing field', 'An "ip" field is required and must be a string.');
  }
  const data = dbGet('ip_data') || [];
  if (findEntryIndex(data, entry.ip) !== -1) {
    return apiError(res, 409, 'Already exists',
      `An entry for ${entry.ip} already exists. Use PATCH /api/ips/${entry.ip} to update it.`);
  }
  if ('maintenance' in entry && typeof entry.maintenance !== 'boolean') {
    return apiError(res, 400, 'Invalid field',
      'The maintenance field must be a boolean.');
  }
  const now = new Date().toISOString();
  if (!inventory.validDeadline(entry.maintenanceUntil)) return apiError(res, 400, 'Invalid maintenanceUntil', 'Use an ISO UTC timestamp ending in Z or null.');
  const created = inventory.normaliseMaintenance({ ...entry, lastModified: now });
  data.push(created);
  dbSet('ip_data', sortEntriesByIp(data));
  recordEvent({ type: 'entry.created', message: `Entry created for ${created.ip}${created.assetName ? ` (${created.assetName})` : ''}`, meta: { ip: created.ip }, req });
  res.status(201).json(created);
});

// PATCH /api/ips/:ip — update one entry, merging the supplied fields.
// Optional optimistic concurrency: send `expectedLastModified` and the request
// is rejected with 409 if the entry changed since the client last read it.
app.patch('/api/ips/:ip', (req, res) => {
  const data = dbGet('ip_data') || [];
  const idx = findEntryIndex(data, req.params.ip);
  if (idx === -1) return apiError(res, 404, 'Not found', `No entry exists for ${req.params.ip}.`);

  const { expectedLastModified, ...changes } = req.body || {};
  const current = data[idx];

  if (expectedLastModified && current.lastModified && expectedLastModified !== current.lastModified) {
    return res.status(409).json({
      error: 'Edit conflict',
      message: 'This entry was modified after you read it. Re-read it, merge your changes, and try again.',
      currentLastModified: current.lastModified,
      current,
    });
  }
  if (changes.ip && changes.ip !== req.params.ip) {
    return apiError(res, 400, 'Immutable field',
      'The ip field cannot be changed. Delete the entry and create a new one instead.');
  }

  // Refuse a non-boolean maintenance flag rather than coercing it. The string
  // "false" is truthy, so a client that sent one would silently suppress every
  // offline alert for that host — a failure you only notice by its absence.
  if ('maintenance' in changes && typeof changes.maintenance !== 'boolean') {
    return apiError(res, 400, 'Invalid field',
      'The maintenance field must be a boolean. A string such as "false" would be treated as true '
      + 'and would silently suppress offline alerts for this device.');
  }

  const modified = Math.max(Date.now(), (Date.parse(current.lastModified) || 0) + 1);
  if (!inventory.validDeadline(changes.maintenanceUntil)) return apiError(res, 400, 'Invalid maintenanceUntil', 'Use an ISO UTC timestamp ending in Z or null.');
  const updated = inventory.normaliseMaintenance({ ...current, ...changes, ip: current.ip, lastModified: new Date(modified).toISOString() });
  data[idx] = updated;
  dbSet('ip_data', data);
  recordEvent({ type: 'entry.updated', message: `Entry ${updated.ip} updated`, meta: { ip: updated.ip, fields: Object.keys(changes) }, req });

  // Logged separately from the generic update, because "why did nothing alert
  // me while that host was down?" is a question the activity log should answer.
  if ('maintenance' in changes && !!current.maintenance !== !!updated.maintenance) {
    recordEvent({
      type: updated.maintenance ? 'entry.maintenance.on' : 'entry.maintenance.off',
      message: updated.maintenance
        ? `${updated.assetName || updated.ip} flagged as under maintenance — offline alerts suppressed`
        : `${updated.assetName || updated.ip} taken out of maintenance — offline alerts resume`,
      meta: { ip: updated.ip },
      req,
    });
  }
  res.json(updated);
});

// DELETE /api/ips/:ip — remove a single entry
app.delete('/api/ips/:ip', (req, res) => {
  const data = dbGet('ip_data') || [];
  const idx = findEntryIndex(data, req.params.ip);
  if (idx === -1) return apiError(res, 404, 'Not found', `No entry exists for ${req.params.ip}.`);
  const [removed] = data.splice(idx, 1);
  dbSet('ip_data', data);
  recordEvent({ type: 'entry.deleted', message: `Entry ${removed.ip} deleted${removed.assetName ? ` (${removed.assetName})` : ''}`, meta: { ip: removed.ip }, req });
  res.json({ ok: true, removed });
});

// Network config (legacy single-config endpoint — kept for migration)
app.get('/api/config', (req, res) => {
  const data = dbGet('network_config');
  res.json({ data }); // null if not yet saved — client falls back to defaults
});

app.put('/api/config', (req, res) => {
  if (typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ error: 'Expected a config object' });
  }
  dbSet('network_config', req.body);
  res.json({ ok: true });
});

// Networks array (multi-network support — supersedes /api/config)
app.get('/api/networks', (req, res) => {
  const data = dbGet('networks');
  res.json({ data }); // null until first save — client migrates from /api/config
});

app.put('/api/networks', (req, res) => {
  if (!Array.isArray(req.body)) {
    return res.status(400).json({ error: 'Expected an array of network configs' });
  }
  dbSet('networks', req.body);
  recordEvent({ type: 'config.networks_updated', message: `Network configuration updated (${req.body.length} network${req.body.length === 1 ? '' : 's'})`, req });
  res.json({ ok: true });
});

// Import — merge or replace IP data (network-aware)
app.post('/api/import', (req, res) => {
  const { rows, mode, networkId } = req.body;
  if (!Array.isArray(rows)) {
    return res.status(400).json({ error: 'Expected rows array' });
  }

  if (rows.some(row => !row?.ip || !inventory.validDeadline(row.maintenanceUntil) || ('maintenance' in row && typeof row.maintenance !== 'boolean'))) {
    return res.status(400).json({ error: 'Invalid IP entry or maintenance flag' });
  }
  const sortByIp = (arr) =>
    arr.sort((a, b) => {
      const aO = parseInt((a.ip || '').split('.')[3] || 0);
      const bO = parseInt((b.ip || '').split('.')[3] || 0);
      return aO - bO;
    });

  const saveImport = data => dbSet('ip_data', inventory.stampEntries(dbGet('ip_data') || [], data, recordEvent, req));
  if (mode === 'replace') {
    if (networkId) {
      // Replace only entries belonging to this network; leave other networks intact
      const current = dbGet('ip_data') || [];
      const others = current.filter(r => r.networkId !== networkId);
      saveImport(sortByIp([...others, ...rows]));
    } else {
      saveImport(sortByIp(rows));
    }
    return res.json({ imported: rows.length, skipped: 0, errors: [] });
  }

  // Merge: add new rows, update existing ones matched by IP
  const current = dbGet('ip_data') || [];
  const ipMap = new Map(current.map(r => [r.ip, r]));
  rows.forEach(r => ipMap.set(r.ip, r));
  const merged = sortByIp(Array.from(ipMap.values()));
  saveImport(merged);
  res.json({ imported: rows.length, skipped: 0, errors: [] });
});

// ── ARP scanning ──────────────────────────────────────────────────────────────

const { execSync, execFileSync } = require('child_process');
const dnsPromises    = require('dns').promises;

// Parse arp-scan stdout — tab-separated: IP \t MAC \t Vendor
// Skips header/footer lines that don't match the IP pattern

// Fallback: read the kernel ARP cache from /proc/net/arp
// Only shows recently-seen devices but requires no extra tools
function parseArpCache() {
  const content = fs.readFileSync('/proc/net/arp', 'utf8');
  const ipRx  = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/;
  const macRx = /^[0-9a-f]{2}(?::[0-9a-f]{2}){5}$/i;
  return content.split('\n').slice(1).reduce((acc, line) => {
    const p = line.trim().split(/\s+/);
    if (p.length >= 4 && ipRx.test(p[0]) && macRx.test(p[3]) && p[3] !== '00:00:00:00:00:00') {
      acc.push({ ip: p[0], mac: p[3], vendor: 'Unknown (ARP cache)' });
    }
    return acc;
  }, []);
}

// Reverse-DNS lookup — silently returns '' on any failure
async function reverseLookup(ip) {
  try {
    const names = await dnsPromises.reverse(ip);
    return names[0] || '';
  } catch {
    return '';
  }
}

// POST /api/arp/scan
// Body: { subnet: "192.168.1", interface?: "eth0" }
// Returns: { results: [{ ip, mac, vendor, hostname, status }], method: 'arp-scan'|'arp-cache' }
app.post('/api/arp/scan', async (req, res) => {
  const { subnet, interface: iface } = req.body || {};
  if (!subnet) {
    return apiError(res, 400, 'Missing field', 'A "subnet" field is required, for example "192.168.1" or "10.0.0.0/8".');
  }

  const scanArgs = buildArpScanArgs(subnet, iface);
  if (!scanArgs) {
    return apiError(res, 400, 'Invalid subnet or interface',
      'subnet must be a dotted-decimal network such as "192.168.1" or "10.0.0.0/8" with a prefix between 8 and 32, and interface must be a plain device name such as "eth0".');
  }

  let raw = [];
  let method = 'arp-scan';
  let scanWarning = null;

  try {
    // execFileSync with an argument array — no shell, so no interpolation.
    const stdout = execFileSync('arp-scan', scanArgs, { encoding: 'utf8', timeout: 30000,
                                                        stdio: ['pipe', 'pipe', 'pipe'] });
    raw = parseArpScanOutput(stdout);
  } catch (err) {
    // arp-scan not installed or lacks raw socket capability — fall back to kernel ARP cache.
    // Most likely cause: service runs as www-data without CAP_NET_RAW.
    // Fix: run  setcap cap_net_raw+ep $(which arp-scan)  on the server.
    console.warn('[arp-scan] Primary scan failed:', err.message, '— falling back to /proc/net/arp');
    method = 'arp-cache';
    scanWarning = err.message.includes('Operation not permitted') || err.message.includes('EPERM')
      ? 'arp-scan lacks raw socket permission. Run: setcap cap_net_raw+ep $(which arp-scan)'
      : err.message.includes('not found') || err.message.includes('ENOENT')
      ? 'arp-scan is not installed. Run: apt-get install arp-scan && setcap cap_net_raw+ep $(which arp-scan)'
      : `arp-scan failed: ${err.message}`;
    try {
      raw = parseArpCache();
    } catch (fallbackErr) {
      return res.status(500).json({ error: `Scan failed: ${err.message}. Fallback also failed: ${fallbackErr.message}` });
    }
  }

  // Reverse-DNS lookups in parallel (best-effort)
  const withHostnames = await Promise.all(
    raw.map(async entry => ({ ...entry, hostname: await reverseLookup(entry.ip) }))
  );

  // Cross-reference against stored IP data
  const ipData = dbGet('ip_data') || [];
  const inManager = new Set(ipData.map(e => e.ip));

  // Determine subnet prefix for "is this IP in range?" check
  const prefix = subnet.replace(/\/\d+$/, '').split('.').filter(Boolean);

  const results = withHostnames.map(entry => {
    const tracked = inManager.has(entry.ip);
    const inRange = entry.ip.split('.').slice(0, prefix.length).join('.') === prefix.join('.');
    return {
      ...entry,
      status: tracked ? 'Tracked' : inRange ? 'Untracked' : 'OutOfRange',
    };
  }).sort((a, b) => {
    const aOct = a.ip.split('.').map(Number);
    const bOct = b.ip.split('.').map(Number);
    for (let i = 0; i < 4; i++) {
      if (aOct[i] !== bOct[i]) return aOct[i] - bOct[i];
    }
    return 0;
  });

  res.json({ results, method, total: results.length, scanWarning });
});

// ── ARP Presence config ───────────────────────────────────────────────────────
// Shared config for both "last seen timestamps" and "background discovery scan".
// Stored in the DB under 'arp_presence_config'; never touched without explicit
// user action in Settings → Discovery & Presence.

function getArpPresenceConfig() {
  return dbGet('arp_presence_config') || {
    lastSeenEnabled:           false,
    discoveryEnabled:          false,
    discoveryIntervalMinutes:  null,   // null = subnet-aware auto default
    discoveryBandwidthKbps:    null,   // null = subnet-aware auto default
    discoveryInterface:        '',
    lastDiscoveryRun:          null,
  };
}

// Detect CIDR prefix length from a subnet string like "192.168.1" or "192.168"
function subnetPrefixLen(subnet) {
  if (subnet.includes('/')) return parseInt(subnet.split('/')[1]) || 24;
  const octets = (subnet || '').split('.').filter(Boolean).length;
  if (octets === 2) return 16;
  return 24; // default /24
}

// In-memory last-seen map { [ip]: isoString }
// Persisted to DB under 'last_seen_data'; loaded at startup.
let lastSeenData = (function () { return dbGet('last_seen_data') || {}; })();

// ── Background discovery scan ─────────────────────────────────────────────────
// Scheduled arp-scan sweep across each network's FULL subnet — not just the
// static range. An earlier version of this comment said "scoped to each
// network's static range", which is wrong and misleading: the sweep scans the
// whole CIDR and merely *labels* each result with `inStaticRange`. Only the
// new-host banner in the frontend narrows to that range; Network Watch records
// everything found.
// Subnet-aware rate limiting: /24 → 15 min / 1000 Kbps; /16 → 60 min / 200 Kbps.
// Both defaults are overridable in settings.

let discoveryState = {
  running:     false,
  lastRun:     null,
  lastResults: [],   // [{ ip, mac, vendor, networkId, tracked, inStaticRange }]
  lastError:   null,
  warnings:    [],   // human-readable reasons a scan found less than expected
};
const savedScan = dbGet('discovery_snapshot');
if (savedScan?.lastRun && Array.isArray(savedScan.lastResults)) {
  discoveryState = { ...discoveryState, ...savedScan, running: false };
}
let discoveryTimer = null;
let nextDiscoveryAt = null;
let discoveryIntervalMs = 0;

function getDiscoveryDefaults(prefixLen) {
  if (prefixLen <= 16) return { intervalMinutes: 60, bandwidthKbps: 200 };
  return { intervalMinutes: 15, bandwidthKbps: 1000 };
}

async function runDiscoveryScan({ force = false } = {}) {
  if (discoveryState.running) return;
  const config = getArpPresenceConfig();
  // `force` lets Network Watch scan on demand without the user having to also
  // enable the scheduled background sweep, which is a separate decision.
  if (!config.discoveryEnabled && !force) return;

  discoveryState = { ...discoveryState, running: true, lastError: null };

  try {
    const networks = dbGet('networks') || [];
    const ipData   = dbGet('ip_data')   || [];
    const inManager = new Set(ipData.map(e => e.ip));
    const allResults = [];
    let completed = 0;
    // Why a network produced nothing. Previously each failure was a console
    // warning and a `continue`, so a box without arp-scan reported a successful
    // scan that found zero devices — indistinguishable from a quiet network,
    // and impossible to diagnose from the interface.
    const warnings = [];

    for (const network of networks) {
      const subnetRaw = network.subnet || '';
      if (!subnetRaw) continue;

      // Normalise subnet to CIDR
      let cidr = subnetRaw;
      if (!cidr.includes('/')) {
        const octets = cidr.split('.').filter(Boolean);
        if (octets.length === 2)      cidr = `${cidr}.0.0/16`;
        else if (octets.length === 3) cidr = `${cidr}.0/24`;
      }

      const prefixLen = subnetPrefixLen(subnetRaw);
      const defaults  = getDiscoveryDefaults(prefixLen);
      const bw        = config.discoveryBandwidthKbps ?? defaults.bandwidthKbps;

      let raw = [];
      const scanArgs = buildDiscoveryScanArgs(cidr, config.discoveryInterface || '', bw);
      if (!scanArgs) {
        const why = `${cidr}: invalid subnet or interface name — check Settings → Discovery & Presence.`;
        console.warn(`[discovery] ${why}`);
        warnings.push(why);
        continue;
      }

      try {
        const stdout = execFileSync('arp-scan', scanArgs, { encoding: 'utf8', timeout: 180000, stdio: ['pipe', 'pipe', 'pipe'] });
        raw = parseArpScanOutput(stdout);
        completed++;
      } catch (err) {
        // Fall back to the kernel ARP cache, exactly as the manual ARP scan
        // does. It sees fewer devices — only those recently talked to — but
        // returning something with an explanation beats returning nothing.
        const advice = describeScanFailure(err);
        console.warn(`[discovery] ${cidr}: ${advice} — falling back to the ARP cache`);
        try {
          raw = parseArpCache();
          warnings.push(`${advice} Showing the kernel ARP cache instead, which sees fewer devices.`);
        } catch (fallbackErr) {
          warnings.push(`${advice} The ARP cache fallback also failed: ${fallbackErr.message}`);
          continue;
        }
      }

      if (raw.length === 0 && !warnings.length) {
        warnings.push(`${cidr}: the scan ran but found no devices. Check the interface in Settings → Discovery & Presence.`);
      }

      // Determine static range for this network (last-octet bounds for /24; full range for /16)
      const ordinal = value => String(value).split('.').slice(prefixLen === 16 ? -2 : -1)
        .reduce((n, part) => 256 * n + Number(part), 0);
      const staticStart = ordinal(network.staticStart ?? 1);
      const staticEnd = ordinal(network.staticEnd ?? (prefixLen === 16 ? '255.254' : 254));
      const subnetPrefix = cidr.replace(/\/\d+$/, '').split('.').slice(0, prefixLen / 8).join('.');

      for (const device of raw) {
        const address = ordinal(device.ip);
        const inRange   = device.ip.startsWith(subnetPrefix + '.');
        if (!inRange) continue;
        const inStatic = network.dhcpEnabled === false || (address >= staticStart && address <= staticEnd);
        allResults.push({
          ...device,
          networkId:     network.id,
          networkName:   network.name || network.subnet,
          tracked:       inManager.has(device.ip),
          inStaticRange: inStatic,
        });
      }
    }

    // A partial sweep or kernel cache must never replace a complete snapshot.
    if (!completed || completed !== networks.length) {
      const lastError = warnings.join(' ') || 'Incomplete discovery scan';
      if (discoveryState.lastRun) {
        discoveryState = { ...discoveryState, running: false, lastError: lastError + ' Showing previous scan.' };
        dbSet('discovery_snapshot', discoveryState);
      } else {
        discoveryState = { ...discoveryState, running: false, lastResults: allResults, lastError };
      }
      // Keep recording actual partial observations in the opt-in ledger.
      if (allResults.length) {
        try { await recordWatchSightings(allResults); }
        catch (e) { console.warn('[watch] Could not record sightings:', e.message); }
      }
      return;
    }
    const lastRun = new Date().toISOString();
    discoveryState = {
      running: false, lastRun, lastResults: allResults, lastError: null,
      warnings: [...new Set(warnings)],
    };

    dbSet('discovery_snapshot', discoveryState);

    // Feed the Network Watch ledger, if the user has switched it on. This is
    // the only place the ledger is written from the discovery path, and it is
    // a no-op — not even a database read — while the feature is disabled.
    try { await recordWatchSightings(allResults); }
    catch (e) { console.warn(`[watch] Could not record sightings: ${e.message}`); }

    // Persist last-run timestamp
    const updated = getArpPresenceConfig();
    dbSet('arp_presence_config', { ...updated, lastDiscoveryRun: lastRun });
    console.log(`[discovery] Scan complete: ${allResults.length} devices found`);
  } catch (err) {
    discoveryState = { ...discoveryState, running: false, lastError: err.message };
    console.error('[discovery] Error:', err.message);
  } finally {
    try {
      discoveryReview.finish({ok: !discoveryState.lastError, manual:force, results:discoveryState.lastResults,
        warning:!!discoveryState.warnings?.length});
    } catch { console.warn('Could not record discovery review'); }
  }
}

function scheduleDiscoveryScan() {
  nextDiscoveryAt = null;
  discoveryIntervalMs = 0;
  if (discoveryTimer) { clearInterval(discoveryTimer); discoveryTimer = null; }
  const config = getArpPresenceConfig();
  if (!config.discoveryEnabled) return;

  // Determine interval: use configured value or subnet-aware default (pick smallest network)
  const networks = dbGet('networks') || [];
  const smallestPrefix = networks.reduce((min, n) => {
    const p = subnetPrefixLen(n.subnet || '');
    return p < min ? p : min;
  }, 24);
  const defaults  = getDiscoveryDefaults(smallestPrefix);
  const intervalMs = Math.max(
    15 * 60 * 1000,
    ((config.discoveryIntervalMinutes ?? defaults.intervalMinutes) * 60 * 1000)
  );

  discoveryIntervalMs = intervalMs;
  nextDiscoveryAt = new Date(Date.now() + intervalMs).toISOString();
  discoveryTimer = setInterval(() => {
    nextDiscoveryAt = new Date(Date.now() + intervalMs).toISOString();
    runDiscoveryScan();
  }, intervalMs);
  console.log(`[discovery] Scheduled every ${Math.round(intervalMs / 60000)} min`);
}

// Restore schedule on startup
(function () {
  const config = getArpPresenceConfig();
  if (config.discoveryEnabled) scheduleDiscoveryScan();
})();

// ── Ping / reachability ───────────────────────────────────────────────────────

let pingCache = { results: {}, timestamp: 0, warning: null };
const PING_CACHE_TTL = 20 * 1000; // 20 s — serve cached results within this window
const PING_INTERVAL  = 60 * 1000; // 60 s — background re-scan cadence

function getTrackedIPs() {
  const rows = dbGet('ip_data') || [];
  return rows
    .filter(r => r.ip && r.status !== 'free')
    .map(r => r.ip);
}

function runFping(ips) {
  return new Promise((resolve) => {
    if (!ips.length) return resolve({ results: {}, warning: null });

    // Use execFile (not exec/shell) so error messages never include the full
    // command string with every IP address in it.
    //
    // fping flags:
    //   -a  print only alive hosts to stdout (one per line)
    //   -q  quiet — suppress per-packet stats on stderr
    //   -t  per-host timeout in ms
    //
    // NOTE: do NOT use -c (count mode). In count mode fping writes stats to
    // stderr instead of printing alive hosts to stdout, so -a has no effect
    // and stdout comes back empty — every host appears down regardless.
    // Without -c, fping sends one probe per host by default (correct behaviour).
    //
    // Exit codes:  0 = all alive,  1 = some unreachable (normal),  other = error
    const args = ['-a', '-q', '-t', '500', ...ips];
    execFile('fping', args, { timeout: 15000 }, (err, stdout) => {
      if (err) {
        // err.code === 1 means "some hosts unreachable" — that is normal; parse stdout as usual.
        if (err.code === 1) {
          const alive = new Set(stdout.trim().split('\n').filter(Boolean));
          const results = {};
          for (const ip of ips) results[ip] = alive.has(ip) ? 'up' : 'down';
          return resolve({ results, warning: null });
        }

        // err.code === 'ENOENT' → binary not found on PATH
        // err.code === 'EPERM' or err.errno === -1 → lacks CAP_NET_RAW
        let warning;
        if (err.code === 'ENOENT') {
          warning = 'fping is not installed. Run the update script (ip-manager-update) to install it automatically, or manually: apt-get install fping && setcap cap_net_raw+ep $(which fping)';
        } else if (err.code === 'EPERM' || err.code === 1 || (err.stderr || '').includes('Operation not permitted')) {
          warning = 'fping lacks raw socket permission. Run: setcap cap_net_raw+ep $(which fping)';
        } else {
          // Never expose the raw error — it can contain hundreds of IP addresses.
          warning = 'fping encountered an error — ping status unavailable. Check server logs for details.';
        }
        console.warn('[ping] fping error (code=%s):', err.code, err.message ? err.message.slice(0, 120) : '');
        return resolve({ results: {}, warning });
      }

      const alive = new Set(stdout.trim().split('\n').filter(Boolean));
      const results = {};
      for (const ip of ips) results[ip] = alive.has(ip) ? 'up' : 'down';
      resolve({ results, warning: null });
    });
  });
}

// Consecutive-failure counters, so a single dropped packet does not raise an
// alert. An IP must be down for `minOfflineCycles` consecutive polls before
// device.offline fires, and notifiedOffline stops it firing again every cycle.
const offlineStreak = new Map();   // ip → consecutive 'down' count
const notifiedOffline = new Set(); // ips we have already alerted about

function detectPingTransitions(results) {
  let cfg;
  try { cfg = getNotificationConfig(); } catch { return; }
  const threshold = Math.max(1, Number(cfg.minOfflineCycles) || 2);

  // Resolve entry names once so alerts read "NAS (192.168.0.50)".
  const entries = dbGet('ip_data') || [];
  const nameFor = (ip) => {
    const e = entries.find((x) => x.ip === ip);
    const label = e && (e.assetName || e.hostname);
    return label ? `${label} (${ip})` : ip;
  };

  const entryFor = (ip) => entries.find((x) => x.ip === ip);

  for (const [ip, status] of Object.entries(results)) {
    // A host under maintenance is down on purpose. Suppress the alert, and
    // clear any streak so it does not fire the moment the flag is removed —
    // by then the device is usually back anyway.
    if (inMaintenance(entryFor(ip))) {
      offlineStreak.delete(ip);
      notifiedOffline.delete(ip);
      continue;
    }

    if (status === 'down') {
      const streak = (offlineStreak.get(ip) || 0) + 1;
      offlineStreak.set(ip, streak);
      if (streak === threshold && !notifiedOffline.has(ip)) {
        notifiedOffline.add(ip);
        deviceHistory.record(ip, 'offline');
        recordEvent({
          type: 'device.offline',
          message: `${nameFor(ip)} is offline`,
          meta: { ip, consecutiveFailures: streak },
        });
      }
    } else if (status === 'up') {
      offlineStreak.delete(ip);
      if (notifiedOffline.has(ip)) {
        notifiedOffline.delete(ip);
        deviceHistory.record(ip, 'online');
        recordEvent({
          type: 'device.online',
          message: `${nameFor(ip)} is back online`,
          meta: { ip },
        });
      }
    }
  }

  // Forget IPs that are no longer tracked, so the maps cannot grow unbounded.
  for (const ip of [...offlineStreak.keys()]) if (!(ip in results)) offlineStreak.delete(ip);
  for (const ip of [...notifiedOffline]) if (!(ip in results)) notifiedOffline.delete(ip);
}

async function refreshPingCache() {
  const ips = getTrackedIPs();
  if (!ips.length) return;
  const { results, warning } = await runFping(ips);
  const previous = pingCache.results || {};
  pingCache = { results, timestamp: Date.now(), warning };

  // Only look for transitions once we have a baseline — otherwise every device
  // that happens to be off would alert the moment the server starts.
  if (Object.keys(previous).length) {
    try { detectPingTransitions(results); } catch (e) { console.warn(`[notify] ping transition check failed: ${e.message}`); }
  } else {
    // Seed the streak counters silently on the first run after a restart.
    for (const [ip, status] of Object.entries(results)) if (status === 'down') offlineStreak.set(ip, 1);
  }

  // Update last-seen timestamps for every IP that responded — only if enabled
  const presenceConfig = getArpPresenceConfig();
  if (presenceConfig.lastSeenEnabled) {
    const now = new Date().toISOString();
    let changed = false;
    for (const [ip, status] of Object.entries(results)) {
      if (status === 'up') {
        lastSeenData[ip] = now;
        changed = true;
      }
    }
    if (changed) dbSet('last_seen_data', lastSeenData);
  }
}

// Background poller — runs immediately on startup, then every PING_INTERVAL
refreshPingCache();
setInterval(refreshPingCache, PING_INTERVAL);

// GET /api/ping-status — returns cached results; forces refresh if cache is stale
app.get('/api/ping-status', requireAuth, async (req, res) => {
  const force = req.query.force === '1';
  const stale = (Date.now() - pingCache.timestamp) > PING_CACHE_TTL;
  if (force || stale) await refreshPingCache();
  res.json({
    results:   pingCache.results,
    warning:   pingCache.warning,
    cachedAt:  toEpochSeconds(pingCache.timestamp),
    nextIn:    toSecondsRemaining(PING_INTERVAL, pingCache.timestamp),
    lastSeen:  lastSeenData,  // { [ip]: isoString } — populated when lastSeenEnabled
  });
});

// ── Service health checks ─────────────────────────────────────────────────────
// Opt-in HTTP/HTTPS probe per entry.  Entries with a non-empty `healthPort`
// field are included in the background scan.  TLS cert errors are always
// ignored (self-signed certs are the norm in home-lab environments).

let serviceHealthCache = { results: {}, timestamp: 0 };
const HEALTH_CACHE_TTL = 20 * 1000; // 20 s — serve cached within this window
const HEALTH_INTERVAL  = 60 * 1000; // 60 s — background re-scan cadence

function probeService(scheme, ip, port, path, timeoutMs = 4000) {
  return new Promise((resolve) => {
    const mod = scheme === 'https' ? https : http;
    const options = {
      hostname: ip,
      port:     parseInt(port, 10),
      path:     path || '/',
      method:   'GET',
      timeout:  timeoutMs,
      rejectUnauthorized: false,
      headers: { 'User-Agent': 'IPManager-HealthCheck/1.0', 'Connection': 'close' },
    };
    const req = mod.request(options, (res) => {
      res.resume(); // drain body so socket is released
      resolve({ status: res.statusCode < 500 ? 'up' : 'down', code: res.statusCode });
    });
    req.on('timeout', () => { req.destroy(); resolve({ status: 'down', code: null }); });
    req.on('error',   () =>                  resolve({ status: 'down', code: null }));
    req.end();
  });
}

async function runServiceHealthChecks() {
  const rows = dbGet('ip_data') || [];
  const targets = rows.filter(r => r.ip && r.status !== 'free' && r.healthPort);
  if (!targets.length) return;

  const probes = targets.map(r =>
    probeService(r.healthScheme || 'http', r.ip, r.healthPort, r.healthPath || '/')
      .then(result => ({ ip: r.ip, ...result }))
  );
  const settled = await Promise.all(probes);
  const results = {};
  for (const { ip, status, code } of settled) results[ip] = { status, code };

  // Alert on health transitions. Unlike ping there is no flap guard: a health
  // check is a deliberate HTTP probe of a service, so a single failure is
  // already meaningful.
  const previous = serviceHealthCache.results || {};
  if (Object.keys(previous).length) {
    try {
      const nameFor = (ip) => {
        const e = rows.find((x) => x.ip === ip);
        const label = e && (e.assetName || e.hostname);
        return label ? `${label} (${ip})` : ip;
      };
      for (const [ip, current] of Object.entries(results)) {
        const before = previous[ip];
        if (!before) continue;
        if (before.status === 'up' && current.status === 'down') {
          deviceHistory.record(ip, 'health.down', current.code ? `HTTP ${current.code}` : null);
          recordEvent({
            type: 'health.down',
            message: `Health check failing for ${nameFor(ip)}${current.code ? ` (HTTP ${current.code})` : ''}`,
            meta: { ip, code: current.code || null },
          });
        } else if (before.status === 'down' && current.status === 'up') {
          deviceHistory.record(ip, 'health.up');
          recordEvent({ type: 'health.up', message: `Health check recovered for ${nameFor(ip)}`, meta: { ip } });
        }
      }
    } catch (e) {
      console.warn(`[notify] health transition check failed: ${e.message}`);
    }
  }

  serviceHealthCache = { results, timestamp: Date.now() };
}

// Background poller — runs immediately on startup, then every HEALTH_INTERVAL
runServiceHealthChecks();
setInterval(runServiceHealthChecks, HEALTH_INTERVAL);

// GET /api/service-health — returns cached results; forces refresh if stale or ?force=1
app.get('/api/service-health', requireAuth, async (req, res) => {
  const force = req.query.force === '1';
  const stale = (Date.now() - serviceHealthCache.timestamp) > HEALTH_CACHE_TTL;
  if (force || stale) await runServiceHealthChecks();
  res.json({
    results:  serviceHealthCache.results,
    cachedAt: toEpochSeconds(serviceHealthCache.timestamp),
    nextIn:   toSecondsRemaining(HEALTH_INTERVAL, serviceHealthCache.timestamp),
  });
});

// ── Proxmox VM live status ────────────────────────────────────────────────────
// Polls the running/stopped/paused state of every Proxmox-tagged entry.
// Matches entries via the "VMID: X | Node: Y" pattern written into the notes
// field by the importer and sync — no schema changes required.
// Read-only: we query state only, never send commands to Proxmox.

let proxmoxVmStatusCache = { results: {}, timestamp: 0 };
const PROXMOX_STATUS_TTL      = 30 * 1000; // 30 s — serve cached within this window
const PROXMOX_STATUS_INTERVAL = 60 * 1000; // 60 s — background re-scan cadence

// Parse "VMID: 101 | Node: pve1" from the notes field written by importer/sync.
function parseProxmoxNotes(notes) {
  if (!notes) return null;
  const vmidMatch = notes.match(/VMID:\s*(\d+)/i);
  const nodeMatch = notes.match(/Node:\s*([^\s|]+)/i);
  if (!vmidMatch || !nodeMatch) return null;
  return { vmid: vmidMatch[1], node: nodeMatch[1].trim() };
}

async function runProxmoxVmStatusCheck() {
  const config = getProxmoxSyncConfig();
  if (!config.host || !config.token) return; // not configured — skip silently

  // Normalise host / port (same logic as sync and discover endpoints)
  let host = config.host.replace(/^https?:\/\//i, '').trim().replace(/\/+$/, '');
  let port = 8006;
  const colonIdx = host.lastIndexOf(':');
  if (colonIdx > 0 && !host.includes(']')) {
    const maybePort = parseInt(host.slice(colonIdx + 1));
    if (!isNaN(maybePort)) { port = maybePort; host = host.slice(0, colonIdx); }
  }

  const ipData = dbGet('ip_data') || [];
  // Use dedicated fields first; fall back to parsing notes for entries imported
  // before this change was made (migration may not have run yet on first boot)
  const targets = ipData.filter(e => {
    if (!e.ip) return false;
    if (e.proxmoxVmid && e.proxmoxNode) return true;
    // Legacy fallback: proxmox-tagged entry with parseable notes
    return (e.tags || []).includes('proxmox') && parseProxmoxNotes(e.notes);
  });
  if (!targets.length) return;

  const probes = targets.map(async (entry) => {
    // Prefer dedicated fields; fall back to parsed notes for legacy entries
    let vmid = entry.proxmoxVmid;
    let node  = entry.proxmoxNode;
    let kind  = entry.proxmoxKind || (entry.type === 'LXC' ? 'lxc' : 'qemu');
    if (!vmid || !node) {
      const parsed = parseProxmoxNotes(entry.notes);
      if (!parsed) return null;
      vmid = parsed.vmid;
      node = parsed.node;
    }
    try {
      const data = await proxmoxFetch(
        host, port,
        `/nodes/${node}/${kind}/${vmid}/status/current`,
        config.token, !!config.ignoreTLS
      );
      return { ip: entry.ip, status: data.status || 'unknown', vmid, node, kind };
    } catch {
      return { ip: entry.ip, status: 'unknown', vmid, node, kind };
    }
  });

  const settled = (await Promise.all(probes)).filter(Boolean);
  const results = {};
  for (const { ip, status, vmid, node, kind } of settled) {
    results[ip] = { status, vmid, node, kind };
  }
  proxmoxVmStatusCache = { results, timestamp: Date.now() };
}

// Background poller — only fires if Proxmox is configured
runProxmoxVmStatusCheck();
setInterval(runProxmoxVmStatusCheck, PROXMOX_STATUS_INTERVAL);

// GET /api/proxmox-vm-status — returns cached VM state; forces refresh if stale or ?force=1
app.get('/api/proxmox-vm-status', requireAuth, async (req, res) => {
  const force = req.query.force === '1';
  const stale = (Date.now() - proxmoxVmStatusCache.timestamp) > PROXMOX_STATUS_TTL;
  if (force || stale) await runProxmoxVmStatusCheck();
  res.json({
    results:  proxmoxVmStatusCache.results,
    cachedAt: toEpochSeconds(proxmoxVmStatusCache.timestamp),
    nextIn:   toSecondsRemaining(PROXMOX_STATUS_INTERVAL, proxmoxVmStatusCache.timestamp),
  });
});

// ── In-browser update ─────────────────────────────────────────────────────────
// The browser can reconnect after a restart using the job ID. The update
// worker belongs to systemd and never depends on an open HTTP response.
const updates = require('./lib/updateJob');
const UPDATE_RESULT = path.join(__dirname, '.update-result.json');

app.post('/api/update/start', requireAuth, async (req, res) => {
  try {
    const release = versionCheckCache.result;
    const target = release?.latest?.replace(/^v/, '');
    if (!release?.updateAvailable || (req.body?.target && req.body.target !== release.latest))
      return res.status(409).json({ error: 'Release information changed. Check for updates again.' });
    const result = await updates.start(APP_VERSION, target);
    res.status(result.code || 200).json(result);
  } catch {
    res.status(503).json({ error: 'Cannot access update status. Check disk space and server permissions.' });
  }
});

app.get('/api/update/result', requireAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const job = await updates.readJob();
    if (req.query.job === '1') return res.json({ job, runningVersion: APP_VERSION });
    // Keep the existing result response available for older sessions.
    res.json(fs.existsSync(UPDATE_RESULT) ? JSON.parse(fs.readFileSync(UPDATE_RESULT, 'utf8')) : null);
  } catch { res.status(503).json({ error: 'Update result unavailable.' }); }
});

// Compatibility stream for a dashboard left open during a release change.
app.get('/api/update/stream', requireAuth, (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  let last = 0;
  const send = line => res.write('data: ' + line + '\n\n');
  async function refresh() {
    try {
      const job = await updates.readJob();
      if (res.destroyed) return;
      if (!job || job.status !== 'running') {
        send((job?.status === 'success' ? 'SUCCESS:' : 'FAIL:') + (job?.message || 'No active update.'));
        return res.end();
      }
      while (last < job.step) {
        send('STEP:' + (last + 1) + ':6:' + updates.stages[last]);
        last++;
      }
      res.write(': heartbeat\n\n');
    } catch { res.end('data: FAIL:Update status unavailable.\n\n'); }
  }
  const timer = setInterval(refresh, 3000);
  res.on('close', () => clearInterval(timer));
  refresh();
});

// GET /api/version-check — compares installed version against latest GitHub release
// Result is cached for 1 hour to avoid hammering the GitHub API.
const GITHUB_REPO       = 'xy-io/ip-manager';
const VERSION_CHECK_TTL = 60 * 60 * 1000; // 1 hour
let versionCheckCache   = { result: null, fetchedAt: 0 };

function fetchLatestGitHubRelease() {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: 'api.github.com',
      path:     `/repos/${GITHUB_REPO}/releases/latest`,
      method:   'GET',
      headers:  { 'User-Agent': 'ip-manager-version-check', 'Accept': 'application/vnd.github.v3+json' },
    };
    const req = https.request(opts, res => {
      let body = '';
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        try { resolve(JSON.parse(body)); }
        catch { reject(new Error('Invalid JSON from GitHub')); }
      });
    });
    req.on('error', reject);
    req.setTimeout(8000, () => { req.destroy(); reject(new Error('Timeout')); });
    req.end();
  });
}

app.get('/api/version-check', requireAuth, async (req, res) => {
  const force = req.query.force === '1';
  const stale = (Date.now() - versionCheckCache.fetchedAt) > VERSION_CHECK_TTL;
  if (force || stale || !versionCheckCache.result) {
    try {
      const data   = await fetchLatestGitHubRelease();
      const latest = (data.tag_name || '').replace(/^v/, '');
      // During a build the file on disk may already contain the target.
      const installed = APP_VERSION.replace(/^v/, '');
      // Simple numeric comparison: split on '.' and compare each segment
      function versionGt(a, b) {
        const pa = a.split('.').map(Number);
        const pb = b.split('.').map(Number);
        for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
          const diff = (pa[i] || 0) - (pb[i] || 0);
          if (diff !== 0) return diff > 0;
        }
        return false;
      }
      versionCheckCache = {
        result: {
          installed:       `v${installed}`,
          latest:          `v${latest}`,
          updateAvailable: versionGt(latest, installed),
          releaseUrl:      data.html_url || `https://github.com/${GITHUB_REPO}/releases/latest`,
          releaseName:     data.name || `v${latest}`,
          checkedAt:       Date.now(),
        },
        fetchedAt: Date.now(),
      };
    } catch (err) {
      // Network unreachable or GitHub down — return degraded response, don't crash
      return res.json({ error: 'Could not reach GitHub', detail: err.message });
    }
  }
  res.json(versionCheckCache.result);
});

// GET /api/changelog — parses CHANGELOG.md and returns structured version list
app.get('/api/changelog', requireAuth, (req, res) => {
  try {
    const clPath = path.join(__dirname, '..', 'CHANGELOG.md');
    const raw = fs.readFileSync(clPath, 'utf8');
    // Split on ## v headings to get per-version blocks
    const blocks = raw.split(/^## (v[\d.]+)/m).slice(1);
    const entries = [];
    for (let i = 0; i < blocks.length; i += 2) {
      const version = blocks[i].trim();
      const body    = (blocks[i + 1] || '').replace(/^---\s*$/m, '').trim();
      // Extract bold title before the em-dash as a short heading
      const titleMatch = body.match(/^\*\*(.+?)\*\*/);
      const title   = titleMatch ? titleMatch[1] : version;
      entries.push({ version, title, body });
    }
    res.json({ entries });
  } catch (err) {
    res.status(500).json({ error: 'Could not read changelog', detail: err.message });
  }
});

// ── Support bundle ────────────────────────────────────────────────────────────
// GET /api/support/bundle — collects system diagnostics into a downloadable text file.
// Contains NO IP data, hostnames, notes, or credentials — only system/runtime info.


app.get('/api/support/bundle', requireAuth, async (req, res) => {
  const run = (cmd) => new Promise(resolve => {
    exec(cmd, { timeout: 10000 }, (err, stdout, stderr) => {
      resolve((stdout || stderr || err?.message || '(no output)').trim());
    });
  });

  let appVersion = 'unknown';
  let ipCount = 0;
  let networkCount = 0;
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
    appVersion = pkg.version;
  } catch {}
  try { const d = dbGet('ip_data');       ipCount      = Array.isArray(d) ? d.filter(e => e.assetName !== 'Free' && e.assetName !== 'Reserved').length : 0; } catch {}
  try { const d = dbGet('networks');      networkCount = Array.isArray(d) ? d.length : 0; } catch {}

  const [uname, nodeVer, npmVer, diskInfo, memInfo, svcStatus, svcLogs, updateResult, rcloneVer] = await Promise.all([
    run('uname -a'),
    run('node --version'),
    run('npm --version'),
    run('df -h /opt/ip-manager 2>/dev/null || df -h /'),
    run('free -h'),
    run('systemctl status ip-manager-api --no-pager 2>/dev/null || echo "systemctl not available"'),
    run('journalctl -u ip-manager-api -n 300 --no-pager 2>/dev/null || echo "journalctl not available"'),
    run('cat /opt/ip-manager/server/.update-result.json 2>/dev/null || echo "(no update result on file)"'),
    run('rclone --version 2>/dev/null | head -1 || echo "rclone not installed"'),
  ]);

  const sep = (title) => `\n${'='.repeat(60)}\n  ${title}\n${'='.repeat(60)}\n`;

  const bundle = [
    `IP Address Manager — Support Bundle`,
    `Generated : ${new Date().toISOString()}`,
    `App version: v${appVersion}`,
    `Networks   : ${networkCount}`,
    `Assigned entries: ${ipCount}`,
    sep('SYSTEM'),
    uname,
    sep('RUNTIME'),
    `Node.js : ${nodeVer}`,
    `npm     : ${npmVer}`,
    `rclone  : ${rcloneVer}`,
    sep('DISK SPACE'),
    diskInfo,
    sep('MEMORY'),
    memInfo,
    sep('SERVICE STATUS'),
    svcStatus,
    sep('LAST UPDATE RESULT'),
    updateResult,
    sep('RECENT SERVICE LOGS (last 300 lines)'),
    redactSecrets(svcLogs),
  ].join('\n');

  const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="ip-manager-support-${ts}.txt"`);
  res.send(bundle);
});

// ── Proxmox scheduled sync ────────────────────────────────────────────────────
// Periodically re-queries Proxmox and updates any entries that have drifted
// (e.g. a VM or LXC migrated to a different node after an HA failover).
// Only updates entries already tagged 'proxmox' — never auto-adds new ones.

let proxmoxSyncCache = { lastRun: null, changesFound: 0, changeLog: [], running: false, lastError: null };
let proxmoxSyncTimer  = null;
const PROXMOX_SYNC_MIN_INTERVAL = 15 * 60 * 1000; // 15 min floor

function getProxmoxSyncConfig() {
  return dbGet('proxmox_sync_config') || {
    host: '', token: '', ignoreTLS: true, enabled: false, intervalMinutes: 60,
    lastRun: null, changesFound: 0,
  };
}

function scheduleProxmoxSync() {
  if (proxmoxSyncTimer) { clearInterval(proxmoxSyncTimer); proxmoxSyncTimer = null; }
  const config = getProxmoxSyncConfig();
  if (!config.enabled || !config.host || !config.token) return;
  const interval = Math.max(PROXMOX_SYNC_MIN_INTERVAL, (config.intervalMinutes || 60) * 60 * 1000);
  proxmoxSyncTimer = setInterval(runProxmoxSync, interval);
  console.log(`[proxmox-sync] Scheduled every ${config.intervalMinutes || 60} min`);
}

async function runProxmoxSync() {
  if (proxmoxSyncCache.running) return; // prevent overlapping runs
  const config = getProxmoxSyncConfig();
  if (!config.enabled || !config.host || !config.token) return;

  proxmoxSyncCache = { ...proxmoxSyncCache, running: true, lastError: null };
  console.log('[proxmox-sync] Starting sync…');

  try {
    // Normalise host / port (same logic as the discover endpoint)
    let host = config.host.replace(/^https?:\/\//i, '').trim().replace(/\/+$/, '');
    let port = 8006;
    const colonIdx = host.lastIndexOf(':');
    if (colonIdx > 0 && !host.includes(']')) {
      const maybePort = parseInt(host.slice(colonIdx + 1));
      if (!isNaN(maybePort)) { port = maybePort; host = host.slice(0, colonIdx); }
    }

    const { entries } = await discoverProxmox(host, port, config.token, !!config.ignoreTLS);
    const ipData = dbGet('ip_data') || [];
    const ipMap  = new Map(ipData.map(e => [e.ip, e]));

    let changesFound = 0;
    const changeLog  = [];

    for (const proxEntry of entries) {
      const existing = ipMap.get(proxEntry.ip);
      // Skip IPs not in the manager, and skip entries not tagged 'proxmox'
      // (we don't want to stomp over user-managed entries just because the IP
      //  happened to be reused by a Proxmox VM at some point)
      if (!existing) continue;
      if (!(existing.tags || []).includes('proxmox')) continue;

      const changes = {};

      // Node change — the primary HA failover signal
      if (proxEntry.location && proxEntry.location !== existing.location) {
        changes.location = { from: existing.location, to: proxEntry.location };
        existing.location = proxEntry.location;
      }
      // Name / asset name change
      if (proxEntry.assetName && proxEntry.assetName !== existing.assetName) {
        changes.assetName = { from: existing.assetName, to: proxEntry.assetName };
        existing.assetName = proxEntry.assetName;
      }
      // Keep dedicated Proxmox fields in sync (VMID shouldn't change, node may on HA failover)
      if (proxEntry.proxmoxNode && proxEntry.proxmoxNode !== existing.proxmoxNode) {
        existing.proxmoxNode = proxEntry.proxmoxNode;
      }
      if (proxEntry.proxmoxKind && !existing.proxmoxKind) {
        existing.proxmoxKind = proxEntry.proxmoxKind;
      }
      if (proxEntry.proxmoxVmid && !existing.proxmoxVmid) {
        existing.proxmoxVmid = proxEntry.proxmoxVmid;
      }

      if (Object.keys(changes).length > 0) {
        existing.updatedAt = new Date().toISOString();
        existing.lastModified = existing.updatedAt;
        // Prepend to per-entry change history (same format as manual edits)
        if (!existing.history) existing.history = [];
        existing.history.unshift({ at: existing.updatedAt, by: 'proxmox-sync', changes });
        if (existing.history.length > 20) existing.history = existing.history.slice(0, 20);
        changesFound++;
        changeLog.push({ ip: existing.ip, name: existing.assetName, changes });
      }
    }

    if (changesFound > 0) {
      dbSet('ip_data', ipData);
      console.log(`[proxmox-sync] Updated ${changesFound} entr${changesFound === 1 ? 'y' : 'ies'}`);
    } else {
      console.log('[proxmox-sync] No changes detected');
    }

    const lastRun = new Date().toISOString();
    proxmoxSyncCache = { lastRun, changesFound, changeLog: changeLog.slice(0, 50), running: false, lastError: null };

    // Persist last-run metadata (not the full change log)
    dbSet('proxmox_sync_config', { ...config, lastRun, changesFound });

  } catch (err) {
    console.error('[proxmox-sync] Error:', err.message);
    proxmoxSyncCache = { ...proxmoxSyncCache, running: false, lastError: err.message };
  }
}

// GET /api/proxmox-sync/config
app.get('/api/proxmox-sync/config', requireAuth, (req, res) => {
  const c = getProxmoxSyncConfig();
  // The Proxmox API token is a credential for another system. The Settings
  // screen (session) needs it to populate the field; an API key has no reason
  // to see it, so key-authenticated callers get tokenConfigured instead.
  const viaApiKey = !!req.apiKey;
  res.json({
    host:            c.host            || '',
    token:           viaApiKey ? null : (c.token || ''),
    tokenConfigured: !!c.token,
    ignoreTLS:       c.ignoreTLS       !== false,
    enabled:         c.enabled         === true,
    intervalMinutes: c.intervalMinutes || 60,
    lastRun:         c.lastRun         || null,
    changesFound:    c.changesFound    || 0,
  });
});

// POST /api/proxmox-sync/config — save settings and reschedule
app.post('/api/proxmox-sync/config', requireAuth, (req, res) => {
  const { host, token, ignoreTLS, enabled, intervalMinutes } = req.body || {};
  const current = getProxmoxSyncConfig();
  const updated = {
    ...current,
    host:            (host  || '').trim(),
    token:           (token || '').trim(),
    ignoreTLS:       ignoreTLS !== false,
    enabled:         enabled === true,
    intervalMinutes: Math.max(15, parseInt(intervalMinutes) || 60),
  };
  dbSet('proxmox_sync_config', updated);
  scheduleProxmoxSync(); // apply new schedule immediately
  res.json({ ok: true });
});

// GET /api/proxmox-sync/status — in-memory run state
app.get('/api/proxmox-sync/status', requireAuth, (req, res) => {
  res.json({
    lastRun:      proxmoxSyncCache.lastRun,
    changesFound: proxmoxSyncCache.changesFound,
    changeLog:    proxmoxSyncCache.changeLog,
    running:      proxmoxSyncCache.running,
    lastError:    proxmoxSyncCache.lastError,
  });
});

// POST /api/proxmox-sync/run — manual immediate trigger
app.post('/api/proxmox-sync/run', requireAuth, (req, res) => {
  if (proxmoxSyncCache.running) {
    return res.json({ ok: false, message: 'Sync already in progress' });
  }
  res.json({ ok: true, message: 'Proxmox sync started' });
  runProxmoxSync(); // fire and forget — client polls /status for results
});

// Restore schedule on server startup (uses persisted config)
scheduleProxmoxSync();

// ── DNS reverse lookup ────────────────────────────────────────────────────────
// Runs PTR lookups for all tracked IPs.
// Uses Node's built-in dns.Resolver so we can point at a custom server (e.g.
// a Pi-hole or router) without any extra npm dependencies.

const dnsModule = require('dns');

let dnsCache = { results: {}, timestamp: 0, warning: null };
const DNS_INTERVAL = 24 * 60 * 60 * 1000; // 24 hours

function getDnsConfigs() {
  const existing = dbGet('dns_configs');
  if (existing && typeof existing === 'object') return existing;
  // Migrate from old single dns_config
  const old = dbGet('dns_config');
  if (old && typeof old === 'object') {
    const migrated = { 'net-1': { server: old.server || '', enabled: old.enabled !== false, lastRun: old.lastRun || null } };
    dbSet('dns_configs', migrated);
    return migrated;
  }
  return {};
}

// Build a Resolver pointed at the configured server; fall back to system resolver.
function makeResolver(server) {
  const resolver = new dnsModule.Resolver();
  if (server && server.trim()) {
    try {
      resolver.setServers([server.trim()]);
    } catch (e) {
      console.warn('[dns] Invalid server address "%s":', server, e.message);
    }
  }
  return resolver;
}

// PTR lookup for one IP — resolves to hostname string or null on any failure.
function ptrLookup(resolver, ip) {
  return new Promise((resolve) => {
    resolver.reverse(ip, (err, names) => {
      if (err || !names || !names[0]) return resolve(null);
      // Strip trailing dot that some resolvers append
      resolve(names[0].replace(/\.$/, ''));
    });
  });
}

async function refreshDnsCache() {
  const configs  = getDnsConfigs();
  const networks = dbGet('networks') || [];
  const allRows  = dbGet('ip_data')  || [];
  const results  = {};
  const updatedConfigs = { ...configs };

  await Promise.all(
    networks.map(async (network) => {
      const cfg = configs[network.id] || { server: '', enabled: true };
      if (!cfg.enabled) return;
      const ips = allRows
        .filter(r => r.networkId === network.id && r.ip && r.assetName !== 'Free' && r.assetName !== 'Reserved')
        .map(r => r.ip);
      if (!ips.length) return;
      const resolver = makeResolver(cfg.server);
      await Promise.all(ips.map(async (ip) => {
        results[ip] = { ptr: await ptrLookup(resolver, ip) };
      }));
      updatedConfigs[network.id] = { ...cfg, lastRun: new Date().toISOString() };
    })
  );

  dbSet('dns_configs', updatedConfigs);
  dnsCache = { results, timestamp: Date.now(), warning: null };
  console.log(`[dns] Reverse lookup complete for ${Object.keys(results).length} IPs across ${networks.length} network(s)`);
}

// Background poller — every 24 h; does NOT run immediately at startup
// (DNS is a slow operation; we fetch cached results on first page load instead)
setInterval(refreshDnsCache, DNS_INTERVAL);

// GET /api/dns-config — returns per-network config map
app.get('/api/dns-config', requireAuth, (req, res) => {
  res.json({ configs: getDnsConfigs() });
});

// POST /api/dns-config — update one network's DNS config
app.post('/api/dns-config', requireAuth, (req, res) => {
  const { networkId, server, enabled } = req.body || {};
  if (!networkId) return res.status(400).json({ error: 'networkId required' });
  const configs = getDnsConfigs();
  configs[networkId] = { ...(configs[networkId] || {}), server: (server || '').trim(), enabled: enabled !== false };
  dbSet('dns_configs', configs);
  res.json({ ok: true });
});

// GET /api/dns-status
app.get('/api/dns-status', requireAuth, async (req, res) => {
  const forceParam = req.query.force === '1';
  const trackedIPs = (dbGet('ip_data') || [])
    .filter(r => r.ip && r.assetName !== 'Free' && r.assetName !== 'Reserved')
    .map(r => r.ip);
  const hasUncachedIPs = trackedIPs.some(ip => !(ip in dnsCache.results));
  if (forceParam || !dnsCache.timestamp || hasUncachedIPs) await refreshDnsCache();
  res.json({
    results:  dnsCache.results,
    warning:  dnsCache.warning,
    cachedAt: toEpochSeconds(dnsCache.timestamp),
    configs:  getDnsConfigs(),
  });
});

// ── Domains routes — see routes/domains.js ──
require('./routes/domains')(app, { dbGet, dbSet, recordEvent, requireAuth });

// ── ARP Presence API ──────────────────────────────────────────────────────────
// Settings and status for "Last Seen Timestamps" and "Background Discovery Scan"

// GET /api/arp-presence/config
app.get('/api/arp-presence/config', requireAuth, (req, res) => {
  const config = getArpPresenceConfig();

  // Compute subnet-aware defaults so the frontend can show them as placeholders
  const networks = dbGet('networks') || [];
  const smallestPrefix = networks.reduce((min, n) => {
    const p = subnetPrefixLen(n.subnet || '');
    return p < min ? p : min;
  }, 24);
  const defaults = getDiscoveryDefaults(smallestPrefix);

  res.json({
    lastSeenEnabled:            config.lastSeenEnabled          === true,
    discoveryEnabled:           config.discoveryEnabled         === true,
    discoveryIntervalMinutes:   config.discoveryIntervalMinutes == null ? null : Math.max(15, config.discoveryIntervalMinutes),
    discoveryBandwidthKbps:     config.discoveryBandwidthKbps   ?? null,
    discoveryInterface:         config.discoveryInterface        || '',
    lastDiscoveryRun:           config.lastDiscoveryRun          || null,
    // Subnet-aware auto-defaults shown in UI as placeholder hints
    defaultIntervalMinutes:     defaults.intervalMinutes,
    defaultBandwidthKbps:       defaults.bandwidthKbps,
    subnetPrefixLen:            smallestPrefix,
  });
});

// POST /api/arp-presence/config — save settings and reschedule
app.post('/api/arp-presence/config', requireAuth, (req, res) => {
  const {
    lastSeenEnabled,
    discoveryEnabled,
    discoveryIntervalMinutes,
    discoveryBandwidthKbps,
    discoveryInterface,
  } = req.body || {};

  const current = getArpPresenceConfig();
  const updated = {
    ...current,
    lastSeenEnabled:           lastSeenEnabled  === true,
    discoveryEnabled:          discoveryEnabled === true,
    discoveryIntervalMinutes:  discoveryIntervalMinutes != null
      ? Math.max(15, parseInt(discoveryIntervalMinutes) || 15)
      : null,
    discoveryBandwidthKbps:    discoveryBandwidthKbps != null
      ? Math.max(50, parseInt(discoveryBandwidthKbps) || 1000)
      : null,
    discoveryInterface: (discoveryInterface || '').trim(),
  };
  dbSet('arp_presence_config', updated);
  scheduleDiscoveryScan(); // apply new schedule immediately
  res.json({ ok: true });
});

// GET /api/arp-presence/status — current discovery state + last seen summary
app.get('/api/arp-presence/status', requireAuth, (req, res) => {
  const config = getArpPresenceConfig();
  res.json({
    lastSeen:       lastSeenData,          // { [ip]: isoString }
    discovery: {
      running:      discoveryState.running,
      lastRun:      discoveryState.lastRun,
      lastResults:  discoveryState.lastResults,
      lastError:    discoveryState.lastError,
    },
    lastSeenEnabled:  config.lastSeenEnabled  === true,
    discoveryEnabled: config.discoveryEnabled === true,
  });
});

// POST /api/arp-presence/scan — manual immediate discovery scan
app.post('/api/arp-presence/scan', requireAuth, (req, res) => {
  if (discoveryState.running) {
    return res.json({ ok: false, message: 'Scan already in progress' });
  }
  res.json({ ok: true, message: 'Scan started' });
  runDiscoveryScan({ force: true }); // fire and forget — client polls /status for results
});

// POST /api/arp-presence/clear-last-seen — clears stored lastSeen data
app.post('/api/arp-presence/clear-last-seen', requireAuth, (req, res) => {
  lastSeenData = {};
  dbSet('last_seen_data', {});
  res.json({ ok: true });
});

// ── Subnet Blocks (Planned Blocks for Subnet Visualiser) ─────────────────────
// Stored in settings table as JSON under key `subnet_blocks_{networkId}`

// GET /api/subnet-blocks?network=net-1
app.get('/api/subnet-blocks', requireAuth, (req, res) => {
  const { network } = req.query;
  if (!network) return res.status(400).json({ error: 'network param required' });
  const key = `subnet_blocks_${network}`;
  const blocks = dbGet(key) || [];
  res.json({ networkId: network, blocks });
});

// POST /api/subnet-blocks — save blocks for a network
app.post('/api/subnet-blocks', requireAuth, (req, res) => {
  const { networkId, blocks } = req.body;
  if (!networkId) return res.status(400).json({ error: 'networkId required' });
  const key = `subnet_blocks_${networkId}`;
  dbSet(key, Array.isArray(blocks) ? blocks : []);
  res.json({ ok: true });
});

// ── MAC Vendor Lookup ─────────────────────────────────────────────────────────
// Uses the bundled oui-data npm package (IEEE OUI database, ~4 MB JSON).
// Loaded once on first request and cached in memory.

let ouiDb = null;
function getOuiDb() {
  if (!ouiDb) {
    try {
      ouiDb = require('oui-data');
    } catch (e) {
      console.warn('[oui] oui-data not available:', e.message);
      ouiDb = {};
    }
  }
  return ouiDb;
}

function lookupVendor(mac) {
  if (!mac) return null;
  // Normalise: strip separators, uppercase, take first 6 hex chars
  const prefix = mac.replace(/[^0-9a-fA-F]/g, '').toUpperCase().substring(0, 6);
  if (prefix.length < 6) return null;
  const db = getOuiDb();
  const entry = db[prefix];
  if (!entry) return null;
  // oui-data values are multi-line; first line is the vendor name
  return entry.split('\n')[0].trim() || null;
}

// GET /api/mac/vendor?mac=XX:XX:XX:XX:XX:XX
app.get('/api/mac/vendor', requireAuth, (req, res) => {
  const { mac } = req.query;
  if (!mac) return res.status(400).json({ error: 'mac query param required' });
  const vendor = lookupVendor(mac);
  res.json({ mac, vendor: vendor || null });
});

// ── Backup routes — see routes/backup.js ──
require('./routes/backup')(app, { dbGet, dbSet, recordEvent, requireAuth });

// ── Home Assistant API ────────────────────────────────────────────────────────
// Read-only JSON API authenticated by a static API key.
// No session cookie required — designed for polling by HA REST sensors.

function requireHaKey(req, res, next) {
  if (isValidSession(req.cookies[SESSION_COOKIE])) return next();

  if (!getApiKeys().length) {
    return apiError(res, 503, 'API not enabled',
      'No API key has been created yet. Create one in Settings → API Keys.');
  }
  const outcome = checkApiKey(req);
  if (!outcome) return apiError(res, 401, 'Unauthorised',
    'Supply a valid API key in the X-API-Key header.');
  if (!outcome.ok) return apiError(res, outcome.status, outcome.error, outcome.message);

  req.apiKey = outcome.key;
  if (!accounts.allowed({...req,method:req.method,path:req.path.slice(4)}, accounts.find(req.apiKey.owner||'owner'),req.apiKey)) return res.status(403).json({error:'Key access denied'});
  touchApiKey(outcome.key.id);
  next();
}

// ── Key management (session only — an API key can never manage keys) ──────────

// GET /api/keys — list all keys
app.get('/api/keys', requireAuth, (req, res) => {
  res.json({ keys: getApiKeys().map(({key,...item})=>item) });
});

// POST /api/keys — create a named key. Body: { label, scope }
app.post('/api/keys', requireAuth, (req, res) => {
  const { label, scope } = req.body || {};
  const cleanLabel = String(label || '').trim().slice(0, 64);
  if (!cleanLabel) return res.status(400).json({ error: 'A label is required' });
  if (scope !== 'read' && scope !== 'write') {
    return res.status(400).json({ error: "scope must be 'read' or 'write'" });
  }
  const {owner=req.user.id,area='All',days=0}=req.body;
  const principal=accounts.find(owner);
  if(!principal||principal.disabled||!['All',...Object.keys(accounts.areas)].includes(area)||![0,30,90,365].includes(days)||(scope==='write'&&principal.role==='Read-only'))return res.status(400).json({error:'Invalid account, permission or expiry'});
  const keys = getApiKeys();
  const entry = {
    owner,area,expiresAt:days?new Date(Date.now()+days*86400000).toISOString():null,
    id: crypto.randomUUID(),
    label: cleanLabel,
    key: generateApiKey(),
    scope,
    createdAt: new Date().toISOString(),
    lastUsedAt: null,
  };
  keys.push(entry);
  setApiKeys(keys);
  recordEvent({ type: 'apikey.created', message: `API key "${entry.label}" created (${entry.scope})`, meta: { id: entry.id, scope: entry.scope }, req });
  res.json(entry);
});

// PATCH /api/keys/:id — rename, change scope, or rotate the secret
app.patch('/api/keys/:id', requireAuth, (req, res) => {
  const keys = getApiKeys();
  const entry = keys.find((k) => k.id === req.params.id);
  if (!entry) return res.status(404).json({ error: 'Key not found' });

  const { label, scope, regenerate } = req.body || {};
  if (label !== undefined) {
    const cleanLabel = String(label).trim().slice(0, 64);
    if (!cleanLabel) return res.status(400).json({ error: 'A label is required' });
    entry.label = cleanLabel;
  }
  if (scope !== undefined) {
    if (scope !== 'read' && scope !== 'write') {
      return res.status(400).json({ error: "scope must be 'read' or 'write'" });
    }
    entry.scope = scope;
  }
  if (regenerate) {
    entry.key = generateApiKey();
    entry.lastUsedAt = null;
  }
  setApiKeys(keys);
  recordEvent({
    type: regenerate ? 'apikey.regenerated' : 'apikey.updated',
    message: regenerate ? `API key "${entry.label}" regenerated` : `API key "${entry.label}" updated`,
    meta: { id: entry.id, scope: entry.scope }, req,
  });
  const {key,...details}=entry;
  res.json(regenerate?entry:details);
});

// DELETE /api/keys/:id — revoke a key immediately
app.delete('/api/keys/:id', requireAuth, (req, res) => {
  const keys = getApiKeys();
  const remaining = keys.filter((k) => k.id !== req.params.id);
  if (remaining.length === keys.length) return res.status(404).json({ error: 'Key not found' });
  const removedKey = keys.find((k) => k.id === req.params.id);
  setApiKeys(remaining);
  recordEvent({ type: 'apikey.revoked', message: `API key "${removedKey ? removedKey.label : req.params.id}" revoked`, req });
  res.json({ ok: true });
});

// ── Notifications ─────────────────────────────────────────────────────────────

// GET /api/notifications/config — current configuration and the event catalogue
app.get('/api/notifications/config', requireAuth, (req, res) => {
  if (req.apiKey) return res.status(403).json({ error: 'Browser session required' });
  const M = require('./lib/monitoring');
  res.set('Cache-Control', 'no-store').json({
    config: getNotificationConfig(), catalogue: NOTIFY_EVENTS,
    destinations: M.get().providers.map(M.destination),
  });
});

// POST /api/notifications/config — save configuration
app.post('/api/notifications/config', requireAuth, (req, res) => {
  if (req.apiKey) return res.status(403).json({ error: 'Browser session required' });
  const { enabled, type, url, events, minOfflineCycles } = req.body || {};

  if (type !== undefined && type !== 'ntfy' && type !== 'webhook') {
    return res.status(400).json({ error: "type must be 'ntfy' or 'webhook'" });
  }
  if (url) {
    let parsed;
    try { parsed = new URL(url); } catch { return res.status(400).json({ error: 'url is not a valid URL' }); }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return res.status(400).json({ error: 'url must be http:// or https://' });
    }
  }
  const current = getNotificationConfig();
  const provider = req.body?.provider ?? current.provider;
  if (provider !== '' && !require('./lib/monitoring').get().providers.some(p => p.kind === provider)) {
    return res.status(400).json({ error: 'Select a saved destination' });
  }
  if ((enabled ?? current.enabled) && !provider && !String(url ?? current.url).trim()) {
    return res.status(400).json({ error: 'A destination URL is required to enable notifications' });
  }

  const next = {
    ...current, provider,
    ...(enabled !== undefined ? { enabled: !!enabled } : {}),
    ...(type !== undefined ? { type } : {}),
    ...(url !== undefined ? { url: String(url).trim() } : {}),
    ...(events !== undefined ? { events: { ...current.events, ...events } } : {}),
    ...(minOfflineCycles !== undefined
      ? { minOfflineCycles: Math.min(10, Math.max(1, parseInt(minOfflineCycles, 10) || 2)) }
      : {}),
  };
  dbSet('notification_config', next);
  recordEvent({ type: 'config.notifications_updated', message: `Notifications ${next.enabled ? 'enabled' : 'disabled'} (${next.provider || next.type})`, req });
  res.json({ config: next });
});

// POST /api/notifications/test — send a test message using the saved settings
app.post('/api/notifications/test', requireAuth, async (req, res) => {
  if (req.apiKey) return res.status(403).json({ error: 'Browser session required' });
  const cfg = getNotificationConfig();
  if (!cfg.provider && !cfg.url) return res.status(400).json({ error: 'Save a destination URL first' });

  // Bypass the enabled flag and the per-event toggles for the test, so the user
  // can verify delivery before switching notifications on.
  const ok = await dispatchNotification({
    id: 'test',
    ts: new Date().toISOString(),
    type: Object.keys(cfg.events).find((k) => cfg.events[k]) || 'device.offline',
    message: 'Test notification from IP Manager — delivery is working.',
    meta: { test: true },
    actor: 'session',
    source: null,
  }, true);
  if (!ok) return res.status(502).json({ error: 'Delivery failed. Check the saved destination.' });
  res.json({ ok: true, sentTo: cfg.provider || cfg.url, type: cfg.provider || cfg.type });
});

// ── Audit log ─────────────────────────────────────────────────────────────────

// GET /api/audit-log?limit=100&type=auth — recent system events
app.get('/api/audit-log', requireAuth, (req, res) => {
  const limit = Math.min(AUDIT_LIMIT, Math.max(1, parseInt(req.query.limit, 10) || 100));
  const prefix = req.query.type ? String(req.query.type) : null;
  let entries = getAuditLog();
  if (prefix) entries = entries.filter((e) => e.type.startsWith(prefix));
  res.json({ entries: entries.slice(0, limit), total: entries.length, limit: AUDIT_LIMIT });
});

// DELETE /api/audit-log — clear the log
app.delete('/api/audit-log', requireAuth, (req, res) => {
  dbSet('audit_log', []);
  recordEvent({ type: 'audit.cleared', message: 'Audit log cleared', req });
  res.json({ ok: true });
});

// ── Legacy Home Assistant key endpoints ───────────────────────────────────────
// Kept so an older cached frontend keeps working. These operate on the key
// labelled "Home Assistant" in the named key store.

function findHaKeyEntry() {
  const keys = getApiKeys();
  return keys.find((k) => k.label === 'Home Assistant' && k.scope==='read') || keys.find((k) => !k.owner && k.scope === 'read') || null;
}

app.get('/api/ha/key', requireAuth, (req, res) => {
  const entry = findHaKeyEntry();
  res.json({ enabled: !!entry, key: entry ? entry.key : null });
});

app.post('/api/ha/key', requireAuth, (req, res) => {
  const keys = getApiKeys();
  let entry = keys.find((k) => k.label === 'Home Assistant');
  if (entry) {
    entry.key = generateApiKey();
    entry.lastUsedAt = null;
  } else {
    entry = {
      id: crypto.randomUUID(),
      label: 'Home Assistant',
      key: generateApiKey(),
      scope: 'read',
      createdAt: new Date().toISOString(),
      lastUsedAt: null,
    };
    keys.push(entry);
  }
  setApiKeys(keys);
  res.json({ key: entry.key });
});

app.delete('/api/ha/key', requireAuth, (req, res) => {
  const entry = findHaKeyEntry();
  if (entry) setApiKeys(getApiKeys().filter((k) => k.id !== entry.id));
  res.json({ ok: true });
});

// GET /api/ha/summary — network overview for HA dashboard sensors
app.get('/api/ha/summary', requireHaKey, (req, res) => {
  const networks = dbGet('networks') || [];
  const allEntries = dbGet('ip_data') || [];
  const ping = pingCache.results || {};
  const health = serviceHealthCache.results || {};
  const domains = getDomains();

  let online = 0, offline = 0, unknown = 0, maintenance = 0;
  for (const e of allEntries) {
    // Maintenance is counted separately rather than folded into online or
    // offline. Calling a rebuilding host "online" would be untrue, and calling
    // it "offline" is exactly the alarm this flag exists to stop.
    if (inMaintenance(e)) { maintenance++; continue; }
    const s = haPingStatus(ping[e.ip]);
    if (s === 'online') online++;
    else if (s === 'offline') offline++;
    else unknown++;
  }

  const now = new Date();
  const domainsExpiringSoon = domains.filter(d => {
    if (!d.expiry) return false;
    const days = Math.ceil((new Date(d.expiry) - now) / 86400000);
    return days >= 0 && days <= 30;
  }).length;
  const domainsExpired = domains.filter(d => {
    if (!d.expiry) return false;
    return new Date(d.expiry) < now;
  }).length;

  res.json({
    devices_total:   allEntries.length,
    devices_online:  online,
    devices_offline: offline,
    devices_maintenance: maintenance,
    devices_unknown: unknown,
    networks:        networks.length,
    domains_total:   domains.length,
    domains_expiring_soon: domainsExpiringSoon,
    domains_expired: domainsExpired,
    updated: new Date().toISOString(),
  });
});

// GET /api/ha/devices — per-device status list
app.get('/api/ha/devices', requireHaKey, (req, res) => {
  const allEntries = dbGet('ip_data') || [];
  const networks   = dbGet('networks') || [];
  const ping       = pingCache.results || {};
  const health     = serviceHealthCache.results || {};

  const networkMap = Object.fromEntries(networks.map(n => [n.id, n.name]));

  const devices = allEntries
    .map(e => {
      const p = ping[e.ip];
      const h = health[e.ip];
      return {
        ip:       e.ip,
        name:     e.assetName || e.hostname || e.ip,
        hostname: e.hostname  || null,
        type:     e.type      || null,
        network:  networkMap[e.networkId] || null,
        tags:     e.tags      || [],
        // `ping` stays the true observed state — a client asking "is this
        // reachable?" must get the real answer. `maintenance` is reported
        // alongside so an automation can choose to ignore it, which is the
        // distinction a single overloaded field would destroy.
        ping:     haPingStatus(p),
        maintenance: inMaintenance(e),
        health:   h ? h.status : null,
        health_code: h ? (h.code || null) : null,
      };
    });

  res.json({ devices, count: devices.length, updated: new Date().toISOString() });
});

// GET /api/ha/domains — domain expiry status
app.get('/api/ha/domains', requireHaKey, (req, res) => {
  const domains = getDomains();
  const now = new Date();

  const result = domains.map(d => {
    const days = d.expiry
      ? Math.ceil((new Date(d.expiry) - now) / 86400000)
      : null;
    let status = 'unknown';
    if (days !== null) {
      if (days < 0)  status = 'expired';
      else if (days <= 30) status = 'critical';
      else if (days <= 60) status = 'warning';
      else status = 'ok';
    }
    return {
      domain:    d.domain,
      registrar: d.registrar || null,
      expiry:    d.expiry    || null,
      days_until_expiry: days,
      status,
      nameservers: d.nameservers || [],
      last_checked: d.lastChecked || null,
    };
  });

  res.json({ domains: result, count: result.length, updated: new Date().toISOString() });
});

// ── Start ─────────────────────────────────────────────────────────────────────

const PORT = 3001;
const HOST = '127.0.0.1'; // only accessible via Nginx proxy, not directly from outside

app.listen(PORT, HOST, () => {
  console.log(`IP Manager API listening on ${HOST}:${PORT}`);
  console.log(`Database: ${DB_PATH}`);
  console.log(`Auth: username="${getCredentials().username}"`);
});
