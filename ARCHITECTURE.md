# Architecture

## Two copies of one site, and a scheduled job

```
Public:  data/*.json ──build──> GitHub Pages ──> browser

Local:   Bandai, shops ──> worker ──> PostgreSQL <── API and site ──> browser at localhost:8000
         data/*.json ──────┘

Live:    Bandai, shops ──> scheduled job ──> live-data branch ──> browser
                                 └──> Telegram, Discord, email, browser push
```

The public site is static. The dataset is compiled into it, so it has no server to fail and nothing private to leak.

The local copy runs with Docker Compose. The website looks for an API at its own address; when one answers, it adds the live feed and replaces researched prices with current ones. Moving to a server later means running the same containers there, plus sign-in.

### Scheduled passes

`cloud.py` reuses the fetcher, the page readers and the change rules of the local worker, without a database. Files on the `live-data` branch carry everything from one pass to the next: `state.json`, and those the site reads. The branch keeps one commit, because the files hold their own history. "Copies and repair" below says what happens when they are damaged.

They are all public, so they hold facts only: prices, stock status, addresses, product codes and fingerprints of lines. The text of a Bandai page goes only into the owner's own messages. A page whose terms bar publishing has `"publish": false` in `data/watch.json` and is left to the local copy.

A message that fails, or waits for quiet hours to end, is tried again for three days.

| File | Written by | Holds |
|---|---|---|
| `live.json` | `cloud.py` | Current readings, news, source health, alert channels |
| `opportunities.json` | `opportunities.py` | Every offer and post with its score, and why |
| `market.json` | `market.py` | Listings, prices and rises or falls by product and package, for each game. A trend compares the same listings, read the same way and in their own currency; where the history is too short it says from which day there can be one |
| `changes.json` | `history.py` | Every changed field of a supplier, listing, product, official price, event or page: before, after, source, method, evidence, importance. The last 5,000 to 5,500; older ones move to `archive/changes-2026-12.json` and so on, one file a month, listed in `archived` |
| `evidence/` | `evidence.py` | One small file for each supplier, opportunity, product, official price and event, and an index: every fact with its readings |
| `freshness.json` | `freshness.py` | For each record: last attempt, last good reading, next check, failures in a row, status. And what was checked, failed, waiting or manual on each day |
| `trust.json` | `trust.py` | Each supplier's score over time, with the reasons |
| `openings.json` | `rhythm.py` | One file for all the games: when each shop put goods up, and the hours that stand out. See [LIVE_STOCK.md](LIVE_STOCK.md) |
| `reports/` | `daily.py` | One report a day for a year, one a week for two years, and an index |
| `outbox.json` | `outbox.py` | One event for each thing that happened, for three days, or seven when it is about a new shop or was told. The bot sends from it |
| `cards.json` | `cards.py` | The open offers of shops scored 70 or more, as the bot shows them. For a product that none of them sells, one other offer gives its reference price |
| `health.json` | `health.py` | When the last pass ran, when the next is due, and what failed. Also in live.json |
| `watchdog.json` | `guard.py` | Which faults of the bot were told, and since when |
| `ledger.json` | `ledger.py` | One file for all the games: how each offer is graded in this pass, and two weeks of readings, for the [lasting history](HISTORY.md) |
| `runs.json` | `runs.py` | Real runs of both agents, failures too |

### eBay

`ebay.py` asks eBay's official API, only when the owner's keys are set, in a step of its own that alone sees them. Its listings are at most six hours old, hold nothing about the seller, and never reach the ranking, the history, the evidence, the reports or the log. eBay's rules allow no history, and a commit that was pushed over can still be opened by its address, so they are not on the `live-data` branch: they are the text of one release, `ebay-listings`, which is replaced as a whole and deleted when the keys are removed.

### The opportunity score

Seven parts, each with a weight from `data/agent.json`: price 30, seller credibility 25, shipping to Israel 15, reviews 10, availability 10, payment 5, quantity 5. A part that is not known is left out of the score and lowers the **coverage**, so an unknown never counts as zero or as good. The seller's credibility is worked out elsewhere. `total` exists in Python and in TypeScript, so other weights can be tried in the browser.

The score alone never makes an offer hot. `hot.py` runs eleven checks, each with its proof and date: identity, credibility, independent reviews, the listing on the shop's own page, open orders, a full price, a price to compare with, an attractive price, direct shipping to Israel, no serious risk (the website checks of `sites.py` count here: warning lists, certificate, reports of fraud), and a recent reading. What fails is a **gate** with a name.

