# TCG MA

A sourcing command center for the Bandai Naruto Card Game (launching June 2027), covering the English and Japanese editions, in English and Hebrew. It shows official releases and deadlines, shops and distributors, asking prices, and what a box costs once it lands in Israel. Every record links to its source and shows when it was checked.

**Site:** https://almogma.github.io/NT/

## What works today

| Area | State |
|---|---|
| Command Center with a countdown, the next step, and what changed since your last visit | Working |
| Products, timeline, calendar with export, world map with filters | Working |
| Suppliers and prices, with filters, comparison, search and CSV export | Working, from a dataset checked by hand in December 2026 |
| Supplier verification reports and credibility scores ([method](CREDIBILITY.md)) | Working. Most stores have too little independent evidence for a score yet |
| What a customer account opens at each store ([method](ACCOUNTS.md)) | Working for the stores checked so far. The rest are listed as not checked |
| Asking prices measured against Bandai's official price | Working where Bandai has published one. For the rest, an estimate from One Piece launch prices, marked as an estimate |
| Social posts and channels | Working from research. Channels are not read automatically without a key |
| Landed-cost calculator with VAT, card fee and PayPal window warning | Working |
| Verified stores: only shops that sell to regular customers and pass every condition, a phishing and fraud check of the site among them | Working. Sites are checked in turns, and a shop that was not checked is not listed |
| Questions in Hebrew or English, answered from the records with their sources | Working. No model writes the answers |
| Analytics of stores, prices, availability and your own deals | Working. Trends need more days of data |
| Letters to suppliers in six languages, with your own templates | Working. The site never sends them |
| Watchlist, deals and allocations, collection, private notes, blocked stores, backup | Working, stored only in your browser |
| Purchase planning, quote inbox, exposure to each supplier, scenarios and backups on a private page ([method](PRIVATE.md)) | Built. The records stay under the owner's Claude account |
| Install as an app, open offline | Working |
| Scheduled monitoring of Bandai's pages in four regions and 23 shops | Built. Runs on GitHub with no server, about every 30 minutes once the [timer](#the-timer) is set |
| Alerts by Telegram, Discord, email and browser push, with rules and quiet hours | Built. Each needs a key from you: [setup, in Hebrew](ALERTS.md) |
| Opportunity scores and life cycle, change history, freshness of every record, daily and weekly reports | Built |
| Daily research on the web by Claude, published only after every check passes | Built. It starts from a scheduled task in the owner's Claude account and uses that plan's quota |
| The owner's orders behind a password ([method](ORDERS.md)) | Working. They are kept outside this repository and the site |
| The same monitoring in a private database, plus one more shop | Working, on your computer |
| Reading Discord and Telegram channels, sending the site's own notes to other devices without a file | **Not built.** See [ROADMAP.md](ROADMAP.md) |

Scheduled checks are not real time: shops are read about every hour and a half, and GitHub can start a run late or skip one.

## Scheduled monitoring

See [Live stock](LIVE_STOCK.md) for the inventory dashboard, optional priority checks and private Telegram alerts.

`.github/workflows/monitor.yml` runs on the default branch. Each pass reads the pages that are due, publishes `live.json` to the `live-data` branch, and sends alerts. To run a pass by hand:

```sh
cd backend
uv run python -m ntintel.cloud /tmp/live   # reads the real pages; sends only if a channel's variables are set
```

## The agents

