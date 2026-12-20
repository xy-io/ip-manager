# IP Address Manager

A clean, fast web app for managing your home network's IP addresses — built to replace the Excel spreadsheet you've been using for years.

[![Website](https://img.shields.io/badge/website-ip--manager.app-10b981?style=flat-square&logo=cloudflare)](https://ip-manager.app/)
![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite)
![Tailwind](https://img.shields.io/badge/Tailwind-3-38BDF8?style=flat-square&logo=tailwindcss)
![Nginx](https://img.shields.io/badge/Nginx-ready-009639?style=flat-square&logo=nginx)
![License](https://img.shields.io/badge/license-PolyForm_NC-blue?style=flat-square)

---

## What It Does

Managing a home lab network across servers, VMs, containers, cameras, switches, and IoT devices gets complicated fast. This tool gives you a single place to:

- **[All devices](https://github.com/xy-io/ip-manager/wiki/All-Devices)** combines your inventory, the most recent ARP discovery results and available Pi-hole DHCP leases. Check the source labels before adding a device.
- **Look up any IP address** instantly by name, hostname, service, location, or tag
- **See what's running** on each address — service, container type, host/hypervisor, physical location
- **Track free IPs** in your static range with one-click claiming for new servers or containers
- **Edit any entry** — change the asset name, hostname, type, location, service, tags, and notes via a clean modal form
- **Release IPs** back to the free pool when you decommission something
- **Manage multiple networks / VLANs** — add a second (or third) subnet and switch between them with tabs; each network is fully isolated
- **Full backup & restore** — download a single JSON file containing all networks, all IP entries, tags, notes, and change history; restore it on any machine in one click
- **Import from CSV / Excel** — 3-step modal with column mapping, validation, and merge or replace modes
- **Export to Excel** — downloads a fully formatted `.xlsx` preserving all your data
- **Service icons** — cards and table rows automatically display the real logo for 100+ common self-hosted services (Home Assistant, Proxmox, Sonarr, Pi-hole, Vaultwarden, Nextcloud, and many more) using the selfh.st icon library, with dark-mode variants and a Lucide fallback
- **Switch views** between Cards (visual) and Table (dense, sortable) layouts with IPs always sorted numerically
- **Keyboard shortcuts** — `/` to search, `Esc` to clear/close, `t`/`c` to switch views
- **Mobile-friendly** — toolbar collapses to a compact Tools dropdown on narrow screens; tag chips scroll horizontally
- **Configure your network** — subnet, DHCP range, static range, and DHCP reservations via the Settings panel — no code editing required
- **Ping / reachability** — live green/red status dots on every IP; auto-refreshes every 60 seconds in the background
- **Service health checks** — opt-in HTTP/HTTPS probe per entry; sky-blue dot (up) or orange dot (down) alongside the ping dot; port auto-suggest for 60+ known services; TLS errors ignored for self-signed certs

### Network-Aware

The app understands your network layout and is fully configurable via the ⚙️ Settings panel. Both **/24 and /16 networks** are supported:

| Range | Type |
|---|---|
| DHCP start – DHCP end | DHCP pool (managed by your router / DHCP server) |
| Entries in the Reservations list | Fixed DHCP reservations — can be anywhere on the network, inside or outside the DHCP pool |
| Static start – Static end | Static assignments |
| Green entries | Free — available to claim |

You can paste your full network address (e.g. `192.168.0.0` or `172.16.0.0`) and the app strips trailing zeros automatically to derive the correct prefix.

## Latest releases

### v2.25.0 — Alert delays and scheduled maintenance

If a camera often drops out for a minute, open **Notifications** and set **Alert delay** to two minutes. Short outages stay in incident history. Existing destinations keep immediate alerts until you change the delay.

Choose **Edit monitor** to set a response time limit or schedule maintenance. Checks continue while alerts are paused. Recovery messages show how long the incident lasted.

**Discovery** now helps you set up the first scan and review matching or stale records. Open **Domain Registrars** from Settings to keep the Settings sidebar.

[Notification settings](https://github.com/xy-io/ip-manager/wiki/Notifications)

---

### v2.24.0 — Discovery, device trust and navigation

Open **Tools → Discovery & device trust** to review managed devices, new identities and MAC changes. Approve known devices in batches, ignore a device or set a temporary guest period. Decisions only affect review status. IP cards and availability profiles keep their existing settings.

Use **Settings → Discovery & Presence** to schedule discovery. **Notifications → Discovery & delivery** shows provider attempts and optional ntfy alerts. Start quietly with a baseline. **Monitoring → Dependencies** lets you preview an outage without sending alerts.

Open **Domain Registrars** in Settings or manage accounts from Domain Tracker.

[Discovery guide](https://github.com/xy-io/ip-manager/wiki/Discovery)

---

### v2.23.0 — A shared layout for settings and tools

Open **Settings** to search all 15 sections. Review DHCP and static ranges together, then use **Save changes**. On a phone, use the section menu at the top. **Dashboard** returns to the IP cards, which keep their existing layout and details.

Monitoring, Network Watch and Domain Tracker now use the same navigation and theme controls. Open Notifications from Settings or Monitoring to manage the same destinations and application events. On iPhone, ntfy uses one login per server across all topics.

[Settings guide](https://github.com/xy-io/ip-manager/wiki/Settings)

For v2.21.5 or later, use Settings → Updates or the terminal. On v2.21.4 and earlier, use the terminal with a current backup. After the first upgrade completes, run `bash /opt/ip-manager/scripts/update.sh --check`. If the runtime, checkout or shortcut is incomplete, run `bash /opt/ip-manager/scripts/update.sh` once using the new script, then repeat the check. Wait for any existing update to finish first.

---

[Full release history](./CHANGELOG.md) · [Roadmap](./ROADMAP.md) · [Dashboard guide](https://github.com/xy-io/ip-manager/wiki/All-Devices)

## Screenshots

Alert previews · [Light](https://ip-manager.app/screenshots/messages-light-250.png) · [Dark](https://ip-manager.app/screenshots/messages-dark-250.png) · [Mobile](https://ip-manager.app/screenshots/messages-mobile-250.png)

Discovery · [Light](https://ip-manager.app/screenshots/discovery-light-240.png) · [Dark](https://ip-manager.app/screenshots/discovery-dark-240.png) · [Mobile](https://ip-manager.app/screenshots/discovery-mobile-240.png)

Settings · [Light](https://ip-manager.app/screenshots/settings-light-240.png) · [Dark](https://ip-manager.app/screenshots/settings-dark-240.png) · [Mobile](https://ip-manager.app/screenshots/settings-mobile-240.png)

> The dashboard with sample devices. [View dark mode](https://ip-manager.app/screenshots/dashboard-dark-240.png).

![IP Address Manager Preview](https://ip-manager.app/screenshots/dashboard-light-240.png)

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Tailwind CSS 3, Lucide Icons |
| Build tool | Vite 6 |
| API server | Node.js + Express |
| Database | SQLite via `better-sqlite3` |
| Excel export | SheetJS (xlsx) |
| Web server | Nginx (reverse proxy + static files) |
| Runtime | Node.js 22 LTS |

---

## Installation

There are two ways to run this — locally for development, or on an LXC container on your Proxmox host for an always-on deployment.

---

### Option A — Local Development

Ideal for making changes or testing on your own machine.

**Prerequisites:** [Node.js 22](https://nodejs.org)

```bash
# 1. Clone the repo
git clone https://github.com/xy-io/ip-manager.git
cd ip-manager

# 2. Install dependencies
npm install

# 3. Start the dev server
npm run dev
```

Open **http://localhost:5173** in your browser.

---

### Option B — LXC Container on Proxmox (Recommended)

Deploys the app as a production build served by Nginx on port 80. One script does everything.

#### Step 1 — Create the LXC container

In the Proxmox web UI:

1. Click **Create CT**
2. Use an **Ubuntu 24.04** template
3. Recommended specs:
   - CPU: 1 core
   - RAM: 512 MB
   - Disk: 4 GB
4. Give it a static IP in your static range
5. Start the container

#### Step 2 — SSH into the container

```bash
ssh root@<container-ip>
```

#### Step 3 — Run the install script

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/xy-io/ip-manager/main/install.sh)
```

The script will:

1. Update apt packages
2. Install `git`, `curl`, `nginx`, and `arp-scan`
3. Install Node.js 22 LTS
4. Clone this repository to `/opt/ip-manager`
5. Run `npm install` and `npm run build`
6. Configure Nginx to serve the app on **port 80**
7. Create an `ip-manager-update` command for future updates

When it finishes, **your initial login credentials are printed at the bottom of the installer output**. Open the container's IP in your browser, sign in, and you'll be prompted to set a permanent password before you can access the app.

> **Credential recovery** — if you lose the initial password, run:
> ```
> journalctl -u ip-manager-api | grep -A5 "initial credentials"
> ```

---

## Data Persistence

The app supports two persistence modes and switches between them automatically:

| Mode | When | What it means |
|---|---|---|
| 🟢 **SQLite** | LXC/Nginx deployment | Data stored in `server/ip-manager.db` on the server — shared across all users and browsers |
| ⚪ **Local** | Local dev (`npm run dev`) | Data stored in your browser's localStorage — private to that browser |

On startup the app sends a quick health check to `/api/health`. If the API responds, it loads data from SQLite and shows the green **SQLite** badge in the header. If not, it falls back to localStorage automatically.

Inventory edits save automatically in both modes. Network settings apply when you select **Save changes**. The **Export** button downloads a formatted `.xlsx` of the current network. For a complete backup of all networks and all data, use **Settings → Backup & Restore → Download Full Backup** — this produces a `.json` file that can be fully restored later.

**Clearing all data:** open ⚙️ Settings → Account → **Danger Zone** → Clear All Network Data. This wipes all IP entries and persists the change through the normal save path.

---

## Updating

When new code is pushed to GitHub, your stored IP data is untouched by updates.

### LXC / Nginx deployment

Use **Settings → Updates → Update now** on a standard systemd installation. Closing the tab does not stop an accepted update. After restart, sign in again and reopen Updates. If monitoring pauses, choose **Check status**. A dropped connection alone does not tell you whether the update failed.

The existing terminal command remains available. Check that an update is not already running before you use it.

```bash
ip-manager-update
```

After upgrading, run `bash /opt/ip-manager/scripts/update.sh --check` as root. This checks the installation without rebuilding or restarting it. If the shortcut is outdated, use `bash /opt/ip-manager/scripts/update.sh --repair-wrapper` to save the previous file and replace it.

The updater checks for local edits, saves a rollback copy, fast-forwards the app, rebuilds dependencies and verifies the API after restart. Standard Node 20 installations get an app-specific Node 22 runtime without changing the system Node executable. See the [update guide](https://github.com/xy-io/ip-manager/wiki/Updating).

### Publication files and forks

The application branch contains the code, release summaries and roadmap. Full guides and the website live in the [separate GitHub Wiki repository](https://github.com/xy-io/ip-manager/wiki). The [Word roadmap](https://ip-manager.app/IP_Manager_Roadmap.docx) is published with the website. New forks inherit the current application tree. Older commits retain the previous files. Regular developer clones can fetch past versions. Use the installer for a filtered checkout.

### Local development

```bash
git pull
npm install  # only needed if package.json changed
npm run dev
```

---

## Project Structure

```
ip-manager/
├── src/
│   ├── IPAddressManager.jsx   # Main React component (all logic and UI)
│   ├── main.jsx               # React entry point
│   └── index.css              # Tailwind base styles
├── server/
│   ├── index.js               # Express + SQLite API server (port 3001)
│   ├── package.json           # Server dependencies
│   ├── credentials.env        # Login credentials (edit to change username/password)
│   └── ip-manager.db          # SQLite database (created on first run)
├── public/
│   └── favicon.svg
├── scripts/
│   ├── update.sh              # Update logic (run via ip-manager-update)
│   └── smoke-test.cjs         # End-to-end verification (see Testing below)
├── index.html
├── vite.config.js
├── tailwind.config.js
├── postcss.config.js
├── package.json
├── install.sh                 # LXC one-line install script
└── ROADMAP.md                # Feature roadmap
```

---

## Testing

`scripts/smoke-test.cjs` verifies a running install end-to-end: authentication, every API route's status code and response shape, the ping and health caches, the Home Assistant API, and a set of known security regressions. It is **read-only** — it makes no writes and mutates no data, so it is safe to run against a live server.

Run it from the repo root on the server:

```bash
SMOKE_USER=yourname SMOKE_PASS='yourpassword' node scripts/smoke-test.cjs
```

Optional:

| Variable / flag | Purpose |
|---|---|
| `SMOKE_HA_KEY` | Home Assistant API key — enables the HA endpoint tests (skipped without it) |
| `--url <base>` | Target a different host (default `http://127.0.0.1:3001`) |
| `--build` | Also run `npm run build` and fail if the frontend build breaks |
| `--verbose` | Print response bodies for failing checks |

Exit code is `0` when everything passes and `1` on any failure, so it can gate a deployment:

```bash
node scripts/smoke-test.cjs --build && ip-manager-update
```

From a developer checkout with dependencies installed, `npm test` runs the unit suite. The official release workflow also checks the pinned external documentation. See the [release checklist](https://github.com/xy-io/ip-manager/wiki/Release-Checklist). `scripts/smoke-test.cjs` verifies a live install. The two are complementary — unit tests catch broken logic, smoke tests catch broken plumbing.

**Run the smoke test before and after any update** — particularly before asking anyone else to update. Comparing the two runs is the quickest way to catch a regression before it reaches a user.

---

## Roadmap

Planned work and ideas under consideration live in **[ROADMAP.md](./ROADMAP.md)**. The full history of what has shipped is in **[CHANGELOG.md](./CHANGELOG.md)**.

Next on the roadmap are optional per-device Network Watch alerts, followed by grouping related outages. The native iOS client has a separate [compatibility guide](https://github.com/xy-io/ip-manager/wiki/iOS-Client-Handover).

---

## Network Configuration

No code editing required. Click the **⚙️ Settings** icon in the app header to configure:

| Setting | Description |
|---|---|
| Network name | Display name shown in the header and network tabs |
| Subnet | Your network prefix — paste the full address (`192.168.0.0`) or just the prefix (`192.168.1` for /24, `192.168` for /16). Trailing zeros are stripped automatically. |
| DHCP enabled | Toggle the DHCP pool on or off. Disable for networks where everything is statically assigned. |
| DHCP range | Start and end of the DHCP pool (single octets for /24, e.g. `1`/`170`; two octets for /16, e.g. `2.20`/`2.250`). Hidden when DHCP is disabled. |
| DHCP Reservations | Host portions of IPs with DHCP reservations — can be anywhere on the network, not just within the DHCP pool. Hidden when DHCP is disabled. |
| Static range | Start and end of your static assignments |
| Locations | Add, rename, or remove physical location labels for the active network |
| Display | Toggle whether free IP cards appear in the main list (turn off for large /16 networks) |
| Backup & Restore | Download a full `.json` backup or restore from a previous backup |
| Account | Change the login username and password without touching the server |
| Delete Network | Removes the active network and all its IP entries (shown only when multiple networks exist) |

Settings are saved automatically and persist across sessions.

---

## Proxmox Integration

The purple **Proxmox** button in the app header lets you discover all VMs and LXC containers from a Proxmox host and import them in one click. It requires a Proxmox API token — here's how to set one up.

### Step 1 — Create the API token

1. Open your Proxmox web UI and go to **Datacenter → Permissions → API Tokens**
2. Click **Add**
3. Set **User** to `root@pam` (or any Proxmox user with read access)
4. Set **Token ID** to something memorable, e.g. `ipmanager`
5. Leave **Privilege Separation** _unchecked_ — this lets the token inherit the user's full permissions without needing extra role assignments
6. Click **Add** — **copy the token secret immediately**; it will not be shown again

> **If you left Privilege Separation checked** you need to assign a role manually: go to **Datacenter → Permissions → Add → API Token Permission**, set Path to `/`, select your token, and set Role to **PVEAuditor**.

### Step 2 — Note the token format

The token string follows this pattern:

```
USER@REALM!TOKENID=SECRET-UUID
```

Example:

```
root@pam!ipmanager=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
```

Paste this full string into the **API Token** field in the import modal.

### Step 3 — Run the import

1. Click the purple **Proxmox** button in the app header
2. Enter your Proxmox host IP or hostname (port defaults to 8006)
3. Paste the API token
4. Leave **Ignore TLS certificate errors** checked if you're using a self-signed cert (the default for most home lab setups)
5. Click **Discover VMs & LXCs** — the app queries the Proxmox API and lists all containers and VMs with IP addresses
6. Review the results, select the entries you want, choose **Merge** or **Replace**, and click **Import**

### Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| "401 Unauthorized" | Wrong token string or token was deleted | Re-create the token and copy the full `USER@REALM!TOKENID=SECRET` string |
| VM has no IP in results | QEMU guest agent not running inside the VM | Install and enable `qemu-guest-agent` inside the VM, then restart it |
| LXC has no IP | Container is stopped | Start the container — stopped LXCs don't report network interfaces |
| "certificate verify failed" | Self-signed TLS cert on Proxmox | Enable **Ignore TLS certificate errors** in the modal |
| Connection refused | Wrong host/port or firewall | Verify the IP and that port 8006 is reachable from the IP manager's LXC |

---

## Importing Your IP Data

Click the **Import** button in the app header to load your own data from a `.csv`, `.xlsx`, or `.xls` file. The import flow is three steps:

**Step 1 — Upload**
Drag and drop a file onto the upload zone, or click to browse. A downloadable CSV template with the correct headers is available if you're starting from scratch.

**Step 2 — Map Columns**
The importer auto-detects common column name variations (e.g. `hostname`, `host name`, `fqdn` all map to Hostname automatically). If your headers aren't recognised, use the dropdowns to match each field manually.

**Step 3 — Confirm & Import**
A summary shows how many rows are ready to import and how many were skipped (with reasons). Choose your import mode:

| Mode | Behaviour |
|---|---|
| **Merge** | Adds new entries; updates existing ones matched by IP address. Existing entries not in the file are left untouched. |
| **Replace** | Replaces all current data with the imported rows. Use with caution. |

**Supported columns**

| Column | Required | Notes |
|---|---|---|
| `ip` | ✅ | Full IPv4 (`192.168.0.10`). On /24 networks, last-octet shorthand (`10`) is expanded to your subnet automatically. |
| `hostname` | ✅ | FQDN or short name |
| `type` | ✅ | e.g. `LXC`, `VM`, `Physical`, `IoT` |
| `service` | ✅ | App or service running on the host |
| `name` | — | Display / asset name (falls back to hostname prefix if omitted) |
| `location` | — | Physical location or rack |
| `host` | — | Hypervisor or host machine |
| `notes` | — | Free-text notes |
| `status` | — | `assigned` or `free` (defaults to `assigned`) |

---

## License

© 2026 Jay Allen — free for personal and non-commercial use under the [PolyForm Noncommercial License 1.0.0](./LICENSE). Commercial use is not permitted without explicit permission.
