## v2.22.0 — Device and service monitoring

Open **Monitoring** above the IP cards to add service checks, review incidents and send alerts through ntfy or another destination. Checks and publishing start off. Existing IP cards and the discovery ledger stay in place.

[Monitoring guide](https://github.com/xy-io/ip-manager/wiki/Monitoring)

---

## v2.21.5 — Browser updates that survive a restart

From v2.21.5, Settings → Updates shows six stages and a timestamped log. An independent service keeps working if the tab closes. Reopen Updates after signing in to see the result. The app checks the running version before showing success and confirms recovery before reporting a rollback.

The upgrade **to** v2.21.5 still starts with the previous updater. If the old progress screen stalls after restart, reload and sign in to check the installed version before retrying. Keep a current backup.

---

## v2.21.4 — Verify your installation after updates

The updater checks the running Node executable, API response, server checkout and update shortcut. It reports the installed size and the space used by the private runtime. A failed runtime check triggers rollback.

After upgrading, run `bash /opt/ip-manager/scripts/update.sh --check` as root. This checks the installation without rebuilding or restarting it. If the shortcut is outdated, use `bash /opt/ip-manager/scripts/update.sh --repair-wrapper` to save the previous file and replace it.

---

## v2.21.3 — Smaller server installations

New installations fetch only the application and its build files. The full wiki and marketing website now live outside the app repository. The changelog and recent What’s New summaries remain available locally.

Older launchers can leave a migration incomplete. See the [upgrade and recovery guide](https://github.com/xy-io/ip-manager/wiki/Updating) before updating.
