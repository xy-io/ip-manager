# IP Manager

A clean, fast web app for managing your home network's IP addresses — built to replace the spreadsheet you've been using for years.

Documentation updated for **v2.21.1**. Deploy it as a lightweight LXC container on Proxmox to track your inventory, reachability, services and dependencies.

---

## Quick links

| | |
|---|---|
| 🚀 [Installation](Installation) | Deploy to an LXC in under 5 minutes |
| 🔑 [First Login & Security](First-Login) | Set up your credentials |
| 🔐 [Two-Factor Authentication](Two-Factor-Authentication) | Optional 6-digit codes on sign-in |
| ⚙️ [Network Configuration](Network-Configuration) | Tell the app about your subnet |
| 🔎 [Dashboard and All devices](All-Devices) | Review alerts, pin favourites, save views and compare discovery sources |
| 📥 [Importing Devices](Importing-Devices) | ARP scan, Proxmox import, CSV/Excel |
| 💙 [Service Health Checks](Service-Health-Checks) | HTTP/HTTPS probes per device |
| 🌐 [Domain Tracker](Domain-Tracker) | Track expiry via RDAP or optional Cloudflare Registrar |
| 🔌 [API](API) | Named API keys and the full endpoint reference |
| 📱 [iOS Client Handover](iOS-Client-Handover) | Everything a native client needs, since v2.3.0 |
| 🏠 [Home Assistant API](Home-Assistant-API) | Pull network data into Home Assistant |
| 🔔 [Notifications](Notifications) | Alerts via ntfy or webhook when something breaks |
| 📋 [Activity Log](Activity-Log) | Who signed in and what changed |
| 🕸 [Topology](Topology) | How your devices depend on each other |
| 📡 [mDNS Discovery](mDNS-Discovery) | Friendly names, straight from the network |
| 👁 [Network Watch](Network-Watch) | Opt-in record of devices seen on your network |
| 🔧 [Maintenance & Offline Filter](Maintenance-and-Offline-Filter) | Separate planned downtime from faults |
| 💾 [Backup & Restore](Backup-and-Restore) | Inventory exports, scheduled backups and full recovery |
| 🔄 [Updating](Updating) | Keep the app up to date |
| ✅ [Testing](Testing) | Verify an install end-to-end |
| 📋 [Release Checklist](Release-Checklist) | What every release must confirm, and what tests cannot |
| 🛠 [Troubleshooting](Troubleshooting) | Common issues and fixes |

---

## What it does

- **Live ping monitoring** — every IP gets a green/red status dot, refreshed every 60 seconds via fping
- **Service health checks** — optional HTTP/HTTPS probe per entry; sky-blue = up, orange = down
- **ARP scan & discovery** — sweep a reachable local subnet for responding devices
- **Proxmox integration** — import VMs and LXC containers directly from the API, with scheduled background sync
- **DNS reverse lookup** — PTR records resolved against your own DNS server (Pi-hole, Unbound, etc.)
- **Domain Tracker** — retrieve registry-provided domain details via RDAP without a lookup API key; optionally import Cloudflare registrations or link and unlink matching records
- **Multi-network / VLAN** — manage multiple subnets independently, switch between them instantly
- **500+ service icons** — automatic logos for Home Assistant, Proxmox, Sonarr, Pi-hole, and many more
- **Import & export** — CSV/Excel import with column mapping; export to formatted .xlsx
- **Backup & restore** — export networks and inventory as JSON, schedule uploads with rclone, or use a container/database backup for fuller recovery; see the guide for exclusions
- **Maintenance mode** — planned downtime stays out of offline counts and offline alerts until the timer ends or you clear the flag
- **Offline filter** — one-click view of non-responding devices, excluding placeholders, unknown status and maintenance
- **QR codes** — generate a QR code for any IP entry
- **CIDR & subnet calculators** — built-in network calculators in the Tools menu
- **HTTP API** — named, scoped API keys for external clients; per-entry create/update/delete plus read-only status endpoints for Home Assistant
- **Notifications** — push to ntfy or any webhook when a device goes offline, a health check fails, or a domain nears expiry, with flap protection
- **Activity log** — system-level record of sign-ins, key changes, and configuration updates
- **Device history** — per-device timeline of outages and health changes
- **Topology view** — auto-derived diagram of device relationships, with impact analysis
- **mDNS discovery** — friendly names for Apple devices, printers, Chromecasts and NAS boxes, straight from the network
- **Network Watch** — optional, off by default: a bounded record of every device identity seen, with randomised phone MACs recognised rather than reported
- **SSH quick-launch** — open a terminal session to any device, with an optional per-entry username
- **Secure by default** — unique random password generated on first install, stored as a bcrypt hash; lockout enforced if defaults are detected
- **Optional two-factor authentication** — TOTP codes from any authenticator app, with recovery codes and an SSH escape hatch

---

## Requirements

- **Proxmox LXC** (Ubuntu 24.04 recommended) — or any Linux host running Node.js 18+
- **512 MB RAM** minimum for the container
- **1 CPU core**
- Outbound internet access (for RDAP lookups, icon fetching, and updates)

---

## License

PolyForm Noncommercial — free for personal and home lab use. Source available on [GitHub](https://github.com/xy-io/ip-manager).
