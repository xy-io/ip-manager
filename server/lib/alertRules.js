'use strict';
const { valid, url } = require('./monitorChecks');
const week = 604800000;
function schedule(windows) {
  valid(Array.isArray(windows) && windows.length <= 20, 'Use up to 20 maintenance windows');
  return windows.map((w) => {
    const start = Date.parse(w?.start),
      end = Date.parse(w?.end);
    valid(
      Number.isFinite(start) &&
        end > start &&
        typeof w.weekly === 'boolean' &&
        (!w.weekly || end - start < week),
      'Choose a valid start and finish. Weekly windows must be shorter than seven days.',
    );
    return { start: new Date(start).toISOString(), end: new Date(end).toISOString(), weekly: w.weekly };
  });
}
function maintenance(m, now = Date.now()) {
  return (m.windows || []).some((w) => {
    const delta = now - Date.parse(w.start);
    return delta >= 0 && (w.weekly ? delta % week : delta) < Date.parse(w.end) - Date.parse(w.start);
  });
}
function options(r, old = {}) {
  const opts = {
    delay: 0,
    criticalNow: true,
    group: false,
    hideIP: true,
    format: 'standard',
    appUrl: '',
    reportTime: '08:00',
    sections: ['availability', 'incidents'],
  };
  for (const k of Object.keys(opts)) opts[k] = Object.hasOwn(r, k) ? r[k] : (old[k] ?? opts[k]);
  valid(
    [0, 60, 120, 300].includes(opts.delay) &&
      ['standard', 'compact', 'detailed'].includes(opts.format) &&
      ['criticalNow', 'group', 'hideIP'].every((k) => typeof opts[k] === 'boolean'),
    'Invalid message settings',
  );
  valid(typeof opts.appUrl === 'string' && opts.appUrl.length <= 500, 'Invalid link');
  if (opts.appUrl) opts.appUrl = url(opts.appUrl, true).href;
  valid(
    typeof opts.reportTime === 'string' &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(opts.reportTime) &&
      Array.isArray(opts.sections) &&
      (!r.daily || opts.sections.length > 0) &&
      opts.sections.length <= 4 &&
      opts.sections.every((x) => ['availability', 'incidents', 'discovery', 'renewals'].includes(x)),
    'Choose a time and at least one report section',
  );
  return opts;
}
function ready(rule, m, i, now) {
  return (rule.criticalNow && m.critical) || now - Date.parse(i.openedAt) >= (rule.delay || 0) * 1000;
}
function report(s, rule, get, now) {
  const since = now - 86400000,
    lines = ['IP Manager · Daily report'],
    enabled = s.services.filter((x) => x.enabled);
  for (const key of rule.sections || ['availability', 'incidents']) {
    const count = (n, singular, plural = singular + 's') => n + ' ' + (n === 1 ? singular : plural);
    if (key === 'availability')
      lines.push(
        'Checks up now · ' + enabled.filter((x) => x.state === 'up').length + ' of ' + enabled.length,
      );
    if (key === 'incidents')
      lines.push(
        count(s.incidents.filter((x) => x.state === 'open').length, 'open incident') +
          ' · ' +
          s.incidents.filter((x) => Date.parse(x.resolvedAt) >= since).length +
          ' resolved in 24 hours',
      );
    if (key === 'discovery')
      lines.push(
        count(
          (get('watch_ledger') || []).filter((x) => Date.parse(x.firstSeen) >= since).length,
          'new identity',
          'new identities',
        ) + ' recorded in 24 hours',
      );
    if (key === 'renewals')
      lines.push(
        count(
          (get('domains') || []).filter(
            (x) => Date.parse(x.expiry) >= now && Date.parse(x.expiry) <= now + 30 * 86400000,
          ).length,
          'domain',
        ) + ' due within 30 days',
      );
  }
  return lines.join('\n');
}
module.exports = { schedule, maintenance, options, ready, report };