| Class | Needs |
|---|---|
| Super hot | 90 points, every check, and Bandai's own price. Only a box, a display or a case, and only where the shop's cancellation or refund terms were read |
| Hot | 80 points and every check. The price may be measured against the estimate |
| Good through ShipMyCards (`hot_forwarding`) | The same, but it reaches Israel only through a forwarder. Never called shipping to Israel |
| Interesting, standard | 65 points, or fewer. The offer says which checks it misses |
| Needs verification | The seller is unknown, unrated, rated too low or high risk, or the page is old, a post only, or unclear about stock. The price can't outweigh it |

- **The price** is measured against Bandai's. Until Bandai publishes one, the owner's estimate stands in: One Piece launch prices plus 15% (`data/estimates.json`). It has its own fields and words, and `estimate_allows` sets the best class it can lead to. Other sellers' prices are shown beside it but earn nothing: cheaper than an inflated price is not cheap.
- **An unknown cost** of shipping is listed as a limitation, never guessed.
- **The cart** (`checkout.py`) never lowers an offer that nobody tried; the offer says so. One that was tried up to the cart or the shipping step comes first in its class. A cart that refused it after the listing was last read counts as closed orders.
- **The allocation** (`allocation.py`) is a confidence of its own, never mixed with the seller's credibility. A number on a page counts for the quantity only when the goods exist or were allocated. An unconfirmed allocation is said and bars nothing; several recent reports of pre-orders that never came keep an offer from being hot. Within a class, a surer allocation comes first.
- **What is sold** (`identity.py`): a deposit, or a title that names another product or package, is not measured against any price, and other sellers are not compared with it. Where no title was recorded nothing changes.
- **A lost check** takes the class away on the next pass. `tier_changed` and the change log keep what caused it, and an offer the owner was alerted about gets a second message.
- **Alerts** come once for an offer and class within `alerts.cooldown_hours`, and sooner only when the class rises.
- **Within a class**, sealed cases, several cases, wholesale, PayPal, shops that already sell Bandai's games and large price drops come first.
- **A hot offer's page** is read in every pass, where the shop's terms allow monitoring. The daily research verifies the other hot offers first.

### Copies and repair

`live-data.sh` with `keep.py` looks at the files whenever they are fetched and before they are published.

- **Before publishing** every file must be readable and of the right shape, and none may have lost most of what it held when it was fetched. Otherwise nothing is published and the last good files stay. The pass checks the same itself before it sends anything, so a refused pass tells nobody of its offers. That it was refused is told once, and so is the end of it (`saving` in `guard.py`).
- **When fetched**, a damaged file that each pass makes again (cards, health, market and the like) is dropped with a warning. A damaged or missing file that holds history comes back from the newest copy, `live.json` and `state.json` always together. So does the whole folder of a game, when the copy has it. Without a copy the pass stops.
- **If the branch is missing**, the newest copy takes its place. Without one the pass stops too. Only in a new repository is it right to start from nothing: set the repository variable `NT_FIRST_PASS` to `true` for one pass, and delete it afterwards.
- **Copies.** The first whole pass of each UTC day adds a folder to the branch `live-data-backup`, which holds the last 14 days in one commit. Unchanged files are stored once, so on 31 December 2026 one copy took about 4 MB. A copy that fails holds back nothing, and the next pass tries again. A push with the workflow's own token starts no workflow.
- **Saving** is all or nothing. A pass writes to a folder of its own and then moves everything into place. A run that stopped halfway is finished or forgotten by the next one. Messages leave before the save, so after a crash one may come twice, and none is lost.

To go back to an earlier day:

1. In GitHub: **Actions, Monitor, Run workflow**, and write the day in `restore_from`, such as `2026-12-30`, or `newest`. The pass starts from that copy, reads the pages that are due and publishes.
2. The log of the step "Fetch the last pass" says which day was used. If there is no such day it lists those there are, and changes nothing.
3. What was read after that day is gone from the public files, so messages of those days may come again.

When a pass says that a file holds much less than before and that is right, run it by hand with `accept_shrink`. To look at a copy without changing anything: `git fetch origin live-data-backup`, then `git show FETCH_HEAD:2026-12-30/live.json`.

### Rules of the history

