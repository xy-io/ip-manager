'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const { domainToASCII } = require('node:url');

function canonical(name) {
  return domainToASCII(name.trim().toLowerCase().replace(/\.$/, ''));
}

function secretKey(path, create) {
  if (create && !fs.existsSync(path)) {
    fs.writeFileSync(path, crypto.randomBytes(32), { mode: 0o600, flag: 'wx' });
  }
  return fs.readFileSync(path);
}

function seal(path, account, token) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', secretKey(path, true), iv);
  cipher.setAAD(Buffer.from(account));
  const data = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

function open(path, account, value) {
  const bytes = Buffer.from(value, 'base64');
  const cipher = crypto.createDecipheriv('aes-256-gcm', secretKey(path, false), bytes.subarray(0, 12));
  cipher.setAAD(Buffer.from(account));
  cipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString();
}

const failure = (message) => Object.assign(new Error(message), { publicMessage: message });
async function registrations(account, token, request = fetch) {
  if (
    typeof account !== 'string' ||
    !/^[a-f0-9]{32}$/i.test(account) ||
    typeof token !== 'string' ||
    !/^[!-~]{8,512}$/.test(token)
  ) {
    throw failure('Enter a 32-character Cloudflare account ID and API token.');
  }
  const found = new Map();
  const seen = new Set();
  let cursor = '';
  do {
    if (seen.has(cursor) || seen.size >= 200)
      throw failure('Incomplete registration list. Please retry.');
    seen.add(cursor);
    const url = new URL(
      'https://api.cloudflare.com/client/v4/accounts/' + account + '/registrar/registrations',
    );
    url.searchParams.set('per_page', '50');
    if (cursor) url.searchParams.set('cursor', cursor);
    const res = await request(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
    });
    if ([401, 403].includes(res.status))
      throw failure('Check the account ID and Registrar Domains Read permission.');
    if (res.status === 429) throw failure('Cloudflare rate limit reached. Try again later.');
    if (!res.ok) throw failure('Cloudflare registration lookup failed. Check the account and retry.');
    const body = await res.json();
    if (!body.success || !Array.isArray(body.result)) throw failure('Unexpected Cloudflare response.');
    for (const item of body.result) {
      const name = canonical(item.domain_name);
      if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(name)) throw failure('Invalid registration received.');
      const iso = (date) => (date == null ? null : new Date(date).toISOString());
      found.set(name, {
        domain: name,
        registrar: 'Cloudflare Registrar',
        registrarUrl: 'https://www.cloudflare.com/',
        expiry: iso(item.expires_at),
        registered: iso(item.created_at),
        status: item.status ? [item.status] : [],
        autoRenew: typeof item.auto_renew === 'boolean' ? item.auto_renew : null,
        locked: typeof item.locked === 'boolean' ? item.locked : null,
      });
    }
    cursor = body.result_info?.cursor || '';
  } while (cursor);
  return [...found.values()];
}

// Only records explicitly imported from this account are eligible for updates.
function merge(rows, items, owner, selected, checkedAt, provider = 'cloudflare') {
  const byName = new Map(items.map((item) => [canonical(item.domain), item]));
  const existing = new Set(rows.map((row) => canonical(row.domain)));
  const data = rows.map((row) => {
    if (row.source !== provider || row.accountRef !== owner) return row;
    const item = byName.get(canonical(row.domain));
    if (!item)
      return { ...row, error: 'Missing from the latest registrar list. Last known details retained.' };
    return {
      ...row,
      ...item,
      domain: row.domain,
      expiry: item.expiry ?? row.expiry,
      registered: item.registered ?? row.registered,
      fallback: false,
      error: item.expiry === null ? 'The registrar returned no expiry.' : null,
      lastChecked: checkedAt,
    };
  });
  for (const [domain, item] of byName) {
    if (existing.has(domain) || !selected.has(domain)) continue;
    data.push({
      ...item,
      id: crypto.randomUUID(),
      source: provider,
      accountRef: owner,
      nameservers: [],
      error: null,
      lastChecked: checkedAt,
    });
  }
  return data;
}

// Only unambiguous, previously manual records can be linked.
function matches(rows, items) {
  const names = new Set(items.map((item) => item.domain));
  const counts = new Map();
  for (const row of rows) {
    const name = canonical(row.domain);
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  return rows
    .filter((row) => {
      const name = canonical(row.domain);
      return (
        (!row.source || row.source === 'manual') &&
        !row.accountRef &&
        counts.get(name) === 1 &&
        names.has(name)
      );
    })
    .map(({ id, domain }) => ({ id, domain }));
}

function link(rows, cfg, ids, snapshot) {
  const provider = cfg.provider || 'cloudflare';
  const allowed = new Set(matches(rows, cfg.items).map((r) => r.id));
  if (
    !snapshot ||
    snapshot !== cfg.lastSync ||
    cfg.error ||
    !Array.isArray(ids) ||
    !ids.length ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !allowed.has(id))
  )
    throw failure('The selection changed. Refresh and review the matching domains again.');
  const byName = new Map(cfg.items.map((item) => [item.domain, item]));
  const chosen = new Set(ids);
  return rows.map((row) => {
    if (!chosen.has(row.id)) return row;
    const item = byName.get(canonical(row.domain));
    return {
      ...row,
      ...item,
      domain: row.domain,
      id: row.id,
      expiry: item.expiry ?? row.expiry,
      registered: item.registered ?? row.registered,
      source: provider,
      accountRef: cfg.owner,
      error: item.expiry === null ? 'The registrar returned no expiry.' : null,
      lastChecked: cfg.lastSync,
    };
  });
}

function unlink(row) {
  const { source, accountRef, autoRenew, locked, fallback, ...manual } = row;
  return { ...manual, error: null };
}

// Keep private registrar metadata and last known dates if RDAP omits a field.
function fallbackData(row, data) {
  if (!data)
    return {
      ...row,
      fallback: false,
      error: 'The registrar and public registry are unavailable. Last known details retained.',
    };
  return {
    ...row,
    expiry: data.expiry || row.expiry,
    registered: data.registered || row.registered,
    nameservers: data.nameservers?.length ? data.nameservers : row.nameservers,
    lastChecked: data.lastChecked,
    fallback: true,
    error: data.expiry
      ? 'Using the public registry’s expiry date. Registrar renewal and lock details may be stale.'
      : 'The public registry returned no expiry date. Last known expiry and registrar details retained.',
  };
}

module.exports = {
  matches,
  link,
  unlink,
  fallbackData,
  canonical,
  registrations,
  seal,
  open,
  merge,
  failure,
};
