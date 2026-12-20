'use strict';
const net = require('node:net');
const tls = require('node:tls');
const dns = require('node:dns').promises;
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const run = promisify(execFile);
const kinds = ['https', 'http', 'ping', 'tcp', 'dns', 'tls', 'keyword', 'json', 'heartbeat', 'docker'];
const ranges = { '1h': 3600, '24h': 86400, '7d': 604800, '30d': 2592000, '90d': 7776000, '1yr': 31536000 };
function valid(ok, message = 'Invalid monitor settings', status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
function url(value, secure = false) {
  let u;
  try {
    u = new URL(value);
  } catch {
    valid(false, 'Enter a valid URL');
  }
  valid(
    (u.protocol === 'https:' || (!secure && u.protocol === 'http:')) &&
      !u.username &&
      !u.password &&
      !u.hash &&
      !u.search &&
      !/^169\.254\./.test(u.hostname),
    secure
      ? 'Use an HTTPS address without credentials or query parameters'
      : 'Use HTTP or HTTPS without credentials or query parameters',
  );
  return u;
}
function validate(m) {
  valid(
    typeof m.name === 'string' && m.name.trim() && m.name.length <= 80 && !/[\r\n]/.test(m.name),
    'Enter a monitor name',
  );
  valid(kinds.includes(m.kind) && typeof m.target === 'string' && m.target.length <= 512);
  valid(
    typeof m.enabled === 'boolean' &&
      Number.isInteger(m.intervalSeconds) &&
      m.intervalSeconds >= 30 &&
      m.intervalSeconds <= 86400 &&
      Number.isInteger(m.failures) &&
      m.failures >= 1 &&
      m.failures <= 20,
    'Choose 30–86400 seconds and 1–20 failures',
  );
  if (['https', 'http', 'keyword', 'json'].includes(m.kind)) {
    const u = url(m.target);
    if (['https', 'http'].includes(m.kind))
      valid(u.protocol === m.kind + ':', 'Protocol must match check type');
    if (['keyword', 'json'].includes(m.kind))
      valid(
        typeof m.condition === 'string' && m.condition.trim() && m.condition.length <= 200,
        'Enter a condition',
      );
    if (m.kind === 'json') valid(/^[\w.-]+=.+$/.test(m.condition), 'Use path=value');
  } else if (m.kind === 'tcp')
    valid(/^\d{1,5}$/.test(m.target) && +m.target > 0 && +m.target <= 65535, 'Enter a TCP port');
  else if (m.kind === 'docker')
    valid(
      /^[\w][\w.-]{0,99}$/.test(m.target) && process.env.IP_MANAGER_DOCKER_CHECKS === '1',
      'Local Docker checks require operator opt-in',
    );
  else if (m.kind !== 'heartbeat') {
    valid(/^[a-z0-9][a-z0-9.-]{0,252}$/i.test(m.target), 'Enter a hostname or IPv4 address');
    if (m.kind === 'tls') valid(/^\d{1,3}$/.test(m.condition), 'Enter minimum days remaining');
  }
}
function connect(host, port, days) {
  return new Promise((resolve, reject) => {
    const socket =
      days == null
        ? net.connect({ host, port })
        : tls.connect({ host, port, servername: net.isIP(host) ? undefined : host });
    socket.setTimeout(6000, () => socket.destroy(new Error('Timed out')));
    socket.once('error', reject);
    socket.once(days == null ? 'connect' : 'secureConnect', () => {
      const ok =
        days == null || Date.parse(socket.getPeerCertificate().valid_to) > Date.now() + days * 86400000;
      socket.destroy();
      resolve(ok);
    });
  });
}
async function probe(m, ip, request = fetch) {
  const start = Date.now();
  let ok = false,
    detail = 'Check failed';
  try {
    validate(m);
    switch (m.kind) {
      case 'ping':
        await run('fping', ['-r', '0', '-t', '3000', m.target], { timeout: 6000 });
        ok = true;
        break;
      case 'tcp':
        ok = await connect(ip, +m.target);
        break;
      case 'tls':
        ok = await connect(m.target, 443, +m.condition);
        break;
      case 'dns': {
        const resolver = new dns.Resolver({ timeout: 2500, tries: 2 });
        resolver.setServers([ip]);
        ok = (await resolver.resolve4(m.target)).length > 0;
        break;
      }
      case 'docker': {
        const r = await run(
          'docker',
          ['inspect', '--type', 'container', '--format', '{{.State.Running}}', m.target],
          { timeout: 6000 },
        );
        ok = r.stdout.trim() === 'true';
        break;
      }
      case 'heartbeat':
        ok = Date.now() - Date.parse(m.beatAt) <= m.intervalSeconds * 1000;
        break;
      default: {
        const r = await request(m.target, {
          signal: AbortSignal.timeout(8000),
          redirect: 'error',
          credentials: 'omit',
        });
        detail = 'HTTP ' + r.status;
        ok = r.ok;
        if (ok && ['keyword', 'json'].includes(m.kind)) {
          let bytes = 0;
          const parts = [];
          for await (const part of r.body) {
            bytes += part.length;
            if (bytes > 524288) throw Error();
            parts.push(part);
          }
          const body = Buffer.concat(parts).toString();
          if (m.kind === 'keyword') ok = body.includes(m.condition);
          else {
            const [key, ...value] = m.condition.split('=');
            const v = key
              .split('.')
              .reduce((a, k) => (a != null && Object.hasOwn(a, k) ? a[k] : undefined), JSON.parse(body));
            ok = v !== undefined && String(v) === value.join('=');
          }
          if (!ok) detail = 'Condition did not match';
        } else await r.body?.cancel();
      }
    }
    if (ok) detail = 'Check passed';
  } catch (e) {
    const reason = e.cause?.code || e.code;
    detail =
      {
        ENOENT: 'Check tool unavailable',
        ECONNREFUSED: 'Connection refused',
        ETIMEDOUT: 'Connection timed out',
        ENOTFOUND: 'Hostname not found',
        EAI_AGAIN: 'DNS lookup failed',
        ECONNRESET: 'Connection reset',
        EHOSTUNREACH: 'Host unreachable',
      }[reason] || (e.name === 'TimeoutError' ? 'Check timed out' : 'Connection or check failed');
    if (e.code === 'ENOENT') return { state: 'unknown', responseMs: null, detail };
  }
  return {
    state: ok ? 'up' : 'down',
    responseMs: m.kind === 'heartbeat' ? null : Date.now() - start,
    detail,
  };
}
module.exports = { probe, validate, valid, url, kinds, ranges };
