'use strict';
const { isIPv4 } = require('node:net');
const { SaxesParser } = require('saxes');
const cf = require('./registrar');

const names = {
  cloudflare: 'Cloudflare',
  route53: 'Route 53 Domains',
  namecheap: 'Namecheap',
  porkbun: 'Porkbun',
};
const invalid = () => {
  throw cf.failure('Incomplete registration list. Previous data retained.');
};
const bool = (v) =>
  [true, 1, '1', 'true', 'yes'].includes(v)
    ? true
    : [false, 0, '0', 'false', 'no'].includes(v)
      ? false
      : null;
function date(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'string') {
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(v))
      v = v.slice(6) + '-' + v.slice(0, 2) + '-' + v.slice(3, 5) + 'T00:00:00Z';
    if (/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(v)) v = v.replace(' ', 'T') + 'Z';
  }
  const d = new Date(v);
  if (!Number.isFinite(d.getTime())) invalid();
  return d.toISOString();
}

function registration(provider, name, expiry, registered, renew, locked, status) {
  if (typeof name !== 'string' || /[\s/@:#?\\]/.test(name)) invalid();
  const domain = cf.canonical(name);
  if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(domain)) invalid();
  return {
    domain,
    registrar: names[provider],
    registrarUrl: null,
    expiry: date(expiry),
    registered: date(registered),
    autoRenew: bool(renew),
    locked: bool(locked),
    status: typeof status === 'string' ? [status] : [],
  };
}

// Reject XML with a DTD. Only read the registration attributes and paging counters.
function namecheapPage(xml, page) {
  const parser = new SaxesParser(),
    rows = [];
  let ok = false,
    found = false,
    field = '',
    total = '',
    current = '';
  parser.on('doctype', invalid);
  parser.on('opentag', ({ name, attributes: a }) => {
    field = name;
    if (name === 'ApiResponse') ok = a.Status === 'OK';
    if (name === 'DomainGetListResult') found = true;
    if (name === 'Domain' && found)
      rows.push(registration('namecheap', a.Name, a.Expires, a.Created, a.AutoRenew, a.IsLocked));
  });
  parser.on('text', (value) => {
    if (field === 'TotalItems') total += value;
    if (field === 'CurrentPage') current += value;
  });
  parser.on('closetag', () => {
    field = '';
  });
  parser.write(xml).close();
  if (!ok)
    throw cf.failure('Check Namecheap API access, username, key and allowed public IPv4 address.');
  if (!found || !/^\d+$/.test(total.trim()) || Number(current) !== page) invalid();
  return { rows, total: Number(total) };
}
async function post(url, body, json, request) {
  const res = await request(url, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': json ? 'application/json' : 'application/x-www-form-urlencoded' },
    body: json ? JSON.stringify(body) : new URLSearchParams(body).toString(),
  });
  if (!res.ok)
    throw cf.failure(
      res.status === 429
        ? 'Registrar request limit reached. Try later.'
        : 'Check registrar access and credentials.',
    );
  return json ? res.json() : res.text();
}
function awsClient(account, token) {
  const { Route53DomainsClient, ListDomainsCommand } = require('@aws-sdk/client-route-53-domains');
  const client = new Route53DomainsClient({
    region: 'us-east-1',
    endpoint: 'https://route53domains.us-east-1.amazonaws.com',
    maxAttempts: 2,
    credentials: { accessKeyId: account, secretAccessKey: token },
  });
  return {
    list: (marker) =>
      client.send(new ListDomainsCommand({ MaxItems: 100, ...(marker ? { Marker: marker } : {}) }), {
        abortSignal: AbortSignal.timeout(15000),
      }),
    close: () => client.destroy(),
  };
}
async function list(provider, account, token, { request = fetch, aws = awsClient } = {}) {
  if (provider === 'cloudflare') return cf.registrations(account, token, request);
  if (
    !['route53', 'namecheap', 'porkbun'].includes(provider) ||
    typeof account !== 'string' ||
    !/^[-.a-zA-Z0-9_]{1,128}$/.test(account) ||
    typeof token !== 'string' ||
    !/^\S{8,512}$/.test(token)
  )
    throw cf.failure('Check the registrar credentials.');
  let apiKey, ip;
  if (provider === 'namecheap') {
    ({ apiKey, ip } = JSON.parse(token));
    if (!isIPv4(ip) || typeof apiKey !== 'string' || !/^\S{8,256}$/.test(apiKey))
      throw cf.failure('Enter your Namecheap API key and allowed public IPv4 address.');
  }
  const client = provider === 'route53' ? aws(account, token) : null;
  const rows = [],
    seen = new Set(),
    markers = new Set();
  let marker, expected;
  try {
    for (let page = 1; page <= 200; page++) {
      let batch, more;
      if (client) {
        const result = await client.list(marker);
        if (!Array.isArray(result.Domains)) invalid();
        batch = result.Domains.map((r) =>
          registration(provider, r.DomainName, r.Expiry, null, r.AutoRenew, r.TransferLock),
        );
        marker = result.NextPageMarker;
        if (marker && markers.has(marker)) invalid();
        markers.add(marker);
        more = !!marker;
      } else if (provider === 'porkbun') {
        const result = await post(
          'https://api.porkbun.com/api/json/v3/domain/listAll',
          { apikey: account, secretapikey: token, start: seen.size },
          true,
          request,
        );
        if (result.status !== 'SUCCESS')
          throw cf.failure('Check your Porkbun API and secret keys and domain access.');
        if (
          !Array.isArray(result.domains) ||
          (result.count != null && Number(result.count) !== result.domains.length)
        )
          invalid();
        batch = result.domains.map((r) =>
          registration(
            provider,
            r.domain,
            r.expireDate,
            r.createDate,
            r.autoRenew,
            r.securityLock,
            r.status,
          ),
        );
        more = batch.length === 1000;
      } else {
        const xml = await post(
          'https://api.namecheap.com/xml.response',
          {
            ApiUser: account,
            UserName: account,
            ApiKey: apiKey,
            ClientIp: ip,
            Command: 'namecheap.domains.getList',
            Page: page,
            PageSize: 100,
          },
          false,
          request,
        );
        const result = namecheapPage(xml, page);
        expected ??= result.total;
        if (expected !== result.total || rows.length + result.rows.length > expected) invalid();
        batch = result.rows;
        more = rows.length + batch.length < expected;
      }
      for (const r of batch) {
        if (seen.has(r.domain)) invalid();
        seen.add(r.domain);
        rows.push(r);
      }
      if (!more) return rows;
      if (!batch.length) invalid();
    }
    invalid();
  } finally {
    client?.close();
  }
}
module.exports = { names, list };
