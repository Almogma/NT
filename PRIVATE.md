# The private purchasing page

Targets, orders, deposits, payment dates, supplier quotes and scenarios are kept on a private page on claude.ai, beside the [store accounts](ACCOUNTS.md). The owner chose this on 24 December 2026 over a database service or a server. It costs nothing beyond the owner's Claude plan.

## Where each thing is kept

| What | Where | Who can see it |
|---|---|---|
| Code of the page | `frontend/desk/` and `account-desk/index.html`, here | Everyone. It holds no records |
| Orders, targets, planned payments, scenarios, quotes, store collections, notes on stores, saved views, settings, history of changes, daily backups | The page's database on claude.ai | The owner, on any device where they are signed in, and Claude when working for them |
| What stores answered by email, word for word | The page's database, collection `replies` | The same |
| Original PDFs and pictures of quotes | The page's file store | The same |
| Notes, store collections, watchlist and deals typed on the public site | That browser only, until its backup file is brought to the page | Whoever uses that browser |

The app also shows a copy of the orders behind a password, see [ORDERS.md](ORDERS.md). Whoever changes an order here brings that copy up to date too.

The public site and the page never talk to each other. The site cannot send anything: the owner saves its backup file and chooses it on the page. The page has no way out either, because claude.ai blocks requests from it to other hosts.

## What it does

- **Ready to order.** For each reliable store (70 and up) that lists the cards and can reach one of the saved addresses: which address to use, whether an account is needed and open, and whether a payment that works for the owner is accepted. An address of a forwarder counts as ready only after someone read that the store accepts it, and a payment without protection never does. What the owner marks is kept in `settings`: `wallet` for the ways to pay, never a number, and `ready.<store id>` for what they saw at a store.
- **Quotes.** Pasted text, saved mail, PDF, pictures, Excel, CSV and WhatsApp exports. Claude reads them under the owner's account, or fixed rules do without it. Beside each value stands the wording it came from. The product is recognised by the same rules as on the site, and what does not fit, such as another card game, is shown. A wording that is not in the original is marked, and what came from a picture is always marked. Nothing becomes an order before the owner approves it.
- **Orders.** What was paid or confirmed, apart from what is only being discussed. Records of one store with the same order number are shown as one order, with its goods, shipping and total. Shipping that was paid counts as money at risk. The page warns 30 days before the last day to open a payment dispute.
- **Planning.** Targets against what was requested, confirmed, paid and received; the budget; payments by month until the last release. What is left of the budget reads "at most" while an order has an unknown amount.
- **Scenarios.** The allocation of each open listing is what the store itself says. One supplier or several, direct or through a forwarder, only confirmed allocations. They never touch the orders or the sums of real commitments. Costs come from the same module as the site's route comparison (`src/routes.ts`): each forwarder's published fees, import rules by value, and a named gap for what is not known, so a total with a gap reads "at least". Charges at the forwarder's border can be entered by hand. The other ways to bring the same purchase are listed under each scenario.
- **Suppliers.** Collections of stores, a private note on each, and what the owner already has there: the account and its state, orders, and what the store answered by email. Search, filters and saved views. An idea such as "Trusted stores shipping to Israel" makes a collection from what is known that day.
- **Exposure.** Money paid for goods that have not arrived, by supplier and country. A cancelled order stays there until its money came back, and a partial delivery counts only for what is still missing. Alerts for concentration, a refund that is due, late goods, missed dates, a falling credibility score and changed terms, each with the evidence behind it. An alert is a reason to check, never proof of fraud.
- **Backup.** Every change is kept and can be undone. A copy is made on the first visit of each day. Export to Excel, CSV and a full backup file, which a password can encrypt. The backup also holds what stores answered by email. Restoring brings back a missing answer but never replaces one, and "delete everything" leaves the answers, because they are proof.

A sum never hides what is unknown: it says how many amounts are missing.

## Two devices

Each record has a revision number. When two devices change different fields, both changes are kept. When they change the same field, the page shows both and asks.

## Between the site and the page

The site's backup file carries `collections` (`{id, name, stores, createdAt, updatedAt, deleted}`) and `notes` (`{store id: text}`) both ways. For a collection the later `updatedAt` wins, and a deleted one is kept with `deleted: true` so that an older file cannot bring it back. Without `updatedAt` a file can add stores but never remove any. A note changed on both sides holds both wordings. On the page each collection, note and view is a record of its own in `settings`, under `col.`, `note.` and `view.`.

Deals of every game become orders here: the site keeps those of its first game under `deals` and the others under `<game>.deals`. The file for the site puts each order back under the game of its product.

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