- An attempt is not a verification. A page that did not answer moves only the attempt and leaves the last good value; it never makes a product sold out.
- A price change is a new number in the shop's own currency. A move of the exchange rate is not logged.
- Nothing is deleted. An opportunity goes from pending or active to unavailable or expired, is archived after 30 days, and comes back by itself when the listing opens again.
- Where a shop's post and its listing disagree, both values are published with their links.
- Important changes become messages; the rest stays in the log. What was filled in for the first time is not news.
- How often a page should be read is set in `intervals` in `data/agent.json`: 5 minutes for a hot offer, 15 for a good one or a near deadline, 30 for open pre-orders and Bandai's pages, 60 for the rest, and half as often for what stood still for two weeks. These are targets. A pass comes about every half an hour, so a shorter one means every pass. Shopify's shops count all requests from GitHub together, so theirs stay at the pace in `data/watch.json` unless something urgent depends on them. A page is asked for with its ETag where the site gives one, and then not sent again if it did not change. None of the 16 pages followed on 23 December 2026 gave one.
- `measured_minutes` in `live.json` is the real time between the last good readings of a page, beside its target in `every_minutes`.
- An offer is `monitored` only while its page was read within three turns of it, at least 24 hours and at most 36. An open offer that nobody read for 36 hours is `pending`. When its page is no longer watched, it keeps what the program last read. `read_by` says who read it.
- A page that answers "gone" twice, an hour apart, sells nothing: the state becomes unknown and the offer unavailable, with the time in `gone_at`.
- Shopify answers a machine a few times and then refuses. So the games take turns: in every fourth whole pass and every sixth short one (every sixth whole one without short passes) another game asks Shopify first, and Naruto leaves it alone. Whoever asks first begins with the two refused pages that waited longest. No shop is asked more often for it, and a refusal still ends that part of the pass.

- Around a verified official sale or release, from two days before to two days after, Bandai's pages and the shops' pages of that edition are read as often as a good offer's. An unconfirmed date changes nothing.

### Polling, events and what stops

- **Shops and Bandai are polled.** None of them offers a public feed of changes, so nothing here learns of a change before it reads the page again. `latency_minutes` in `health.json` is the measured age of the readings.
- **Events** are the owner's commands and buttons in Telegram, which arrive at the bot's Worker at once, and a finished research run, which starts a pass itself.
- **A pass can't report that it did not come.** `health.json` says when the next is due, and the site and the Worker compare that with the clock. After 75 minutes the monitoring counts as stopped. The first pass after a gap records it as an incident.
- **The bot can't report that it stopped.** So every whole pass asks its Worker for `/health` (`guard.py`) and tells Discord, and Telegram without the Worker, once when the bot, its messages or the short passes stop and once when they are back. `watchdog.json` remembers what was told. It does the same when another game was not read for 75 minutes. A reliable shop of any game whose awaited pages were not read for 12 hours is told in the same way, through the outbox. When over 40% of a game's pages are older than a day, or its open offers are at the median, one incident says so for all of them, until it is under 30% and the median under 20 hours. A part that fails again within three hours of its last message is told only once it has lasted that long. A pass dated ahead of the clock is told too, because it would hide a stop. Two refused runs of the research in a row are an incident as well.
- **Nothing is lost between a pass and a message.** An event is written before it is sent and keeps its id, so a sender that was down finds what it missed and one that notes the ids it sent repeats nothing. If the machine stops before it publishes, the next pass finds the same changes again.
- **One sender.** `alerts.telegram` in `data/agent.json` says who sends to Telegram: `github`, this job, or `worker`, the bot.

### The evidence vault

The change log says what changed. `evidence.py` says how each value is known. A reading holds the value, its link, when it was first and last found, whether the monitoring or the research read it, which part of the monitoring and in which version (`reader`), the page's own price and stock marks (`raw`, at most 160 characters), the run, a short excerpt, the confidence and a fingerprint.

- The same value found again only moves the last date. Another value, or other wording behind it, is a new reading beside the old one. A value that is stated no longer is a reading too.
- An older page that says otherwise is filed below what is known now. A shop that shows one visitor dollars and the next one euros did not change its price.
- The fingerprint covers the value and the wording it was taken from, not the whole page, which changes with every visit.
- The confidence is high for what a business says on its own page about its own rules, and for official sources; medium for an asking price that a program read in the shop itself, or that a second source repeats; low for one unconfirmed source or a third party's word.
- A reading from before runs were logged has no run. It is left empty, not guessed.
- Excerpts are at most 200 characters, and there are none from Bandai's sites or from shops whose terms bar publishing. Reviews are summed up in our words and never copied.
- It is built only from the public dataset and the pages that may be read. Orders, quotes and accounts never reach it. The site finds the evidence for a personal order in the browser, from its supplier, product and unit.

