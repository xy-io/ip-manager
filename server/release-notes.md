## v2.21.3 — Smaller server installations

New installations fetch only the application and its build files. The full wiki and marketing website now live outside the app repository. The changelog and recent What’s New summaries remain available locally.

**Upgrading from v2.21.2 or earlier?** Run `ip-manager-update` once to install this release. After it succeeds, run the same command again to apply the new checkout rules and Node 22 runtime. Keep a current backup and check each result before continuing.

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
