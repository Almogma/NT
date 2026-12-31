# Purchasing command center

The plan for the specification of 24 December 2026: from finding an offer to receiving the goods. It starts with what the platform already had on that day, so nothing is built twice.

## What existed

| Part | Already there | Partly there | Missing |
|---|---|---|---|
| **1. Product identity** | Codes, languages, kinds, pack, box and case sizes with sources, official prices by region and unit (`products.json`, `msrp.json`) | Matching a shop's title to a product (`items.py`, `monitor.py`) knows the monitored shops only | Barcodes, aliases, a check for misleading descriptions, deposits and interest lists as units that are never compared with a full price |
| **2. Checkout** | Offer state, stock, limit per customer, payment methods, whether an account is needed (`offers.json`, `accounts.json`) | Shipping to Israel, from policy pages | A record of what the cart and the shipping step really show, and the levels from "listed" to "shipping verified" |
| **3. Allocation** | Allocation, deposit, refund and cancellation terms with quotes (`suppliers.json`), requested and allocated amounts in personal orders | Risks such as cancelled pre-orders | A class for each allocation, and a confidence apart from the credibility score |
| **4. Quote inbox** | Adding a find by hand (`findform.ts`) | | Import, extraction, approval, private storage |
| **5. Shipping** | Landed cost with unknown parts named (`landed.ts`), named shipping options, saved scenarios, forwarders (`forwarders.json`) | One order at a time, one shipping amount | Domestic leg, forwarding, warehouse, consolidation and insurance fees, routes side by side, several shops in one shipment |
| **6. Planning** | Orders, payments and follow-ups (`mine.ts`, CRM page) | Totals by currency | Targets, budget, scenarios, a monthly payment timeline |
| **7. Risk exposure** | Credibility with history and reasons (`credibility.py`, `trust.py`) | Money due per order | Money and orders per supplier and country, alerts on concentration |
| **8. Evidence** | Source, time and short quote on every fact, a history of changes (`history.py`), freshness (`freshness.py`), log of checks (`checks.json`) | Before and after, in the changes page | Fingerprints, the method and run behind each reading, one view of the evidence from every supplier, offer and order |
| **9. Launch war room** | Countdown and timeline on the home page, calendar, alert rules | | The page itself, hours in the shop's time and in Israel's, readiness list |
| **10. Private sync** | Backup file, export, a private Claude page for store accounts | | Sign-in, storage, conflicts, versions, automatic backups |
| **11. Integration** | One dataset feeds every page | Opportunities do not know identity, checkout or allocation confidence, because these did not exist | Those three in ranking, on cards and in alerts |

## What was built

| Part | Logic and data | Where it is seen |
|---|---|---|
| 1 | `identity.ts`, `identity.py`, `recognition.json` | Products, "Check a listing"; the recognition block of a product; warnings on offers |
| 2 | `checkout.ts`, `checkout.py`, `checkouts.json` | A line on every offer, "Can it be bought?" on an opportunity, a filter and a comparison row in the Pre-order Hunter |
| 3 | `allocation.ts`, `allocation.py`, `allocations.json` | A tag on every offer, a section on opportunities and stores, orders, both comparisons and the launch center |
| 4, 6, 7, 10 | `frontend/desk/` | The owner's private page ([PRIVATE.md](PRIVATE.md)), linked from Deals and allocations |
| 5 | `ways.ts` (the sums), `routes.ts`, `door.ts`, `forwarders.json`, `import_rules.json`, `parcels.json`, `shipping.rates` in `suppliers.json` | Calculator, "Compare routes"; the price to the door beside every offer and in every push of the bot |
| 8 | `evidence.py`, `evidence.ts`, files on the `live-data` branch | Sources, "Evidence vault"; a panel on stores, products, opportunities, changes and orders |
| 9 | `launch.ts`, `events.json` | Launch center |

## The price to the door

`door.ts` works out what one unit costs by the time it is at a door in Israel, and puts the best way first: straight from the shop, through ShipMyCards, or through Redbox in the USA or the Netherlands. The site (`doors.ts`) and the bot (`telegram/door.ts`) both use it, and its sums are those of `ways.ts`, which "Compare routes" uses too. There is no second calculation: the explorer, the comparisons, the budget plans, "Ask the data" and the "One order" calculator all take their sums from there.

- A way is open only when the shop is known to deliver there and does not refuse forwarders. Goods of a shop in Israel take only the direct way, with no import taxes.
- A part that nobody published is named and never counted as nothing, and the sum then says "at least". A way with fewer gaps comes first, and among equals the lower sum.
- Shipping from the shop is `shipping.rates`: the first row of a country that fits the value and the weight of the order. Redbox's is `postage` in `forwarders.json`, by the weights in `parcels.json`. ShipMyCards does not publish its postage, so the page says below which price it would win.
- Charges at the border of the forwarder's country are a part of their own. They are nothing only when the shop is in that country, or when both are in the EU. On any other way they are missing, since what they come to depends on where the goods were made.
- US sales tax is missing when an American shop sends to an American address, except in Oregon, which has none.
- Taxes and fees are the rows of `import_rules.json`, and the VAT percent is read from there everywhere. A rule may say from when and until when it holds (`valid_from`, `valid_to`), and `dataset.py` checks that exactly one of a kind holds on every day. Its `kind` tells an official source from another. Duty above $500 stays missing, because the rate for cards is not verified. DHL's clearance step is marked as assumed when the goods alone and the goods with shipping fall in different steps. Fees of the buyer's own card are named and not counted.
- Values are rounded to cents before they are compared with a limit.
- Parcels that arrive within 72 hours may be taxed as one order. The page says so beside the sums.
- A shop's smallest order is `shipping.minimum_order` with an `amount` or `boxes`. Below it no way is open, and budget plans start from it.
- Goods over $1,000, and a forwarder that does not say it sends to Israel, are said in the one line of the site and of the bot. The second counts as a gap in the order of the ways.
- Redbox's insurance does not cover trading cards, and the page says so.

## Ask the data

`asking.ts` reads a question by words alone, and `answers.ts` answers it from the records. A set, an edition, a game or a shop that is not on record is named as such. Orders, promises, predictions, sales, prices of a past date and a price that the question brings along are refused, each with its reason, and "not" is read only where the records say so themselves. Words that took no part in the answer are listed under it. Every answer says whether it is a fact, a calculation, an estimate or not known, and each record in it has its page and time.

## Rules for this work

- Branch: `claude/purchasing-center`. Each part is built on its own branch from it and merged there after its tests pass. The default branch deploys, so only finished parts reach it.
- A part delivers its data file, its checks in `dataset.py` and its logic as a module in `frontend/src` with tests, without a page. The pages are built in one place, so that they look and work alike.
- What is not known is `null` and shown as unknown. It is never zero, never guessed and never hidden inside a total.
- Nothing personal is stored here: no orders, quotes, addresses or account details. The site can read them only from the reader's own browser.
- Every text has English and Hebrew.
- New facts must not change the browser tests, which run on `frontend/e2e/data`.
- Nothing buys, reserves, pays or writes to a shop.