### What starts a pass

GitHub's schedule, which may come hours late or not at all in a young repository, and the job `next` in `monitor.yml`: each pass starts the one after it, once the wait timer of the environment `monitor-timer` has run. No machine runs during the wait. Only the newest run goes on, and a wait shorter than 20 minutes stops the chain, so it cannot race.

Between whole passes the bot's Worker starts `quick.yml` every three minutes, when it has a token for that. Such a short pass reads up to 16 awaited pages of each game (`State.quick`) on Shopify and 16 elsewhere, at most three of one store, and does nothing while a whole pass runs or is about to. Pages on Shopify are asked for five minutes apart at least, and only they wait for each other. Naruto's news is published before the other games are read. It leaves `ran_at`, the health of the Worker and the run log alone, so a chain that stopped is still seen.

### The daily research

```
Claude, daily ──> its own claude/ branch ──> Check and deploy ──> Publish research ──> default branch ──> site
                                                                          └──> run log, through a Monitor pass
```

1. A fresh Claude session follows `research/AGENT.md`. `ntintel.research due` gives it the day's list from `freshness.json` and `trust.py`: problems the monitoring found, whatever is overdue, keywords and backlog entries. Each look is noted in `data/checks.json`, failures too.
2. It pushes data and a record of the run. The numbers in the record are counted from the data, not claimed.
3. `publish-research.yml` runs from the default branch. It first looks at which files changed, before checking any of them out. It refuses anything but the listed data files, deleted records, a flood of new ones, a supplier made "verified", and the dangerous changes in [SECURITY.md](SECURITY.md). It joins the findings with the default branch record by record (`merge.py`): what each side added stays, and of two readings of one offer the later one counts. If the branch moved meanwhile it tries once more.
4. What passes becomes one commit with a summary, and the site is tested and deployed. When nothing changed there is no commit.
5. Every outcome reaches the run log. If no run starts for 9 hours (the 6 between two turns and 3 more), the monitoring says so in the feed and through the channels.

### How a finding travels in the local copy

1. The worker picks the source whose time has come (`source.next_run_at`), checks robots.txt and fetches the page.
   Pages about shipping are read once a day (`shipping.py`), only at shops whose terms were read and allow it. `shipping_countries` reads the countries that a Shopify checkout accepts and answers for Israel and the USA. `shipping_page` keeps fingerprints of the lines about shipping, and a change there becomes a problem for research to read, because rules cannot understand a sentence. An answer counts after two equal readings some hours apart. It is laid over the dataset before ranking and published in `live.json` as `shipping`, so that the site shows the same. Three failed looks in a row set `reverify`; the answer itself stays. A checkout that contradicts the shop's own page is a problem to look into, not an answer. `shipnews.py` decides which changes are news. By the owner's rule a shop that ships to the USA counts as shipping to ShipMyCards, unless it says otherwise about forwarding companies (`reaches_warehouse`); the data keeps only what shops say themselves.
2. A connector reads facts from it by fixed rules. `product_page` reads price and availability from the page's structured data. `official_page` reads the visible text. A page without the expected data is reported as failing, never guessed.
   `stock_list`, and a `collection_page` with `sold_out_words`, reads which products a store's ordinary category page marks as sold out. It never makes news and changes no state. A mark that contradicts the last reading, or that went away, sets `hinted`, and the next pass reads that product's own page first. A missing mark alone says nothing, because some stores leave it out (Aquitaz, on 29 December 2026). In a short pass one list is read, only after Shopify answered. Shopify's `/products.json` is never used: its API terms bar systematic collection.

   In the cloud passes `product_sitemap` reads the sitemap of a Shopify shop and then only the last of its product lists, where new products are added. At most four shops a pass, after all other pages, because Shopify may refuse the rest once it is asked for too much. Short passes read them too, but only once Shopify answered in the same pass and refused nothing: one after the first two of its pages, the others when time is left. `shop_page` reads the links of a shop's menu and lists. The first reading is the starting point; at a shop that is not known to sell the game, a sitemap address that names one of its products is told even then.
