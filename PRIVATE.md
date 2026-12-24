# The private purchasing page

Targets, orders, deposits, payment dates, supplier quotes and scenarios are kept on a private page on claude.ai, beside the [store accounts](ACCOUNTS.md). The owner chose this on 24 December 2026 over a database service or a server. It costs nothing beyond the owner's Claude plan.

## Where each thing is kept

| What | Where | Who can see it |
|---|---|---|
| Code of the page | `frontend/desk/` and `account-desk/index.html`, here | Everyone. It holds no records |
| Orders, targets, planned payments, scenarios, quotes, settings, history of changes, daily backups | The page's database on claude.ai | The owner, on any device where they are signed in, and Claude when working for them |
| What stores answered by email, word for word | The page's database, collection `replies` | The same |
| Original PDFs and pictures of quotes | The page's file store | The same |
| Notes, watchlist and deals typed on the public site | That browser only, until its backup file is brought to the page | Whoever uses that browser |

The public site and the page never talk to each other. The site cannot send anything: the owner saves its backup file and chooses it on the page. The page has no way out either, because claude.ai blocks requests from it to other hosts.

## What it does

- **Quotes.** Pasted text, saved mail, PDF, pictures, Excel, CSV and WhatsApp exports. Claude reads them under the owner's account, or fixed rules do without it. Beside each value stands the wording it came from. The product is recognised by the same rules as on the site, and what does not fit, such as another card game, is shown. A wording that is not in the original is marked, and what came from a picture is always marked. Nothing becomes an order before the owner approves it.
- **Planning.** Targets against what was requested, confirmed, paid and received; the budget; payments by month until the last release.
- **Scenarios.** The allocation of each open listing is what the store itself says. One supplier or several, direct or through a forwarder, only confirmed allocations. They never touch the orders or the sums of real commitments. Costs come from the same module as the site's route comparison (`src/routes.ts`): each forwarder's published fees, import rules by value, and a named gap for what is not known, so a total with a gap reads "at least". The other ways to bring the same purchase are listed under each scenario.
- **Exposure.** Money paid for goods that have not arrived, by supplier and country. Alerts for concentration, late goods, missed dates, a falling credibility score and changed terms, each with the evidence behind it. An alert is a reason to check, never proof of fraud.
- **Backup.** Every change is kept and can be undone. A copy is made on the first visit of each day. Export to Excel, CSV and a full backup file, which a password can encrypt. The backup also holds what stores answered by email. Restoring brings back a missing answer but never replaces one, and "delete everything" leaves the answers, because they are proof.

A sum never hides what is unknown: it says how many amounts are missing.

## Two devices

Each record has a revision number. When two devices change different fields, both changes are kept. When they change the same field, the page shows both and asks.

## Limits

- Store facts, official prices and exchange rates are those of the last publish. The page shows their dates.
- Alerts are worked out when the page is open. It sends no notifications.
- It does not read mail or messaging accounts. The owner brings each message.
- The database holds 25,000 records and 100 MB. A record holds up to 256 KB.
- The records are protected by the owner's Claude account and are not encrypted with a password of their own. Deleting the page deletes the records and the daily copies, so a downloaded backup is the only copy that survives it.

## Publishing it

```sh
cd frontend
NT_DATA=fixed npm run build:desk && node desk/check.mjs   # made-up records in a stand-in database
node desk/rates.mjs /tmp/rates.json && DESK_RATES=/tmp/rates.json npm run build:desk
```

Then publish everything in `frontend/dist-desk` to the page, together. It is never part of the GitHub Pages build. The page declares `db`, `assets`, `downloads` and `sample`. Declaring replaces the whole list of rules, so every collection must be named each time, all with read and write for the owner only: `stores`, `accounts`, `addresses`, `readings`, `log`, `carts`, `replies`, `orders`, `targets`, `instalments`, `scenarios`, `quotes`, `settings`, `history`, `backups`.
