# Domain Tracker

Open **Tools → Domains**. Manual tracking works without a Cloudflare account or API token. Use the source and expiry filters to narrow the list. Red means expired or due within 30 days, amber means 31–60 days and green means over 60 days. A missing expiry date means the date is unknown.

## Manual lookups

Choose **Add domain** and enter a registered name such as `example.com`. IP Manager uses the IANA bootstrap directory to contact the relevant RDAP registry. Where available, you’ll see the registrar, registration and expiry dates, status and nameservers. Use the refresh button for an immediate lookup. Manual checks continue every 24 hours independently of Cloudflare.

## Optional Cloudflare Registrar

**Connecting never replaces manual entries.** If you already track `example.com`, the matching registration is skipped. Its original record and RDAP refresh remain in place.

1. Open IP Manager over HTTPS. In Cloudflare, create an API token scoped to the intended account with **Registrar Domains Read** only. No DNS or write permission is needed.
2. Open **Tools → Domains → Registrar settings**. Connect with your Cloudflare account ID and token. The server reads [registrations](https://developers.cloudflare.com/api/registrar/registrations/methods/list/) for one account. Domains that only use Cloudflare DNS are outside this list.
3. Review new names and import the ones you want. Automatic import starts off. Enable it only if you want all new registrations added on the next scheduled sync or **Sync now**.
4. Daily sync starts enabled. Turn it off for on-demand updates. A linked card refresh updates tracked registrations for that account without importing new names.

Cloudflare supplies registration dates, expiry, auto-renewal and transfer lock where available. IP Manager also asks RDAP for nameservers in the background. Missing nameservers do not prevent expiry tracking. No action changes DNS or renews, transfers or cancels a registration.

## Disconnecting and recovery

Disconnecting removes the saved connection and token. Linked records keep their last details. Reconnect the same account to refresh them again. Removing a card deletes only the local record. Automatic import can add it back on the next sync.

If a registration disappears, check the account and registration status before removing its local record. If sync fails, check the account ID and token permission, or wait before retrying a rate-limited request. Disconnect and reconnect to replace a token.

The server caches the registration list in SQLite and encrypts the token with a key stored beside the database at `<database path>.registrar-key`. Protect the database and key separately. After restoring without the original key, disconnect and reconnect with a fresh token. Revoke unused tokens in Cloudflare.

## RDAP coverage

Domain Tracker uses IANA bootstrap data to locate registry RDAP services. Many generic and country-code domains are supported, but support is not universal: the registry must publish an accessible RDAP endpoint and provide the requested fields.

A missing expiry date can mean that the registry did not return it, rather than that the domain has no expiry. Registry outages and rate limits can also cause lookup failures.

---

## Troubleshooting domain lookups

**"Could not fetch RDAP data"**
- The domain's TLD registry may not support RDAP, or their server may be temporarily unavailable
- Try the manual refresh button — transient failures are common
- Registry coverage, returned fields and rate limits vary; check whether the registry publishes the details you need

**Registrar shown as a number**
- This was a bug in versions prior to v1.31, where the IANA numeric registrar ID was displayed instead of the name. Update to v1.31 or later to fix this.

**Nameservers shown in ALL CAPS**
- Also fixed in v1.31 — nameservers are now normalised to lowercase.

---

## Notes

- Only **root domains** can be tracked (e.g. `example.com`, not `sub.example.com`)
- Domain data is stored in the local SQLite database alongside your IP entries
- Deleting a domain from the tracker does not affect the domain registration itself