3. A new reading goes into `raw_item`. For a shop, that is the price and status only, not the page.
4. A changed price or status adds an `offer_observation`. Observations are only ever added, so price history comes for free.
5. A change a buyer would care about becomes an `opportunity`, which is one line in the feed. New lines on a Bandai page are quoted as they stand.
6. The API tells open pages that a check has finished, and they refresh.

A failing source waits twice as long after each failure, up to a day, and longer if the site asks for it. The worker counts as stopped when a check is ten minutes overdue.

### Rules the database enforces

- A record cannot be marked verified without primary evidence. A deferred trigger checks this at commit.
- A source cannot be enabled until its terms have been reviewed.
- Money is a whole number of minor units plus a currency, never a float.

The full schema is `backend/migrations/0001_core.sql`, with later changes in `backend/migrations/versions`.

## Choices

| Choice | Why | Rejected |
|---|---|---|
| PostgreSQL | Constraints, JSON and full-text search in one place, and it can schedule the work | SQLite: one writer. Redis: a second service with no need yet |
| SQLAlchemy 2, Alembic | Typed, standard, versioned schema changes | |
| FastAPI | Async, typed, documents itself | Django: its admin and templates would go unused |
| One worker process that polls `source.next_run_at` | A few hundred checks an hour do not need a broker | Celery with Redis: two more services to run |
| Server-sent events | The feed flows one way and reconnects by itself | WebSockets: two-way, not needed |
| Vite and TypeScript without a framework | Fourteen screens, each loaded when opened; small and fast on phones | React: more code to ship for the same screens |
| Hash routes (`#/prices`) | GitHub Pages cannot redirect unknown paths | |
| GitHub Actions for scheduled monitoring | Free for a public repository and independent of the owner's computer. Runs can be late or dropped, so the site shows the age of the last one. GitHub's [terms](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features) limit hosted runners to work on the repository's own project and rule out heavy or serverless use, so the job stays small and only feeds this site | An always-on server: costs money, and is the next step if minutes matter |
| Browser push with a key pair for each device | Needs no server to hold subscriptions: the owner saves one line in a secret | A push provider: another account that sees the messages |

## Frontend

`src/main.ts` draws the frame and routes to one file per screen in `src/views/`, listed in `src/pages.ts`. HTML is built with a tagged template (`src/html.ts`) that escapes every value, and the page's security policy blocks inline scripts. The service worker is network-first for the page, so an old copy is shown only when offline or after five seconds without an answer.

Every interface text is a pair of English and Hebrew in `src/messages/`, and the type checker refuses one without the other. Text in the dataset is translated in `data/he.json`, or in a record's own `text_he`, and a test finds what is missing. The stylesheet uses logical directions, so one set of rules serves both.

Each card game is a build of its own from the same code, chosen by `VITE_GAME`. [GAMES.md](GAMES.md) says what games share and what they do not. A build of its own, and not a setting inside one page, means that a mistake cannot mix two games' facts, that nobody downloads the data of a game they did not open, and that existing links stay as they are.

Personal data lives in local storage under `nt.`. `src/activity.ts` compares the data with a snapshot from the last visit to say what changed.

The private purchasing page (`desk/`) reuses the site's modules for prices, landed cost and credibility, and is built apart from the site into `dist-desk`. [PRIVATE.md](PRIVATE.md) explains it.

Visual identity: warm charcoal and orange, Dela Gothic One headings, and a kanji for each section. The red seal marks Bandai statements and nothing else. Product pictures are our own drawings. The poster on the home page is Bandai's, chosen by the owner; `frontend/src/cover.ts` swaps or removes it. So is the logo in the header, in `frontend/src/logo.ts`.

The PWA patterns (relative paths, network-first page, safe-area spacing, touch sizes) are reused from an earlier project by the same owner.

## Supplier explorer

`frontend/src/explorer.ts` gathers what is known about each store and answers every question of the page: search, filters, the count beside each filter, and the order. Several answers to one filter widen the list, another filter narrows it. A count is worked out with all the other choices kept, so it is always what pressing it shows. The default order is a printed sum (`WEIGHTS`), and a price counts only beside a store that has a credibility score.

`destinations.ts` gives one of eight answers for Israel, the USA, the Arizona address and ShipMyCards. An answer older than `scoring.recheck_days.background` has to be checked again and no longer counts as a yes. ShipMyCards follows from the USA (`fromUsa`) unless the store's own page says otherwise. `shippinglive.ts` lays the newest automatic readings over the records.

