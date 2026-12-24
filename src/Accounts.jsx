import React, { useState as S, useEffect as E } from 'react';
import {
  Bell,
  Check,
  CheckCheck,
  Plus,
  Search,
  ChevronRight,
  ArrowRight,
  SlidersHorizontal,
  ShieldCheck,
  Radio,
  KeyRound,
  Fingerprint,
  UserRound,
  Monitor,
  Globe,
  Wifi,
  Activity,
  Clock,
  LockKeyhole,
  Eye,
  Pencil,
  X,
  TriangleAlert,
  CircleCheck,
} from 'lucide-react';
import './accounts.css';
import { useDraftWarning } from './Workspace';
const roles = ['Administrator', 'Editor', 'Read-only'];
const rights = [
  'View devices, monitors and domains',
  'Edit devices and monitors',
  'Acknowledge incidents',
  'Manage integrations',
  'Manage users and API keys',
  'Install updates and restore backups',
];
function B({ children, kind = '', icon: I, ...p }) {
  return (
    <button className={'btn26 ' + kind} {...p}>
      {I && <I size={16} />}
      {children}
    </button>
  );
}
function Badge({ children, tone = 'blue' }) {
  return <span className={'pill26 ' + tone}>{children}</span>;
}
function Row({ icon: I, title, sub, children, tone = 'blue' }) {
  return (
    <div className="row26">
      {I && (
        <span className={'tile26 ' + tone}>
          <I size={19} />
        </span>
      )}
      <div className="grow26">
        <strong>{title}</strong>
        {sub && <p>{sub}</p>}
      </div>
      {children}
    </div>
  );
}
function Toggle({ title, sub, on, change }) {
  return (
    <Row title={title} sub={sub}>
      <button
        className="switch26"
        role="switch"
        aria-label={title}
        aria-checked={!!on}
        onClick={() => change(!on)}
      >
        <i />
      </button>
    </Row>
  );
}
function Select({ label, opts, value, set }) {
  return (
    <select aria-label={label} className="field26" value={value} onChange={(e) => set(e.target.value)}>
      {opts.map((x) => (
        <option key={x}>{x}</option>
      ))}
    </select>
  );
}
function SearchBox({ value, set, hint }) {
  return (
    <label className="search26">
      <Search size={17} />
      <input placeholder={hint} aria-label={hint} value={value} onChange={(e) => set(e.target.value)} />
    </label>
  );
}
function Tabs({ opts, value, set }) {
  return (
    <div className="tabs26">
      {opts.map((x) => (
        <B key={x} aria-pressed={value === x} onClick={() => set(x)}>
          {x}
        </B>
      ))}
    </div>
  );
}
async function api(path, method = 'GET', body) {
  const res = await fetch('/api/' + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  const value = await res.json();
  if (!res.ok) throw Error(value.message || value.error || 'Request failed');
  return value;
}
const when = (x) =>
  x
    ? new Date(x).toLocaleString(undefined, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Never';
export function PasskeyLogin({ onLogin }) {
  const [message, set] = S(''),
    [code, C] = S(''),
    [totp, T] = S(false),
    [busy, Bu] = S(false);
  async function login() {
    Bu(true);
    set('');
    try {
      const { startAuthentication } = await import('@simplewebauthn/browser');
      const { id, options } = await api('auth/passkey/options', 'POST', {});
      const response = await startAuthentication({ optionsJSON: options });
      const out = await api('auth/passkey/verify', 'POST', { id, response, totpCode: code });
      if (out.totpRequired) {
        T(true);
        set('Enter your current authenticator or recovery code and confirm the passkey again.');
        return;
      }
      if (out.ok) onLogin();
    } catch (e) {
      set(e.name === 'NotAllowedError' ? 'Passkey sign-in cancelled.' : e.message);
    } finally {
      Bu(false);
    }
  }
  return window.PublicKeyCredential && window.isSecureContext ? (
    <div className="app26 mb-5">
      {totp && (
        <input
          className="field26 w-full mb-2"
          placeholder="Authenticator or recovery code"
          autoComplete="one-time-code"
          value={code}
          onChange={(e) => C(e.target.value)}
        />
      )}
      <B icon={Fingerprint} kind="primary26 w-full" disabled={busy} onClick={login}>
        Sign in with a passkey
      </B>
      {message && <p role="alert">{message}</p>}
    </div>
  ) : null;
}
function useInbox() {
  const [data, set] = S(null),
    [error, fail] = S('');
  const seq = React.useRef(0);
  async function load(b) {
    const n = ++seq.current;
    try {
      const d = await api('inbox', b ? 'POST' : 'GET', b);
      if (n === seq.current) {
        set(d);
        fail('');
      }
      return d;
    } catch (e) {
      if (n === seq.current) fail(e.message);
    }
  }
  E(() => {
    load();
    const run = () => {
        if (!document.hidden) load();
      },
      t = setInterval(run, 30000);
    window.addEventListener('ip-inbox', run);
    return () => {
      clearInterval(t);
      window.removeEventListener('ip-inbox', run);
    };
  }, []);
  return { data, load, error };
}
function EventRow({ x, open, mini }) {
  const [Icon, tone] = {
    Security: [LockKeyhole, 'blue'],
    Discovery: [Wifi, 'blue'],
    Monitoring: [TriangleAlert, 'red'],
    Recoveries: [CircleCheck, 'green'],
    Reports: [Activity, 'blue'],
    Domains: [Globe, 'amber'],
  }[x.category] || [Bell, 'blue'];
  return (
    <button className={'ev26 ' + (!x.read && !x.snoozed ? 'fresh26' : '')} onClick={open}>
      <span className={'tile26 ' + tone}>
        <Icon size={18} />
      </span>
      <div className="grow26">
        <strong>
          {x.title}
          {!x.read && !x.snoozed && <i aria-label="Unread" />}
        </strong>
        {x.message && <p>{x.message}</p>}
        {!mini && (
          <div className="meta26 wrap26">
            {x.category}
            {x.ack && <Badge tone="green">Acknowledged</Badge>}
            {x.snoozed && <Badge>Snoozed until {when(x.until)}</Badge>}
          </div>
        )}
      </div>
      <small>{when(x.at)}</small>
      {!mini && <ChevronRight size={16} />}
    </button>
  );
}
// The blurred dashboard header confines fixed descendants. A modal dialog
// uses the browser's top layer and returns focus to the triggering row.
function NotificationDetails({ children, close }) {
  const ref = React.useRef(null);
  React.useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label="Notification details"
      className="veil26"
      onCancel={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <section className="box26 stack26">{children}</section>
    </dialog>
  );
}

export function Inbox({ mini = false, navigate }) {
  const { data, error, load } = useInbox(),
    [show, Q] = S(false),
    [q, F] = S(''),
    [cat, C] = S('All events'),
    [tab, T] = S('All'),
    [selected, J] = S(null);
  const rows = data?.rows || [],
    x = rows.find((x) => x.id === selected);
  E(() => {
    if (!show && !selected) return;
    const close = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (selected) J(null);
        else Q(false);
      }
    };
    window.addEventListener('keydown', close, true);
    return () => window.removeEventListener('keydown', close, true);
  }, [show, selected]);
  async function act(action, minutes) {
    if (await load({ action, id: selected, minutes })) {
      J(null);
      window.dispatchEvent(new Event('ip-inbox'));
    }
  }
  const list = rows
    .filter((y) =>
      mini
        ? !y.snoozed
        : (tab === 'All' ||
            (tab === 'Unread' && !y.read && !y.snoozed) ||
            (tab === 'Acknowledged' && y.ack) ||
            (tab === 'Snoozed' && y.snoozed)) &&
          (cat === 'All events' || cat === y.category) &&
          (y.title + ' ' + y.message).toLowerCase().includes(q.toLowerCase()),
    )
    .slice(0, mini ? 4 : 500);
  const read = (
    <B icon={CheckCheck} kind="link26" disabled={!data?.unread} onClick={() => act('all')}>
      Mark all as read
    </B>
  );
  const panel = (
    <section className={mini ? 'drop26' : 'box26 flush26'}>
      {mini ? (
        <div className="spread26">
          <h2>Notifications</h2>
          {read}
        </div>
      ) : (
        <div className="pad26 stack26">
          <div className="spread26">
            <Tabs opts={['All', 'Unread', 'Acknowledged', 'Snoozed']} value={tab} set={T} />
            {read}
          </div>
          <div className="rowx wrap26">
            <SearchBox value={q} set={F} hint="Search notifications" />
            <Select
              label="Event type"
              opts={['All events', 'Monitoring', 'Recoveries', 'Discovery', 'Domains', 'Security', 'Reports']}
              value={cat}
              set={C}
            />
          </div>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {list.map((y) => (
        <EventRow
          key={y.id}
          x={y}
          mini={mini}
          open={() => {
            J(y.id);
            if (!y.read && !y.snoozed)
              load({ id: y.id, action: 'read' }).then(() => window.dispatchEvent(new Event('ip-inbox')));
          }}
        />
      ))}
      {!list.length && <div className="empty26">{data ? 'No notifications to show.' : 'Loading…'}</div>}
      <div className="spread26">
        {mini && (
          <B
            kind="link26"
            onClick={() => {
              Q(false);
              navigate('inbox');
            }}
          >
            Open Notification Centre <ArrowRight size={15} />
          </B>
        )}
        <B
          icon={SlidersHorizontal}
          kind="link26"
          onClick={() => {
            Q(false);
            navigate('preferences');
          }}
        >
          Preferences
        </B>
      </div>
    </section>
  );
  return (
    <div className={'app26 ' + (mini ? 'quick26' : '')}>
      {mini ? (
        <>
          <B
            icon={Bell}
            aria-label="Notifications"
            kind="bell26"
            onClick={() => {
              Q(!show);
              load();
            }}
          >
            {data?.unread > 0 && !data.quiet && <b>{data.unread}</b>}
          </B>
          {show && (
            <>
              <button className="dismiss26" aria-label="Close notifications" onClick={() => Q(false)} />
              {panel}
            </>
          )}
        </>
      ) : (
        panel
      )}
      {x && (
        <NotificationDetails close={() => J(null)}>
          <div className="spread26">
            <h2>{x.category}</h2>
            <B icon={X} aria-label="Close details" onClick={() => J(null)} />
          </div>
          <strong>{x.title}</strong>
          <p>{x.message}</p>
          <small>{new Date(x.at).toLocaleString()}</small>
          <div className="rowx wrap26">
            <B kind="primary26" icon={Check} onClick={() => act('ack')}>
              {x.ack ? 'Undo acknowledgement' : 'Acknowledge'}
            </B>
            <B onClick={() => act('unread')}>Mark unread</B>
          </div>
          <div className="rowx wrap26">
            <Clock size={15} /> Snooze{' '}
            {x.snoozed ? (
              <B onClick={() => act('snooze', 0)}>Cancel snooze</B>
            ) : (
              [15, 60, 1440].map((m, i) => (
                <B key={m} onClick={() => act('snooze', m)}>
                  {['15 min', '1 hour', '1 day'][i]}
                </B>
              ))
            )}
          </div>
          <p>These actions only affect your inbox. Shared alerts and incidents stay unchanged.</p>
        </NotificationDetails>
      )}
    </div>
  );
}
export function Preferences({ mark }) {
  const [prefs, P] = S(null),
    [msg, M] = S('');
  E(() => {
    api('inbox')
      .then((x) => P(x.preferences))
      .catch((e) => M(e.message));
  }, []);
  const field = (k, v) => {
    P({ ...prefs, [k]: v });
    M('');
    mark(true);
  };
  if (!prefs) return <p>{msg || 'Loading…'}</p>;
  return (
    <div className="app26 stack26">
      <div className="cols26">
        <section className="box26">
          <h2>In the Notification Centre</h2>
          {Object.keys(prefs)
            .filter((x) => /^[A-Z]/.test(x))
            .map((k) => (
              <Toggle key={k} title={k} on={prefs[k]} change={(v) => field(k, v)} />
            ))}
        </section>
        <div className="stack26">
          <section className="box26">
            <h2>Quiet hours</h2>
            <Toggle
              title="Pause the unread badge"
              sub="Server local time. Events still appear in your history."
              on={prefs.quiet}
              change={(v) => field('quiet', v)}
            />
            {prefs.quiet && (
              <div className="rowx">
                {['from', 'to'].map((k) => (
                  <label key={k}>
                    {k === 'from' ? 'From' : 'Until'}
                    <input
                      type="time"
                      className="field26"
                      value={prefs[k]}
                      onChange={(e) => field(k, e.target.value)}
                    />
                  </label>
                ))}
              </div>
            )}
          </section>
          <section className="box26">
            <Row
              icon={Radio}
              title="External notifications"
              sub="These choices only affect your inbox. Shared ntfy alerts keep their own delivery rules."
            />
          </section>
        </div>
      </div>
      <div className="rowx">
        <B
          kind="primary26"
          onClick={async () => {
            try {
              await api('inbox', 'POST', { preferences: prefs });
              mark(false);
              M('Preferences saved');
              window.dispatchEvent(new Event('ip-inbox'));
            } catch (e) {
              M(e.message);
            }
          }}
        >
          Save preferences
        </B>
        <span role="status">{msg}</span>
      </div>
    </div>
  );
}
export function Admin({ tab, me, mark }) {
  const [users, U] = S([]),
    [keys, K] = S([]),
    [acc, A] = S(null),
    [error, F] = S(''),
    [busy, Bu] = S(false),
    [form, H] = S(null),
    [role, R] = S(1),
    [q, Q] = S(''),
    [filter, T] = S('All roles'),
    [secret, Show] = S('');
  const field = (key, v) => {
    mark(true);
    H({ ...form, [key]: v });
  };
  async function refresh() {
    if (tab === 'security') return A(await api('account'));
    U((await api('users')).users);
    if (tab === 'api') K((await api('keys')).keys);
  }
  E(() => {
    refresh().catch((e) => F(e.message));
  }, []);
  function open(v) {
    F('');
    Show('');
    H(v);
    mark(false);
  }
  async function run(fn) {
    Bu(true);
    F('');
    try {
      const result = await fn();
      open(null);
      if (result?.key) Show(result.key);
      await refresh();
    } catch (e) {
      F(e.message);
    } finally {
      Bu(false);
    }
  }
  const button = (label, fn) => (
    <B disabled={busy} kind="primary26" onClick={() => run(fn)}>
      {label}
    </B>
  );
  const cancel = <B onClick={() => open(null)}>Cancel</B>;
  const input = (label, key, type = 'text', hint = '') => (
    <label>
      {label}
      <input
        className="field26"
        placeholder={hint}
        type={type}
        autoComplete={type === 'password' ? (key === 'current' ? 'current-password' : 'new-password') : 'off'}
        value={form[key] || ''}
        onChange={(e) => field(key, e.target.value)}
      />
    </label>
  );
  const select = (label, k, opts) => (
    <label>
      {label}
      <Select label={label} opts={opts} value={form[k]} set={(v) => field(k, v)} />
    </label>
  );
  const permissions = (r) => (
    <section className="box26">
      <h2>{roles[r]} permissions</h2>
      {rights.map((x, i) => (
        <div key={x} className="perm26">
          <span>{x}</span>
          {i === 0 || r === 0 || (r === 1 && i <= 2) ? (
            <Check size={17} color="var(--green)" aria-label="Allowed" />
          ) : (
            <span aria-label="Unavailable">—</span>
          )}
        </div>
      ))}
    </section>
  );
  const protectedUser = (x) => x.id === 'owner' || x.id === me.id;
  const shown = users.filter((x) =>
    tab === 'roles'
      ? x.role === roles[role]
      : (filter === 'All roles' || filter === x.role) &&
        (x.name + ' ' + x.username).toLowerCase().includes(q.toLowerCase()),
  );
  const userList = (
    <section className="box26">
      {tab === 'users' ? (
        <div className="rowx wrap26">
          <SearchBox value={q} set={Q} hint="Find a user" />
          <Select label="Filter by role" value={filter} set={T} opts={['All roles', ...roles]} />
          <B kind="primary26" icon={Plus} onClick={() => open({ role: roles[2], disabled: false })}>
            Add user
          </B>
        </div>
      ) : (
        <h2>Assigned users</h2>
      )}
      {shown.map((x) => (
        <div key={x.id} className="user26">
          <div className="avatar26">{x.name.slice(0, 1).toUpperCase()}</div>
          <div className="grow26">
            <strong>
              {x.name}
              {me.id === x.id ? ' (you)' : ''}
            </strong>
            <p>@{x.username}</p>
          </div>
          <Badge tone={x.disabled ? 'grey' : x.role === roles[1] ? 'green' : 'blue'}>
            {x.disabled ? 'Disabled' : x.role}
          </Badge>
          <small>
            Last login
            <br />
            {when(x.lastLogin)}
          </small>
          {!protectedUser(x) && <B icon={Pencil} aria-label={'Edit ' + x.name} onClick={() => open(x)} />}
        </div>
      ))}
      {!shown.length && <p className="empty26">No matching users</p>}
      <div className="foot26">
        The original administrator is protected. Change your own login under Account.
      </div>
    </section>
  );
  let ui;
  if (tab === 'users' || tab === 'roles')
    ui = form ? (
      <div className="cols26">
        <section className="box26 stack26">
          <h2>{form.id ? 'Edit user' : 'Add user'}</h2>
          {input('Display name', 'name')}
          {input('Username', 'username')}
          {select('Role', 'role', roles)}
          {input(
            form.id ? 'Reset password (optional)' : 'Password',
            'password',
            'password',
            'At least 12 characters',
          )}
          <p>
            {form.id
              ? 'Resetting a password signs this user out and revokes their passkeys and API keys.'
              : 'Share the initial password privately. The user can change it in Account.'}
          </p>
          <Toggle title="Account enabled" on={!form.disabled} change={(v) => field('disabled', !v)} />
          <div className="rowx wrap26">
            {button(form.id ? 'Save changes' : 'Create user', () =>
              api(form.id ? 'users/' + form.id : 'users', form.id ? 'PATCH' : 'POST', form),
            )}
            {cancel}
            {form.id && (
              <B
                kind="danger26"
                onClick={() =>
                  confirm('Remove ' + form.name + ' and revoke all their access?') &&
                  run(() => api('users/' + form.id, 'DELETE'))
                }
              >
                Remove user
              </B>
            )}
          </div>
        </section>
        {permissions(roles.indexOf(form.role))}
      </div>
    ) : (
      <>
        {tab === 'roles' && (
          <>
            <div className="rowx wrap26">
              {roles.map((x, i) => (
                <B
                  key={x}
                  kind={role === i ? 'picked26' : ''}
                  icon={i === 0 ? ShieldCheck : i === 1 ? Pencil : Eye}
                  onClick={() => R(i)}
                >
                  {x}
                </B>
              ))}
            </div>
            {permissions(role)}
          </>
        )}
        {userList}
      </>
    );
  if (tab === 'security' && acc)
    ui = (
      <>
        <section className="box26 stack26">
          <div className="spread26">
            <h2>Passkeys</h2>
            {!form && window.PublicKeyCredential && window.isSecureContext && (
              <B icon={Plus} onClick={() => open({})}>
                Add passkey
              </B>
            )}
          </div>
          {(!window.PublicKeyCredential || !window.isSecureContext) && (
            <p>Open IP Manager over HTTPS in a browser that supports passkeys.</p>
          )}
          {form && (
            <>
              {input('Passkey name', 'name', 'text', 'Office laptop')}
              {input('Current password', 'current', 'password')}
              <div className="rowx">
                {button('Register passkey', async () => {
                  const { startRegistration } = await import('@simplewebauthn/browser');
                  const { options, id } = await api('account/passkeys/options', 'POST', {
                    password: form.current,
                  });
                  const response = await startRegistration({ optionsJSON: options });
                  return api('account/passkeys', 'POST', { response, id, name: form.name });
                })}
                {cancel}
              </div>
            </>
          )}
          {!acc.passkeys.length && !form && (
            <p>Use your device to sign in. You can still use your password.</p>
          )}
          {acc.passkeys.map((x) => (
            <Row key={x.id} icon={Fingerprint} title={x.name} sub={'Last used · ' + when(x.lastUsedAt)}>
              <B
                kind="danger26"
                onClick={() =>
                  confirm('Remove this passkey?') && run(() => api('account/passkeys/' + x.id, 'DELETE'))
                }
              >
                Remove
              </B>
            </Row>
          ))}
        </section>
        <section className="box26">
          <div className="spread26">
            <h2>Active sessions</h2>
            <B
              kind="link26"
              disabled={acc.sessions.length < 2}
              onClick={() =>
                confirm('Sign out all other devices?') && run(() => api('account/sessions/others', 'DELETE'))
              }
            >
              Sign out all others
            </B>
          </div>
          {acc.sessions.map((x) => (
            <Row key={x.id} title={x.device} sub={'Last active · ' + when(x.lastSeen)} icon={Monitor}>
              {x.current ? (
                <Badge tone="green">This session</Badge>
              ) : (
                <B onClick={() => run(() => api('account/sessions/' + x.id, 'DELETE'))}>Sign out</B>
              )}
            </Row>
          ))}
        </section>
      </>
    );
  if (tab === 'api')
    ui = (
      <>
        {secret && (
          <section className="box26 stack26">
            <h2>Copy this key now</h2>
            <p>It won’t be shown again.</p>
            <code style={{ overflowWrap: 'anywhere' }}>{secret}</code>
            <B onClick={() => Show('')}>Dismiss</B>
          </section>
        )}
        {form && (
          <section className="box26 stack26">
            {input('Integration name', 'label')}
            <label>
              Account
              <select className="field26" value={form.owner} onChange={(e) => field('owner', e.target.value)}>
                {users
                  .filter((x) => !x.disabled)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name} · {x.role}
                    </option>
                  ))}
              </select>
            </label>
            {select('Access', 'area', ['All', 'Inventory', 'Monitoring', 'Domains'])}
            {select('Permission', 'permission', ['Read', 'Read and write'])}
            {select('Expires after', 'expiry', ['30 days', '90 days', '365 days', 'Never'])}
            <p>For full iOS access choose All and Read and write. The account’s role still applies.</p>
            <div className="rowx">
              {button('Create key', () =>
                api('keys', 'POST', {
                  owner: form.owner,
                  label: form.label,
                  scope: form.permission === 'Read' ? 'read' : 'write',
                  area: form.area,
                  days: parseInt(form.expiry) || 0,
                }),
              )}
              {cancel}
            </div>
          </section>
        )}
        <section className="box26">
          <div className="spread26">
            <h2>Integration keys</h2>
            {!form && (
              <B
                kind="primary26"
                icon={Plus}
                onClick={() => open({ owner: me.id, area: 'All', permission: 'Read', expiry: '90 days' })}
              >
                Create API key
              </B>
            )}
          </div>
          {keys.map((x) => (
            <Row
              key={x.id}
              icon={KeyRound}
              title={x.label}
              sub={[
                users.find((u) => u.id === (x.owner || 'owner'))?.username,
                x.area || 'All',
                x.scope === 'read' ? 'Read' : 'Read and write',
                'Last used ' + when(x.lastUsedAt),
                x.expiresAt ? 'Expires ' + when(x.expiresAt) : 'No expiry',
              ].join(' · ')}
            >
              <B
                onClick={() =>
                  confirm('Replace this key? The old key will stop working.') &&
                  run(() => api('keys/' + x.id, 'PATCH', { regenerate: true }))
                }
              >
                Rotate
              </B>
              <B
                kind="danger26"
                onClick={() =>
                  confirm('Revoke the key for ' + x.label + '?') && run(() => api('keys/' + x.id, 'DELETE'))
                }
              >
                Revoke
              </B>
            </Row>
          ))}
        </section>
      </>
    );
  return (
    <div className="app26 stack26">
      {error && (
        <div className="notice bad" role="alert">
          {error}
        </div>
      )}
      {ui}
    </div>
  );
}
