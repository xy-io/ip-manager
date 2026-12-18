# Domain Tracker

Open **Tools → Domains** to check when a registration expires. Choose **Add domain** for free public lookups or **Registrar settings** to connect one account per supported registrar. An upgrade keeps existing Cloudflare links and settings.

## Manual tracking and public lookups

Enter a registered name such as `example.com`. IP Manager checks the public registry every 24 hours. A public lookup can return expiry, registration date, registrar, status and nameservers. You do not need a login or key. The standard behind these requests is the **Registration Data Access Protocol (RDAP)**. The server uses IANA’s directory to find the registry and sends it the domain name.

Use the refresh button to check now. Red means expired or due within 30 days, amber means 31–60 days and green means more than 60 days. Unknown means the registry did not supply a usable date. Coverage varies by domain ending.

## Connect a registrar

Use **HTTPS**. Choose a provider, then **Connect**. Each connection reads registrations only. A domain hosted only for DNS may not appear. Use manual tracking for names outside your registration list. Never paste credentials into an issue, support chat or screenshot.

### Cloudflare Registrar

1. Open IP Manager over HTTPS and select **Tools → Domains → Registrar settings → Connect Cloudflare**. Already connected? Skip to **Review matches**.
2. In the [Cloudflare dashboard](https://dash.cloudflare.com/), select the account containing your registrations. Press **⌘ + K** or **Ctrl + K**, search for **Copy account ID** and paste the 32-character ID into IP Manager. Use the account ID, not a zone ID.
3. In [My Profile → API Tokens](https://dash.cloudflare.com/profile/api-tokens), select **Create Token** and start from scratch. Name it **IP Manager Registrar**. Choose an account policy with **Account → Registrar Domains → Read**. Restrict it to the selected account. No DNS, write or global API key is needed.
4. Review the permissions, create the token and copy it directly into **API token**. Cloudflare shows it once. Select **Connect account**. Check for **Connected** and the time of the last successful sync. See [Cloudflare’s token guide](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/) if the options differ.

### Amazon Route 53 Domains

1. In [AWS IAM](https://console.aws.amazon.com/iam/), create a dedicated identity with only `route53domains:ListDomains` on resource `*`. The connector queries [registered domains](https://docs.aws.amazon.com/Route53/latest/APIReference/API_domains_ListDomains.html) in the US East (N. Virginia) endpoint.
2. Use an access key ID and secret access key. Temporary credentials requiring a session token are unsupported. Do not use root account credentials.
3. Choose **Route 53 Domains → Connect Route 53 Domains**, enter both values and select **Connect account**.

### Namecheap

1. Check [Namecheap API eligibility and access](https://www.namecheap.com/support/api/intro/). Enable production API access under **Profile → Tools → Namecheap API Access**.
2. Allow the public IPv4 address your server uses for outbound requests. If that address changes, update the allowed address and reconnect.
3. Choose **Namecheap → Connect Namecheap**. Enter the username, API key and allowed public IPv4 address. IP Manager calls [domains.getList](https://www.namecheap.com/support/api/methods/domains/get-list/) only. The API key may grant broader permissions. Use manual public lookups if you prefer to avoid storing this key.

### Porkbun

1. Create a dedicated read-only key in [Porkbun API settings](https://porkbun.com/account/api). Include the domains you want to track. Check the key’s scope if names are missing.
2. Choose **Porkbun → Connect Porkbun** and enter both the API key and secret API key. IP Manager uses the [list domains operation](https://porkbun.com/api/json/v3/documentation).

## Review matches and imports

Select a registrar to view the latest sync and counts. **Discovered** counts the latest registration list. **Linked** counts tracked records for this account, including retained records that disappeared from that list. **Manual matches** are eligible for linking. **New domains** have no local entry.

- Select **Choose matches** or **Link all**, then **Review links**. Check the names and select **Confirm links**. **Keep manual** cancels. Record IDs stay the same. If the list changes during review, refresh and retry.
- **Review new domains** lets you select missing records. Automatic import starts off. Enabling it imports only new names on the next **Sync now** or scheduled sync. It cannot take over an existing manual entry or another provider’s link.
- **Daily sync** starts enabled for each connected account. A linked card refresh checks tracked registrations for its provider without importing anything. Public lookups also supply nameservers where available.
- To change provider or return to manual tracking, expand **Registration details → Unlink** on the domain card and confirm. Its ID stays in place. Renewal and lock fields are removed. Run **Sync now** for the new provider and review the match.

## Outages and reconnecting

If a provider fails, the tracker tries a public expiry lookup. Renewal and lock information may be stale. If the public registry cannot supply a date, the last known expiry stays visible. Check critical renewals directly with the registrar. A successful sync restores registration details. Removing a local record does not cancel or change a registration. Automatic import may add it back.

Disconnecting removes the saved connection and keeps tracked records. Reconnecting with the same identifier resumes those links. Route 53 and Porkbun use the access key ID or API key as the identifier. If you rotate that identifier, unlink retained records and review them under the new connection. A different connection cannot take over those records automatically.

Credentials are encrypted on the server using a key beside the SQLite database at `<database path>.registrar-key`. Protect the key and database separately. After restoring without the key, disconnect and reconnect. Revoke unused credentials at the provider.
