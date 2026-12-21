'use strict';
const M = require('../lib/monitoring');
const { valid, probe } = require('../lib/monitorChecks');
const { randomUUID } = require('node:crypto');
const { db } = require('../lib/db');
function route(fn, admin = false) {
  return async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      valid(!admin || !req.apiKey, 'Browser session required', 403);
      res.json(await fn(req, M.get(), req.body || {}));
    } catch (e) {
      const status = [400, 403, 404, 409, 429].includes(e.status) ? e.status : 500;
      res.status(status).json({ error: status === 500 ? 'Monitoring operation failed' : e.message });
    }
  };
}
function write(fn, admin = true) {
  return route((req, s, b) => {
    const out = fn(req, s, b);
    M.save(s);
    return out;
  }, admin);
}
function publicEndpoints(app) {
  app.get(
    '/api/status/:slug',
    route((req, s) => {
      const p = s.page;
      valid(p.published && req.params.slug === p.slug, 'Unavailable', 404);
      return {
        title: p.title,
        notice: p.notice,
        services: p.aliases.flatMap((a) => {
          const m = s.services.find((m) => m.id === a.id);
          return m ? [{ name: a.name, state: m.enabled ? m.state || 'pending' : 'paused' }] : [];
        }),
      };
    }),
  );
  app.post(
    '/api/heartbeat/:id',
    write((req, s) => {
      const token = req.get('Authorization') || '';
      const m = M.find(s.services, req.params.id);
      valid(
        m.enabled &&
          m.kind === 'heartbeat' &&
          token.startsWith('Bearer ') &&
          M.hash(token.slice(7)) === m.beatHash,
        'Unavailable',
        404,
      );
      m.beatAt = M.iso();
      return { ok: true };
    }, false),
  );
}
function review(s, list) {
  valid(Array.isArray(list) && list.length && list.length <= 200, 'Choose a JSON export with 1–200 monitors');
  const devices = M.devices(s),
    seen = [...s.services];
  return list.map((x, index) => {
    const name = String(x?.name || 'Unnamed').slice(0, 80);
    try {
      valid(x && typeof x === 'object');
      const web = ['http', 'keyword', 'json-query'].includes(x.type);
      const u = web ? new URL(x.url) : null;
      const kind = { port: 'tcp', ping: 'ping', http: u?.protocol.slice(0, -1), keyword: 'keyword' }[x.type];
      if (!kind || !['port', 'ping', 'http', 'keyword'].includes(x.type))
        return { name, index, reason: 'Unsupported type' };
      if (
        u?.password ||
        u?.username ||
        u?.search ||
        (x.authMethod && x.authMethod !== 'none') ||
        x.headers ||
        x.password ||
        x.authUser ||
        x.authPass ||
        x.body ||
        (web && x.method && x.method !== 'GET')
      )
        return { name, index, reason: 'Recreate credentials or custom request manually' };
      const host = u?.hostname || x.hostname;
      const matches = devices.filter((d) => d.ip === host);
      if (matches.length !== 1) return { name, index, reason: 'No unique IP match' };
      const m = {
        name,
        deviceID: matches[0].id,
        kind,
        target: u ? u.href : kind === 'tcp' ? String(x.port) : host,
        condition: x.keyword || '',
        intervalSeconds: Number(x.interval || 60),
        failures: Math.max(1, Number(x.maxretries || 0) + 1),
        enabled: false,
      };
      if (seen.some((a) => M.duplicate(a, { ...m, id: 'import' })))
        return { name, index, reason: 'Duplicate' };
      M.prepare(s, m);
      seen.push(m);
      return { name, index, m, host };
    } catch {
      return { name, index, reason: 'Check settings manually' };
    }
  });
}
function mount(app) {
  const reviewQueue = require('../lib/discovery');
  app.get('/api/discovery/review', route(req => reviewQueue.snapshot(!req.apiKey)));
  app.post('/api/discovery/review', route((req,s,b) => reviewQueue.decide(b)));
  app.put('/api/discovery/rules', route((req,s,b) => reviewQueue.rules(b),true));
  app.get(
    '/api/monitoring/snapshot',
    route((req,s)=>{
      const result=M.snapshot(s,!req.apiKey&&req.user?.role!=='Read-only')
      if(!req.apiKey&&req.user?.role!=='Administrator'){
        result.admin=false
        result.providers=[]
        delete result.page
        result.editor=req.user?.role==='Editor'
      }
      return result
    }),
  );
  app.patch(
    '/api/monitoring/devices/:id/policy',
    write((req, s, b) => {
      const result = M.configure(s, req.params.id, b);
      reviewQueue.syncPolicy(req.params.id,b);
      return result;
    }, false),
  );
  app.post(
    '/api/monitoring/incidents/:id/actions',
    write((req, s, b) => M.action(s, req.params.id, b), false),
  );
  app.get(
    '/api/monitoring/services/:id/history',
    route((req, s) => M.history(M.find(s.services, req.params.id).id, req.query.range || '24h')),
  );
  app.post(
    '/api/monitoring/services',
    write((req, s, b) => M.put(s, b)),
  );
  app.patch(
    '/api/monitoring/services/:id',
    write((req, s, b) => M.put(s, b, M.find(s.services, req.params.id))),
  );
  app.delete(
    '/api/monitoring/services/:id',
    write((req, s, b) => {
      const m = M.find(s.services, req.params.id);
      M.revision(m, b);
      valid(!m.automatic && !s.services.some((x) => x.parentID === m.id), 'Remove dependencies first');
      M.close(s, m, 'Monitor deleted');
      s.services = s.services.filter((x) => x.id !== m.id);
      s.page.aliases = s.page.aliases.filter((x) => x.id !== m.id);
      s.revision++;
      db.prepare('DELETE FROM monitor_samples WHERE service=?').run(m.id);
      db.prepare('DELETE FROM monitor_hours WHERE service=?').run(m.id);
      return { ok: true };
    }),
  );
  app.post(
    '/api/monitoring/services/test',
    route(async (req, s, b) => {
      const { m, d } = M.prepare(s, b, b.id ? M.find(s.services, b.id) : null);
      valid(m.kind !== 'heartbeat', 'Send an authenticated heartbeat after saving');
      return probe(m, d.ip);
    }, true),
  );
  app.put(
    '/api/monitoring/providers',
    write((req, s, b) => M.provider(s, b)),
  );
  app.delete(
    '/api/monitoring/providers/:kind',
    write((req, s, b) => {
      M.revision(s, b);
      valid(require('../lib/events').getNotificationConfig().provider !== req.params.kind,
        'Choose another application event destination before disconnecting', 409);
      s.providers = s.providers.filter((x) => x.kind !== req.params.kind);
      s.revision++;
      return { ok: true };
    }),
  );
  app.post(
    '/api/monitoring/providers/:kind/test',
    route(async (req, s) => {
      const p = s.providers.find((x) => x.kind === req.params.kind);
      valid(p, 'Save a destination first');
      return { ok: await M.send(p, 'IP Manager test notification', false, 'Test') };
    }, true),
  );
  app.put(
    '/api/monitoring/page',
    write((req, s, b) => {
      M.revision(s, b);
      valid(
        typeof b.published === 'boolean' &&
          typeof b.title === 'string' &&
          b.title.trim() &&
          b.title.length <= 80 &&
          typeof b.notice === 'string' &&
          b.notice.length <= 240 &&
          Array.isArray(b.aliases) &&
          b.aliases.length <= 100,
      );
      const aliases = b.aliases.map(({ id, name }) => {
        M.find(s.services, id);
        valid(typeof name === 'string' && name.trim() && name.length <= 64, 'Enter a public alias');
        return { id, name };
      });
      valid(!b.published || aliases.length, 'Select at least one service');
      s.page = {
        title: b.title,
        notice: b.notice,
        aliases,
        published: b.published,
        slug: s.page.published && !b.published ? randomUUID() : s.page.slug,
      };
      s.revision++;
      return s.page;
    }),
  );
  const previews = new Map();
  app.post(
    '/api/monitoring/imports/preview',
    route((req, s, b) => {
      const rows = review(s, b.monitorList || b.monitors);
      while (previews.size >= 10) previews.delete(previews.keys().next().value);
      const id = randomUUID();
      previews.set(id, { rows, expires: Date.now() + 600000 });
      return { id, rows };
    }, true),
  );
  app.post(
    '/api/monitoring/imports/:id/commit',
    write((req, s, b) => {
      const p = previews.get(req.params.id);
      valid(p && p.expires > Date.now(), 'Preview expired. Review the file again.', 409);
      valid(Array.isArray(b.selected) && b.selected.length && b.selected.length <= 200);
      const added = b.selected.map((index) => {
        const m = p.rows[index]?.m;
        valid(m);
        return M.put(s, m).id;
      });
      previews.delete(req.params.id);
      return { added };
    }),
  );
  setInterval(() => M.tick().catch(() => console.warn('Monitoring cycle failed')), 10000).unref();
}
module.exports = { mount, publicEndpoints, review };
