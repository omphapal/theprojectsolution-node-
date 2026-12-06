# Admin guide: alerts, Security and visit history

For the site owner and admins. Everything here is read from the live system; nothing is estimated.

## Dashboard alerts

Coloured boxes at the top of the Dashboard. Red = act today, amber = look soon. Click one to open the page where
it is handled.

| Alert | Meaning | What to do |
| --- | --- | --- |
| The last backup failed / No successful backup recently | Last night's backup did not complete | Tell whoever runs the server; they follow docs/BACKUP_AND_RECOVERY.md. |
| No backup has run yet / Backups are not being monitored | Backups are not set up on this server yet | Same. |
| Off-site backup copy failed | The local backup is fine, the copy to the second location did not upload | Same, not urgent. |
| Disk space is low | Under 1 GB or 10% free | Same; uploads and backups will start failing. |
| Unusual traffic | Many requests refused by rate limits in the last hour | Open Security to see which forms and networks. Usually bots; nothing to do unless it continues. |
| Many refused sign-ins | Someone keeps trying to sign in to the admin | Open Security → sign-in activity. If an account you know is affected, see docs/SECURITY_OPERATIONS.md §4. |

## Security page (owners and admins)

* **Requests refused**: how many requests hit a limit (last hour, 24 hours), by form, and the networks they came
  from. Networks are shortened (for example `203.0.113.0/24`) so no single visitor is identified.
* **Refused sign-ins**: wrong passwords, Google accounts that are not on the list, rejected Google sign-ins.
* **Admin sign-in activity**: the last 7 days of sign-ins and sign-outs, with the account.
* **Backups**: the state of the last backup.
* **Current limits**: each form's limit per visitor. The server administrator can change them.

Developers see only counts on the Developer tools page, never networks or account names.

## Visit history (Live visitors page)

Below the live view: every visit from people who accepted analytics cookies.

* Filter by date (Today, Yesterday, 7 days, 30 days, or any dates), device, where they came from, country,
  new or returning visitors, and visits that converted (sent a form, opened WhatsApp, finished the Finder).
* Click a visit to see it step by step: each page, how long they stayed, and what they did.
* Visitors are shown as a short code (like `3f9a01bc`). The same code across visits means the same browser. There is
  no name, phone number or address here, and there is no way to find one: people who want to be contacted send a
  form, and then they appear under Students & leads, Contact messages or Project requests.
* Visitors who declined analytics are not counted at all, so real traffic is higher than these numbers.