| | Monitoring | Research |
|---|---|---|
| What runs it | GitHub Actions, `monitor.yml` | A scheduled task in the owner's Claude account, every six hours. Each run searches other places, listed in [research/places.json](research/places.json) |
| What it does | Reads the reviewed pages, ranks opportunities, logs changes, writes the daily report, sends alerts | Follows [research/AGENT.md](research/AGENT.md): searches, reads pages again, adds and corrects records. A second, short task follows [research/PULSE.md](research/PULSE.md) every three hours: it judges what changed for Naruto, tells the owner, and changes no data |
| Run now | [Monitor](https://github.com/Almogma/NT/actions/workflows/monitor.yml), **Run workflow** | [Scheduled tasks](https://claude.ai/code/scheduled), **Run now** |
| Pause | **Disable workflow** on the same page | Switch the task off, or set `research.paused` in `data/agent.json` |
| Cost | None, for a public repository | Part of the Claude plan's quota |

`data/agent.json` holds what the owner may tune: weights and limits of the score, countries, languages, keywords, kinds of source and the hours. Neither agent depends on anyone's computer or on an open website.

The report is written by the first pass after `report.daily_at`. To write it again, run **Monitor** with **Write today's report now**. The weekly report comes on Sunday at the same hour.

### The timer

GitHub's own schedule is not reliable for a young repository, so each pass also starts the next one. The wait between them is set once, by the owner: **Settings, Environments, monitor-timer**, tick **Wait timer**, enter `25` and save. GitHub made the environment itself on the first pass. Then run **Monitor** by hand to start the chain. Without the timer nothing breaks: the passes come only when GitHub's schedule fires or someone runs them.

## Run the monitoring on your computer

You need [Docker](https://docs.docker.com/get-started/get-docker/). In this folder:

```sh
docker compose up -d --build
```

Then open http://localhost:8000. It is the same site, with a live feed, source health, and prices that update while the computer is on. The first check of each page is the starting point; later changes appear in the feed.

```sh
docker compose logs -f worker   # what it is doing
docker compose down             # stop, keeping the history
```

Bandai pages are read every 30 to 60 minutes and shops about every hour and a half. Checks missed while the computer was off run when it comes back.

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
cd frontend && npm test && npm run e2e   # most browser tests use the fixed copy of the data in e2e/data
cd backend && uv run ruff check . && uv run python -m ntintel.dataset && uv run pytest
```

The end-to-end tests need `npx playwright install chromium` once. Database tests run only when `DATABASE_URL` names a database containing "test", because they erase it. Without the variable they are skipped.

## Configuration

The website needs no variables and holds no secrets. The channels' secrets are listed in [ALERTS.md](ALERTS.md). The local copy reads one variable:

| Variable | Used by | Example |
|---|---|---|
| `DATABASE_URL` | Migrations, worker, API, database tests | `postgresql+psycopg://nt:password@localhost:5432/nt` |

## Deploy

`.github/workflows/site.yml` checks every push. A pull request is checked by itself only when it comes from a fork. On the default branch, and only if all checks pass, it publishes `frontend/dist` to GitHub Pages and then requests the live files to confirm they load.

To set this up on a fork: open **Settings, Pages** and choose **GitHub Actions** as the source, then push. If the default branch is renamed, update the allowed branch under **Settings, Environments, github-pages**.

To roll back, revert the commit and push.

## Layout

```
data/       The researched dataset, one JSON file per subject
games/      The other card games: their data, icons and the list of games
frontend/   Website: Vite and TypeScript
orders/     The service that keeps the owner's orders behind a password: its code only
account-desk/  The private accounts page: its code only, never its data. The purchasing screens on it are in frontend/desk/
backend/    PostgreSQL schema, dataset checks, worker and API: Python
```

More: [the whole platform on one page](PLATFORM.md), [architecture](ARCHITECTURE.md), [more than one card game](GAMES.md), [store accounts](ACCOUNTS.md), [private purchasing page](PRIVATE.md), [orders behind a password](ORDERS.md), [research](RESEARCH.md), [sources](SOURCES.md), [security](SECURITY.md), [lasting history](HISTORY.md), [roadmap](ROADMAP.md), [open work](TODO.md), [changes](CHANGELOG.md), [independent audit](audit/AUDIT_REPORT.md).

This is an independent tool, not affiliated with Bandai, Shueisha or Masashi Kishimoto. The official pictures belong to their rights holders and were all chosen by the owner: the logo of each game in the header and app icon (`frontend/src/logo.ts`), the Naruto poster at the top of the Command Center (`frontend/src/cover.ts`) and one picture for each set, with its source in the game's `sets.json`. They are shown with a copyright line. Bandai's sites do not allow copying without permission, so a picture is removed when a rights holder asks: set its `picture` to null and our own drawing comes back.
