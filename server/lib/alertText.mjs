// Shared by the web preview and the monitoring worker. Never include a probe URL or credentials.
export function elapsed(ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds < 60) return seconds + ' sec';
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? minutes + ' min' : Math.floor(minutes / 60) + ' hr ' + (minutes % 60) + ' min';
}
export function alertText(rule, m, i, ip, type, now = Date.now()) {
  const recovered = type === 'recovery',
    slow = i.slow && m.state !== 'down',
    grouped = type === 'group';
  const clean = (x) =>
    String(x || '')
      .replace(/[\r\n\x00-\x1f]+/g, ' ')
      .replace(rule.hideIP ? /\b(?:\d{1,3}\.){3}\d{1,3}\b/g : /$^/g, '')
      .trim();
  const name = clean(m.name) || 'Monitor';
  const duration = elapsed((Date.parse(i.resolvedAt) || now) - Date.parse(i.openedAt));
  const title =
    name +
    (grouped
      ? ' connection unstable'
      : recovered
        ? ' recovered'
        : slow
          ? ' is slow'
          : m.kind === 'ping'
            ? ' is unreachable'
            : ' check failed');
  const status = grouped
    ? 'Repeated outages in the last 10 minutes. ' + (recovered ? 'Now online.' : 'Still failing.')
    : recovered
      ? (i.slow ? 'Response normal after ' : 'Back online after ') + duration + '.'
      : slow
        ? m.responseMs + ' ms response. Limit ' + m.slowMs + ' ms.'
        : m.kind === 'ping'
          ? 'No reply to ' + m.misses + ' ping' + (m.misses === 1 ? '' : 's') + '.'
          : clean(m.detail || 'Check failed') +
            ' · ' +
            m.misses +
            ' failed check' +
            (m.misses === 1 ? '' : 's');
  const body = [!rule.hideIP && rule.format !== 'compact' && ip, status];
  if (rule.format === 'detailed')
    body.push(
      m.kind.toUpperCase() +
        ' · ' +
        (recovered ? 'Recovered' : 'Detected') +
        ' ' +
        (i.resolvedAt || i.openedAt).slice(11, 19) +
        ' UTC' +
        (recovered && m.responseMs != null ? ' · ' + m.responseMs + ' ms' : ''),
    );
  return {
    title,
    body: body.filter(Boolean).join('\n'),
    tag: grouped ? 'orange_circle' : recovered ? 'green_circle' : slow ? 'orange_circle' : 'red_circle',
    click: rule.appUrl ? rule.appUrl.replace(/\/$/, '') + '/#monitoring/6/' + i.id : '',
  };
}
