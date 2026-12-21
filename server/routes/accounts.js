'use strict';
const { randomUUID } = require('crypto');
const web = require('@simplewebauthn/server');
const A = require('../lib/accounts');
const { check } = A;
const { dbGet, dbSet } = require('../lib/db');
const S = require('../lib/sessions');
const { recordEvent } = require('../lib/events');
const { isDefaultCreds } = require('../lib/credentials');
const factor = require('../lib/twoFactor');
const { centre } = require('../lib/inbox');
const token = (req) => req.cookies[S.SESSION_COOKIE];
function audit(req, message) {
  recordEvent({ type: 'account.changed', message, req });
}
function route(fn) {
  return async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      res.json(await fn(req, req.body || {}, res));
    } catch (err) {
      const code = [400, 401, 403, 404, 409, 429].includes(err.status) ? err.status : 500;
      res.status(code).json({ error: code === 500 ? 'Account operation failed' : err.message });
    }
  };
}
function signIn(req, res, u) {
  req.user = u;
  dbSet('login:' + u.id, new Date().toISOString());
  const value = S.createSession(u.id, req);
  res.cookie(S.SESSION_COOKIE, value, {
    httpOnly: true,
    sameSite: 'strict',
    secure: req.secure || req.get('x-forwarded-proto') === 'https',
  });
  return value;
}
const challenges = new Map();
function origin(req) {
  const actual = req.get('origin');
  const url = new URL(actual || 'http://invalid');
  check(
    (url.protocol === 'https:' || url.hostname === 'localhost') &&
      actual === (process.env.IP_MANAGER_ORIGIN || url.protocol + '//' + req.get('host')) &&
      url.origin === actual,
    'Passkeys need the correct HTTPS address.',
    403,
  );
  return { rpID: url.hostname, origin: actual };
}
async function begin(req, register) {
  check(!isDefaultCreds() && !S.loginThrottleStatus(req), 'Sign in with your password first.', 403);
  const site = origin(req);
  const u = register ? req.user : null;
  const opts = register
    ? await web.generateRegistrationOptions({
        rpName: 'IP Manager',
        rpID: site.rpID,
        userName: u.username,
        userID: Buffer.from(u.id),
        attestationType: 'none',
        excludeCredentials: A.passkeys()
          .filter((x) => x.owner === u.id)
          .map((x) => ({ id: x.id })),
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      })
    : await web.generateAuthenticationOptions({ rpID: site.rpID, userVerification: 'required' });
  for (const [id, x] of challenges) if (x.expires < Date.now()) challenges.delete(id);
  check(challenges.size < 512, 'Try again in a minute.', 429);
  const id = randomUUID();
  challenges.set(id, {
    ...site,
    challenge: opts.challenge,
    expires: Date.now() + 120000,
    session: register ? token(req) : null,
  });
  return { id, options: opts };
}
function take(req, b, register) {
  const x = challenges.get(b.id);
  challenges.delete(b.id);
  check(
    x &&
      x.expires > Date.now() &&
      x.origin === origin(req).origin &&
      x.session === (register ? token(req) : null),
    'Start the passkey request again.',
    403,
  );
  return {
    expectedChallenge: x.challenge,
    expectedOrigin: x.origin,
    expectedRPID: x.rpID,
    requireUserVerification: true,
    response: b.response,
  };
}
function publicEndpoints(app) {
  app.post(
    '/api/auth/passkey/options',
    route((req) => begin(req, false)),
  );
  app.post(
    '/api/auth/passkey/verify',
    route(async (req, b, res) => {
      check(!S.loginThrottleStatus(req) && !isDefaultCreds(), 'Sign in with your password first.', 403);
      const options = take(req, b, false);
      try {
        const p = A.passkeys().find((x) => x.id === b.response?.id);
        const result = await web.verifyAuthenticationResponse({
          ...options,
          credential: { ...p, publicKey: Buffer.from(p.publicKey, 'base64url') },
        });
        const keys = A.passkeys(),
          live = keys.find((x) => x.id === p.id),
          u = A.find(p.owner);
        check(
          result.verified && live && live.counter === p.counter && u && !u.disabled && live.owner === u.id,
        );
        if (
          factor.forUser(u.id, factor.isEnabled) &&
          !factor.forUser(u.id, () => factor.verifySecondFactor(b.totpCode || '').ok)
        ) {
          S.recordLoginFailure(req);
          return { totpRequired: true };
        }
        live.counter = result.authenticationInfo.newCounter;
        live.lastUsedAt = new Date().toISOString();
        dbSet('passkeys', keys);
        signIn(req, res, u);
        S.clearLoginFailures(req);
        recordEvent({ type: 'auth.login.success', message: 'Signed in with a passkey', req });
        return { ok: true };
      } catch {
        S.recordLoginFailure(req);
        check(false, 'Passkey sign-in failed.', 401);
      }
    }),
  );
}
function mount(app) {
  app.get(
    '/api/account',
    route((req) => {
      const u = req.user;
      return {
        user: A.view(u),
        sessions: S.list(u.id).map((s) => ({ ...s, current: s.id === S.info(token(req)).id })),
        passkeys: A.passkeys()
          .filter((p) => p.owner === u.id)
          .map(({ id, name, lastUsedAt }) => ({ id, name, lastUsedAt })),
        totp: factor.forUser(u.id, factor.isEnabled),
      };
    }),
  );
  app.delete(
    '/api/account/sessions/:id',
    route((req) => {
      S.revoke(req.user.id, req.params.id === 'others' ? null : req.params.id, token(req));
      audit(req, 'Signed out other session(s)');
      return { ok: true };
    }),
  );
  app.post(
    '/api/account/passkeys/options',
    route((req, b) => {
      check(!S.loginThrottleStatus(req), 'Too many attempts.', 429);
      if (!A.password(req.user, b.password)) {
        S.recordLoginFailure(req);
        check(false, 'Check your current password.', 403);
      }
      return begin(req, true);
    }),
  );
  app.post(
    '/api/account/passkeys',
    route(async (req, b) => {
      const opts = take(req, b, true);
      check(typeof b.name === 'string' && b.name.trim() && b.name.length <= 64, 'Enter a passkey name.');
      const result = await web.verifyRegistrationResponse(opts).catch(() => null);
      check(result?.verified && S.isValidSession(token(req)), 'Registration failed.', 403);
      const { id, publicKey, counter } = result.registrationInfo.credential;
      const keys = A.passkeys();
      check(
        !keys.some((x) => x.id === id) && keys.filter((x) => x.owner === req.user.id).length < 20,
        'Passkey already registered or limit reached.',
      );
      dbSet('passkeys', [
        ...keys,
        {
          id,
          owner: req.user.id,
          name: b.name.trim(),
          publicKey: Buffer.from(publicKey).toString('base64url'),
          counter,
        },
      ]);
      audit(req, 'Registered a passkey');
      return { ok: true };
    }),
  );
  app.delete(
    '/api/account/passkeys/:id',
    route((req) => {
      dbSet(
        'passkeys',
        A.passkeys().filter((x) => x.owner !== req.user.id || x.id !== req.params.id),
      );
      audit(req, 'Removed a passkey');
      return { ok: true };
    }),
  );
  app.get(
    '/api/users',
    route(() => ({ users: A.users().map((x) => ({ ...A.view(x), lastLogin: dbGet('login:' + x.id) })) })),
  );
  function manage(req, b) {
    const user = A.manage(req.user, req.params.id, b, req.method === 'DELETE');
    audit(
      req,
      { POST: 'Created', PATCH: 'Updated', DELETE: 'Removed' }[req.method] + ' account ' + user.username,
    );
    return A.view(user);
  }
  app.post('/api/users', route(manage));
  app.patch('/api/users/:id', route(manage));
  app.delete('/api/users/:id', route(manage));
  app.get(
    '/api/inbox',
    route((req) => centre(req.user)),
  );
  app.post(
    '/api/inbox',
    route((req, b) => centre(req.user, b)),
  );
}
module.exports = { mount, publicEndpoints, signIn };
