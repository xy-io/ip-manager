# IP Address Manager roadmap

**Current release [v2.25.0](https://github.com/xy-io/ip-manager/releases/tag/v2.25.0)** · Updated 20 December 2026

Set a delay for [service alerts](https://github.com/xy-io/ip-manager/wiki/Notifications), review slow responses and schedule [maintenance](https://github.com/xy-io/ip-manager/wiki/Monitoring). Use the [discovery guide](https://github.com/xy-io/ip-manager/wiki/Discovery) for your first scan. The dashboard cards keep their existing layout.

See the [upgrade and recovery instructions](https://github.com/xy-io/ip-manager/wiki/Updating) and [Word roadmap](https://ip-manager.app/IP_Manager_Roadmap.docx).

## Proposed releases

- **v2.26.0** · Named accounts, administrator, editor and read-only roles, passkeys with password fallback, session management and individual API permissions. Add a Notification Centre with a bell, per-user unread counts, searchable history, acknowledgement and snooze controls.
- **v2.27.0** · Add an optional, read-only Model Context Protocol (MCP) server. Authorised assistants can check inventory, monitor status, incidents, domain renewals, notification delivery and scan results. Keep MCP off by default. Give each connection separate permissions, an activity log and a way to revoke access. Keep credentials private.
- **v2.28.0** · Let administrators enable specific MCP actions, such as reserving an IP address, adding a monitor, scheduling maintenance or acknowledging an incident. Check the user’s permissions, require confirmation for sensitive changes and record each action and its outcome.
- **Later** · Review additional monitor import formats, multiple registrar accounts, long-term storage and external probes. Measure server load before adding integrations.

Release dates remain open.

## Ongoing engineering work

- Extend component rendering tests before extracting more of the entry list, editor and settings from the main frontend. Preserve the current card layout and information.
- Profile large inventories during status updates. Test memoised rows first and consider list virtualisation if scrolling remains slow.
- Follow the [release checklist](https://github.com/xy-io/ip-manager/wiki/Release-Checklist) and check existing iOS clients can still read, edit and save entries, including when a web edit overlaps.

## Longer-term priorities

| Priority | Work | Scope |
| --- | --- | --- |
| High | Passkeys | WebAuthn sign-in with a password fallback |
| High | Multi-user access | Named administrator, editor and read-only accounts |
| Medium | IPv6 | Manage IPv6 addresses and subnets alongside IPv4 |

**Under consideration** — SNMP discovery for managed switches and routers, rogue DHCP detection, and better recognition of devices that change their MAC address.

### iOS coordination

The native app is developed separately. The [iOS compatibility guide](https://github.com/xy-io/ip-manager/wiki/iOS-Client-Handover) covers the current server interface. Two ideas need agreement with the app team before scheduling work.

- **Apple push notifications** would require device registration and removal, delivery preferences and a shared notification format.
- **Siri shortcuts** could use server endpoints for name search, combined device status and the next available IP address.

## Completed

See the [changelog](./CHANGELOG.md) for full release notes.

| Version | Feature |
|---------|---------|
| v2.25.0 | Alert delays, daily summaries, response warnings, maintenance windows, discovery guidance and registrar navigation |
| v2.24.0 | Device review, guest expiry, discovery alerts, delivery history, dependency previews and browser navigation |
| v2.23.0 | Full-page Settings, search, shared navigation, consistent branding, mobile section menus and draft warnings |
| v2.22.1 | Unified notification settings, ntfy phone setup, shared destinations and verified test results |
| v2.22.0 | Device profiles, service checks, incidents, ntfy and other destinations, status pages and Kuma import |
| v2.21.5 | Independent web updates, reconnectable progress, verified version and recovery |
| v2.21.4 | Runtime verification, checkout checks, shortcut repair and disk usage reporting |
| v2.21.3 | Separate publishing sources, sparse server checkout, Node 22 and smaller spreadsheet download |
| v2.21.2 | Route 53 Domains, Namecheap, Porkbun, independent sync controls and clearer public lookups |
| v2.21.1 | Confirmed linking and unlinking, registrar counts, guided setup and public lookup fallback |
| v2.21.0 | Optional Cloudflare Registrar, selective or automatic import and independent manual tracking |
| v2.20.0 | Dashboard themes, attention panel, saved views, favourite addresses, recent edits, timed maintenance, discovery snapshots and source filters |
| v2.19.0 | [All devices](https://github.com/xy-io/ip-manager/wiki/All-Devices), dashboard status filters, remembered layout and filters, bulk tag removal |
| v2.18.1 | Safer saves across web and iOS |
| v2.18.0 | Maintenance flag: deliberately-offline hosts excluded from counts and alerts |
| v2.17.0 | Offline filter on the main list, with a live count |
| v2.16.0 | API reference completed and enforced by test; client handover page |
| v2.15.1 | The what's new dialog appears for installs updating into the feature |
| v2.15.0 | Add discovered devices to the inventory from Network Watch; modal Escape ordering fixed |
| v2.14.0 | "What's new" dialog on the first load after an update, sourced from the wiki |
| v2.13.2 | Vendor lookup fallback fixed; duplicate ARP replies flagged rather than shown as a vendor name |
| v2.13.1 | Pi-hole connection errors translated into actionable advice |
| v2.13.0 | Optional Pi-hole DHCP lease lookup — names unrecognised devices in Network Watch |
| v2.12.0 | Eight modals lazily loaded — initial bundle down 23%, plus a modal render check |
| v2.11.3 | arp-scan --quiet output parsed correctly — the actual cause of empty discovery sweeps |
| v2.11.2 | Discovery scan failures reported rather than swallowed; Network Watch moved into Tools |
| v2.11.1 | Network Watch discoverability — open from Settings, count badge on the header icon |
| v2.11.0 | Network Watch phase 1 — opt-in bounded device ledger with randomised-MAC detection |
| v2.10.0 | mDNS/DNS-SD discovery — friendly names from the network, dependency-free |
| v2.9.1 | Forgiving hypervisor name matching, untracked-host hints, optional gateway links |
| v2.9.0 | Per-device history timeline and network topology view with impact analysis |
| v2.8.0 | Optional two-factor authentication (TOTP) with recovery codes |
| v2.7.0 | Unit test suite (53 tests) over auth, network and redaction logic |
| v2.6.0 | On-demand loading of xlsx and qrcode — initial bundle halved |
| v2.5.0 | Server split into lib/ and routes/ modules — pure code movement |
| v2.4.0 | Command-injection fixes, bundle redaction, rate limiting, session expiry, three correctness bugs |
| v2.3.0 | Full API-key compatibility, structured errors, capabilities endpoint |
| v2.2.0 | Outbound notifications (ntfy/webhook), activity log, accessibility pass |
| v2.1.0 | Public API with named, scoped access keys; per-entry CRUD endpoints |
| v2.0.2 | Unauthenticated `/api/proxmox/discover` fixed; Home Assistant device status fixed; smoke-test script added |
| v2.0.1 | Bcrypt hash detection hotfix and automatic double-hash recovery |
| v2.0.0 | Bcrypt password hashing — no plaintext credentials on disk |
| v1.33.0 | Home Assistant JSON API |
| v1.32.0 | SSH username per entry |
| v1.31.0 | Domain Tracker public registry lookups fixes and UI refresh |
| v1.30.0 | Domain Tracker |
| v1.29.0 | Unique generated passwords, default-creds lockout |
| v1.28.0 | DNS resolver per network, custom icon picker |
