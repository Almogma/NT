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
| Database schema and dataset loader | Working and tested, not hosted anywhere |
| Automatic monitoring, live feed, alerts, Discord, Telegram | **Not built.** See [ROADMAP.md](ROADMAP.md) |

Nothing updates by itself yet. Prices and stock are as old as the "checked" time beside them.

## Run it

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
uv run python -m ntintel.load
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
| `DATABASE_URL` | Migrations, loader, database tests | `postgresql+psycopg://nt:password@localhost:5432/nt` |

## Deploy

`.github/workflows/site.yml` checks every push. On the default branch, and only if all checks pass, it publishes `frontend/dist` to GitHub Pages and then requests the live files to confirm they load.

To set this up on a fork: open **Settings, Pages** and choose **GitHub Actions** as the source, then push. If the default branch is renamed, update the allowed branch under **Settings, Environments, github-pages**.

To roll back, revert the commit and push.

## Layout

```
data/       The researched dataset, one JSON file per subject
frontend/   Website: Vite and TypeScript
backend/    PostgreSQL schema, dataset checks and loader: Python
```

More: [architecture](ARCHITECTURE.md), [research](RESEARCH.md), [sources](SOURCES.md), [security](SECURITY.md), [roadmap](ROADMAP.md), [open work](TODO.md), [changes](CHANGELOG.md).

This is an independent tool, not affiliated with Bandai, Shueisha or Masashi Kishimoto. It contains no official artwork.
