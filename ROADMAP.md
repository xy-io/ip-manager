# IP Address Manager roadmap

**Current release [v2.21.1](https://github.com/xy-io/ip-manager/releases/tag/v2.21.1)** · Updated 17 December 2026

In **Tools → Domains → Registrar settings**, choose individual matches or select **Link all**. Review the names and confirm to keep the same records and IDs. Unlink from a domain’s **Registration details** to return to manual RDAP. Automatic import never links manual entries.

The [Domain Tracker guide](./wiki/Domain-Tracker.md) covers token setup, automatic import and recovery.

## Registrar candidates

Cloudflare is the first supported registrar. Manual RDAP remains available to everyone. These candidates are under evaluation, with no release dates assigned.

| Registrar | What to evaluate before implementation |
| --- | --- |
| [Amazon Route 53 Domains](https://docs.aws.amazon.com/Route53/latest/APIReference/API_domains_ListDomains.html) | Test listing registrations with a read-only IAM policy, pagination and expiry dates. |
| [Namecheap](https://www.namecheap.com/support/api/methods/domains/get-list/) | Check API eligibility, client IP restrictions and safe credential handling for self-hosted users. |
| [Porkbun](https://porkbun.com/api/json/v3/documentation) | Check account and domain access requirements, expiry coverage and least-privilege options. |

For each provider, check credential scope, avoid any registration changes, confirm existing matches before linking and test unlinking, outages and iOS compatibility. Keep DNS hosting separate from registration.

## Proposed releases

Targets may change. No release dates are set.

| Target | Focus | What users should see |
| --- | --- | --- |
| **v2.22.0** | Network Watch phase 2 | Optional alerts tailored to each device |
| **v2.23.0** | Network Watch phase 3 | One incident for a shared outage, with affected devices listed |

### v2.22.0 — Optional Network Watch alerts

[Network Watch](./wiki/Network-Watch.md) has recorded device history since v2.11.0. Adding a discovered device to inventory shipped in v2.15.0. The next step is to let users decide which changes warrant a notification.

- Keep new alerts off by default. Let users mark trusted devices and opt into new-device notices.
- Set expectations per device — always on, intermittent or ignored. Respect maintenance mode and allow a configurable number of consecutive failed checks before alerting.
- Offer severity levels, per-device notification preferences and a daily summary.

### v2.23.0 — Group related outages

- Use topology dependencies to identify a likely common cause. If a switch goes offline, send one incident listing the affected devices and suppress duplicate alerts for that outage.
- Explore using device history to distinguish an unusual outage from a laptop's normal absence.

## Ongoing engineering work

- Extend component rendering tests before extracting more of the entry list, editor and settings from the main frontend. Preserve the current card layout and information.
- Profile large inventories during status updates. Test memoised rows first and consider list virtualisation if scrolling remains slow.
- Follow the [release checklist](./wiki/Release-Checklist.md) and check existing iOS clients can still read, edit and save entries, including when a web edit overlaps.

## Longer-term priorities

| Priority | Work | Scope |
| --- | --- | --- |
| High | Passkeys | WebAuthn sign-in with a password fallback |
| High | Multi-user access | Named administrator and read-only accounts |
| Medium | IPv6 | Manage IPv6 addresses and subnets alongside IPv4 |

**Under consideration** — SNMP discovery for managed switches and routers, rogue DHCP detection, and better recognition of devices that change their MAC address.

### iOS coordination

The native app is developed separately. The [iOS compatibility guide](./wiki/iOS-Client-Handover.md) covers the current server interface. Two ideas need agreement with the app team before scheduling work.

- **Apple push notifications** would require device registration and removal, delivery preferences and a shared notification format.
- **Siri shortcuts** could use server endpoints for name search, combined device status and the next available IP address.

## Completed

See the [changelog](./CHANGELOG.md) for full release notes.

| Version | Feature |
|---------|---------|
| v2.21.1 | Confirmed linking and unlinking, registrar counts, guided setup and RDAP fallback |
| v2.21.0 | Optional Cloudflare Registrar, selective or automatic import and independent manual RDAP tracking |
| v2.20.0 | Dashboard themes, attention panel, saved views, favourite addresses, recent edits, timed maintenance, discovery snapshots and source filters |
| v2.19.0 | [All devices](./wiki/All-Devices.md), dashboard status filters, remembered layout and filters, bulk tag removal |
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
| v1.31.0 | Domain Tracker RDAP fixes and UI refresh |
| v1.30.0 | Domain Tracker |
| v1.29.0 | Unique generated passwords, default-creds lockout |
| v1.28.0 | DNS resolver per network, custom icon picker |
