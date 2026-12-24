## v2.26.1 — Notification details

Open **Daily summary** or any other notification from the dashboard bell to see the full message and actions. The window now opens in the centre of the screen. Press Escape to return to the notification list.

---

## v2.26.0 — Accounts and Notification Centre

Your existing login remains the administrator. Use **Settings → Users** to add an editor or give someone read-only access. Open **Security** to register a passkey over HTTPS or sign out another browser.

Use the bell to review recent events. Open **Notification Centre** to search, acknowledge or snooze them. **My notifications** changes your own inbox and badge. Shared ntfy rules stay as they were.

**API Keys** now lets you choose an account, access area and expiry. Existing keys keep their permissions. Save new keys when they appear.

[Accounts and permissions](https://github.com/xy-io/ip-manager/wiki/Accounts)

---

## v2.25.0 — Alert delays and scheduled maintenance

If a camera often drops out for a minute, open **Notifications** and set **Alert delay** to two minutes. Short outages stay in incident history. Existing destinations keep immediate alerts until you change the delay.

Choose **Edit monitor** to set a response time limit or schedule maintenance. Checks continue while alerts are paused. Recovery messages show how long the incident lasted.

**Discovery** now helps you set up the first scan and review matching or stale records. Open **Domain Registrars** from Settings to keep the Settings sidebar.

[Notification settings](https://github.com/xy-io/ip-manager/wiki/Notifications)

---

## v2.24.0 — Discovery, device trust and navigation

Open **Tools → Discovery & device trust** to review managed devices, new identities and MAC changes. Approve known devices in batches, ignore a device or set a temporary guest period. Decisions only affect review status. IP cards and availability profiles keep their existing settings.

Use **Settings → Discovery & Presence** to schedule discovery. **Notifications → Discovery & delivery** shows provider attempts and optional ntfy alerts. Start quietly with a baseline. **Monitoring → Dependencies** lets you preview an outage without sending alerts.

**Settings → Domain Registrars** now opens the registrar directly. Use Back to return to your previous section.

[Discovery guide](https://github.com/xy-io/ip-manager/wiki/Discovery)

---

## v2.23.0 — A shared layout for settings and tools

Open **Settings** to search all 15 sections. Review DHCP and static ranges together, then use **Save changes**. On a phone, use the section menu at the top. **Dashboard** returns to the IP cards, which keep their existing layout and details.

Monitoring, Network Watch and Domain Tracker now use the same navigation and theme controls. Open Notifications from Settings or Monitoring to manage the same destinations and application events. On iPhone, ntfy uses one login per server across all topics.

[Settings guide](https://github.com/xy-io/ip-manager/wiki/Settings)

---

## v2.22.1 — Notifications in one place

Open **Settings → Notifications** or **Monitoring → Notifications**. For ntfy, copy the topic, subscribe on your phone and send a test. The QR code opens the web feed. Check the phone itself to confirm receipt.

Under **Application events**, keep your existing URL or choose a saved destination. Existing delivery settings stay in place. Incident quiet hours and repeats apply only to monitoring.

[Notification guide](https://github.com/xy-io/ip-manager/wiki/Notifications)

---

## v2.22.0 — Device and service monitoring

Open **Monitoring** above the IP cards to add service checks, review incidents and send alerts through ntfy or another destination. Checks and publishing start off. Existing IP cards and the discovery ledger stay in place.

[Monitoring guide](https://github.com/xy-io/ip-manager/wiki/Monitoring)

---

## v2.21.5 — Browser updates that survive a restart

From v2.21.5, Settings → Updates shows six stages and a timestamped log. An independent service keeps working if the tab closes. Reopen Updates after signing in to see the result. The app checks the running version before showing success and confirms recovery before reporting a rollback.

The upgrade **to** v2.21.5 still starts with the previous updater. If the old progress screen stalls after restart, reload and sign in to check the installed version before retrying. Keep a current backup.
