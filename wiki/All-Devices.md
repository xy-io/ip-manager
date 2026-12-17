# All devices

Open **All devices** beside **Inventory** on the web dashboard. The list covers the selected network. It combines managed devices with addresses from the latest server discovery scan and active Pi-hole DHCP leases. An address can have several source labels.

| Source | What it means |
|---|---|
| Inventory | A managed entry exists. Its name takes priority. |
| DHCP | Pi-hole reported an unexpired or non-expiring lease. A device can keep its lease while asleep. |
| ARP | The address appeared in the latest discovery results. Check the scan time before relying on it. |

The browser refreshes this view every minute. Refreshing reads cached scan results and requests available leases. It does not start a new scan. The last ARP scan time and source warnings appear above the list. [Network Watch](Network-Watch) remains optional. Its ledger tracks identities over time.

## Find and add a device

1. Select the network, then **All devices**.
2. Search for a name, IP, MAC or source such as DHCP. Select **IP address** or **Device** to sort.
3. If you see **MAC mismatch**, compare the lease and device details before adding an address. Addresses can be reused.
4. Select **Add to inventory**, review the suggested name, IP and MAC, then save. Cancel leaves the device untracked.

Click an IP or hostname to copy it. Return to **Inventory** to edit existing devices, manage tags or claim free static addresses. Free and Reserved placeholders alone do not appear in All devices.

## Why an address might be missing

- **DHCP off** means Pi-hole lease lookup is disabled. A router's leases are available only if it supplies them through a configured source. Devices may still appear through ARP.
- **No ARP scan available** means the server has no discovery results yet. Check the discovery schedule under **Settings → ARP & Presence**. Scan results are held in memory and clear on restart.
- **Filters** apply to both views. Managed, Online, Offline and Maintenance count managed devices only. Clear filters to include untracked observations.

The browser remembers the inventory layout and filters. Use **Bulk Edit → Remove tags** to remove chosen tags from the selected entries. Other tags stay in place.
