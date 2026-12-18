# What's New

For the full release history see the [CHANGELOG](https://github.com/xy-io/ip-manager/blob/main/CHANGELOG.md) and [GitHub Releases](https://github.com/xy-io/ip-manager/releases).

---

## v2.21.2 — Four registrars and clearer public lookups

Open **Tools → Domains → Registrar settings** to connect Amazon Route 53 Domains, Namecheap or Porkbun alongside Cloudflare. Each connection has its own daily sync, import review and automatic import setting. Existing Cloudflare links stay in place. Manual tracking uses free public registry lookups without an account.

Use HTTPS to connect. Select a registrar to see its requirements.

---

## v2.21.1 — Link existing domains to Cloudflare

In **Tools → Domains → Registrar settings**, choose individual matches or select **Link all**. Review the names and confirm to keep the same records and IDs. Unlink from a domain’s **Registration details** to return to manual public lookups. Automatic import never links manual entries.

Setup now explains the token permissions. Linked domains can use public lookups when Cloudflare is unavailable.

---

## v2.21.0 — Optional Cloudflare Registrar

Open **Tools → Domains → Registrar settings** to connect Cloudflare with a read-only token. Review new domains before importing them, or turn on automatic import. Matching manual entries continue using public lookups. Disconnecting keeps your tracked domains.

Filter by expiry or source and check renewal and transfer lock status.

---

## v2.20.0 — Dashboard and discovery

Pin favourite addresses, save filtered views and review inventory edits from the past 24 hours. **Needs attention** flags unreachable devices, possible address conflicts and mismatches between Proxmox and ping. Choose light, dark or system appearance. Schedule maintenance to end automatically or leave it open until you clear it.

---

## v2.19.0 — All devices and dashboard filters

Switch from Inventory to All devices to see managed entries alongside recent discovery results and configured DHCP leases. Filter the dashboard by status, add or remove tags in bulk and see when entries changed.

---

## v2.18.1 — Safer saves across web and iOS

The browser checks for updates every ten seconds while idle. It merges separate edits and asks you to choose when the same field changes. Failed saves stay visible with a retry action. Bulk releases are scoped to the selected network and require confirmation.

---

## v2.18.0 — Maintenance mode

A device you have taken down on purpose is not a fault, but until now the app could not tell the difference. Rebuilding a server meant either watching it sit in the offline count for the afternoon, or deleting the entry and losing everything recorded about it.

Tick **Under maintenance** when editing a device and it steps out of the offline count, stops triggering offline alerts, and shows an amber wrench instead of a red dot. A **Maintenance** button appears in the filter bar while anything is flagged, so you can see at a glance what is deliberately down.

Nothing clears the flag for you. A flag that expired on its own would quietly start alerting again at a moment you did not choose, so instead the button turns amber and reads *"2 up"* when a flagged device starts responding — a reminder to clear it, rather than an alert you did not ask for.

---

## v2.17.0 — Show me what's offline

A new **Offline** button in the filter bar, next to the type and location selectors. One click narrows the list to devices that are not responding, and it carries a live count so you can see at a glance whether anything is down without clicking at all.

It combines with the other filters rather than replacing them, so "offline cameras" or "offline things in the loft" work as you would expect.

Free and reserved addresses are never included — they are placeholders, not devices, and listing them would bury the handful of real problems under every unused address on the network.

---

## v2.16.0 — API documentation brought up to date

Fourteen endpoints added since v2.3.0 were working but undocumented, so anything built against the written contract — a script, a phone app, a Home Assistant integration — had no way to find them. All are now in the [API reference](API), along with a page covering everything a native client needs.

Nothing changed on the server: this is documentation catching up, plus a check that stops it falling behind again.

---

## v2.15.1 — The what's new box now actually appears

v2.14.0 added a summary shown after each update, and then did not show it — because an install with no record of a previous version was treated as brand new, and a brand new install has nothing to announce. Every existing install updating into the feature fell into that gap, so the one release where it mattered was the one where it stayed silent.

An established install is now recognised by the fact that it already has an inventory, and sees the summary as intended.

**Settings → Updates** also has a **Show what's new** button, so you never have to wait for the next release to see it.

---

## v2.15.0 — Add a discovered device straight to your inventory

Network Watch used to tell you about a device and then leave you to memorise its address, close the view and type everything in again. Unrecognised devices now have an **Add** button that opens the normal edit form with the address, name, MAC and vendor already filled in.

The row flips to **in inventory** the moment you add it, and the **Unrecognised** count drops — so a list of unknowns visibly shrinks as you work through it.

There is deliberately no "add all": seventeen entries added in one click is seventeen rows to tidy up afterwards, which is worse than the problem.

---

## v2.14.0 — A short summary after each update

The first time you open IP Manager after an update, a small box now tells you what changed. Tick **Don't show this again** if you would rather not see them, and turn them back on later in **Settings → Updates**.

If you skip a few updates, you get all of them at once rather than only the newest — that is the person who most needs telling.

---

## v2.13.2 — Better device identification

Devices that showed as `(Unknown)` now get a manufacturer wherever the bundled IEEE database knows one — including Proxmox's own virtual machines, which were previously unidentified.

Virtual machines say so. A device whose MAC belongs to a hypervisor is labelled by platform — **Proxmox VM**, **QEMU / KVM VM**, **Hyper-V VM**, **VMware VM** — rather than by the company that registered the prefix. The full registry name is still there if you hover. A device's name is never replaced by a vendor: this is only the small badge beside it.

A new **duplicate ARP reply** badge appears where more than one reply came back for an address. That is usually a host with two interfaces on the same segment, but it is also what ARP spoofing looks like, so it is worth seeing.

---

## v2.13.1 — Pi-hole connection errors now say what to do

A failed Pi-hole lookup used to report the raw network error. It now names the likely cause and the next step — a refused connection explains that Pi-hole's web interface is often on a port other than 80 and how to find the real one, while an unreachable host or an untrusted certificate says so instead.

---

## v2.13.0 — Pi-hole can name your unrecognised devices

If Pi-hole hands out your DHCP leases, it already knows what every device calls itself. Network Watch can now ask, turning a row that read `e4:5f:01:aa:bb:cc` into `living-room-hue`.

Turn it on in **Settings → Network Watch**, enter your Pi-hole address and an application password, and press **Test connection** — it will tell you how many leases it found and how many have a name.

**Leave it off if your router does DHCP.** Pi-hole will have nothing to offer, and nothing will change.

Your Pi-hole password is stored on the server and never sent back to the browser.

---

## v2.12.0 — Faster first load

Eight screens you only open occasionally — Help, Backup, Import, Domains, ARP Scan, Proxmox Import, Subnet Visualiser and the CIDR Calculator — are no longer downloaded before the app appears. They arrive when you first open them, in a few milliseconds on a LAN.

The initial download drops from 136 kB to **105 kB**, about a quarter less. Nothing looks or behaves differently.

---

## v2.11.3 — The real reason discovery scans found nothing

Not permissions. The background sweep ran `arp-scan --quiet`, which drops the vendor column from the output, and the parser required that column — so every device found was thrown away and the sweep reported an empty network.

The manual **Tools → ARP Scan** never used `--quiet`, which is why it worked while Network Watch stayed empty.

Fixed, with tests against real arp-scan output in both forms.

---

## v2.11.2 — A scan that finds nothing now says why

If Network Watch scans returned nothing, this is why: the sweep needs `arp-scan` on the server, and when it was missing or lacked permission the failure was swallowed. The scan reported success with zero devices, which looks exactly like a network with nothing on it.

Failures are now shown in the view and name the fix. Discovery also falls back to the kernel ARP cache, so it returns something even on a server where `arp-scan` is unavailable.

**Network Watch has moved into the Tools menu**, next to Topology and mDNS Discovery — where the other network tools live, rather than an icon in the header.

---

## v2.11.1 — Making Network Watch findable

Turning Network Watch on in v2.11.0 appeared to do nothing. The only way in was a small eye icon in the header — on a screen you had just navigated away from.

There is now an **Open Network Watch** button in Settings the moment you enable it, and the header icon shows a count when there are unrecognised devices. Your phones do not count towards that number.

---

## v2.11.0 — Network Watch (phase 1)

A record of the devices seen on your network, so you can tell something you have never seen from something that just changed address.

**It is off by default and invisible until you turn it on** in Settings → Network Watch. It then appears as its own view — the address list stays the address list.

**This phase watches, it does not warn.** No alerts, no notifications. The data should earn trust before it is allowed to interrupt you.

**Your phones are not intruders.** Phones generate a fresh MAC address per network, which is why tools like Pi.Alert alert every time one rejoins. Network Watch identifies a randomised address for what it is and leaves it out of the "unrecognised" count.

**It will not fill your disk.** One record per device, updated in place — not a row per connection. 87 devices costs about 24 KB, and a year of scanning adds nothing to that. There are hard caps on top, and turning the feature off deletes the ledger entirely.

---

## v2.10.0 — mDNS discovery

Your network is already full of devices telling anyone who asks what they are called. **Tools → mDNS Discovery** asks.

Apple devices, HomePods, Chromecasts, printers, NAS boxes and anything running Avahi announce a name and a list of services over multicast DNS. The scan runs for about five seconds, collects what answers, and matches it against your inventory — so an IP you only know as `192.168.0.42` can become "Kitchen HomePod" without you typing it.

**It only fills blanks.** A name you entered is never replaced by whatever a device claims to be called, and nothing is written to the server by the scan itself: applying suggestions is a local edit you review and Save like any other.

**Finding nothing is a normal result.** Multicast does not cross VLANs or subnets by default, and many networks have nothing that announces itself. The view says so rather than implying something is broken.

---

## v2.9.1 — Hypervisor links that actually appear

If your topology view looked emptier than expected, this is why. v2.9.0 only linked a guest to its Proxmox host when your entry was named *exactly* as Proxmox reports the node — same spelling, same case, no domain. Most inventories do not name things that way, so the links were quietly missing.

Matching is now forgiving: `PVE-01`, `pve-01.example.lan` and `Proxmox (pve-01)` all match node `pve-01`. And if guests point at a hypervisor that is not in your inventory at all, the view now names it and tells you to add it, instead of showing nothing.

**Show gateway links** is a new toggle at the top of the view. Every device on a subnet does depend on its router, so this draws that — but it is off by default, because on a large network it produces a star with one node in the middle and buries the relationships you actually recorded. It only applies where one unambiguous router exists on a network.

---

## v2.9.0 — Device history & network topology

Two new views over information the app already had.

**Device history** — expand any IP card to see when it last responded, how many times it has dropped in the last 30 days, and a timeline of every status change. Only transitions are recorded, so a device that just stays up adds nothing.

**Network topology** — a new **Tools → Topology** view showing every device and how they relate. Nothing to configure: it draws the dependency links you created in the edit modal, and works out which guests belong to which Proxmox host on its own.

**Click any device to see its blast radius** — everything that would be affected if it went down, following dependency chains. Handy before rebooting a switch or a hypervisor.

The more dependency links you fill in on your entries, the more useful the picture becomes.

---

## v2.8.0 — Two-factor authentication

Optional, and **off by default** — nothing about your sign-in changes unless you switch it on.

Turn it on in **Settings → Security**. Scan the QR with Google Authenticator, Aegis, 1Password or similar, enter the code it shows to prove it works, and save the ten recovery codes you are given.

**You cannot lock yourself out.** Three ways back in:

1. **Settings → Security**, while signed in — turn it off with your password
2. **A recovery code**, entered instead of an authenticator code at sign-in
3. **`sudo node /opt/ip-manager/scripts/disable-totp.cjs`** on the server, then restart the service — for when you have lost both. Your password and data are untouched.

Worth turning on if your instance is reachable from the internet. Not really necessary if it only ever answers on your LAN.

**Home Assistant and any other API client are unaffected** — two-factor applies to the browser login only.

See [Two-Factor Authentication](Two-Factor-Authentication).

---

## v2.7.0 — Unit test suite

Developer-facing only; nothing changes in the app.

53 unit tests now cover the server logic that has historically broken — subnet validation, secret redaction, the credentials bcrypt migration, session expiry, login throttling and API key scopes. Run them with `npm test`.

Every test corresponds to a real past failure rather than being written for coverage. The suite was checked by deliberately reintroducing two old bugs and confirming it catches both.

See [Testing](Testing).

---

## v2.6.0 — Faster first load

The app's JavaScript bundle has been **halved** — from 277 kB to 127 kB gzipped.

Two libraries, `xlsx` (spreadsheet import/export) and `qrcode`, were being downloaded on every single page load despite being used by only three features. They now load the first time you actually use them.

**What changes for you:** the app loads faster, particularly on a phone or a slow connection. The first time in a session that you open the QR modal, import a spreadsheet or export to Excel, there is a brief pause while that library downloads; it is then cached and every later use is instant.

Nothing else changes — same features, same data, same API.

---

## v2.5.0 — Server code split

Infrastructure only. **Nothing changes for you** — no new features, no behaviour changes, no data changes.

`server/index.js` had reached 3,325 lines. Credentials, sessions, API keys, the event system, the database layer, and the Domain Tracker and cloud-backup routes now live in `server/lib/` and `server/routes/`, taking the main file down to about 2,350 lines. Everything else is byte-for-byte the same logic in a different file.

The full 102-check smoke suite was run against the real server before the refactor and after every extraction step, with the results diffed each time. All identical.

Worth knowing: the process caught a bug where moving credential loading into a subdirectory would have changed where the server looks for `credentials.env` — it would have found nothing, assumed a fresh install, and generated new credentials, locking you out. That is now explicitly guarded and tested.

---

## v2.4.0 — Security hardening & correctness fixes

No new features. This release fixes things that were wrong.

**Security**

- **Two command-injection paths closed.** The `subnet` field was interpolated into a shell string for `arp-scan`, and the rclone backup password was quoted with `JSON.stringify` — which quotes for JavaScript, not for a shell. Both now use argument arrays with no shell involved, plus strict validation of subnets and interface names.
- **The support bundle no longer contains credentials.** It embeds recent log lines, which on a fresh or recovered install still hold the generated startup password. Passwords, hashes, API keys and bearer tokens are redacted before the bundle is written. **If you have shared a support bundle previously, treat the credentials in it as exposed.**
- **Login rate limiting** — ten failures from one address in fifteen minutes triggers a fifteen-minute throttle, checked before the password comparison runs. A successful sign-in clears it, and a restart clears everything, so you can never be permanently locked out.
- **Sessions expire** — seven days idle, thirty days absolute, on a sliding window. Continued use keeps you signed in.

**Fixes**

- The IP list **stopped refreshing after a Proxmox sync** — the refresh function was called but never existed.
- **The wrong card expanded** when the list had been sorted or a status poll had just run; expansion was tracked by list position rather than by IP.
- **Saves are debounced** and no longer echo freshly-loaded server data straight back, which could overwrite a Proxmox sync running at that moment.

---

## v2.3.0 — Full API-key compatibility for native clients

Groundwork for the iOS app, led by a bug fix that made key authentication largely unusable.

- **API keys now work on every endpoint.** Around 48 routes — Domains, Ping, Service Health, ARP, DNS, Proxmox and others — checked only for a session cookie. A valid key passed the main middleware and was then rejected by the route itself, so external clients got `401` from most of the API. Fixed.
- **Structured JSON errors** — every failure returns `{ "error", "message" }`. `401` for a missing or invalid key, `403` for a valid key without permission, `409` for an edit conflict. Nothing returns HTML or a login redirect.
- **`GET /api/capabilities`** — a feature map so a client can tell "not supported" apart from "broken".
- **Timestamps are Unix seconds**, and countdowns are seconds, on the status endpoints. They were milliseconds, which would have made a client's refresh scheduling wrong by a factor of a thousand.
- **The Proxmox API token is no longer returned to API keys** — `tokenConfigured` replaces it. Proxmox routes also answer properly when Proxmox has never been configured.
- **`label` and `serviceUrl`** are added to entries for API clients, so each client does not reimplement the same fallbacks.

See [API](API) for the full reference.

---

## v2.2.0 — Notifications, activity log & accessibility

- **Outbound notifications.** Alerts when a device drops off, a health check fails, a domain nears expiry, or a backup fails — pushed to an [ntfy](https://ntfy.sh) topic or any webhook. No Home Assistant required. Configure in **Settings → Notifications**, pick which events to send, and use **Send test** to check delivery before switching it on. See [Notifications](Notifications).
- **Flap protection.** A device must miss a configurable number of consecutive ping cycles (two by default, about two minutes) before an offline alert fires, and it fires once rather than every minute. A single dropped packet never wakes you up.
- **Activity log.** A record of sign-ins including failed attempts, API key changes, configuration updates, entry edits, and device status changes — the last 500 events, filterable, in **Settings → Activity**. See [Activity Log](Activity-Log).
- **Both are session-only.** An API key cannot read the activity log or repoint notifications at another destination, whatever its scope.
- **Accessibility.** All eleven dialogs now announce themselves properly, move focus in on open, trap Tab inside, close on Escape, and restore focus on close. Icon-only buttons have accessible names, and IP cards and their checkboxes can be operated from the keyboard.

---

## v2.1.0 — Public API with named access keys

External clients — a phone, a script, Home Assistant — can now talk to IP Manager with their own API key instead of your account password.

- **Named, scoped API keys.** Create one per client in **Settings → API Keys**, each with a label and a scope of *read only* or *read & write*. Revoking one leaves the others working, so rotating the key on a lost phone no longer takes your Home Assistant sensors down with it. Each key shows when it was last used, making stale ones easy to spot.
- **Your existing Home Assistant key is migrated automatically** into the new store as a read-only key labelled "Home Assistant". Nothing in your `configuration.yaml` needs to change.
- **Per-entry endpoints** — `POST /api/ips`, `PATCH /api/ips/:ip`, `DELETE /api/ips/:ip` and `GET /api/ips/:ip`. Previously the only way to write was to replace the entire dataset, which meant an external client editing one device had to send every other device back, and a concurrent Proxmox sync would silently discard one side of the change.
- **Optimistic concurrency** — send `expectedLastModified` with an update and it is rejected with `409` if the entry changed since you read it, instead of quietly overwriting newer data.
- **Keys cannot manage the account.** Regardless of scope, an API key is refused on `/api/auth`, `/api/keys`, `/api/update`, `/api/support`, `/api/backup` and `/api/ha/key` — so a key can never mint another key, change your password, or download a support bundle.
- **Writes must use the `X-API-Key` header**, never an `?api_key=` query parameter, because query strings are recorded in Nginx access logs.

See [API](API) for the full reference.

---

## v2.0.2 — Security fix & Home Assistant status fix

- **`/api/proxmox/discover` required no authentication.** The route sat above the blanket auth middleware, so anyone able to reach the server could invoke it — and it connects to whatever host it is given. It now applies the auth middleware directly. No stored data was exposed, but an unauthenticated caller could use the server to probe other hosts on your network. **Update if your instance is reachable beyond your LAN.**
- **Home Assistant reported every device as "unknown".** The ping cache stores `up`/`down` while the HA endpoints compared against `alive`/`unreachable`, which never matched — so `devices_online` and `devices_offline` have read `0` on every install since the API shipped in v1.33.0. Both endpoints now share one translation helper that accepts either spelling. If you built automations on these sensors, **they will start reporting real values after this update.**
- **New smoke-test script** (`scripts/smoke-test.cjs`) — read-only end-to-end verification of authentication, every API route, the status caches, the Home Assistant API, and known security regressions. Both defects above were found by it. See [Testing](Testing).

---

## v2.0.1 — Hotfix: bcrypt hash detection

> **If you updated to v2.0.0 and cannot log in**, run `ip-manager-update`. On the next restart the problem is detected automatically and fresh credentials are written to the service journal:
> ```
> journalctl -u ip-manager-api | grep -A5 "double-hash recovery"
> ```
> Log in with those, then change your password in Settings.

- **Fixed hash detection** — `bcryptjs` produces `$2a$`-prefixed hashes but v2.0.0 only recognised `$2b$`, so the migration re-ran on every login attempt and hashed the hash. No password could then match.
- **Automatic recovery** — a double-hashed password is now detected on startup and replaced with fresh generated credentials, logged to the journal. No manual file editing needed.
- **Safer credential restore during updates** — the update script only restores a backed-up `credentials.env` if git deleted the file outright, not when its contents merely changed. Restoring on any change was undoing the bcrypt migration.

---

## v2.0 — Bcrypt password hashing *(major release)*

Passwords are no longer stored in plaintext on disk.

- `credentials.env` now stores a **bcrypt hash** (cost factor 12) instead of the raw password — the hash cannot be reversed to recover your password
- **Zero action required from existing users** — the server automatically migrates your plaintext password to a hash on first restart after upgrading; you log in with the same credentials as always
- First-run generated passwords are hashed before being written to disk; the one-time plaintext is only ever shown in the service journal
- Password changes via Settings also hash the new password immediately — plaintext never touches disk from v2.0 onwards
- Uses `bcryptjs` (pure JavaScript) — no native compilation, works on all architectures

See the [Roadmap](https://github.com/xy-io/ip-manager/blob/main/ROADMAP.md) for what's coming next, including passkey authentication.

---

## v1.33 — Home Assistant JSON API

New read-only REST API for integrating with Home Assistant or any automation platform.

- **`GET /api/ha/summary`** — device totals (online/offline/unknown), network count, domain expiry stats
- **`GET /api/ha/devices`** — per-device list with IP, name, type, tags, ping status, and health check result
- **`GET /api/ha/domains`** — all tracked domains with expiry dates and urgency status
- API key authentication — generate a key in **Settings → Home Assistant**, pass it as `X-API-Key` header or `?api_key=` parameter
- Ready-to-paste Home Assistant YAML snippet auto-generated in the Settings tab

---

## v1.32 — SSH username per entry

- Set a per-entry SSH username in the edit modal (e.g. `root` for Proxmox, `admin` for a router)
- SSH quick-launch button opens `ssh://user@hostname` using the configured user
- Live preview in the edit form shows the exact URL before saving
- Leaving the field blank preserves previous behaviour (OS default user)

---

## v1.31 — Domain Tracker: RDAP fixes & UI refresh

- **Fixed registrar names** — previously showed as numeric IANA IDs (e.g. "1068", "1910"). Now reads the human-readable name from vCard data.
- **Fixed .online / .watch / .pro lookups** — RDAP servers for these TLDs issue HTTP redirects; the lookup now follows them automatically.
- **Normalised nameserver case** — nameservers are stored and displayed entirely in lowercase.
- **Redesigned domain cards** — colour-coded left border, expiry date shown alongside the days badge, registrar as a hyperlink, cleaner error state.
- **Modal header** — retitled "Domain Tracker", shows total count and an expiring-within-30-days warning.

---

## v1.30 — Domain Tracker

New **Domains** section (Tools → Domains) for tracking domain registrations alongside your IP entries.

- RDAP-powered — fetches registrar, expiry date, and nameservers automatically via IANA bootstrap
- No API keys required; works for 1,400+ TLDs
- Colour-coded expiry badges: green (>60 days), amber (30–60), red (<30)
- Red notification dot on the Domains button when a renewal is due
- Automatic background refresh every 24 hours

---

## v1.29 — Security: no more default passwords

- Fresh installs generate a unique random password on first start — never ships with `admin`/`admin`
- Credentials logged to the systemd journal and printed by the installer
- If default credentials are detected, the API locks down and the app forces a password change before anything else can be done

---

## v1.28 — Per-network DNS resolver & icon picker

- Each network now has its own DNS resolver for PTR lookups
- Icon picker sources the full selfh.st library (500+ icons) via the GitHub API
- GUI update now streams live progress via SSE (no more silent hangs)

---

## v1.27 — Service health checks

- Opt-in HTTP/HTTPS probe per IP entry
- Sky-blue dot = service responding; orange = down
- Port auto-suggest for 60+ known services
- TLS errors on self-signed certificates are silently ignored

---

## v1.26 — QR codes & calculators

- QR code generator for any IP entry
- Built-in CIDR calculator
- Subnet splitter tool

---

## Earlier releases

See the full [CHANGELOG](https://github.com/xy-io/ip-manager/blob/main/CHANGELOG.md) on GitHub.
