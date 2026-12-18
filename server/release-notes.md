## v2.21.4 — Verify your installation after updates

The updater checks the running Node executable, API response, server checkout and update shortcut. It reports the installed size and the space used by the private runtime. A failed runtime check triggers rollback.

After upgrading, run `bash /opt/ip-manager/scripts/update.sh --check` as root. This checks the installation without rebuilding or restarting it. If the shortcut is outdated, use `bash /opt/ip-manager/scripts/update.sh --repair-wrapper` to save the previous file and replace it.

---

## v2.21.3 — Smaller server installations

New installations fetch only the application and its build files. The full wiki and marketing website now live outside the app repository. The changelog and recent What’s New summaries remain available locally.

Older launchers can leave a migration incomplete. See the [upgrade and recovery guide](https://github.com/xy-io/ip-manager/wiki/Updating) before updating.

---

## v2.21.2 — Four registrars and clearer public lookups

Open **Tools → Domains → Registrar settings** to connect Amazon Route 53 Domains, Namecheap or Porkbun alongside Cloudflare. Each connection has its own daily sync, import review and automatic import setting. Existing Cloudflare links stay in place. Manual tracking uses free public registry lookups without an account.

Use HTTPS to connect. Select a registrar to see its requirements.

---

## v2.21.1 — Link existing domains to Cloudflare

In **Tools → Domains → Registrar settings**, choose individual matches or select **Link all**. Review the names and confirm to keep the same records and IDs. Unlink from a domain’s **Registration details** to return to manual public lookups. Automatic import never links manual entries.

Setup now explains the token permissions. Linked domains can use public lookups when Cloudflare is unavailable.
