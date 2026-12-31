# TCG MA 2.0: how the parts fit, and what is ready

The rules behind grades, scores and events are in [INTELLIGENCE.md](INTELLIGENCE.md), the monitoring in [ARCHITECTURE.md](ARCHITECTURE.md), the bot in [TELEGRAM.md](TELEGRAM.md) and the rules of safety in [SECURITY.md](SECURITY.md). This page is the map.

## The whole system

```mermaid
flowchart LR
  shops[Shop pages, Bandai pages, feeds] -->|polite reading| monitor
  web[Web search and pages] --> research
  subgraph GitHub
    monitor[monitor.yml, about every 30 min] --> live[(branch live-data)]
    quick[quick.yml, started every 3 min] --> live
    research[Research runs] -->|data only, after all checks| data[(data/ on the default branch)]
    data --> monitor
    data --> site[site.yml: checks, build, deploy]
  end
  site --> pages[Public site]
  live --> pages
  live --> worker[Cloudflare Worker tcg-ma-bot]
  worker --> telegram[Telegram]
  live --> history[Worker and database tcg-ma-history]
  monitor -->|asks /health| history
  worker -->|starts| quick
  monitor --> discord[Discord]
  monitor -->|asks /health| worker
  owner((Owner)) --> pages
  owner --> private[(Private page: orders, quotes, letters)]
```

Nothing here buys, reserves or pays. Orders are placed by the owner, by hand.

## What the files hold

| Where | What | Kept |
|---|---|---|
| `data/*.json` | Researched facts, each with its link and date | In Git, with history |
| `data/intelligence.json` | Weights and limits of the grades and scores, with a version | In Git |
| `live-data`: `live`, `opportunities`, `changes`, `market`, `evidence/` | What the monitoring read | One commit, replaced on each pass. `live-data-backup` holds a copy of each of the last 14 days |
| `live-data`: `intel.json`, `profiles.json` | Grades, events, reviews, allocations, health; seven scores and signs of each supplier | Made again on each pass from the files above |
| `live-data`: `outbox.json`, `cards.json`, `health.json` | What the bot sends and shows | 3 days of events |
| D1 `tcg-ma-history` | Every grade given and every change read, for good ([how](HISTORY.md)) | Never deleted |
| Worker's D1 | Queue, delivery states, friends, settings | On Cloudflare's free plan |
| The browser | Watchlist, deals, review decisions, settings | Only on that device, with a backup file |
| Private claude.ai page | Orders, payments, quotes, letters | Only its owner can open it |

A pass goes: read pages, compare with the last reading, identify the product, rank, grade, write the files, queue the events, send. The bot checks each event against the newest cards before it sends: an offer that closed meanwhile, or that nobody confirmed for 12 hours, is not sent.

## Agents

| Agent | Starts | Reads | May write | Cannot |
|---|---|---|---|---|
| Monitoring (`cloud.py`) | About every 30 min | Pages in `data/watch.json` whose terms allow it | `live-data` | Touch `data/`, sign in, open a cart |
| Short pass (`quick.yml`, `cloud.py`) | Every 3 min by the Worker | Of each game up to 16 awaited pages on Shopify and 16 elsewhere | `live-data` | Count as a whole pass |
| Grading (`intel.py`) | In each whole pass | The files of that pass | `intel.json`, `profiles.json` | Lift an offer over a doubt because it is cheap |
| Bot Worker | Every minute | `live-data` | Telegram, its own D1 | Say "sent" before Telegram accepted |
| History Worker | Every 15 minutes | `ledger.json` on `live-data` | Its own D1 | Delete or change what it kept |
| Guard (`guard.py`) | In each whole pass | The Worker's `/health` and when each other game was last read | Telegram and Discord, when the bot is silent or a game stopped | |
| Web research (Claude) | Every 6 hours | Search and pages not in `research/closed.json` | Data files, through `publish-research.yml` | Change code, limits or the list of watched pages |
| Shop search (Claude) | Every 3 hours | The same | Data, through review | The same |
| Pulse (Claude) | Every 3 hours | What changed | One message to the owner | Change the repository |
| Shop mail (Claude) | Every 5 hours | Card mail only | Questions to shops, notes on the private page | Order, pay, promise, give personal details |

An agent works around the clock only where the table says when it starts. The site itself shows the last pass and calls itself healthy only when it reads, processes, checks and sends.

## Security, as checked on 31 December 2026

| Area | State |
|---|---|
| Secrets | None in the repository or its built files. They live in GitHub and Cloudflare secrets, and only the sending step gets them |
| Private data | Not on the public site. Orders open through a service that checks the password on its side and limits tries |
| Scripts | A content policy allows the site's own files only. Every outside text is escaped, every outside link must be `https` |
| Dependencies | Locked and audited on each push. No known hole in the frontend's packages |
| Browser storage | Deals and decisions in the browser are open to whoever uses the same browser profile |
| History | `live-data` keeps one commit, with a copy of each of the last 14 days on `live-data-backup`. Beyond that, old readings are in `evidence/` (40 of each fact), `archive/` (all logged changes) and the [lasting history](HISTORY.md) |

**If more is needed.** Sign-in with deals on every device fits Cloudflare D1 behind a Worker, which already runs the bot. The free plan holds 5 GB and 100,000 written rows a day; the paid one starts at $5 a month. It is not done, because it changes where private data lives, and that is the owner's decision.

## Limits, said plainly

An independent audit of 31 December 2026 calls the platform [not ready](audit/PRODUCTION_READINESS_SCORECARD.md) as a tool to trust without a look at the shop's page.

- Shops are read by polling. A box that opens and sells out between two readings is missed.
- 34 of 173 pages refuse GitHub's addresses. They are not read from elsewhere, because that would get around the refusal.
- Until Bandai publishes a price for the Naruto cards, the reference is our estimate, and no offer can reach the highest grade.
- Market figures are asking prices. Completed sales are not available without an account at a marketplace that allows it, so none are shown.
- Instagram, Facebook, X and eBay have no working connection. What is missing for each is in [SOCIAL.md](SOCIAL.md) and [EBAY.md](EBAY.md).
- A budget plan compares costs. It does not promise an allocation, a future price or a profit.
- Review decisions stay in one browser and do not change the shared data.

## Going live, and going back

The work is on `feature/tcg-ma-2.0-intelligence-platform`. Every push to the default branch goes live.

1. Merge the default branch into the feature branch and let `site.yml` pass on the pull request.
2. Merge the pull request. `site.yml` checks again and deploys the site. The next whole pass writes `intel.json` and `profiles.json`. Until then the site works as before, without the new blocks.
3. Upload the Worker again, for the check before sending and the class in the full card. The old one keeps working with the new files.
4. Look at `#/command`, `#/agents?tab=health` and one push.

**Back:** revert the merge commit on the default branch and push. The old site ignores the two new files. The Worker's earlier version is one press away in Cloudflare, under Deployments. Browsers keep their data. One exception needs care: the deals page of the old site cannot show the four new stages (awaiting a reply, quote received, ready for review, ordered). If a deal already stands at one of them, keep the stages in `frontend/src/mine.ts` and `messages/crm.ts` when reverting the rest.