The country of a business, the places its parcels leave from (`shipping.origins`) and its premises are separate fields. None is ever filled in from another. Collections (`collections.ts`) stay in the browser and join by the later change.

## Official prices and premiums

`data/msrp.json` has one record for each product, unit and regional Bandai site. `frontend/src/msrp.ts` measures asking prices against it for the pages, and `backend/ntintel/msrp.py` does the same for alerts. Both run the cases in `frontend/src/samples/premium_cases.json`, so change them together.

- A missing price stays missing. No price is estimated from another game or product.
- A price for another size is "calculated", and only with packaging that at least two sources state.
- The seller's country picks the region: `global` is the /en site, `asia` the two Asian sites. Bandai does not list countries for each site, so the Asian list in the code is our reading of its event and distributor pages. Another region's price is used only when the seller's own has none, and is marked `cross_region`.
- A Japanese edition is always measured against Japan's price.
- Tax is compared only when both sides state it. Otherwise the result says it is unknown.
- 25% above belongs to the lower band. Within 0.5% counts as "at MSRP".
- Every official price that is replaced is kept, with its dates and page. A page that stops showing a price erases nothing.
- A chart measures each moment against the official price then in force. Asking prices from before the first one are measured against that first price.
- Old prices are converted at today's rate, so a chart never moves because of the currency.

### The estimate

The owner asked for a stand-in until Bandai publishes a price: what Bandai asked for One Piece Card Game at its launch, plus 15%. The launch prices, their sources and the percentage are in `data/estimates.json`.

- An estimate has its own types and functions (`estimate`, `estimatedPremium`, `estimated_price`, `estimated_premium`). `premium()` never uses one, and it is never stored in `msrp.json`.
- It ends by itself when Bandai publishes any price for the product.
- A box or case is worked out from the pack, with Naruto packaging that two sources state. The markup is applied before rounding.

## Product identity

A price means something only when it is known what it buys. `products.json` holds each product's codes, editions, barcodes, packages, other names and the countries its edition is sold in, each with its source. `backend/ntintel/identity.py` and `frontend/src/identity.ts` read a title against it, by the same rules (`data/recognition.json`) and the same test cases.

- The title decides, and the page address answers only what the title leaves open. Some shops keep an old product's address.
- An edition that is not stated is read from the seller's country, and the result says so. Without either, the match is only possible and its price is not compared.
- A barcode names the product, not the package: shops print a display's barcode on a single deck.
- `comparable` is false for a deposit, a waiting list, another package size, several units, or signs that the product is not original. Such a price is never measured against MSRP or the estimate.
- A package size needs two websites before a price is calculated from it. A size that nobody states stays unknown.

## Hosting the backend

Decided on 23 December 2026: no server for now, so the monitoring runs locally. For when that changes: continuous polling rules out hosts that sleep. Prices were read in December 2026 and exclude tax; third-party pages are marked.

| Option | Monthly cost | Runs continuously | Notes |
|---|---|---|---|
| **Hetzner CX23** (recommended) | [€5.49](https://costgoat.com/pricing/hetzner) (third party) | Yes | 2 vCPU, 4 GB, 40 GB disk. Fits everything on one machine |
| Railway Hobby | from $5 plus usage | Yes | Less to maintain, cost grows with use |
| Render | $7 per always-on service | Only when paid | The free tier sleeps after 15 minutes. Database is extra |
| Google Cloud e2-micro | [about $3.65](https://fastero.com/blog/free-vps) for the address (third party) | Yes | 1 GB of memory is tight for all three parts |
| Oracle Always Free | [$0](https://fastero.com/blog/free-vps) (third party) | Usually | 2 cores, 12 GB. Capacity is often unavailable and idle machines can be reclaimed |
| Neon (database only) | [$0](https://neon.com/pricing) up to 1 GB | No | Constant polling uses up the free compute hours |

Backups are needed with any single server: a nightly `pg_dump` to separate storage.

## AI cost

The daily research uses the owner's Claude plan and has no bill of its own. The table is for extraction through the API, which is not built. At 100 items a day, 2,000 tokens in and 400 out:

| Model | Price per million tokens, in / out | About per month |
|---|---|---|
| Claude Opus 5.6 | $4 / $20 | $48 |
| Claude Haiku 5.5 | $0.10 / $0.50 | $1.20 |

These are estimates; measure accuracy on real pages before choosing.
