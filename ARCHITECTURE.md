# Architecture

## Today

```
data/*.json ──build──> website on GitHub Pages ──> browser (saved items stay here)
     │                                              └──> frankfurter.dev exchange rates
     └──load──> PostgreSQL (schema ready, not hosted)
```

The site is static. The dataset is compiled into it, so it has no server to fail and nothing private to leak.

## From Phase 2

```
shops, Bandai, APIs ──> worker ──> PostgreSQL <──> API ──> website (after sign-in)
                          └──> notifications (Phase 3)
```

The worker, API and database run together on one small server. The public site stays on GitHub Pages and keeps working when the server is down.

### How a finding travels

1. A connector fetches a source and stores the raw response in `raw_item`, keyed by content hash. An unchanged page stops here.
2. Extraction writes candidate facts to `extraction`. Rules run first. A model is used only where the source allows it (`source.ai_allowed`).
3. Accepted facts become `offer_observation` rows. Observations are only ever added, so price history comes for free.
4. New or changed offers create an `opportunity`, which alert rules match against.

### Rules the database enforces

- A record cannot be marked verified without primary evidence. A deferred trigger checks this at commit.
- A source cannot be enabled until its terms have been reviewed.
- Money is a whole number of minor units plus a currency, never a float.

The full schema is `backend/migrations/0001_core.sql`.

## Choices

| Choice | Why | Rejected |
|---|---|---|
| PostgreSQL | Constraints, JSON and full-text search in one place, and it can schedule the work | SQLite: one writer. Redis: a second service with no need yet |
| SQLAlchemy 2, Alembic | Typed, standard, versioned schema changes | |
| FastAPI (Phase 2) | Async, typed, documents itself | Django: its admin and templates would go unused |
| One worker process that polls `source.next_run_at` | A few hundred checks an hour do not need a broker | Celery with Redis: two more services to run |
| Server-sent events (Phase 2) | The feed flows one way and reconnects by itself | WebSockets: two-way, not needed |
| Vite and TypeScript without a framework | Seven screens; small and fast on phones | React: more code to ship for the same screens |
| Hash routes (`#/prices`) | GitHub Pages cannot redirect unknown paths | |
| GitHub Actions for checks and deploys only | Its schedules can be delayed or dropped, so they are not used for monitoring | |

## Frontend

`src/main.ts` routes to one file per screen in `src/views/`. HTML is built with a tagged template (`src/html.ts`) that escapes every value, and the page's security policy blocks inline scripts. The service worker is network-first for the page, so an old copy is shown only when offline or after five seconds without an answer.

Visual identity: warm charcoal and orange, Dela Gothic One headings, and a kanji for each section. The red seal marks Bandai statements and nothing else. No official artwork is copied.

The PWA patterns (relative paths, network-first page, safe-area spacing, touch sizes) are reused from an earlier project by the same owner.

## Hosting the backend

Not chosen yet. Continuous polling rules out hosts that sleep. Prices were read in December 2026 and exclude tax; third-party pages are marked.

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
