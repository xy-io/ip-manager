'use strict';
const { valid, url } = require('./monitorChecks');
const providers = ['ntfy', 'Gotify', 'Pushover', 'Telegram', 'Discord', 'Webhook', 'SMTP', 'Home Assistant'];
function checkDestination(p) {
  valid(providers.includes(p.kind));
  for (const k of ['server', 'topic', 'token', 'user', 'sender'])
    valid(typeof p[k] === 'string' && p[k].length <= 1024 && !/[\r\n]/.test(p[k]));
  if (!['Telegram', 'Pushover', 'SMTP'].includes(p.kind)) url(p.server, true);
  if (p.kind === 'ntfy') valid(/^[a-zA-Z0-9_-]{1,64}$/.test(p.topic), 'Enter a topic without spaces');
  if (!['ntfy', 'Discord', 'Webhook'].includes(p.kind)) valid(p.token, 'Enter a credential');
  if (p.kind === 'Telegram') valid(/^[-\w@]+$/.test(p.topic) && /^[\w:-]+$/.test(p.token));
  if (p.kind === 'Pushover') valid(p.user, 'Enter the user key');
  if (p.kind === 'SMTP')
    valid(
      /^[\w.-]+$/.test(p.server) &&
        p.user &&
        [p.sender, p.topic].every((x) => /^[^\s@,<>]+@[^\s@,<>]+$/.test(x)),
      'Enter a mail host, login and email addresses',
    );
}
async function deliver(p, message, urgent = false, request = fetch, mailer = require('nodemailer')) {
  checkDestination(p);
  const card = typeof message === 'object' ? message : null;
  const title = card?.title || 'IP Manager';
  if (card)
    message =
      (['ntfy', 'Gotify', 'Home Assistant', 'SMTP', 'Pushover'].includes(p.kind) ? '' : title + '\n') +
      card.body +
      (card.click && p.kind !== 'ntfy' ? '\n' + card.click : '');
  let address = p.server.replace(/\/+$/, ''),
    headers = { 'Content-Type': 'application/json' };
  let body;
  switch (p.kind) {
    case 'ntfy':
      address += '/' + p.topic;
      headers = {
        'Content-Type': 'text/plain; charset=utf-8',
        Title: /^[ -~]+$/.test(title) ? title : '=?UTF-8?B?' + Buffer.from(title).toString('base64') + '?=',
        ...(card ? { Tags: card.tag, ...(card.click ? { Click: card.click } : {}) } : {}),
        Priority: urgent ? 'high' : 'default',
      };
      if (p.token) headers.Authorization = 'Bearer ' + p.token;
      body = message;
      break;
    case 'Gotify':
      address += '/message';
      headers['X-Gotify-Key'] = p.token;
      body = { title, message, priority: urgent ? 8 : 4 };
      break;
    case 'Pushover':
      address = 'https://api.pushover.net/1/messages.json';
      body = { title, token: p.token, user: p.user, message, priority: urgent ? 1 : 0 };
      break;
    case 'Telegram':
      address = 'https://api.telegram.org/bot' + p.token + '/sendMessage';
      body = { chat_id: p.topic, text: message };
      break;
    case 'Discord':
      body = { content: message, allowed_mentions: { parse: [] } };
      break;
    case 'Home Assistant':
      address += '/api/services/notify/notify';
      headers.Authorization = 'Bearer ' + p.token;
      body = { title, message };
      break;
    case 'Webhook':
      if (p.token) headers.Authorization = 'Bearer ' + p.token;
      body = { message, urgent };
      break;
    case 'SMTP':
      await mailer
        .createTransport({
          host: p.server,
          port: 465,
          secure: true,
          auth: { user: p.user, pass: p.token },
          connectionTimeout: 8000,
          greetingTimeout: 8000,
          socketTimeout: 10000,
          disableFileAccess: true,
          disableUrlAccess: true,
        })
        .sendMail({ from: p.sender, to: p.topic, subject: title, text: message });
      return;
  }
  const result = await request(address, {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
    redirect: 'error',
  });
  await result.body?.cancel();
  if (!result.ok) throw Error('Delivery failed');
}
function quiet(rule, hour) {
  const { start, end } = rule;
  return rule.quiet && (start < end ? hour >= start && hour < end : hour >= start || hour < end);
}
module.exports = { providers, deliver, checkDestination, quiet };
