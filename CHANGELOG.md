# Changelog

All notable changes to IP Address Manager are documented here, newest first.

The current version's release notes are always shown in [README.md](./README.md).

---

## v2.26.1

- Fixed notification details getting clipped by the dashboard header. Daily summary and other messages now open in a centred, scrollable window. Escape returns to the list.
- No API change. Existing accounts, alert rules and iOS integrations keep their settings.

---

## v2.26.0

- Add named administrators, editors and read-only users. Existing credentials and two-factor settings stay with the original administrator.
- Register passkeys over HTTPS, review active sessions and sign out other devices. Use the password fallback when needed.
- Search the Notification Centre, acknowledge events, snooze reminders and choose personal quiet hours. Shared monitoring and ntfy rules stay unchanged.
- API 1.5 adds the capabilities `namedAccounts`, `passkeys` and `notificationCentre`. Browser sessions can use `/api/account`, `/api/users` and `/api/inbox` subject to role permissions. API keys can have owners, areas and expiry dates. The browser key list now omits bearer values. Existing client keys and inventory revision checks continue to work.
- [Account guide](https://github.com/xy-io/ip-manager/wiki/Accounts) · [Upgrade instructions](https://github.com/xy-io/ip-manager/wiki/Updating)

---

## v2.25.0

- Set an alert delay per destination, skip it for critical monitors, group repeated outages and preview messages. ntfy titles identify the service. Recovery messages include elapsed time and follow accepted deliveries, with a separate recovery-only route.
- Choose daily report sections and delivery time. Add optional HTTPS incident links and control whether messages include the device address.
- Set check profiles, response warnings and one-off or weekly maintenance windows. Successful slow checks still count towards availability.
- Follow discovery setup, review address matches, private MACs and stale records, and see the next scan countdown. Domain Registrars keeps its original sidebar.
- API impact. The routes, capabilities and apiVersion 1.4 remain unchanged. Optional service, notification, incident, discovery and history fields are documented in the [API guide](https://github.com/xy-io/ip-manager/wiki/API). Existing clients can ignore them.

---

## v2.24.0

Open **Tools → Discovery & device trust** to review managed devices, new identities and MAC changes. Approve known devices in batches, ignore a device or set a temporary guest period. Decisions only affect review status. IP cards and availability profiles keep their existing settings.

Use **Settings → Discovery & Presence** to schedule discovery. **Notifications → Discovery & delivery** shows provider attempts and optional ntfy alerts. Start quietly with a baseline. **Monitoring → Dependencies** lets you preview an outage without sending alerts.

**Settings → Domain Registrars** now opens the registrar directly. Use Back to return to your previous section.

[Discovery guide](https://github.com/xy-io/ip-manager/wiki/Discovery)

**API impact** · API 1.4 adds discoveryReview, GET and POST /api/discovery/review and browser-only PUT /api/discovery/rules. Existing policies and identifiers remain compatible. Review decisions check each identity token before writing. Delivery history and rule settings stay in the signed-in browser. No database migration is required.

---

## v2.23.0

**A shared layout for settings and tools**

Open **Settings** to search all 15 sections. Review DHCP and static ranges together, then use **Save changes**. On a phone, use the section menu at the top. **Dashboard** returns to the IP cards, which keep their existing layout and details.

Monitoring, Network Watch and Domain Tracker now use the same navigation and theme controls. Open Notifications from Settings or Monitoring to manage the same destinations and application events. On iPhone, ntfy uses one login per server across all topics.

[Settings guide](https://github.com/xy-io/ip-manager/wiki/Settings)

The dashboard, browser tab and full-page tools share the subnet grid icon. Network, DNS, Proxmox, ARP and notification forms warn before discarding edits. DNS and Proxmox report rejected saves. The release log keeps three summaries and links to the complete history.

**API impact** — No API change. API version 1.3, iOS payloads, monitoring permissions, database and updater are unchanged.

---

## v2.22.1

**Notifications in one place**

Open **Settings → Notifications** or **Monitoring → Notifications**. For ntfy, copy the topic, subscribe on your phone and send a test. The QR code opens the web feed. Check the phone itself to confirm receipt.

Under **Application events**, keep your existing URL or choose a saved destination. Existing delivery settings stay in place. Incident quiet hours and repeats apply only to monitoring.

[Notification guide](https://github.com/xy-io/ip-manager/wiki/Notifications)

Delivery tests now wait for provider acceptance even when application alerts are disabled. Editing incident rules preserves saved credentials and delivery history.

**API impact** — apiVersion 1.3 remains compatible. Session-only GET /api/notifications/config adds destination summaries and config.provider. POST accepts a saved provider or an empty string for direct delivery. Failed application tests return HTTP 502. API keys cannot read subscription details.

---

## v2.22.0

**Device and service monitoring**

For v2.21.5 or later, use Settings → Updates or the terminal. On v2.21.4 and earlier, use the terminal with a current backup. After the first upgrade completes, run `bash /opt/ip-manager/scripts/update.sh --check`. If the runtime, checkout or shortcut is incomplete, run `bash /opt/ip-manager/scripts/update.sh` once using the new script, then repeat the check. Wait for any existing update to finish first.

Open **Monitoring** above the IP cards to add service checks, review incidents and send alerts through ntfy or another destination. Checks and publishing start off. Existing IP cards and the discovery ledger stay in place.

- Monitor multiple services per device, set failure thresholds, inspect history and suppress dependent alerts. Acknowledge or silence an incident while checks continue.
- Configure eight delivery providers, opt into a public status page and review supported Uptime Kuma JSON checks before importing them paused.
- Settings shows three recent releases and links to GitHub for the rest.
- API 1.3 adds monitoring and incidents capabilities, /api/monitoring/snapshot, service history, policy edits and incident actions. Existing endpoints keep their shapes. Provider, service, import and page administration require a browser session.
- Keep a database backup and its matching encryption key. Monitoring adds a sample table on first start. No existing device starts a check automatically.

[Monitoring guide](https://github.com/xy-io/ip-manager/wiki/Monitoring)

## v2.21.5

From v2.21.5, Settings → Updates shows six stages and a timestamped log. An independent service keeps working if the tab closes. Reopen Updates after signing in to see the result. The app checks the running version before showing success and confirms recovery before reporting a rollback.

The upgrade **to** v2.21.5 still starts with the previous updater. If the old progress screen stalls after restart, reload and sign in to check the installed version before retrying. Keep a current backup.

[Update and recovery guide](https://github.com/xy-io/ip-manager/wiki/Updating)

The session-only `/api/update/result?job=1` response includes the last web job and running version. The API version stays at 1.2. No iOS changes are required.

## v2.21.4

The updater checks the running Node executable, API response, server checkout and update shortcut. It reports the installed size and the space used by the private runtime. A failed runtime check triggers rollback.

After upgrading, run `bash /opt/ip-manager/scripts/update.sh --check` as root. This checks the installation without rebuilding or restarting it. If the shortcut is outdated, use `bash /opt/ip-manager/scripts/update.sh --repair-wrapper` to save the previous file and replace it.

Older launchers can leave a migration incomplete. See the [upgrade and recovery guide](https://github.com/xy-io/ip-manager/wiki/Updating) before updating.

No API change. The iOS client continues to use API version 1.2.

## v2.21.3

New installations fetch only the application and its build files. The full wiki and marketing website now live outside the app repository. The changelog and recent What’s New summaries remain available locally.

**Upgrading from v2.21.2 or earlier?** Run `ip-manager-update` once to install this release. After it succeeds, run the same command again to apply the new checkout rules and Node 22 runtime. Keep a current backup and check each result before continuing.

The updater uses a quiet fast-forward and verifies the native SQLite module before restart. Standard installations on Node 20 use a private Node 22 runtime on the second pass. New installs use Node 22. Spreadsheet imports and exports now load only the required exports from SheetJS.

The public `apiVersion` remains 1.2. Domain IDs, registrar credentials, API routes and iOS response formats are unchanged.

---

## v2.21.2

Open **Tools → Domains → Registrar settings** to connect Amazon Route 53 Domains, Namecheap or Porkbun alongside Cloudflare. Each connection has its own daily sync, import review and automatic import setting. Existing Cloudflare links stay in place. Manual tracking uses free public registry lookups without an account.

The tracker labels manual records **Manual · Public lookup**. Expand **How do public lookups work?** for the technical explanation. Use HTTPS when adding credentials. All connectors request registration lists only. Namecheap requires an allowed public IPv4 address and its key can grant broader access.

The public `apiVersion` stays at 1.2. New session-only GET and POST routes are `/api/registrar/route53`, `/api/registrar/namecheap` and `/api/registrar/porkbun`. The existing Cloudflare route and domain response format are unchanged.

---

## v2.21.1

In **Tools → Domains → Registrar settings**, choose individual matches or select **Link all**. Review the names and confirm to keep the same records and IDs. Unlink from a domain’s **Registration details** to return to manual RDAP. Automatic import never links manual entries.

The setup screen links to Cloudflare and explains how to find your account ID and create a read-only token. The summary separates discovered registrations, linked records, manual matches and new domains. No migration runs on upgrade.

The public `apiVersion` remains 1.2. The session-only `/api/registrar/cloudflare` endpoint adds confirmed link and unlink actions. During a Cloudflare outage, linked records can use RDAP for expiry. Renewal and lock details may be stale until the next successful sync.

---

## v2.21.0

Open **Tools → Domains → Registrar settings** to connect Cloudflare with a read-only token. Review new domains before importing them, or turn on automatic import. Matching manual entries stay on RDAP. Disconnecting keeps your tracked domains.

Filter by source or expiry and check auto-renewal and transfer lock on linked registrations. Linked domains keep their last details if a registration goes missing. The tracker also fixes loading saved entries and prevents a late manual lookup from restoring a deleted entry.

The public `apiVersion` stays at 1.2. Registrar settings use session-only GET and POST requests to `/api/registrar/cloudflare`. Domain responses can include optional Cloudflare metadata. Adding a duplicate returns HTTP 409.

---

## v2.20.0

Pin favourite addresses, save filtered views and review inventory edits from the past 24 hours. **Needs attention** flags unreachable devices, possible address conflicts and mismatches between Proxmox and ping. Choose light, dark or system appearance. Schedule maintenance to end automatically or leave it open until you clear it.

The last complete discovery snapshot survives restarts. The dashboard shows the next scheduled scan and flags failed or stale results. Filter All devices by source and compare conflicting MAC observations before claiming an address.

The server keeps `apiVersion` 1.2 and all existing routes. Entries support an optional UTC `maintenanceUntil` timestamp. The server clears timed maintenance and advances `lastModified` when the deadline passes. Browser sessions receive `nextScanAt`, `running`, `stale` and `failed` from `GET /api/watch/devices?overview=1`. API keys keep their existing ledger response.

---

## v2.19.0

Switch from Inventory to All devices to see managed entries alongside recent discovery results and configured DHCP leases. Filter the dashboard by status, add or remove tags in bulk and see when entries changed.

The browser session can request /api/watch/devices?overview=1 for discovery and lease data. Existing API-key responses and apiVersion 1.2 are unchanged.

---

## v2.18.1

The browser checks for updates every ten seconds while idle. It merges separate edits and asks you to choose when the same field changes. Failed saves stay visible with a retry action. Bulk releases are scoped to the selected network and require confirmation.

Updates preserve the prior build and dependencies for rollback. The release workflow checks tests and the production build before publication. Spreadsheet parsing now uses SheetJS 0.20.3 and the build uses Vite 6.4.6.

The web session uses GET and PUT /api/ips?sync=1 with a revision, data and networks. A stale revision returns 409 with the latest snapshot. API-key clients continue using API 1.2. Send expectedLastModified on PATCH when available and handle 409 by reloading before merging. Browser edits now advance lastModified.

---

## v2.18.0

**A maintenance flag**

A host taken down deliberately — a rebuild, a disk swap, a move between racks — was indistinguishable from one that had failed. It counted as offline and fired offline alerts, which is worse than cosmetic: during any planned work the offline count stops being a list of things that need attention, and people learn to ignore it at exactly the moment a real failure would be easiest to miss.

`maintenance` is a boolean on an entry, set from the edit dialog. A flagged device is excluded from the offline count and filter, suppressed from offline notifications, drawn in amber rather than red, and reported as its own `maintenance` status in the topology view rather than being folded into online or offline — it genuinely is not there, and claiming otherwise would be a different lie.

**Nothing expires the flag.** An automatic clear would resume alerting at a moment the user did not choose; a silent one would leave an alert suppressed for ever. Instead the filter button turns amber and shows a count when a flagged device starts responding again, which is a prompt rather than an interruption.

**A non-boolean `maintenance` is rejected with 400.** The string `"false"` is truthy, so a client sending one would have silently suppressed every offline alert for that device — a failure detectable only by the absence of something.

**The rule lives in one place per runtime, and the two are tested against each other.** `countsAsOffline` exists in `server/lib/net.js` and `src/shared/common.js`; they cannot be a single file, so a test compares them across a matrix of cases instead.

**API impact — additive, `apiVersion` 1.1 → 1.2.**

- `maintenance` (boolean) accepted on `POST /api/ips` and `PATCH /api/ips/:ip`, and returned on every entry
- `GET /api/ha/summary` gains `devices_maintenance`; flagged devices are excluded from `devices_offline` and `devices_online`
- `GET /api/ha/devices` gains `maintenance` per device; `ping` continues to report the true observed state
- `GET /api/topology` nodes gain `maintenance`, may report `status: "maintenance"`, and `stats` gains `maintenance`
- `GET /api/capabilities` gains `maintenanceMode: true`
- New audit events: `entry.maintenance.on`, `entry.maintenance.off`

---

## v2.17.0

**An offline filter**

The list could be filtered by type, location and tag, but not by whether a device was actually responding — so the common cleanup task, *show me what is down*, meant reading 87 status dots by eye.

A new **Offline** toggle sits in the filter bar with a live count, so the count answers the question even before it is clicked. It is a toggle rather than another dropdown because that request is nearly always binary, and it composes with the existing filters rather than replacing them.

**Placeholders are excluded, which is the whole point.** `Free` and `Reserved` rows never answer a ping. A filter that treated them as offline would return every unused address on the subnet — on a /24 with a 170-address DHCP pool, roughly 170 rows instead of the handful that genuinely need attention, which would make the feature useless for the job it exists to do.

**A device with no ping result yet is `unknown`, not offline.** Before the first poll completes nothing has a result, and reporting all of it as down would be both alarming and wrong.

When the filter is on and nothing matches, the empty state reads **"Everything is responding"** rather than "No results found" — the same screen, opposite meaning.

The logic moved to `shared/common.js` so it can be tested without a DOM. 5 new unit tests; the suite was validated by removing the placeholder exclusion, which fails immediately.

**Guards added for the gap this release exposed.** Every existing documentation check catches an *absence* — a route with no documentation. None of them catch a *change*, and none of them notice a frontend-only release introducing something a client needs to know:

- **`server/api-manifest.json`** records every route, capability flag and the served `apiVersion`. A test compares the live surface against it, so adding, removing or renaming anything fails the build until accepted with `npm run api:accept` — which is the moment the author is prompted to update the reference, the handover and the CHANGELOG.
- **A CHANGELOG entry must state its API impact** — either describe the endpoints, or say "No API change." Silence now fails. That converts a silent omission into a deliberate statement, which is as far as automation can go.
- **[Release Checklist](https://github.com/xy-io/ip-manager/wiki/Release-Checklist)** records the three questions a test cannot answer, with this release as the worked example of the one that gets missed.

Both new guards were validated by breaking what they protect: adding a route without updating the manifest, and stripping the API-impact statement from this entry. Each fails immediately.

**No API change.** This release touched no server file — it filters data already exposed by `/api/ping-status`, and the documentation check confirms nothing drifted. The placeholder trap is recorded in the [client handover](https://github.com/xy-io/ip-manager/wiki/iOS-Client-Handover) instead, since a native client building the same filter would hit it too.

---

## v2.16.0

**API documentation brought up to date, and kept there**

An audit found **42 undocumented routes**, of which **14 were genuinely reachable with an API key**. Everything the web front end could do, an external client could too — it just had no way to know. All are now documented: `/api/health`, `/api/mac/vendor`, `/api/import`, `/api/proxmox/discover`, the four `/api/arp-presence/*` routes, `/api/dns-config`, the two domain routes, `/api/version-check` and `/api/changelog`.

**Two smaller defects in the contract:**

- `apiVersion` was still **1.0** despite six additive features since v2.3.0. A client that pinned it could not tell a v2.3.0 server from a v2.15.1 one. Now **1.1** — still additive, nothing existing changed shape.
- The documented session-only list omitted `/api/audit-log` and `/api/notifications/*`, which really do refuse API keys. A client author would have got a `403` with no explanation of why.

**A new page: [iOS Client Handover](iOS-Client-Handover).** Everything the server gained between v2.3.0 and now, written for whoever builds the native app — response shapes, the opt-in features that are invisible on a default install, and the traps. Chief among them: honour `canFillName` before applying an mDNS suggestion, exclude randomised MACs from anything resembling an intruder count, and show scan `warnings` rather than an unexplained empty list.

**Enforced rather than remembered.** `server/test/apiDocs.test.js` fails when a key-reachable route is missing from the reference, when the session-only list drifts from what the server enforces, when a capability flag is advertised but undocumented, or when the documented `apiVersion` disagrees with the served one. Documentation that depends on someone remembering is documentation that goes stale; this makes a platform change and its API documentation land in the same release by construction.

Verified by removing a documented endpoint and confirming the suite fails.

---

## v2.15.1

**The "what's new" dialog now actually appears**

v2.14.0 added a summary shown on the first load after an update, and then failed to show it.

The state is keyed on the last version acknowledged. With no record, the server treated the install as brand new — recording the version silently, because there is nothing to announce on day one. But **every existing install updating into the feature has no record either**, and fell into the same branch. The result: the dialog was invisible on the release that introduced it, and would first appear one release later. The one occasion it most needed to work.

The two cases are distinguishable after all: an established install already has an inventory. A install with real entries and no recorded version is one adopting the feature, and is now shown the current release; a genuinely empty one still stays quiet.

- **Settings → Updates** now offers **Show what's new** at all times, not only when summaries have been suppressed, so the answer to "where is it?" is never "wait for the next release"
- Reset clears the recorded version as well as the suppression, so it re-shows the current release rather than only unblocking future ones

Verified against a live server in all three states: an established install with no record (shows), a genuinely new one (silent), and reset-on-demand (shows again).

---

## v2.15.0

**Add a discovered device straight to the inventory**

Network Watch identified unrecognised devices and then offered nothing to do about them: you had to memorise an address, close the view, and retype what was already on screen. Unrecognised rows now carry an **Add** button that opens the ordinary edit form pre-filled with the address, the best available name, the MAC and a type guessed from the vendor.

- It opens the **edit form** rather than creating silently, so type, location and tags can be set while you are there, and a mis-click is not a silent write
- Merges onto whatever is already at that address — usually a `Free` placeholder — so adding never wipes fields already set
- A hypervisor MAC prefix sets the type to Virtual; anything else defaults to Physical for you to correct, because that is a guess
- The row flips to **in inventory** immediately and the **Unrecognised** count drops, computed against the local list rather than the saved one — otherwise the feedback would not arrive until the next Save
- **No "add all"**: seventeen entries in one click is seventeen rows to tidy afterwards

**A bug this surfaced, in code that predates it.** Network Watch now opens the edit form on top of itself — the first time two overlays stack. `useModalA11y` binds Escape on `document` in the *capture* phase, so every open modal's handler fires, in mount order: Escape while editing would have closed the **view underneath** and left the form up.

Modals now register on a stack and only the topmost responds. The ordering lives outside the hook so it can be tested without a DOM, and the suite was validated by inverting the comparison — two tests fail immediately.

5 new unit tests, including out-of-order closing, since React does not guarantee unmount order mirrors mount order.

---

## v2.14.0

**A short "what's new" summary after each update**

The first time IP Manager is opened after an update, a small dialog summarises what changed. **Don't show this again** switches them off permanently; **Settings → Updates** turns them back on, so the checkbox is not a one-way door.

Skipping several updates shows all of them, newest first, capped at three — the person who has not updated in a while is the one who most needs telling.

**One source of notes, not two.** The content is read from `wiki/Whats-New.md`, which is already written in user-facing language and already updated every release. A separate set of popup notes would have drifted, and the stale one would be the one people actually saw. The CHANGELOG is deliberately *not* the source: it is written for someone diagnosing a bug, full of parser internals, and is the wrong register for a dialog that interrupts you.

- Never appears over the login screen or the forced password change
- A brand-new install records the version silently and shows nothing — there is nothing "new" on day one
- The acknowledgement is stored server-side, so it is remembered across browsers and survives clearing site data
- Notes for versions newer than the running server are never shown, since the wiki is written ahead of a deploy
- The dialog is lazily loaded: 1.2 kB gzipped, fetched only when there is something to say

**Bold and code are rendered as React elements, never as injected HTML.** The obvious implementation — `dangerouslySetInnerHTML` with a couple of regex replacements — would turn the release notes into an injection point.

**A defect found by building this.** The parser immediately showed that **v2.13.1 and v2.13.2 had no entry in `Whats-New.md` at all**. Both were written by a find-and-replace against an anchor that did not exist, and Python's `str.replace` does nothing, silently, when it matches nothing. The dialog would have had nothing to show for the very releases that triggered it. Both entries are now written, and a unit test asserts the version in `package.json` has notes — so a release cannot ship without them again.

17 new unit tests, including that versions compare numerically: as strings `"2.9.0"` sorts after `"2.13.0"`, so a user on 2.9.0 would silently never be shown anything again.

---

## v2.13.2

**Two vendor-name defects, both visible the moment real data arrived**

**`(Unknown)` was hiding vendors we already knew.** arp-scan writes `(Unknown)` when a MAC prefix is missing from *its* database. The code meant to fall back to the bundled IEEE database in that case, but the guard tested `/^unknown/i` — and `(Unknown)` starts with a parenthesis, so it never matched. The literal string was displayed and the fallback never ran.

The bundled database knew all of them:

| MAC prefix | Was shown | Actually |
|---|---|---|
| `bc:24:11` | `(Unknown)` | **Proxmox Server Solutions GmbH** |
| `04:41:a5` | `(Unknown)` | Apple, Inc. |
| `38:9b:73` | `(Unknown)` | GSD Viet Nam Technology |

The Proxmox one stings: this is a Proxmox-centric application that was failing to identify Proxmox's own virtual machines.

**`(DUP: 2)` was being displayed as part of the manufacturer's name.** arp-scan appends that marker when an address answers more than once, and the parser treated everything after the MAC as the vendor — producing devices apparently made by "Raspberry Pi Foundation (DUP: 2)".

It is now stripped and recorded properly as a **duplicate ARP reply** badge. That is usually benign — a host with two interfaces on the same segment — but it is also what ARP spoofing looks like, so it is worth surfacing rather than discarding. The flag is sticky once seen, so a later sweep that happens not to observe it does not erase the fact.

**Hypervisor prefixes now say what they mean.** Some OUI prefixes belong to virtualisation platforms rather than hardware makers, and the registry name buries the useful fact:

| Prefix | IEEE registry name | Now shown |
|---|---|---|
| `bc:24:11` | Proxmox Server Solutions GmbH | **Proxmox VM** |
| `08:00:27` | PCS Systemtechnik GmbH | **VirtualBox VM** |
| `00:15:5d` | Microsoft Corporation | **Hyper-V VM** |
| `52:54:00` | *not in the registry at all* | **QEMU / KVM VM** |

Also VMware, Xen, Parallels and Docker. The registry name is kept in the badge's tooltip rather than discarded. This affects only the small vendor badge — a device's **name is never replaced by a vendor**; the vendor is used as a label only when nothing else is known.

The mapping is deliberately conservative: an unrecognised prefix reports nothing rather than guessing, because claiming a physical device is a VM is worse than saying nothing. Tested against real hardware prefixes — Raspberry Pi, Apple, Intel, Amazon — to confirm none are misreported.

11 new unit tests, including that a vendor legitimately containing the word "unknown" is not discarded, that both arp-scan markers appearing together are handled, and that real hardware is never labelled virtual.

---

## v2.13.1

**Pi-hole connection failures now say what to do**

A failed lookup reported the raw Node error — `connect ECONNREFUSED 192.168.0.250:80` — which is accurate and useless. Network errors are now translated into the likely cause and the next step:

| Failure | What it now says |
|---|---|
| Connection refused, no port given | Nothing is listening there, Pi-hole's interface is often on another port, try `:8080`, and `pihole-FTL --config webserver.port` shows the real one |
| Connection refused, port given | Names the port that was tried, without suggesting a different one |
| Name does not resolve | Use the IP address instead |
| Host unreachable | Routing or firewall, not the port |
| Timed out | Firewalled, or the address is wrong |
| Certificate not trusted | Turn off "Verify the TLS certificate" for a self-signed certificate on your own network |
| Connection reset | Pi-hole may be serving HTTPS — use an `https://` address |

The original error is retained on the exception for the server log; only the guidance reaches the interface.

9 new unit tests, including that a routing failure is not reported as a port problem and a timeout is not reported as a refused connection — the failure mode of a diagnostic that pattern-matches too eagerly.

---

## v2.13.0

**Name unrecognised devices from Pi-hole's DHCP leases (optional, off by default)**

When Pi-hole is your DHCP server it already knows what every device calls itself — each one supplied a hostname when it took its lease. Network Watch can now use those names, so an unrecognised MAC address becomes `living-room-hue` without anybody typing anything.

Turn it on in **Settings → Network Watch → Name devices from Pi-hole DHCP**. It needs the Pi-hole address and an application password (Pi-hole: *Settings → Web interface / API*), and there is a **Test connection** button that reports how many leases were found and how many carry a hostname.

**Leave it off if your router hands out DHCP** — Pi-hole will have nothing useful to say, and the view will simply keep showing what it showed before.

**The password is write-only.** It is stored on the server, never returned to the browser in any form, and the config endpoint reports only whether one is set. Saving an unrelated setting does not require re-entering it. A smoke check asserts the response can never contain a password field.

**Session handling, which is where this integration is easy to get wrong.** Pi-hole v6 replaced the static API token with session authentication, and it documents two limits: logins are rate limited, and concurrent sessions are capped. A client that authenticates per request works perfectly in one manual test and then starts getting `429`s and holding session slots. So the session is cached and reused, concurrent callers share one login, an invalidated session is retried exactly once, and changing the configuration logs out rather than abandoning the session. Verified against a stand-in Pi-hole: **20 lease fetches produced 1 login**.

**A Pi-hole problem never fails a scan.** The sweep is useful without it, so a lookup failure is recorded and shown in the view rather than aborting anything.

Names are used as a *fallback*, not an override — an mDNS name is the device's own advertised name and wins over a DHCP hostname. The DHCP name is recorded separately and shown as a badge, so it is always clear where a name came from. A lease Pi-hole reports as `*` is treated as unnamed rather than as a device called "asterisk".

28 new unit tests against a fake transport, most of them asserting what does *not* happen. Two found real bugs before this shipped: `ftp://pi.hole` was silently accepted as the host `ftp`, and a rejected session produced an unhelpful `HTTP 401` instead of naming the cause.

---

## v2.12.0

**A quarter of the initial download removed**

Eight modals that are never on screen at first paint — Help, Backup, Import, Domains, ARP Scan, Proxmox Import, Subnet Visualiser and the CIDR Calculator — now load on demand rather than in the main bundle.

| | Gzipped |
|---|---|
| Before | 136.20 kB |
| After | **105.00 kB** |

A **23% cut** to what every page load fetches. Each modal became its own chunk, fetched once on first open and cached for the session; the largest is Help at 14.9 kB. The roadmap estimated 15–20% for this work — the figure above is measured, not projected.

Shared helpers (`useModalA11y`, `parseCIDR`, the subnet arithmetic) moved to `src/shared/common.js` so the split modals can import them without dragging the whole application module back in, which would have silently undone the split.

**A new check, because the build could not catch what went wrong.** Three of the eight used `<React.Fragment>` without importing `React`. Every one compiled cleanly and would have rendered a **blank modal** on open — an undefined identifier inside a function body is a runtime error, not a compile error.

`npm run check:modals` now renders every lazily-loaded modal server-side and fails if one throws. It found those three, and it is the answer to the concern that has kept the wider frontend split on the roadmap: that a component move can only be verified as far as "it still builds".

No functional change. No server change.

---

## v2.11.3

**The real reason discovery scans found nothing**

Not permissions, and not the static range. The background sweep ran `arp-scan --quiet`, and `--quiet` suppresses the OUI vendor decode — so arp-scan's output drops from three columns to two:

```
192.168.0.50   00:11:32:aa:bb:cc   Synology Incorporated    (normal)
192.168.0.50   00:11:32:aa:bb:cc                            (--quiet)
```

The shared output parser required that third column. Every line of every discovery sweep therefore failed the match and was discarded, and the sweep reported an empty network — on a server where `arp-scan` was installed, permitted, and working perfectly.

The manual **Tools → ARP Scan** never passed `--quiet`, so it kept working. That combination — manual scan fine, Network Watch empty — is what made this look like a Network Watch problem.

- The parser now treats the vendor column as **optional**, so either output form works
- `--quiet` is no longer passed, so vendors come through; the parser copes either way, which makes that a preference rather than a dependency
- The parser moved into `lib/net.js` so it can be tested against real captured output

**A test that had encoded the bug.** The existing check asserted `--quiet` was among the arguments. Code and test agreed, and both were wrong — which is worse than no test, because it made the flag look deliberate. It now asserts the opposite, with a note explaining why.

**A misleading comment corrected.** The sweep was documented as "scoped to each network's static range". It is not: it scans the whole CIDR and merely labels each result with `inStaticRange`. Only the new-host banner narrows to that range. Network Watch records everything found.

7 new unit tests, parsing real arp-scan output in both forms and asserting both find the same devices.

---

## v2.11.2

**A scan that finds nothing now says why**

The background discovery sweep swallowed `arp-scan` failures. Each network that failed was logged to the console and skipped, and the scan then reported success with zero devices — indistinguishable from a network with nothing on it. On a server without `arp-scan` installed, or without `CAP_NET_RAW`, Network Watch would report "Nothing recorded yet" for ever and give no clue why.

This is precisely the quiet failure mode called out as the risk when mDNS was built, and it shipped here anyway.

- **Failures are collected and returned**, and shown in the Network Watch view
- **The message names the remedy** — `apt-get install arp-scan` for a missing binary, `setcap cap_net_raw+ep $(which arp-scan)` for a permissions failure, and subnet size for a timeout
- **Discovery now falls back to the kernel ARP cache**, as the manual ARP scan has always done. It sees fewer devices, but returning something with an explanation beats returning nothing
- A scan that genuinely ran and found nothing says so too, rather than looking identical to a broken one

Note that the manual **Tools → ARP Scan** was unaffected — it always had the fallback. Only the background sweep, which Network Watch depends on, was missing it.

**Network Watch moved into the Tools menu**, alongside Topology and mDNS Discovery, replacing the header icon added in v2.11.1. It sits with the other network tools, which is where people look. The unrecognised-device count now shows on the Tools button and on the menu entry.

5 new unit tests over the diagnostic messages, and a smoke check asserting a scan can never report nothing without an explanation.

---

## v2.11.1

**Making Network Watch findable**

Enabling Network Watch in v2.11.0 produced no visible result: the only way in was a small unlabelled eye icon in the header, on a screen you had already navigated away from. The person who specified the feature missed it, which is a fair sign that everyone would.

- **An "Open Network Watch" button now appears in Settings the moment you enable it**, so the feature opens from the place it was switched on — and points out where its icon lives on the way past
- **The header icon carries a count badge** when there are unrecognised devices. Randomised phone MACs are deliberately excluded from that count, so the badge means *something worth a look* rather than *a phone reconnected*
- The badge refreshes when the view or Settings closes, so a scan updates it without a page reload

**A smoke-test defect fixed at the same time.** The v2.11.0 checks asserted Network Watch was off *unconditionally*, so the suite would have failed on any server where it had been legitimately enabled — including yours, the moment you turned it on. The checks now branch on the server's actual setting: off means "stores nothing", on means "stays inside every bound it claims". Verified in both states.

Frontend only, apart from the test fix. No server change, no data change.

---

## v2.11.0

**Network Watch — phase 1: the device ledger (opt-in, off by default)**

A record of the device identities seen on your network, so the app can tell *a device I have never seen* from *a device that simply changed address*. It lives in its own view, separate from the inventory, and does not appear anywhere in the interface until you switch it on in **Settings → Network Watch**.

**This phase observes only.** It raises no alerts and sends no notifications. That is deliberate: the data should be watched before it is trusted to wake anyone up.

**Storage was the design constraint.** Pi.Alert keeps a row per connect and disconnect, so its database grows with *time* and never stops. This keeps exactly one row per device, updated in place — storage is proportional to how many devices you have, not how long you have been running:

| Situation | Records | Stored |
|---|---|---|
| A network of 87 devices | 87 | 24 KB |
| The same, plus a year of visitors' phones | 327 | 91 KB |
| A 300-device home lab | 300 | 83 KB |
| At the hard cap | 1000 | 279 KB |
| Every field of every record maxed out | 900 | 508 KB |

On top of the one-row-per-device design there is a cap on identity count, caps on every array and string inside a record, age-based pruning, and a 512 kB ceiling checked on write. A simulated year of scanning every fifteen minutes adds no records at all, and a flood of 50,000 fabricated MAC addresses cannot push the ledger past its cap.

**Randomised MACs are recognised rather than reported.** Phones generate a fresh address per network, which is the structural reason Pi.Alert produces so much noise — every rejoin looks like a new device. The locally-administered bit identifies these, so they are shown as what they are and excluded from the "unrecognised" count. On a test network with two phones and one genuinely unknown device, the ledger reports **one** unrecognised device; a MAC-only tool would report three.

**Nothing is stored while it is off.** No `watch_ledger` row is written at all, and disabling it deletes the ledger rather than leaving a record of every device that has ever joined your network sitting on disk. The ledger is excluded from backups and from support bundles.

Retention is configurable: randomised addresses are forgotten after 14 days by default, real hardware after 180.

`GET /api/watch/status`, `GET /api/watch/devices`, `PUT /api/watch/config`, `POST /api/watch/scan`, `POST /api/watch/prune` and `DELETE /api/watch/ledger`. `GET /api/capabilities` gains `networkWatch`.

23 new unit tests, most of them simulating time passing or a hostile network. Three smoke checks confirm the feature is off by default, stores nothing while off, and stays within its limits.

---

## v2.10.0

**mDNS discovery — friendly names, asked for rather than guessed**

Most devices on a home network already announce what they are called. Apple kit, Chromecasts, printers, NAS boxes and anything running Avahi broadcast a name and a list of services over multicast DNS. **Tools → mDNS Discovery** asks, and offers what it hears as suggestions.

- Discovers a hostname, a friendly instance name (`Kitchen HomePod`, `Study Printer`) and the services each device offers
- Matches results against your inventory and shows what could be filled in
- **Only fills blanks.** A name you typed is never replaced by something a device claims to be called
- Nothing is written to the server by the scan itself — applying suggestions is a local edit you review and Save, exactly like any other change
- Exposed to API clients as `GET /api/mdns/status` and `POST /api/mdns/scan`

**On-demand, not a background listener.** The scan runs for a few seconds when you ask for it, then closes its socket. A persistent listener would find marginally more at the cost of a socket held open for the life of the process and a failure mode nobody would ever notice.

**No new dependency.** The DNS-SD implementation is about 400 lines on Node's built-in `dgram`, in the same spirit as the TOTP work in v2.8.0.

**Written for hostile input.** This is the only code in the app that parses unsolicited packets from the local network, so the parser assumes every byte is adversarial: bounds-checked reads, a strict budget on name-compression pointers (a two-byte self-reference is otherwise an infinite loop), caps on record counts and name lengths regardless of what a packet's header claims, and a malformed record that ends parsing rather than throwing. 38 unit tests cover the parser, most of them malformed and hostile packets, and the scan loop is tested end-to-end through an injected socket. The suite was validated by reintroducing four plausible bugs — including removing the compression-pointer guard, which hangs the test run outright.

**If nothing is found, that is often correct.** Multicast does not cross VLANs or subnets by default, and plenty of networks have nothing that announces itself. The view says so rather than implying a fault.

---

## v2.9.1

**Hypervisor links now actually appear**

v2.9.0 matched the Proxmox node name against your entry's asset name or hostname with an exact, case-sensitive string comparison. That works only when the host entry is named precisely as Proxmox reports the node — so on most real installs no hypervisor links were drawn at all, and the topology view looked emptier than it should have.

Matching is now forgiving of the ways a host actually gets named:

- **Case-insensitive** — `PVE-01` matches `pve-01`
- **Domain suffixes ignored** — `pve-01.example.lan` matches `pve-01`
- **Descriptive names** — `Proxmox (pve-01)` matches `pve-01`
- A guest can no longer be mistaken for the host it runs on
- A host entry that carries its own node name but no VM ID stays eligible as a host

**Untracked hypervisors are now explained.** If guests reference a Proxmox node that is not in your inventory, the topology view says so and tells you what to add, rather than silently drawing nothing.

**Optional gateway links.** A new *Show gateway links* toggle draws every device on a subnet as depending on that subnet's router. It is **off by default** — on an 87-device network it produces a star with one node in the middle, which is true but not informative. It is only applied where exactly one router-like entry exists on a network; two candidates means guessing, and a wrong inferred link is worse than none. Guests already linked to their hypervisor are not also linked to the router, since that path is already drawn.

Impact analysis follows whichever set of links you are looking at, so the highlighted devices always match the diagram.

No data changes, no configuration, nothing to migrate.

---

## v2.9.0

**Device history and network topology**

Two read-only views over data the app already collects. No new data model, no configuration to fill in.

**Device history**

Expand any IP card and you now see that device's recent behaviour: when it last responded, how many times it has dropped in the last 30 days, and a timeline of every status change.

- Records only **transitions** — offline, back online, health check failed, health check recovered — so a device that stays up writes nothing at all
- Up to 50 events per device, kept separately from the global activity log so a busy network cannot push a quiet device's history out of view
- Entries deleted from the app have their history pruned automatically
- `GET /api/ips/:ip/history` exposes the same data to API clients

**Network topology**

A new **Tools → Topology** view, drawing every device and the relationships between them. Nothing to wire up: it is derived from what you have already entered.

- **Dependency links** you created in the edit modal, drawn from the dependent to what it needs
- **Hypervisor links** inferred from `proxmoxNode` — guests point at the host that runs them, when that host is itself a tracked entry
- Devices grouped by hypervisor where they have one, otherwise by network
- Live status colouring: green online, red offline, grey unknown
- **Click any device to trace its impact** — the view highlights everything that would be affected if it went down, following dependency chains transitively. Useful before rebooting something.

Layout is deterministic rather than force-directed, so the picture is the same every time you open it. A physics simulation looks better in a screenshot and makes it impossible to find the same device twice.

`GET /api/topology` and `GET /api/topology/impact/:ip` expose the graph to API clients. `GET /api/capabilities` gains `deviceHistory` and `topology`.

**Testing**

19 new unit tests (107 total) over the graph derivation, covering the cases that would draw a wrong picture: dependencies pointing at deleted entries, self-references, duplicate links, placeholder rows, and — importantly — a **circular dependency, which must terminate rather than hang the server**. Four new smoke checks confirm the endpoints return well-formed graphs with no edges pointing at missing nodes.

A mistake caught during development: the new endpoints were initially registered above the authentication middleware, which would have exposed the entire inventory unauthenticated. They now sit below it, and there are smoke tests asserting all three require authentication — the same check that caught `/api/proxmox/discover` in v2.0.2.

---

## v2.8.0

**Two-factor authentication (optional, off by default)**

An optional 6-digit code from an authenticator app, on top of your password. **Nothing changes unless you turn it on** — the update itself cannot lock anyone out, which is the property that made this safe to ship.

Turn it on in **Settings → Security**. Works with Google Authenticator, Aegis, 1Password, Bitwarden or anything else that scans an `otpauth://` QR code.

**Designed so you cannot lock yourself out**

- **Enabling requires proving a working code.** The QR is shown, you enter a code from your app, and only if it verifies does two-factor switch on. A mis-scanned QR cannot leave you stranded.
- **Ten one-time recovery codes** are generated when you enable it, shown once, and stored only as bcrypt hashes. Any one can be entered instead of an authenticator code. The count remaining is shown in Settings, with a warning when you are down to two.
- **An SSH escape hatch** — `sudo node /opt/ip-manager/scripts/disable-totp.cjs` turns it off from the server for the case where you have lost both the authenticator and the codes. Credentials and all other data are untouched, and the action is recorded in the activity log.
- **Turning it off in Settings requires your account password**, not merely a live session.

**Security details**

- The algorithm is implemented directly on Node's crypto rather than adding a dependency, and is **verified against the published RFC 4226 and RFC 6238 test vectors** — all ten HOTP values and all five TOTP timestamps reproduce exactly, which is what guarantees interoperability with any authenticator app.
- Codes are compared in constant time, with one step of clock drift tolerated either way.
- **A code cannot be replayed** — once used for sign-in it will not work again, even inside its 30-second window.
- **Wrong codes count towards the existing login throttle.** Six digits is only a million possibilities and would be brute-forceable otherwise.
- The secret lives in the database, not `credentials.env` — that file has been deleted by stray git operations twice, and losing the second factor with it would mean a lockout.
- Two-factor applies to the browser login only. **API keys are unaffected**, so Home Assistant and any other client carry on unchanged.
- Every related action — enabling, disabling, failed codes, recovery code use — is recorded in the activity log.

**Testing**

35 new unit tests (88 total), including the RFC vectors, replay rejection, recovery code consumption, and that a failed verification never enables anything. The full enrolment-to-disable cycle was exercised against a running server: enable, sign in with a code, sign in with a recovery code, confirm that code cannot be reused, disable, and confirm password-only sign-in returns.

One bug was found and fixed during that testing: the replay guard originally consumed the enrolment code, so signing in during the same 30-second window was rejected with the baffling message that a brand new code had already been used. Enrolment no longer counts as a sign-in.

---

## v2.7.0

**Unit test suite**

53 unit tests covering the logic that has historically broken, runnable with `npm test`. Uses Node's built-in test runner — no framework, no new dependencies.

**What is covered**

| Module | Tests | Why |
|---|---|---|
| `lib/net.js` | 14 | Subnet validation (the v2.4.0 shell-injection guard), IP sorting across all four octets, the ping status vocabulary that caused the v2.0.2 bug, and the derived `label`/`serviceUrl` fields |
| `lib/redact.js` | 7 | That support bundles cannot leak passwords, hashes, API keys or tokens — and that ordinary log lines survive untouched |
| `lib/credentials.js` | 8 | Every path through the module that locked users out in v2.0.0: an existing hash left alone, plaintext migrated, `$2a$` recognised, empty file, missing file, `admin/admin` detection, comment lines, environment override |
| `lib/sessions.js` | 12 | Session lifetime and the login throttle: that ten failures throttle, that one address cannot throttle another, and that a successful sign-in resets the counter |
| `lib/apikeys.js` | 12 | Scope enforcement — a read key cannot write, a key in a query string cannot write, and account routes stay session-only |

**These are regression tests, not coverage theatre.** Each one corresponds to something that actually went wrong. Verified by reintroducing two historical bugs and confirming the suite catches them: restoring the v2.0.2 `alive`-only comparison fails the ping vocabulary test, and weakening the subnet validator fails three injection tests.

**Supporting changes**

- Pure helpers moved from `index.js` into `lib/net.js` and `lib/redact.js`. They could not be tested where they were, because requiring `index.js` starts a listening server. `index.js` is down to 2,230 lines.
- `DB_PATH` is now overridable by environment variable, so tests use a throwaway database rather than the real one.

Verified against the full 102-check smoke suite before and after the extraction — identical results.

---

## v2.6.0

**Half the JavaScript bundle removed from first load**

`xlsx` and `qrcode` were imported statically at the top of the app, so every visit downloaded both — even though `xlsx` is only used by the CSV/Excel import and the Excel export, and `qrcode` by a single modal. Between them they were **48% of the bundle**.

Both are now loaded on demand, the first time you actually use the feature.

| | Raw | Gzipped |
|---|---|---|
| Before | 939 kB | 277 kB |
| After | 490 kB | 127 kB |

That is **150 kB less** on every first page load — noticeable on a phone or a slow connection, and it also clears the Vite chunk-size warning the build had been emitting.

**What you will notice:** nothing, except a faster first load. The first time you open the QR modal or run an import or export in a given session there is a brief pause while the library downloads (roughly 143 kB for xlsx, 10 kB for qrcode); after that it is cached for the rest of the session. Every subsequent use is immediate.

**Verification.** Both chunk contents were checked to confirm the libraries genuinely left the main bundle rather than being duplicated — the main chunk retains only the call sites, with the implementations in separate chunks fetched on demand. The dynamic-import module shapes were then exercised against the real packages: every function the call sites use is present, an Excel workbook round-trips correctly, and a QR code generates to a valid PNG data URL.

No functional change, no data change, no API change.

---

## v2.5.0

**Server code split — no functional change**

Infrastructure only. `server/index.js` had grown to 3,325 lines; the parts with the clearest boundaries now live in their own modules. **This release is pure code movement: no behaviour changes, no data changes, no API changes.**

```
server/
├── index.js              # bootstrap, middleware, remaining routes
├── lib/
│   ├── db.js             # SQLite key/value store
│   ├── http.js           # apiError, timestamp helpers
│   ├── credentials.js    # loading, bcrypt migration, the live pair
│   ├── sessions.js       # session store, sliding expiry, login throttle
│   ├── apikeys.js        # named key store, scope enforcement
│   ├── events.js         # audit log + notification dispatch
│   └── domainStore.js    # shared domain accessors
└── routes/
    ├── domains.js        # Domain Tracker / RDAP
    └── backup.js         # rclone cloud backup
```

**How this was verified.** A baseline run of the full 102-check smoke suite was captured against the real server before any code moved. After each extraction the suite was re-run and the results diffed line by line against that baseline. Every increment produced identical output — same checks, same order, same outcomes. The extraction was done in six verified steps rather than one commit.

**Two bugs the verification caught**, both of which would have caused real damage:

- `credentials.env` is resolved relative to the module that reads it. Moving credential loading into `server/lib/` silently changed that path to `server/lib/credentials.env`. On a real install the server would not have found existing credentials, would have treated it as a first run, and would have **generated new ones — locking the user out**, exactly as in the v2.0.0 incident. Now resolved explicitly to `server/credentials.env`.
- The same applied to `rclone.conf`, which would have silently orphaned existing cloud-backup configuration.

Both were invisible to syntax checks and to the build, and the first was initially masked by the test harness setting the path explicitly. All three data paths — `credentials.env`, `ip-manager.db` and `rclone.conf` — are now asserted to resolve to their original locations, and a boot test confirms an existing `credentials.env` is read and left byte-for-byte unchanged.

**Still to do:** `src/IPAddressManager.jsx` remains a single file. See the note in the roadmap.

---

## v2.4.0

**Security hardening and correctness fixes**

No new features — this release fixes things that were wrong.

**Security**

- **Command injection in the ARP scanner.** `subnet` was interpolated into a shell string with no escaping, so a crafted value such as `192.168.1; <command>` would have been executed by the shell with the server's privileges. Both the manual scan and the scheduled discovery sweep now use `execFile` with an argument array — no shell is involved — and the subnet is validated as a plain dotted-decimal network with a prefix between 8 and 32 before it goes anywhere near the scanner. Interface names are restricted to plain device names.
- **Command injection in cloud-backup configuration.** The rclone password was quoted with `JSON.stringify`, which quotes for JavaScript and not for a shell; a backup password containing `$(...)` or backticks would have been executed. Now passed as an argument to `execFile`.
- **The support bundle no longer leaks credentials.** It embeds recent journal lines, which on a recently installed or recovered server still contain the generated startup password — and those bundles get pasted into issues and chats. Passwords, `IP_MANAGER_PASSWORD`, bcrypt hashes, API keys and bearer tokens are now redacted before the bundle is written. Ordinary log lines are untouched.
- **Login rate limiting.** Ten failed sign-ins from one address within fifteen minutes triggers a fifteen-minute throttle, returning `429` with a `Retry-After` header. The check runs *before* the bcrypt comparison, so repeated attempts can no longer be used to load the CPU. A successful sign-in clears the counter immediately. Counters are held in memory only, so a restart clears everything — a misconfiguration can never lock you out permanently.
- **Sessions now expire.** Previously they lived until the server restarted and the session map grew without bound. Sessions now use a sliding window: seven days idle, thirty days absolute, with an hourly sweep. Continued use keeps you signed in, so in normal use you will not notice.

**Correctness**

- **The IP list stopped refreshing after a Proxmox sync.** `loadData()` was called but never defined, throwing an unhandled rejection, so entries the sync added or changed did not appear until a manual reload. It now exists and re-fetches from the server.
- **The wrong card expanded.** Card expansion was tracked by position in the list rather than by IP, so sorting, filtering or a background status poll could shift the list underneath it and expand a different device. Now keyed by IP.
- **Saves are debounced and no longer echo server state back.** Every change previously wrote the entire dataset immediately, including once straight after loading — so a Proxmox sync running at that moment could be overwritten by the data the browser had just received. Writes are now debounced to 600 ms and suppressed for the render that follows a load.

**Testing**

Smoke tests now attempt shell injection through the ARP scanner and confirm each attempt is rejected while a legitimate subnet still scans. The subnet validator and the throttle, session-expiry and redaction logic were each unit-tested in isolation during development.

---

## v2.3.0

**Full API-key compatibility for native clients**

Prepares the API for the iOS app. The headline item is a bug fix that made key authentication largely unusable.

- **API keys now work on every endpoint.** Around 48 routes — Domains, Ping, Service Health, ARP, DNS, Proxmox, Subnet Blocks and others — applied `requireAuth` directly, which only ever checked for a session cookie. A valid key passed the blanket middleware and was then rejected by the route itself, so those endpoints returned `401` to any external client. `requireAuth` now honours the key the middleware has already validated.
- **Structured JSON errors everywhere** — every failure returns `{ "error": "…", "message": "…" }` with a usable explanation. `401` for a missing or invalid key, `403` for a valid key without permission, `409` for an edit conflict, `423` while default credentials are in force. No endpoint returns HTML or redirects to a login page.
- **Session-only routes now answer `403` rather than `401`** when called with a valid key, distinguishing "your key is wrong" from "your key is fine but this route is off-limits".
- **`GET /api/capabilities`** — advertises `apiVersion` and a feature map so a client can tell an unsupported feature apart from a broken or unauthorised endpoint. `pushNotifications` is `false` until APNs support exists.
- **Timestamps are Unix seconds and countdowns are seconds** on `/api/ping-status`, `/api/service-health`, `/api/dns-status` and `/api/proxmox-vm-status`. They were milliseconds, so a client scheduling a refresh from `nextIn` would have waited around sixteen minutes instead of thirty seconds.
- **The Proxmox API token is no longer exposed to API keys.** `/api/proxmox-sync/config` returns `tokenConfigured: true|false` instead; the Settings screen, which authenticates with a session, is unaffected. The endpoint returns a valid disabled configuration when Proxmox has never been set up, rather than an error.
- **`label` and `serviceUrl` on entries** for key-authenticated callers — the name-fallback chain and the composed service URL, so every client does not reimplement them. Session responses are unchanged, so these derived fields cannot leak into stored data via the web UI's bulk save.
- **Smoke tests extended to 99 checks**, including a group that exercises the entire dashboard surface with an API key and no cookie, mirroring the client's acceptance criteria: JSON content types, ping/service dictionaries keyed consistently with `/api/ips`, ISO-8601 domain dates, structured `401`/`403` bodies, and forced refreshes completing inside the client's 20-second timeout.

**Not included: APNs push.** Notifications still require the app to be foregrounded or rely on opportunistic background refresh. Server-side push is on the roadmap — see the note below.

---

## v2.2.0

**Notifications, activity log, and accessibility**

- **Outbound notifications.** Get told when a device drops off, a health check starts failing, a domain is about to expire, or a backup fails — without Home Assistant in the middle. Sends to an [ntfy](https://ntfy.sh) topic (plain text push) or any webhook endpoint (JSON POST). Configure in **Settings → Notifications**, choose which events to send, and use **Send test** to verify delivery before switching it on.
- **Flap protection.** A device must fail a configurable number of consecutive ping cycles — two by default, so roughly two minutes — before an offline alert fires, and it fires once rather than every cycle. A single dropped packet never wakes you up. Recovery sends one "back online" message. Health-check alerts have no such delay, since a failing HTTP probe is already deliberate.
- **Activity log.** A system-level record of sign-ins (including failed attempts, with the attempted username and source address), API key creation and revocation, configuration changes, entry create/update/delete, and device status changes. The most recent 500 events are kept, filterable by category in **Settings → Activity**. This complements the existing per-entry change history, which records *what* changed rather than *who* did it.
- **The activity log and notification settings are session-only.** An API key cannot read the log or repoint notifications at another destination, regardless of its scope.
- **Accessibility.** All eleven modals now announce themselves as dialogs (`role="dialog"`, `aria-modal`, an accessible name), move focus into the dialog on open, trap Tab within it, close on Escape, and return focus to whatever opened them. Icon-only buttons carry accessible names. IP cards and their selection checkboxes are now reachable and operable by keyboard with correct roles and state, rather than being click-only `div`s.
- **Smoke tests extended to 72 checks**, covering notification validation, the activity log, and the new session-only restrictions.

---

## v2.1.0

**Public API with named access keys**

External clients — a phone, a script, Home Assistant — can now authenticate with their own API key rather than the account password.

- **Named, scoped API keys.** Create one per client in **Settings → API Keys**, each with a label and a scope of `read` or `write`. Revoking one leaves the others working, so rotating a lost phone's key no longer takes Home Assistant's sensors down with it. Each key records when it was last used.
- **Automatic migration.** The existing standalone Home Assistant key is folded into the new store as a read-only key labelled "Home Assistant" on first start after updating. Existing `configuration.yaml` files keep working untouched — no action required.
- **Per-entry endpoints** — `GET`, `POST`, `PATCH` and `DELETE` on individual entries. The only write path used to be `PUT /api/ips`, which replaces the entire dataset; an external client editing one device had to send every other device back, and a concurrent Proxmox sync would silently discard one side of the change.
- **Optimistic concurrency** — an update carrying `expectedLastModified` is rejected with `409` (including the current entry, so the client can merge and retry) if the entry changed since it was read.
- **Keys are refused on account and maintenance routes** regardless of scope — `/api/auth`, `/api/keys`, `/api/update`, `/api/support`, `/api/backup`, `/api/ha/key`. A key can never mint another key, change the password, trigger an update, or download a support bundle.
- **Writes require the `X-API-Key` header.** A write attempted with `?api_key=` is rejected with `400`, because query strings are recorded in Nginx access logs.
- **Keys are compared in constant time** and are 192-bit URL-safe random values.
- **Settings → Home Assistant is now Settings → API Keys**, listing every key with its scope, creation date, last use, and controls to reveal, copy, regenerate or revoke. The Home Assistant YAML generator remains, and uses the key labelled "Home Assistant".
- **Smoke tests extended** to 61 checks covering key creation, scope enforcement, the query-parameter block, the deny-listed routes, per-entry CRUD, and conflict detection. The suite now creates and removes a temporary key and entry; pass `--read-only` to skip that.

Full reference: [API](https://github.com/xy-io/ip-manager/wiki/API).

---

## v2.0.2

**Security fix and Home Assistant status fix**

- **`/api/proxmox/discover` required no authentication.** The route was registered above the blanket auth middleware, so anyone able to reach the server could invoke it — and it connects to whatever host it is given. It now applies the auth middleware directly. No stored data was exposed by this, but an unauthenticated caller could use the server to probe other hosts on your network.
- **Home Assistant reported every device as "unknown".** The ping cache stores `up`/`down`; the HA endpoints compared against `alive`/`unreachable`, which never matched. `devices_online` and `devices_offline` have been `0` for every install since the API shipped in v1.33.0. Both endpoints now share a single translation helper that accepts either spelling, so the two sides cannot drift apart again. **If you built Home Assistant automations on these sensors, they will start reporting real values after this update.**
- **Added `scripts/smoke-test.cjs`** — a read-only end-to-end verification script covering authentication, every API route, the status caches, the Home Assistant API, and known security regressions. See the Testing section of the README. Both defects above were found by it.

---

## v2.0.1

**Hotfix: bcrypt hash detection and double-hash recovery**

> **If you updated to v2.0.0 and can no longer log in:** run `ip-manager-update` to get this fix. On next server restart, the double-hash is automatically detected and new credentials are generated and logged to the service journal. Retrieve them with:
> ```
> journalctl -u ip-manager-api | grep -A5 "double-hash recovery"
> ```
> Log in with those credentials, then change your password in Settings.

- **Fixed hash detection** — `bcryptjs` generates `$2a$` prefixed hashes; the v2.0.0 check incorrectly only matched `$2b$`, causing the migration to re-run on every login and produce a hash-of-hash that no real password could match.
- **Automatic double-hash recovery** — on startup, if a hash-of-hash is detected (a symptom of the v2.0.0 bug), the server generates fresh credentials and logs them to the journal. No manual file editing required.
- **Safer credentials restore** — the update script no longer restores a backed-up `credentials.env` when the file content merely changed (e.g. via bcrypt migration); it only restores if git pull deleted the file entirely.

---

## v2.0.0

**Bcrypt password hashing — passwords no longer stored in plaintext**

This is a security-focused major release. Your login credentials and all existing data are fully preserved — no action is required from existing users.

**What changed:**

- **Passwords are now hashed on disk.** `credentials.env` previously stored your password in plaintext. From v2.0.0 it stores a bcrypt hash (cost factor 12, ~300ms to compute). Even if someone gains read access to the file, your password cannot be recovered from it.
- **Automatic migration on first start.** When the server restarts after upgrading, it reads your existing plaintext password, hashes it, rewrites the file, and continues. You log in with the same password as always — you will not notice anything has changed.
- **First-run generated passwords** are now hashed before being written to disk. The plaintext version is still logged once to the service journal so you can retrieve it via `journalctl`.
- **Password changes** hash the new password immediately at the point of change — plaintext never touches the disk.
- **Pure JavaScript bcrypt** (`bcryptjs`) — no native compilation required, works on all architectures including ARM-based Proxmox hosts.

**Upgrading from any previous version:** just run `ip-manager-update` as normal. The migration is fully automatic.

---

## v1.33.0

**Home Assistant JSON API**

> **Note:** if upgrading from an earlier build of v1.33.0, re-run `ip-manager-update` — a fix was applied so the `/api/ha/*` endpoints are correctly exempt from session-cookie auth.

New read-only REST API for pulling network data into Home Assistant (or any other automation platform).

- **Three endpoints** — `GET /api/ha/summary` (total/online/offline counts, domain expiry stats), `GET /api/ha/devices` (per-device detail: IP, name, type, network, tags, ping status, health check), `GET /api/ha/domains` (domain list with expiry dates and status).
- **API key authentication** — generate a dedicated HA API key in **Settings → Home Assistant**; pass it as an `X-API-Key` header or `?api_key=` query parameter. Keys are independent of your login credentials and can be revoked at any time.
- **Settings tab** — the new Home Assistant tab shows the available endpoints, lets you generate/copy/revoke the key, and provides a ready-to-paste Home Assistant `rest:` YAML snippet auto-configured with your server's URL.

---

## v1.32.0

**SSH username per entry**

The SSH quick-launch button now supports a per-entry username. Set it in the Edit modal under **SSH User** (e.g. `root` for Proxmox, `admin` for a router) and the button will open `ssh://user@hostname` instead of relying on your OS default. A live preview in the edit form shows the exact URL before you save. Leaving the field blank preserves the previous behaviour.

---

## v1.31.0

**Domain Tracker — RDAP fixes and UI refresh**

- **Fixed registrar names** — registrar was previously shown as a numeric IANA ID (e.g. "1068", "1910"). The RDAP parser now reads the human-readable name from the vCard `fn` field first, falling back to `legalName`; numeric-only handles are suppressed.
- **Fixed .online / .watch / .pro and other TLDs** — RDAP servers for some TLDs issue HTTP redirects before returning data. The lookup now follows 301/302/307/308 redirects automatically, checks the HTTP status code before parsing, and handles empty responses gracefully instead of throwing "Unexpected end of JSON input".
- **Normalised nameserver case** — nameservers are now stored and displayed entirely in lowercase (RDAP sources return inconsistent casing).
- **Improved domain card design** — colour-coded left border indicates urgency at a glance; registrar shown directly below domain name (with hyperlink if available); expiry date displayed alongside the days-remaining badge; nameservers styled in monospace; error state shows a clean "Could not fetch RDAP data" message without exposing raw error text; footer row with last-checked time and action buttons separated into its own shaded area.
- **Modal header** — retitled "Domain Tracker", shows total domain count and an inline "expiring within 30 days" warning when relevant.

---

## v1.30.0

**Domain Tracker**

New **Domains** section (Globe icon in the header) for tracking domain registrations alongside your IP entries.

Add any domain by typing its name — the app queries the IANA RDAP network to fetch registrar, expiry date, nameservers, and status automatically. No API keys required; works for 1,400+ TLDs via the IANA bootstrap registry.

**Expiry badges** are colour-coded: green (>60 days), amber (30–60 days), red (<30 days), with an "Expired" state for lapsed domains. A red notification dot appears on the Domains button in the header whenever any domain is within 30 days of expiry.

Each domain card shows registrar, nameservers, last-checked time, a manual refresh button, and a delete option. The app automatically re-checks all tracked domains in the background every 24 hours.

---

## v1.29.1

**Fix: upgrade path for existing installs + username case sensitivity**

Three issues found during testing of v1.29.0:

- **Upgrade bug** — existing installs that had an empty `credentials.env` (created by older versions of `install.sh` via `touch`) were having a random password generated on first server restart, locking out users who expected to log in with `admin/admin`. Fixed: if `credentials.env` exists but contains no credentials, the server now falls back to `admin/admin` (triggering the password-change lockout screen) rather than generating a new random password. Random generation now only happens when the file doesn't exist at all (genuine first-run).
- **Username case sensitivity** — usernames are now compared case-insensitively at login (passwords remain case-sensitive). `Admin`, `ADMIN`, and `admin` all match the same account.
- **"First time?" login hint** — the recovery hint on the login screen is now hidden after the user has successfully set a new password, so it doesn't appear on every subsequent login.

---

## v1.29.0

**Security: eliminate default-credential window**

Fresh installs no longer ship with a known password. On first start the server generates a unique random password (96-bit, URL-safe), saves it to `credentials.env`, and logs it to the service journal. The installer echoes these credentials at the end of its output — one copy-paste and you're in.

**Two layers of protection:**

- **No shared default** — every install gets its own generated password. There is no `admin/admin` to guess.
- **Lockout safety net** — if credentials ever match the literal `admin/admin` (old installs, manual edits), the API refuses every route except login and change-password until the password is updated. The app shows a non-dismissible "Set Your Password" screen on login.

**For existing installs with a custom password** — nothing changes. The upgrade deploys silently and the app behaves identically.

**For existing installs still on `admin/admin`** — after upgrading you can still log in, but you'll be required to set a new password before accessing the app. No data is lost.

**Credential recovery** — if you lose the initial password:
```
journalctl -u ip-manager-api | grep -A5 "initial credentials"
```

**Other changes in this release:**
- `server/credentials.env` removed from git tracking and added to `.gitignore`
- Minimum password length raised from 4 to 8 characters

---

## v1.28.0

**DNS resolver per network · Custom icon picker**

### DNS resolver per network

Each network now has its own DNS resolver configuration (Settings → DNS). Previously a single global DNS server was used for all reverse-lookup scans; now you can point each subnet at a different resolver — handy for multi-site or multi-VLAN setups where PTR records live on different nameservers.

Existing installs are migrated automatically: the previous single-server config is preserved and mapped to your first network (`net-1`). No data is lost.

### Custom icon picker

Service icons can now be overridden per entry. When editing an entry the icon preview appears below the Service/Apps field. Clicking **"Pick icon manually"** opens a search panel backed by the [selfh.st](https://selfh.st) icon library — type a keyword, pick from the grid, and the icon is saved with the entry. Auto-detected icons still work as before when no manual override is set; click **"Reset to auto"** to revert.

---

## v1.27.5

**Fix: GUI updates on LXC — remove sudo dependency**

The API service now runs as `root` inside the LXC container. Previously it ran as `www-data` and relied on a sudoers entry to escalate privileges for in-browser updates. In LXC containers the container root is already isolated, so user separation within the container adds complexity without security benefit.

**For existing installs** — run one CLI update (`sudo bash /opt/ip-manager/scripts/update.sh`) and the update script will automatically patch the systemd service to `User=root`, reload the daemon, and remove the legacy sudoers entry. GUI updates will work immediately after.

**For fresh installs** — `install.sh` now creates the service as `User=root` from the start and skips the sudoers setup entirely.

---

## v1.27.4

**Support bundle**

New **Settings → Support** tab with a one-click "Generate & Download Support Bundle" button. Clicking it downloads a plain-text diagnostic file containing app version, OS/kernel info, Node.js & npm versions, rclone version, disk & memory usage, systemd service status, the last update result, and the most recent 300 lines of service logs.

No IP addresses, hostnames, notes, credentials, or personal data are included — only system and runtime diagnostics. The Support tab also lists the three manual terminal commands for users who prefer to collect logs that way.

---

## v1.27.3

**Reassign IP address without losing history**

The IP address on any assigned entry is now editable directly in the Edit modal. Previously the only way to move an entry to a different IP was to release it (losing all history, notes, tags, and dependencies) and re-claim the new IP from scratch.

**How it works** — change the IP field and save. The entry — including its full history, notes, tags, health config, dependencies, and host-group links — moves to the new IP. A history record is added noting the old and new address. The old IP is automatically returned to the free pool.

**Conflict handling** — if the target IP is already assigned to another device, a warning banner appears before save naming the conflicting entry. The user can proceed (which overwrites the conflicting entry and frees the old IP) or cancel.

**Dependency chain** — any other entries that listed the old IP as a dependency are automatically updated to point to the new IP.

---

## v1.27.2

**Consolidate Additional IPs — rename Secondary IPs**

The separate lightweight "Additional IPs" field introduced in v1.27.1 has been removed in favour of a single, unified concept. The existing host-linking feature (previously called "Secondary IPs") is renamed to **Additional IPs** throughout the UI and help text.

Each linked IP is a fully tracked entry — pinged independently, searchable, shown on its own card, with its own history. The link can span any network (multi-NIC, multi-VLAN, multi-subnet). The rename makes the intent clearer without changing any underlying behaviour or data.

---

## v1.27.1

**Additional IPs**

Lightweight opt-in field to associate extra IP addresses with an entry — useful for multi-NIC devices without creating separate tracked entries.

**Edit modal** — new "Additional IPs" section after the Hostname field (collapsed by default; click "+ Add additional IPs" to expand). Enter any valid IPv4 address and add it as a chip. Chips are removable. The primary IP is excluded. These IPs are stored on the entry but are not individually pinged.

**Search** — additional IPs are included in the search index, so searching for any of them surfaces the parent entry.

**Card view** — additional IP chips appear below the primary IP in a muted `bg-slate-100` style to distinguish them from the primary.

**Table view** — additional IP chips appear below the MAC/DNS row in the IP column, consistent with the card view styling.

---

## v1.27.0

**Dependency mapping**

Link any entry to the devices it relies on — when a dependency goes offline, a red "dep offline" badge appears immediately on the card.

**Edit modal** — new Dependencies field with a searchable picker (search by IP, name, or hostname). Selected dependencies are shown as removable amber chips. An entry cannot depend on itself.

**Card badge** — a red ⚠ "dep offline" badge appears in the badge row whenever one or more dependencies are confirmed down (ping failure or health check failure). The tooltip names the offline devices. The badge disappears automatically when all dependencies are back online.

**Expanded card** — the dependency list shows each linked entry with its IP, name, and a live status dot (green = up, red = down, grey = not yet pinged).

**Status logic** — ping failure or health check failure both trigger the warning. Entries that haven't been pinged yet do not trigger a false warning.

---

## v1.26.0

**Scheduled cloud backup**

Automatic backups of all IP entries, network configs, tags, notes, and change history to any cloud storage provider — configured entirely from the browser via Settings → Backup.

**Provider support** — GUI configuration (no terminal) for S3-compatible storage (Backblaze B2, Cloudflare R2, AWS S3, Wasabi, MinIO), SFTP, and local/network paths. Dropbox and Google Drive are also supported via a one-time token paste (run `rclone authorize` on any machine with a browser, paste the token into the UI).

**Scheduling** — daily or weekly at a chosen time, or manual-only. Next run is calculated in-process (no system cron required).

**Retention** — configurable keep-last-N policy; older backups are pruned automatically after each successful run.

**Remote management** — add multiple named remotes, select the active one, test connection before enabling. Each backup is a dated JSON file (`ip-manager-backup-YYYY-MM-DD_HH-MM-SS.json`) — the same format as the manual download, so it can be restored via the existing Restore button.

**Powered by rclone** — MIT-licensed, no attribution required. Installed automatically on new LXC deployments and silently added on first update for existing users.

---

## v1.25.1

**Mobile header fixes**

- App name now visible on mobile — shows "IP Manager" on narrow screens instead of being hidden
- Mobile Tools panel redesigned to match the desktop dropdown: two-section card layout (Network + Utilities + App) with icon squares and description lines, replacing the old coloured button grid

---

## v1.25.0

**Redesigned header — two-zone layout and app logo**

The toolbar has been completely restructured to reduce visual clutter and establish a clear hierarchy between identity and actions.

**Two-zone header** — The header is now split into a left zone (identity) and a right zone (actions). Left zone: the new app logo + wordmark, followed by the active network name. When multiple networks exist, the network name becomes a dropdown pill for switching — replacing the old tab row. A ghosted Add network button sits next to it, subdued so it doesn't compete with primary actions. Right zone: Import, Export, a unified Tools dropdown, and three icon buttons (dark mode, settings, sign out). The SQLite/Local status badge and subnet CIDR move to a quiet sub-bar beneath the main row, alongside the Cards/Table view toggle.

**Subnet Grid logo** — A 4×4 grid of rounded squares in the app's emerald and slate colours, echoing the Subnet Visualiser heat-map. The top row is slate (outside range), the middle rows are emerald (assigned IPs), and the bottom-right cells fade to lighter emerald (free). Renders at any size from 16px (favicon-scale) to 64px. Dark background matches the app's header aesthetic at all sizes.

**Consolidated Tools dropdown** — The standalone Proxmox, ARP Scan, Ping, and DNS buttons have moved off the main toolbar into the Tools menu, which now has two sections: Network (Proxmox, ARP Scan, Ping All, DNS Lookup) and Utilities (CIDR Calculator, Subnet Visualiser). Each item shows a description line and a coloured icon. The result is a main toolbar that goes from 15 items to 7.

---

## v1.24.2

**Subnet Visualiser grid layout fix** — Row labels and cells are now placed inside a single CSS grid (17 columns: label + 16 cells), so each label is anchored to its row and shares the exact same height as its cells. Previously the labels were in a separate flex column with height: 100%, which caused them to expand independently of the cells — resulting in large blank scroll areas between labels.

---

## v1.24.1

**Subnet Visualiser improvements** — polish pass on the heat-map grid.

Row labels (.0, .16, .32 … .240) now appear on the left edge of the grid so you can read off any address without counting cells. A usage summary bar above the grid shows total assigned, DHCP pool, and free static counts as coloured chips. A dashed boundary line separates the DHCP pool from the static range when both are enabled — making the split between managed and manually assigned space immediately visible. Planned block cells now show the IP count for that block in small text, so you can see at a glance how many addresses a planned reservation will consume. The Add Block form submits on Enter.

---

## v1.24

**MAC addresses, quick-launch, and Subnet Visualiser** — Three new quality-of-life additions.

**MAC Address field** — Every IP entry now has an optional MAC address field (in the edit modal, below Hostname). When you tab out of the field the server looks up the OUI prefix in the bundled IEEE database (no internet required) and shows the vendor name inline — e.g. *Raspberry Pi Trading Ltd*. The MAC and vendor are stored with the entry and displayed in small monospace text below the IP on expanded cards and in the table's IP column.

**Quick-launch buttons** — Expanded cards now show link buttons that open in a new tab: an **HTTP/HTTPS** button (appears when a Service Health Check port is configured — reuses the scheme, port, and path you already set), and an **SSH** button (appears when a hostname is set — opens an ssh://hostname URL handed off to your OS's SSH client).

**Subnet Visualiser** — A new modal in the **Tools** dropdown shows the full /24 address space as a 16×16 heat-map grid (256 cells, one per last octet). Cell colours reflect whether each address is assigned, free static, in the DHCP pool, reserved, or outside range. Below the grid, a **Planned Blocks** section lets you overlay named colour regions (e.g. IoT devices .200–.220) to mark intent. Blocks are stored server-side per network and persist across sessions.

Help & Reference updated with new **MAC Address**, **Quick Launch**, and **Subnet Visualiser** sections.

---

## v1.23

**Tools dropdown + CIDR Calculator + QR Codes** — A new **Tools** dropdown in the toolbar (wrench icon) provides a scalable home for utility tools without cluttering the main action bar.

**CIDR Calculator** is the first tool in the dropdown. Type any CIDR notation (e.g. 192.168.1.0/24) and instantly see: network and broadcast addresses, first/last usable host, subnet mask, wildcard mask, total and usable host counts, the next network of the same size, IP class, and the full binary representation of the address. Entirely client-side — no server call.

**QR Codes** — Every tracked device now has a QR button (violet, in the expanded card action row and the table Actions column). The modal lets you toggle between two content modes: **Service URL** (encodes the device's URL field, e.g. http://192.168.1.10:8080) and **IP Address** (encodes the bare IP). Download the code as a PNG or copy the text to the clipboard. Generated entirely in the browser — no data leaves your network.

Help & Reference updated with new **CIDR Calculator** and **QR Codes** sections.

---

## v1.22

**ARP & Presence** — Two new opt-in features in a dedicated **Settings → ARP & Presence** tab, both disabled by default.

**Last Seen Timestamps** piggybacks on the existing 60-second ping cycle — zero extra network traffic. When enabled, the server records the last time each IP responded to a ping and displays a small clock icon with a relative timestamp (e.g. *3m ago*, *2h ago*) inline with the IP address on cards and in the table. Timestamps older than 25 hours turn amber as a visual stale indicator. Data persists across restarts and can be cleared from settings.

**Background Discovery Scan** schedules a periodic ARP sweep scoped to each network's static range, surfacing devices that aren't yet tracked in the manager. Subnet-aware defaults apply automatically: /24 networks scan every 15 minutes at 1000 Kbps; /16 or larger networks default to hourly at 200 Kbps to avoid flooding large subnets. Both the interval and bandwidth cap are user-configurable. A **Scan Now** button allows an immediate manual sweep. Untracked devices found within the static range are listed in the settings tab with IP, MAC, and vendor; they can be imported via the existing ARP Scan toolbar button. The scan requires `arp-scan` with raw socket capability (installed automatically by the update script).

---

## v1.21

**In-browser updates** — A new **Updates** section in **Settings** lets you check for new versions and apply them directly from the browser without touching the LXC. When a newer version is available on GitHub, an amber badge appears on the Settings gear icon and on the Updates tab. Clicking **Update now** runs the same update script used by the terminal command, streams live progress to a step-by-step progress bar, and restarts the service automatically. If any step fails (git pull, npm install, build, or server packages), the app automatically rolls back to the last working version, restarts, and shows a full error log you can use to investigate. The manual terminal command (`ip-manager-update`) continues to work exactly as before — in-browser updates use the same underlying script. The **Settings → Updates** tab also shows the full release log (parsed from the changelog) so you can read what changed in every version without leaving the app. GitHub releases are now published automatically via a GitHub Actions workflow on every push to `main` that bumps the version in `package.json`.

---

## v1.20

**Proxmox metadata — dedicated fields** — The VMID, node, and kind that were previously embedded in the user-editable Notes field (`VMID: 139 | Node: proxmox2 | Status: running`) are now stored as dedicated `proxmoxVmid`, `proxmoxNode`, and `proxmoxKind` fields. A one-time startup migration runs automatically — no action required. The Notes field is now entirely user-owned; editing it can no longer break Proxmox sync or VM status polling. A read-only **Proxmox** panel (VMID · Node · Kind) appears in the Edit modal for Proxmox entries, clearly labelled as managed automatically. The VM status badge now gates on `proxmoxVmid` being set. Proxmox sync updates `proxmoxNode` directly on HA failover rather than rewriting notes.

Also in this release: **version number** now visible in both the Settings and Help & Reference modals — in the header subtitle and pinned at the bottom of each sidebar.

---

## v1.19

**Proxmox VM live status** — Every entry tagged `proxmox` now shows a small power-state badge alongside its type badge (LXC / Virtual), both on cards and in the table Type column. Badges: **▶ running** (emerald), **■ stopped** (slate), **⏸ paused** (amber). Hovering the badge shows the VMID and node name. The server polls Proxmox every 60 seconds using the existing API credentials stored for scheduled sync — no extra configuration required. Status is fetched via a targeted lightweight API call per entry using the VMID and node parsed from the notes field written by the importer (`VMID: X | Node: Y`); no full node scan is needed. Results are cached for 30 seconds. Entirely read-only: no commands are ever sent to Proxmox. A new **Proxmox VM Status** section has been added to the in-app Help & Reference guide.

---

## v1.18

**Service health checks** — Opt-in HTTP/HTTPS probe per entry. Open the Edit modal for any assigned IP and scroll to the new **Service Health Check** section. Set the scheme (http/https), port, and path; a sky-blue **Auto** button pre-fills sensible defaults for 60+ known applications (Home Assistant, Proxmox, Sonarr, Grafana, Pi-hole, Gitea, and many more). The server runs a lightweight GET request against every configured endpoint every 60 seconds using Node's built-in `http`/`https` modules — no extra packages required. TLS certificate errors are always ignored (self-signed certs are the norm in home-lab setups). Results appear as a second coloured dot alongside the ping dot: **sky blue** = service up (HTTP < 500), **orange** = service down (timeout, connection refused, or HTTP 5×). Hovering the dot shows the probe URL and last status code. Clearing the port field disables the check for that entry.

---

## v1.17

**selfh.st service icons** — IP cards and the table view now attempt to display the real logo for the service running on each host, pulled from the [selfh.st/icons](https://selfh.st/icons) library (1,000+ self-hosted app icons served via jsDelivr CDN). A curated map of 100+ common services (Home Assistant, Proxmox, Sonarr, Pi-hole, Vaultwarden, Nextcloud, Gitea, Immich, and many more) maps service names to CDN slugs. Multi-word phrases are matched before shorter keywords so "Nginx Proxy Manager" resolves to the correct icon rather than the generic Nginx one. Dark mode automatically requests the `-light` variant of each icon. Two-level fallback: if the light variant is missing the coloured icon is tried; if neither exists the existing Lucide icon is shown. Icon matching is scoped to the service name field only — a hostname that happens to contain a keyword can no longer hijack the icon for an unrelated service.

**IP sort order** — The cards view now always renders entries in numerical IP order (e.g. .1, .2, .10 … .254) regardless of when they were added or imported. Previously, claiming a free IP placed its card at the end of the list. Both cards and table views now use the same sorted pipeline.

**Mobile responsive toolbar** — On screens narrower than 768 px the full toolbar collapses to three compact items: status badge, Cards / Table toggle, and a **Tools ▾** dropdown button. Tapping Tools expands an inline panel with all action buttons (Proxmox, ARP Scan, Ping, DNS, Import, Export, Add Network, Dark mode, Help, Settings, Sign out). Tapping any button in the panel auto-closes it.

**Mobile header improvements** — Title font scales down to stay on one line; the Network Overview box (DHCP / Static / Reservations info) is hidden on mobile to save vertical space; tag filter chips scroll horizontally in a single row rather than wrapping across multiple lines.

**Sync result logs** — Both **Settings → Proxmox Scheduled Sync** and **Settings → DNS Reverse Lookup** now have a Run Now / Sync Now button with a result panel below it. The Proxmox panel shows: a spinner while running, a green "no drift" state, a red error block on failure, or an amber per-entry diff list (IP, name, and field-level from → to for node, asset name, and notes). The DNS panel shows: a spinner while resolving, a summary header (N resolved · M unresolved), a scrollable list of resolved PTR records, and a separate section for IPs with no PTR record.

---

## v1.16

**Multiple IPs per host (host grouping)** — A server or VM with multiple network interfaces can now have all its IPs linked together. Open the Edit modal for the primary IP, scroll to the new **Secondary IPs** section, and pick any other entry from the dropdown to link it. The primary card shows secondary IP addresses as small blue chips; secondary cards show a "↳ Primary name" label. The same display appears in table view. Unlinking removes the association instantly. The data model uses a lightweight `hostId` field — existing data is unaffected. Proxmox import automatically groups entries when a single VM or LXC reports multiple IP addresses (multi-NIC or multi-VLAN setups).

---

## v1.15

**Proxmox scheduled sync** — Background sync that re-queries Proxmox on a configurable schedule (default hourly, minimum 15 min) and updates any entries tagged `proxmox` that have drifted — primarily for HA failover where a VM/LXC migrates to a different node. Changes recorded in each entry's change history. Configured in **Settings → Proxmox Scheduled Sync** with a Sync Now button for manual runs.

---

## v1.14

**DNS reverse lookup** — Click the violet **DNS** button in the header (API mode only) to run a reverse PTR lookup for every tracked IP address. Results are compared against the hostname stored in each entry: if they match, nothing extra is shown; if the entry has no stored hostname, the PTR record is displayed in grey as a useful fill-in; if the PTR differs from the stored hostname, it is shown in amber with a ⚠ prefix — useful for catching stale DNS records. The lookup runs automatically every 24 hours in the background. Configure a specific DNS server in **Settings → DNS Reverse Lookup**, or leave blank to use the system resolver. Uses Node's built-in `dns` module — no additional packages required.

**Logout button** — The header sign-out button now shows a **Sign out** label alongside the LogOut icon, replacing the ambiguous ✕.

**Help & Reference improvements** — Added Backup & Restore and DNS Lookup sections to the Help modal.

---

## v1.13

**Help & Reference modal** — Click the **?** icon in the header to open a full reference guide covering: Overview & header bar, Status Indicators (ping dots, type badges), Managing IPs, Networks & Settings, Proxmox Import, ARP Scan, Ping / Reachability, Backup & Restore, Import & Export, DNS Lookup, and Keyboard Shortcuts. Navigation sidebar on the left; scrollable content panel on the right. Closes with Esc.

---

## v1.12

**Ping / reachability badges** — Every assigned IP card and table row now shows a coloured status dot inline with the IP address: 🟢 green = online, 🔴 red = offline, grey = status not yet known. The server runs `fping` against all tracked IPs, caches results for 20 seconds, and refreshes the cache automatically every 60 seconds in the background — no user action required. A sky-blue **Ping** button in the header forces an immediate refresh and shows a spinner while in-flight; hovering it shows the last-checked timestamp. If `fping` is missing or lacks the required `CAP_NET_RAW` capability, an amber warning banner explains exactly what to run to fix it. `fping` is now installed and granted raw-socket capability automatically by the install and update scripts.

---

## v1.11

**ARP network scan** — Click the teal **ARP Scan** button in the header (API mode only) to sweep your subnet for active devices. The server runs `arp-scan`, returns each device's IP, MAC address, vendor, and hostname (where resolvable via reverse DNS), then cross-references against your existing entries. Results are shown in a table with status badges — **✓ Tracked** (already in the manager), **◯ Untracked** (on your subnet but not yet recorded), or **⊘ Out of range**. Untracked devices are pre-selected for import with one click. The subnet is pre-filled from your network settings but can be edited. `arp-scan` is installed automatically by the install script; the server falls back to the kernel ARP cache if it isn't available.

**DHCP toggle** — Network Settings now has an Enabled/Disabled toggle on the DHCP Pool section. Turn DHCP off for networks where everything is statically assigned — the DHCP range fields collapse and all IPs are treated as static.

**Multi-network settings fixes** — Resolved a bug where changes to a second network's name, subnet, or ranges appeared to have no effect (a silent crash caused by numeric vs string type mismatch in the form).

**Credential change fix** — Resolved a bug where changing username/password in Settings → Account had no effect (an inner `<form>` nested inside the outer settings form was silently intercepted by the browser).

---

## v1.10

**Proxmox one-shot import** — Click the purple **Proxmox** button in the header to connect to your Proxmox host using an API token. The app discovers all VMs and LXC containers with IP addresses and presents them in a preview table. Choose Merge (safe, incremental) or Replace mode, select which entries to import, and click Import. Requires a Proxmox API token with the PVEAuditor role.

**Tag management in Settings** — Settings → Tags lets you see all tags across the active network, rename a tag (updates every entry that uses it), add pre-defined tags before assigning them to any entry, and delete a tag from all entries at once. The Edit modal now shows a dropdown of existing tags as you type so you can pick from the current set rather than retyping. Tags display in alphabetical order everywhere.

---

## v1.9

**Login / authentication** — The app is now protected by a username and password login screen. Default credentials are `admin` / `admin`. After signing in, go to **Settings → Account** to set your own username and password — no server access required. Credentials are stored in `server/credentials.env` on the LXC. Sessions persist for the lifetime of the browser tab; a sign-out button appears in the header.

---

## v1.8

**Multi-network / VLAN support** — Click **Add Network** (next to the ⚙️ Settings button) to add a second subnet — e.g. a dedicated IoT VLAN or a separate 172.16.x.x management segment. Network tabs appear at the top of the page; switching tabs instantly scopes all views, stats, free IPs, and search to that network. Each network has its own independent config. Delete a network (and all its entries) from Settings → Danger Zone when no longer needed.

**Full backup & restore** — Settings → Backup & Restore → **Download Full Backup** exports a single `.json` file containing every network config, every IP entry across all networks, all tags, notes, and full change history. **Restore from Backup** reads that file, shows you a preview (export date, network count, entry count), and requires explicit confirmation before replacing anything. Use it to migrate to a new server or as a safety snapshot before a major change.

**Hide free IP cards** — Settings → Display → toggle **Show free IP cards in main list**. Leave it on for normal use; turn it off if you manage a `/16` network where tens of thousands of green "Free" cards would slow the browser. The Free Static IPs panel in the header still works either way. Preference is stored per browser.

---

## v1.7

**Bulk selection & bulk edit** — Checkboxes on every card and table row let you select multiple IPs at once. Selecting items reveals a bulk action bar. The Bulk Edit modal lets you add tags (appended to existing), set type, or set location across all selected entries at once. A Release button returns selected IPs to the free pool.

**Change history / audit log** — Every save records a timestamped diff of what changed (field by field, old value → new value). Bulk edits are flagged with a "bulk" badge. History is visible in the expanded card view, newest first, capped at 20 entries per IP.

**Location management** — New Locations section in Settings lets you manage physical locations: rename a location across all entries, delete a location, or add new locations before any entry uses them.

**Free IPs in main list** — Free static IPs are computed from the static range minus assigned entries. They appear as searchable "Available" cards/rows in the main view. Clicking an Available IP claims it instantly.
