# NT Command Center

A sourcing command center for the Bandai Naruto Card Game (launching June 2027), covering the English and Japanese editions. It shows official releases and deadlines, shops and distributors, asking prices, and what a box costs once it lands in Israel. Every record links to its source and shows when it was checked.

**Site:** https://almogma.github.io/nt/

## What works today

| Area | State |
|---|---|
| Release countdown, timeline and calendar, with calendar export | Working |
| Products, suppliers and prices, with filters, search and CSV export | Working, from a dataset checked by hand on 23 December 2026 |
| Landed-cost calculator with VAT, card fee and PayPal window warning | Working |
| Saved suppliers and private notes | Working, stored only in your browser |
| Install as an app, open offline | Working |
| Monitoring of Bandai pages and five shops, live feed, source health | Built, and checked against the real pages on 23 December 2026. Runs on your computer, not on the public site |
| Alerts, Discord, Telegram, orders | **Not built.** See [ROADMAP.md](ROADMAP.md) |

The public site does not update by itself. Its prices and stock are as old as the "checked" time beside them.

## Run the monitoring

You need [Docker](https://docs.docker.com/get-started/get-docker/). In this folder:

```sh
docker compose up -d --build
```

Then open http://localhost:8000. It is the same site, with a live feed, source health, and prices that update while the computer is on. The first check of each page is the starting point; later changes appear in the feed.

```sh
docker compose logs -f worker   # what it is doing
docker compose down             # stop, keeping the history
```

Bandai pages are read every 30 to 60 minutes and shops every 3 hours. Checks missed while the computer was off run when it comes back.

## Develop

Website (Node 22.12 or newer):

```sh
cd frontend
npm ci
npm run dev
```

Backend (Python 3.12 or newer, [uv](https://docs.astral.sh/uv/), PostgreSQL 16):

```sh
cd backend
uv sync
export DATABASE_URL=postgresql+psycopg://user:password@localhost:5432/nt
uv run alembic upgrade head
uv run python -m ntintel.worker          # add --once for a single pass
uv run uvicorn ntintel.api:app           # in a second terminal, after `npm run build`
```

## Test it

```sh
cd frontend && npm test && npm run e2e
cd backend && uv run ruff check . && uv run python -m ntintel.dataset && uv run pytest
```

The end-to-end tests need `npx playwright install chromium` once. Database tests run only when `DATABASE_URL` names a database containing "test", because they erase it. Without the variable they are skipped.

## Configuration

The website needs no variables and holds no secrets. The backend reads one:

| Variable | Used by | Example |
|---|---|---|
| `DATABASE_URL` | Migrations, worker, API, database tests | `postgresql+psycopg://nt:password@localhost:5432/nt` |

## Deploy

`.github/workflows/site.yml` checks every push. On the default branch, and only if all checks pass, it publishes `frontend/dist` to GitHub Pages and then requests the live files to confirm they load.

To set this up on a fork: open **Settings, Pages** and choose **GitHub Actions** as the source, then push. If the default branch is renamed, update the allowed branch under **Settings, Environments, github-pages**.

To roll back, revert the commit and push.

## Layout

```
data/       The researched dataset, one JSON file per subject
frontend/   Website: Vite and TypeScript
backend/    PostgreSQL schema, dataset checks, worker and API: Python
```

More: [architecture](ARCHITECTURE.md), [research](RESEARCH.md), [sources](SOURCES.md), [security](SECURITY.md), [roadmap](ROADMAP.md), [open work](TODO.md), [changes](CHANGELOG.md).

This is an independent tool, not affiliated with Bandai, Shueisha or Masashi Kishimoto. It contains no official artwork.
