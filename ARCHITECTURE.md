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

`cloud.py` reuses the fetcher, the page readers and the change rules of the local worker, without a database. Two files on the `live-data` branch carry everything from one pass to the next: `live.json`, which the site reads, and `state.json`. The branch keeps one commit, because the files hold their own history. If they cannot be read, the pass stops instead of starting over.

Both files are public, so they hold facts only: prices, stock status, addresses, product codes and fingerprints of lines. The text of a Bandai page goes only into the owner's own messages. A page whose terms bar publishing has `"publish": false` in `data/watch.json` and is left to the local copy.

A message that fails, or waits for quiet hours to end, is tried again for three days.

### How a finding travels in the local copy

1. The worker picks the source whose time has come (`source.next_run_at`), checks robots.txt and fetches the page.
2. A connector reads facts from it by fixed rules. `product_page` reads price and availability from the page's structured data. `official_page` reads the visible text. A page without the expected data is reported as failing, never guessed.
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

Personal data lives in local storage under `nt.`. `src/activity.ts` compares the data with a snapshot from the last visit to say what changed.

Visual identity: warm charcoal and orange, Dela Gothic One headings, and a kanji for each section. The red seal marks Bandai statements and nothing else. No official artwork is copied.

The PWA patterns (relative paths, network-first page, safe-area spacing, touch sizes) are reused from an earlier project by the same owner.

## Official prices and premiums

`data/msrp.json` has one record for each product, unit and regional Bandai site. `frontend/src/msrp.ts` measures asking prices against it for the pages, and `backend/ntintel/msrp.py` does the same for alerts. Both run the cases in `frontend/src/samples/premium_cases.json`, so change them together.

- A missing price stays missing. No price is estimated from another game or product.
- A price for another size is "calculated", and only with packaging that at least two sources state.
- The seller's country picks the region: `global` is the /en site, `asia` the two Asian sites. Bandai does not list countries for each site, so the Asian list in the code is our reading of its event and distributor pages. Another region's price is used only when the seller's own has none, and is marked `cross_region`.
- A Japanese edition is always measured against Japan's price.
- Tax is compared only when both sides state it. Otherwise the result says it is unknown.
- 25% above belongs to the lower band. Within 0.5% counts as "at MSRP".
- Old prices are converted at today's rate, so a chart moves only when the seller changes the price.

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

Extraction is planned for Phase 5, after a keyword filter. At 100 items a day, 2,000 tokens in and 400 out:

| Model | Price per million tokens, in / out | About per month |
|---|---|---|
| Claude Opus 5.6 | $4 / $20 | $48 |
| Claude Haiku 5.5 | $0.10 / $0.50 | $1.20 |

These are estimates; measure accuracy on real pages before choosing.
