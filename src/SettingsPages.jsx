import React from 'react';
import {
  Network,
  Globe,
  Tags,
  Radio,
  Activity,
  Bell,
  History,
  Server,
  KeyRound,
  User,
  Shield,
  HardDrive,
  Download,
  LifeBuoy,
  ChevronRight,
  Check,
  SlidersHorizontal,
  Lock,
  Zap,
  Monitor,
} from 'lucide-react';
import { rangeOrdinal, subnetOctetCount } from './shared/common';

export const settingsSections = [
  [
    'Network',
    [
      [
        'network',
        'Network',
        Network,
        'Manage address ranges and reservations for this network.',
        'subnet dhcp static free addresses',
      ],
      ['dns', 'DNS', Globe, 'Resolve addresses to hostnames for each network.', 'reverse lookup'],
      ['manage', 'Locations & Tags', Tags, 'Organise your inventory and update labels across devices.'],
      [
        'presence',
        'Discovery & Presence',
        Radio,
        'Choose how IP Manager discovers devices and records when they were last seen.',
        'arp discovery scan',
      ],
    ],
  ],
  [
    'Monitoring',
    [
      [
        'watch',
        'Network Watch',
        Activity,
        'Manage discovery and review devices observed on your network.',
        'ledger scan',
      ],
      [
        'notifications',
        'Notifications',
        Bell,
        'Choose where alerts go and when they reach you.',
        'ntfy telegram webhook alerts smtp discord pushover gotify home assistant',
      ],
      ['activity', 'Activity', History, 'Review recent changes, sign-ins and system events.', 'audit log'],
    ],
  ],
  [
    'Integrations',
    [
      [
        'proxmox',
        'Proxmox Sync',
        Server,
        'Connect a Proxmox host and manage automatic synchronisation.',
        'lxc virtual machines',
      ],
      [
        'registrar',
        'Domain Registrars',
        Globe,
        'Manage provider connections and renewal tracking.',
        'cloudflare namecheap porkbun route 53',
      ],
      ['api', 'API Keys', KeyRound, 'Control access for integrations and the iOS app.', 'tokens'],
    ],
  ],
  [
    'System',
    [
      ['inbox','Notification Centre',Bell,'Review events and reminders for your account.','alerts inbox unread snooze'],
      ['preferences','My notifications',SlidersHorizontal,'Choose which events appear in your inbox.','quiet hours preferences'],
      ['users','Users',User,'Manage access to this installation.','accounts'],
      ['roles','Roles and permissions',Shield,'Compare access and review assigned users.','permissions'],
      ['account', 'Account', User, 'Manage sign-in details for this installation.', 'password username'],
      ['security', 'Security', Shield, 'Review authentication and access controls.', 'login'],
      [
        'backup',
        'Backup',
        HardDrive,
        'Protect your inventory and restore saved data.',
        'cloud restore export',
      ],
      [
        'updates',
        'Updates',
        Download,
        'Check your installation and review recent releases.',
        'version release log',
      ],
      [
        'support',
        'Support',
        LifeBuoy,
        'Check system information and prepare a support request.',
        'diagnostics',
      ],
    ],
  ],
].flatMap(([group, items]) =>
  items.map(([id, label, icon, hint, keywords]) => ({ group, id, label, icon, hint, keywords })),
);

export function NetworkSettings({ form, setForm, save, error, subnet, cidr, showFree, onFree, open }) {
  const wide = subnetOctetCount(subnet) === 2;
  const field = (key, label, placeholder) => (
    <label className="field">
      {label}
      <input
        value={form[key]}
        placeholder={placeholder}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      />
    </label>
  );
  const count = (prefix) =>
    Math.max(
      0,
      rangeOrdinal(form[prefix + 'End'], subnet) - rangeOrdinal(form[prefix + 'Start'], subnet) + 1,
    );
  const pool = form.dhcpEnabled ? count('dhcp') : 0,
    fixed = count('static');
  const reserved = new Set(
    form.fixedInDHCP
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
  );
  return (
    <form id="network-settings" onSubmit={save} className="split">
      <div className="pile">
        <section className="panel">
          <div className="bt">
            <h2 className="fl">
              <span className="ic good sm">
                <Network size={18} />
              </span>
              Network details
            </h2>
            <span className="chip good">
              <i className="dt" />
              Active
            </span>
          </div>
          <div className="fields mt">
            {field('networkName', 'Network name', 'Home network')}
            {field('subnet', 'Subnet prefix', '192.168.0')}
          </div>
        </section>
        <section className="panel">
          <h2 className="fl">
            <span className="ic sm">
              <SlidersHorizontal size={18} />
            </span>
            Address ranges
          </h2>
          <div className="duo mt">
            {[
              ['dhcp', 'DHCP pool', Zap],
              ['static', 'Static range', Monitor],
            ].map(([key, title, I]) => (
              <div key={key} className="slab">
                <b className="fl">
                  <I size={16} />
                  {title}
                </b>
                {key === 'dhcp' && !form.dhcpEnabled ? (
                  <p className="mut mt">DHCP classification is off.</p>
                ) : (
                  <div className="fields mt">
                    {field(key + 'Start', 'Start', wide ? '0.1' : '1')}
                    {field(key + 'End', 'End', wide ? '254.254' : '254')}
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="kv">
            <div>
              <b>Use a DHCP pool</b>
              <span className="mut">Classify addresses in this range as dynamic.</span>
            </div>
            <button
              type="button"
              role="switch"
              className="sw"
              aria-label="Use a DHCP pool"
              aria-checked={form.dhcpEnabled}
              onClick={() => setForm({ ...form, dhcpEnabled: !form.dhcpEnabled })}
            />
          </div>
        </section>
        {form.dhcpEnabled && (
          <section className="panel">
            <h2 className="fl">
              <span className="ic sm">
                <Lock size={18} />
              </span>
              DHCP reservations
            </h2>
            <div className="mt">
              {field('fixedInDHCP', 'Reserved host numbers', wide ? '0.6, 0.50' : '6, 50')}
            </div>
            <p className="mut mt">
              Separate host numbers with commas. Reservations can sit outside the pool.
            </p>
          </section>
        )}
      </div>
      <div className="pile">
        <section className="panel">
          <h2 className="fl">
            <span className="ic sm">
              <Activity size={18} />
            </span>
            Address allocation
          </h2>
          <div className="mt mono">
            <b>{cidr}</b>
          </div>
          <div className="allocation mt" aria-hidden="true">
            <span style={{ flex: pool }} />
            <span style={{ flex: fixed }} />
          </div>
          {[
            ['DHCP pool', pool],
            ['Static range', fixed],
            ['Reservations', form.dhcpEnabled ? reserved.size : 0],
          ].map(([l, n]) => (
            <div className="kv" key={l}>
              <span className="mut">{l}</span>
              <b>{n.toLocaleString()}</b>
            </div>
          ))}
        </section>
        <section className="panel">
          <h2>Related settings</h2>
          {settingsSections
            .filter((x) => ['dns', 'presence', 'watch'].includes(x.id))
            .map((x) => (
              <button type="button" className="rowlink bt" key={x.id} onClick={() => open(x.id)}>
                <b>{x.label}</b>
                <ChevronRight size={16} />
              </button>
            ))}
        </section>
        <section className="panel">
          <h2>Display</h2>
          <div className="kv">
            <div>
              <b>Show free IP cards</b>
              <span className="mut">Applies immediately. Hide on large networks for faster browsing.</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Show free IP cards"
              className="sw"
              aria-checked={showFree}
              onClick={onFree}
            />
          </div>
        </section>
      </div>
    </form>
  );
}
