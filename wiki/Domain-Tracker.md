# Domain Tracker

Open **Tools → Domains**. Manual tracking works without a Cloudflare account or API token. Use the source and expiry filters to narrow the list. Red means expired or due within 30 days, amber means 31–60 days and green means over 60 days. A missing expiry date means the date is unknown.

## Manual lookups

Choose **Add domain** and enter a registered name such as `example.com`. IP Manager uses the IANA bootstrap directory to contact the relevant RDAP registry. Where available, you’ll see the registrar, registration and expiry dates, status and nameservers. Use the refresh button for an immediate lookup. Manual checks continue every 24 hours independently of Cloudflare.

## Optional Cloudflare Registrar

**Connecting never replaces manual entries.** You can keep using public RDAP for every domain. Cloudflare lists only [registrations](https://developers.cloudflare.com/api/registrar/registrations/methods/list/) in the connected account. Domains that only use Cloudflare DNS will not appear.

### Connect once

1. Open IP Manager over HTTPS and select **Tools → Domains → Registrar settings → Connect Cloudflare**. Already connected? Skip to **Review matches**.
2. In the [Cloudflare dashboard](https://dash.cloudflare.com/), select the account containing your registrations. Press **⌘ + K** or **Ctrl + K**, search for **Copy account ID** and paste the 32-character ID into IP Manager. Use the account ID, not a zone ID.
3. In [My Profile → API Tokens](https://dash.cloudflare.com/profile/api-tokens), select **Create Token** and start from scratch. Name it **IP Manager Registrar**. Choose an account policy with **Account → Registrar Domains → Read**. Restrict it to the selected account. No DNS, write or global API key is needed.
4. Review the permissions, create the token and copy it directly into **API token**. Cloudflare shows it once. Select **Connect account**. Check for **Connected** and the time of the last successful sync. See [Cloudflare’s token guide](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/) if the options differ.

### Review matches

**Discovered** counts Cloudflare registrations in the latest successful list. **Linked** counts records managed through this connection, including retained records that have since disappeared. **Manual matches** are existing RDAP records eligible for linking. **New domains** have no local record. Ambiguous duplicates and matches owned by another connection are skipped.

- Select **Choose matches** for a subset or **Link all** to preselect every match. Select **Review links**, check the names and choose **Confirm links**. **Keep manual** cancels the change. If the list changes while you review it, refresh and select again.
- To undo a link, open **Domain Tracker → Registration details → Unlink from Cloudflare → Confirm unlink**. The record keeps its ID and returns to public RDAP. Renewal and lock fields are removed. This works even after disconnecting.
- Select **Review new domains** to import new names. Automatic import starts off. Enabling it adds new registrations on the next scheduled sync or **Sync now**. It never takes over a manual entry, even after unlinking.
- Daily sync starts enabled. Turn it off for on-demand updates. Refreshing a linked card updates tracked registrations without importing new ones.

### If Cloudflare is unavailable

A failed account sync triggers background RDAP checks for linked records. An individual refresh can also fall back to RDAP. A warning flags cached renewal and transfer lock data. If RDAP cannot supply an expiry, the last known date stays visible. Check the registrar directly before making a renewal decision. The next successful sync restores Cloudflare data. Disconnecting pauses Cloudflare updates. Unlink a domain to resume independent daily RDAP checks.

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
