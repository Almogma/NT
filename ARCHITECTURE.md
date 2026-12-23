# Architecture

## Two copies of one site

```
Public:  data/*.json ──build──> GitHub Pages ──> browser

Local:   Bandai, shops ──> worker ──> PostgreSQL <── API and site ──> browser at localhost:8000
         data/*.json ──────┘
```

The public site is static. The dataset is compiled into it, so it has no server to fail and nothing private to leak.

The local copy runs with Docker Compose. The website looks for an API at its own address; when one answers, it adds the live feed and replaces researched prices with current ones. Moving to a server later means running the same containers there, plus sign-in.

### How a finding travels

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
| Vite and TypeScript without a framework | Seven screens; small and fast on phones | React: more code to ship for the same screens |
| Hash routes (`#/prices`) | GitHub Pages cannot redirect unknown paths | |
| GitHub Actions for checks and deploys only | Its schedules can be delayed or dropped, so they are not used for monitoring | |

## Frontend

`src/main.ts` routes to one file per screen in `src/views/`. HTML is built with a tagged template (`src/html.ts`) that escapes every value, and the page's security policy blocks inline scripts. The service worker is network-first for the page, so an old copy is shown only when offline or after five seconds without an answer.

Visual identity: warm charcoal and orange, Dela Gothic One headings, and a kanji for each section. The red seal marks Bandai statements and nothing else. No official artwork is copied.

The PWA patterns (relative paths, network-first page, safe-area spacing, touch sizes) are reused from an earlier project by the same owner.

## Official prices and premiums

`data/msrp.json` has one record for each product, unit and regional Bandai site. `frontend/src/msrp.ts` measures asking prices against it for the pages, and `backend/ntintel/msrp.py` does the same for alerts. Both run the cases in `backend/tests/samples/premium_cases.json`, so change them together.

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
