// ============================================================
//  Domain Tracker routes
//
//  Domain registration data via RDAP (the IANA bootstrap registry), with a
//  daily background refresh and expiry notifications.
// ============================================================

'use strict';

const crypto = require('crypto');
const http = require('http');
const https = require('https');
const { db, DB_PATH } = require('../lib/db');
const cf = require('../lib/registrar');
const { getDomains, saveDomains } = require('../lib/domainStore');

module.exports = function registerDomainRoutes(app, deps) {
  const { dbGet, dbSet, recordEvent, requireAuth } = deps;
  // ── Domain Tracker ────────────────────────────────────────────────────────────
  // Tracks domain expirations via RDAP (Registration Data Access Protocol)

  let rdapBootstrap = null; // { services: [[tlds], [urls]], fetchedAt }

  async function getRdapEndpoint(domain) {
    // Fetch IANA RDAP bootstrap data if cache is >24h old
    const now = Date.now();
    if (!rdapBootstrap || now - rdapBootstrap.fetchedAt > 24 * 60 * 60 * 1000) {
      try {
        const data = await new Promise((resolve, reject) => {
          https
            .get('https://data.iana.org/rdap/dns.json', (res) => {
              let body = '';
              res.on('data', (chunk) => (body += chunk));
              res.on('end', () => {
                try {
                  resolve(JSON.parse(body));
                } catch (e) {
                  reject(e);
                }
              });
            })
            .setTimeout(10000, function () {
              this.destroy(new Error('RDAP timeout'));
            })
            .on('error', reject);
        });
        rdapBootstrap = { services: data.services || [], fetchedAt: now };
      } catch (err) {
        console.error('[rdap] Failed to fetch bootstrap data:', err.message);
        throw new Error('Could not fetch RDAP bootstrap data');
      }
    }

    // Extract TLD from domain (handle subdomains)
    const parts = domain.toLowerCase().split('.');
    const tld = parts[parts.length - 1];

    // Find matching entry in services array
    for (const service of rdapBootstrap.services) {
      const [tlds, urls] = service;
      if (tlds && tlds.includes(tld) && urls && urls.length > 0) {
        return urls[0];
      }
    }
    throw new Error(`No RDAP endpoint found for TLD: ${tld}`);
  }

  // Fetch a URL following redirects, returning parsed JSON
  function rdapFetch(url, maxRedirects = 5) {
    return new Promise((resolve, reject) => {
      if (maxRedirects <= 0) return reject(new Error('Too many redirects'));
      const lib = url.startsWith('http://') ? http : https;
      lib
        .get(url, { headers: { Accept: 'application/rdap+json, application/json' } }, (res) => {
          // Follow redirects
          if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
            res.resume();
            const redirectUrl = res.headers.location.startsWith('http')
              ? res.headers.location
              : new URL(res.headers.location, url).href;
            return resolve(rdapFetch(redirectUrl, maxRedirects - 1));
          }
          if (res.statusCode === 404) {
            res.resume();
            return reject(new Error(`Domain not found in registry (404)`));
          }
          if (res.statusCode !== 200) {
            res.resume();
            return reject(new Error(`HTTP ${res.statusCode} from RDAP server`));
          }
          let body = '';
          res.on('data', (chunk) => (body += chunk));
          res.on('end', () => {
            const trimmed = body.trim();
            if (!trimmed) return reject(new Error('Empty response from RDAP server'));
            try {
              resolve(JSON.parse(trimmed));
            } catch (e) {
              reject(new Error('Invalid JSON from RDAP server'));
            }
          });
        })
        .setTimeout(10000, function () {
          this.destroy(new Error('RDAP timeout'));
        })
        .on('error', reject);
    });
  }

  async function rdapLookup(domain) {
    try {
      const endpoint = await getRdapEndpoint(domain);
      const url = `${endpoint.replace(/\/?$/, '/')}domain/${domain.toLowerCase()}`;

      const data = await rdapFetch(url);

      // Parse RDAP response
      let expiry = null;
      let registered = null;
      let nameservers = [];
      let registrar = null;
      let registrarUrl = null;
      let status = [];

      if (data.events) {
        const expiryEvent = data.events.find((e) => e.eventAction === 'expiration');
        if (expiryEvent && expiryEvent.eventDate) expiry = expiryEvent.eventDate;

        const regEvent = data.events.find((e) => e.eventAction === 'registration');
        if (regEvent && regEvent.eventDate) registered = regEvent.eventDate;
      }

      if (data.nameservers) {
        // Normalize to lowercase
        nameservers = data.nameservers
          .map((ns) => (ns.ldhName || ns.unicodeName || '').toLowerCase())
          .filter(Boolean);
      }

      if (data.entities) {
        const registrarEntity = data.entities.find((e) => e.roles && e.roles.includes('registrar'));
        if (registrarEntity) {
          // Parse vcardArray for human-readable name (fn) and URL first
          if (registrarEntity.vcardArray && Array.isArray(registrarEntity.vcardArray[1])) {
            const vcard = registrarEntity.vcardArray[1];
            const fnEntry = vcard.find((item) => Array.isArray(item) && item[0] === 'fn');
            if (fnEntry && fnEntry[3]) registrar = fnEntry[3];
            const urlEntry = vcard.find((item) => Array.isArray(item) && item[0] === 'url');
            if (urlEntry && urlEntry[3]) registrarUrl = urlEntry[3];
          }
          // Fall back to legalName, then handle (which may be a numeric IANA ID)
          if (!registrar) registrar = registrarEntity.legalName || null;
          // Only use handle if it looks like a name (not a pure number)
          if (!registrar && registrarEntity.handle && !/^\d+$/.test(registrarEntity.handle)) {
            registrar = registrarEntity.handle;
          }
        }
      }

      if (data.status) {
        status = data.status;
      }

      return {
        domain,
        registrar: registrar || null,
        registrarUrl: registrarUrl || null,
        expiry,
        registered,
        nameservers,
        status,
        lastChecked: new Date().toISOString(),
      };
    } catch (err) {
      throw new Error(`RDAP lookup failed for ${domain}: ${err.message}`);
    }
  }

  const keyPath = DB_PATH + '.registrar-key';
  const config = () => dbGet('registrar_cloudflare');
  const ownerOf = (account) => crypto.createHash('sha256').update(account).digest('hex');
  const owns = (row, cfg) => row.source === 'cloudflare' && !!cfg && row.accountRef === cfg.owner;
  let syncing = false;

  function publicState() {
    const cfg = config();
    if (!cfg) return { connected: false, pending: [], syncing };
    const rows = getDomains();
    const names = new Set(rows.map((row) => cf.canonical(row.domain)));
    const otherNames = new Set(
      rows.filter((row) => !owns(row, cfg)).map((row) => cf.canonical(row.domain)),
    );
    const pending = cfg.items.filter((item) => !names.has(item.domain));
    return {
      connected: true,
      suffix: cfg.account.slice(-4),
      daily: cfg.daily,
      auto: cfg.auto,
      lastSync: cfg.lastSync,
      error: cfg.error,
      syncing,
      enriching,
      discovered: cfg.items.length,
      matches: cf.matches(rows, cfg.items),
      linked: rows.filter((row) => owns(row, cfg)).map((row) => row.id),
      tracked: rows.filter((row) => owns(row, cfg)).length,
      skipped: cfg.items.filter((item) => otherNames.has(item.domain)).map((i) => i.domain),
      pending: pending.map((i) => i.domain),
    };
  }

  const store = db.transaction((cfg, selected) => {
    const rows = cf.merge(getDomains(), cfg.items, cfg.owner, selected, cfg.lastSync);
    saveDomains(rows);
    dbSet('registrar_cloudflare', cfg);
  });

  // RDAP can supply nameservers without granting access to the user's DNS zones.
  // Reload before each write so a slow lookup cannot undo an edit or deletion.
  async function nameservers(owner) {
    for (const row of getDomains().filter((r) => r.accountRef === owner && r.source === 'cloudflare')) {
      if (config()?.owner !== owner) break;
      if (config()?.error || row.error || !row.expiry) {
        await fallback(row, config());
        await new Promise((resolve) => setTimeout(resolve, 500));
        continue;
      }
      try {
        const lookup = await rdapLookup(row.domain);
        if (config()?.owner !== owner) break;
        if (lookup.nameservers.length)
          saveDomains(
            getDomains().map((r) =>
              r.id === row.id && owns(r, config()) ? { ...r, nameservers: lookup.nameservers } : r,
            ),
          );
      } catch {
        /* Registration data remains useful when RDAP is unavailable. */
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }

  async function fallback(entry, snapshot) {
    let data;
    try {
      data = await rdapLookup(entry.domain);
    } catch {
      /* retain cached data */
    }
    const cfg = config();
    if (!owns(entry, cfg) || cfg.lastSync !== snapshot.lastSync || cfg.error !== snapshot.error)
      return false;
    let updated = false;
    saveDomains(
      getDomains().map((row) => {
        if (row.id !== entry.id || !owns(row, cfg) || row.lastChecked !== entry.lastChecked) return row;
        updated = !!data?.expiry;
        const result = cf.fallbackData(row, data);
        if (!cfg.error && !cfg.items.some((item) => item.domain === cf.canonical(row.domain))) {
          result.error = 'Missing from the latest Cloudflare list. ' + result.error;
        }
        return result;
      }),
    );
    return updated;
  }

  let enriching = false;
  let queuedOwner;
  function enrich(owner) {
    if (enriching) {
      queuedOwner = owner;
      return;
    }
    enriching = true;
    nameservers(owner)
      .catch(() => console.warn('[domains] Nameserver refresh unavailable'))
      .finally(() => {
        enriching = false;
        if (queuedOwner) {
          const next = queuedOwner;
          queuedOwner = null;
          enrich(next);
        }
      });
  }

  async function sync(credentials, refreshOnly = false) {
    if (syncing) throw cf.failure('A registrar sync is in progress.');
    const old = config();
    if (credentials && old) throw cf.failure('Disconnect the existing account first.');
    if (!credentials && !old) throw cf.failure('Reconnect Cloudflare to update linked domains.');
    syncing = true;
    try {
      const account = credentials ? credentials.account : old.account;
      const token = credentials ? credentials.token : cf.open(keyPath, account, old.secret);
      const items = await cf.registrations(account, token);
      const cfg = {
        ...(old || {
          account,
          secret: cf.seal(keyPath, account, token),
          owner: ownerOf(account),
          daily: true,
          auto: false,
        }),
        items,
        lastSync: new Date().toISOString(),
        error: null,
      };
      const selected = cfg.auto && !refreshOnly ? new Set(items.map((i) => i.domain)) : new Set();
      store(cfg, selected);
      enrich(cfg.owner);
    } catch (err) {
      const message =
        err.publicMessage || 'Registrar unavailable. Check connectivity and reconnect if needed.';
      if (old) {
        dbSet('registrar_cloudflare', { ...old, error: message });
        if (!refreshOnly) enrich(old.owner);
      }
      throw cf.failure(message);
    } finally {
      syncing = false;
    }
  }

  app.get('/api/registrar/cloudflare', requireAuth, (req, res) => {
    if (req.apiKey) return res.sendStatus(403);
    res.json(publicState());
  });
  app.post('/api/registrar/cloudflare', requireAuth, async (req, res) => {
    if (req.apiKey) return res.sendStatus(403);
    if (!req.is('application/json')) return res.sendStatus(415);
    if (syncing) return res.status(409).json({ error: 'Sync in progress. Please retry.' });
    const cfg = config();
    const { action, account, token, domains, daily, auto } = req.body || {};
    try {
      if (action === 'connect') {
        if (typeof account !== 'string') throw cf.failure('Account ID required.');
        await sync({ account: account.toLowerCase(), token });
      } else if (action === 'unlink' && req.body.confirm === true) {
        const rows = getDomains();
        const entry = rows.find((r) => r.id === req.body.id && r.source === 'cloudflare');
        if (!entry || entry.accountRef !== req.body.accountRef)
          throw cf.failure('This link changed. Reload the tracker.');
        const manual = cf.unlink(entry);
        saveDomains(rows.map((row) => (row.id === entry.id ? manual : row)));
        await refreshManual(manual, true);
      } else if (!cfg) throw cf.failure('Cloudflare is disconnected.');
      else if (action === 'disconnect') dbSet('registrar_cloudflare', null);
      else if (action === 'link' && req.body.confirm === true) {
        saveDomains(cf.link(getDomains(), cfg, req.body.ids, req.body.lastSync));
        enrich(cfg.owner);
      } else if (action === 'sync') await sync();
      else if (action === 'preferences' && typeof auto === 'boolean' && typeof daily === 'boolean') {
        dbSet('registrar_cloudflare', { ...cfg, auto, daily });
      } else if (action === 'import' && Array.isArray(domains)) {
        if (
          cfg.error ||
          !domains.length ||
          domains.some((name) => !cfg.items.some((i) => i.domain === name))
        ) {
          throw cf.failure('Refresh the registration list before importing.');
        }
        store(cfg, new Set(domains));
        enrich(cfg.owner);
      } else throw cf.failure('Invalid registrar action.');
      res.json(publicState());
    } catch (err) {
      res.status(400).json({ error: err.publicMessage || 'Could not update registrar settings.' });
    }
  });

  // Domain storage helpers
  // API endpoints for domains
  app.get('/api/domains', requireAuth, (req, res) => {
    // Envelope for consistency with /api/ips and /api/networks.
    res.json({ data: getDomains() });
  });

  app.post('/api/domains', requireAuth, async (req, res) => {
    const { domain } = req.body || {};

    // Basic domain validation
    if (
      !domain ||
      typeof domain !== 'string' ||
      !/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,}$/i.test(
        domain,
      )
    ) {
      return res.status(400).json({ error: 'Invalid domain format' });
    }

    const id = crypto.randomUUID();
    let entry = { id, domain: domain.toLowerCase(), error: null };
    let errorFlag = false;

    try {
      const result = await rdapLookup(domain);
      entry = { ...entry, ...result, error: null };
    } catch (err) {
      errorFlag = true;
      entry = {
        ...entry,
        registrar: null,
        registrarUrl: null,
        expiry: null,
        registered: null,
        nameservers: [],
        status: [],
        lastChecked: new Date().toISOString(),
        error: err.message,
      };
    }

    const domains = getDomains();
    if (domains.some((d) => cf.canonical(d.domain) === cf.canonical(domain))) {
      return res.status(409).json({ error: 'This domain is already tracked.' });
    }
    domains.push(entry);
    saveDomains(domains);
    res.json({ ...entry, errorFlag });
  });

  app.delete('/api/domains/:id', requireAuth, (req, res) => {
    const { id } = req.params;
    let domains = getDomains();
    domains = domains.filter((d) => d.id !== id);
    saveDomains(domains);
    res.json({ ok: true });
  });

  app.post('/api/domains/:id/refresh', requireAuth, async (req, res) => {
    const { id } = req.params;
    let domains = getDomains();
    const index = domains.findIndex((d) => d.id === id);

    if (index === -1) {
      return res.status(404).json({ error: 'Domain not found' });
    }

    const entry = domains[index];
    if (entry.source === 'cloudflare') {
      if (!owns(entry, config()))
        return res.status(409).json({ error: 'Reconnect the original Cloudflare account.' });
      try {
        await sync(null, true);
      } catch (err) {
        const cfg = config();
        if (!cfg?.error || !owns(entry, cfg) || !(await fallback(entry, cfg)))
          return res.status(502).json({ error: err.publicMessage || 'Sync failed.' });
      }
    } else await refreshManual(entry);
    const current = getDomains().find((d) => d.id === id);
    if (!current) return res.status(404).json({ error: 'Domain removed' });
    res.json(current);
  });

  async function refreshManual(entry, keepDates = false) {
    let change;
    try {
      change = { ...(await rdapLookup(entry.domain)), error: null };
      if (keepDates && !change.expiry && entry.expiry) {
        change.expiry = entry.expiry;
        change.error = 'RDAP returned no expiry. Last known expiry retained.';
      }
    } catch (err) {
      change = { lastChecked: new Date().toISOString(), error: err.message };
    }
    saveDomains(
      getDomains().map((row) =>
        row.id === entry.id && row.source !== 'cloudflare' && row.lastChecked === entry.lastChecked
          ? { ...row, ...change }
          : row,
      ),
    );
  }

  async function refreshDomainsCache() {
    const registrarRefresh =
      config()?.daily && !syncing
        ? sync().catch(() =>
            console.warn('[domains] Registrar sync failed. Retaining last known details.'),
          )
        : null;
    for (const entry of getDomains()) {
      if (entry.source === 'cloudflare') continue;
      await refreshManual(entry);
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    await registrarRefresh;
    const domains = getDomains();

    // Alert once per refresh cycle for anything expiring within 30 days. The
    // cycle runs daily, so this is a daily reminder rather than a per-poll spam.
    try {
      const now = Date.now();
      for (const d of domains) {
        if (!d.expiry) continue;
        const days = Math.ceil((new Date(d.expiry) - now) / 86400000);
        if (days >= 0 && days <= 30) {
          recordEvent({
            type: 'domain.expiring',
            message: `${d.domain} expires in ${days} day${days === 1 ? '' : 's'}`,
            meta: { domain: d.domain, daysUntilExpiry: days, expiry: d.expiry },
          });
        }
      }
    } catch (e) {
      console.warn(`[notify] domain expiry check failed: ${e.message}`);
    }

    console.log('[domains] Auto-refresh complete');
  }

  // Auto-refresh every 24 hours
  const DOMAINS_INTERVAL = 24 * 60 * 60 * 1000;
  setInterval(refreshDomainsCache, DOMAINS_INTERVAL);
};
