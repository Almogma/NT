# TCG MA 2.0: independent audit

31 December 2026. Baseline: commit `a8dc354`, the release of 2.0 that is live. Corrected on branch `review/tcg-ma-2.0-production-hardening`.

## Verdict

**NOT READY** at 78 of 100. The order asks for at least 95 and for no open P1.

2.0 went live with errors that could have misled a buyer. All 12 P0 and 54 of 58 P1 defects are fixed on the branch. The reasons that remain are listed in [PRODUCTION_READINESS_SCORECARD.md](PRODUCTION_READINESS_SCORECARD.md).

**The corrections are live** since 31 December, with the owner's approval: see "After the release" below. The verdict stays.

## How it was done

1. Ten reviewers worked apart, each on one area, with orders to break it: prices, suppliers, opportunities, costs, monitoring, alerts, security, design, data. The tenth, integration, was done by the lead auditor. 132 of 419 requirement rows held at the first look.
2. The defects were corrected, each with a test.
3. Four reviewers attacked the corrections. They found 42 more defects, some of them caused by the corrections.
4. After a second correction, one reviewer who had written none of it attacked again: of 13 P0 and P1 rows 11 were closed and 2 partly, and 3 new P1 appeared. These were corrected too. **That last correction was tested by its author and not attacked again.**
5. The new code was replayed on copies of the live data, and the live site was read. Nothing was sent, bought or changed outside this branch.

## Defects

| Severity | Found | Fixed | Partly | Open | Accepted |
|---|---|---|---|---|---|
| P0 | 12 | 12 | 0 | 0 | 0 |
| P1 | 58 | 54 | 2 | 2 | 0 |
| P2 | 75 | 66 | 8 | 1 | 0 |
| P3 | 27 | 21 | 4 | 1 | 1 |

Every one is in [DEFECT_REGISTER.md](DEFECT_REGISTER.md).

## Requirements

| Status | First look | After the corrections |
|---|---|---|
| VERIFIED | 132 | 230 |
| PARTIAL | 200 | 155 |
| BROKEN | 24 | 1 |
| MOCKED | 0 | 0 |
| MISSING | 27 | 22 |
| UNVERIFIABLE | 30 | 5 |
| BLOCKED | 6 | 6 |

Every row is in [REQUIREMENTS_TRACEABILITY.md](REQUIREMENTS_TRACEABILITY.md).

## Before and after

Live data of 31 December, same moment, old code against new.

| What | 2.0 as released | Corrected |
|---|---|---|
| "Verified" shops on the home page | 185 | 19 that passed every check |
| Shops at 70 or more | 170 | 159 |
| Open offers, Naruto | 50, of them 10 read over 24 h ago | 40, the rest marked "was open" |
| Open offers, One Piece | 148, of them 80 older | 68 |
| "Price per box now", NT-01 English | ₪332 to 1,943, with sold-out offers | ₪433 to 1,272 |
| Price 60% or 90% too low at a trusted shop | Critical, pushed | Held, no push, waits for a person |
| Shop with bank transfer only | Could be Hot and pushed | Never Hot, never pushed |
| Door sums against an independent calculator | 94 of 20,000 differ | 0 of 45,142 |
| Ways that looked complete but lacked a cost | 5 offers | 0; the missing part is named |
| Budget plans against brute force | 29 of 16,000 differ | 0 |
| Analyst: the ten questions of the order | 3 answered rightly | 10, in both languages |
| One malformed event in the bot's queue | Stops all alerts, silently | Set aside and counted |
| Lost or damaged history | Starts from zero | Restored from a 14-day backup |
| Stores page on a phone | 59,262 elements | 4,142 |
| Backend tests | 891 | 1,226 |
| Frontend tests | 629 | 851 |

No offer was graded Strong or higher, before or after. None was invented to fill the list.

## After the release

31 December 2026, UTC.

| Step | Time | Seen |
|---|---|---|
| Merge, `ca49bf7` | 11:57 | All checks passed again on the merged commit |
| Site | 12:10 | 10 screens in each game on a phone: no script error, no page wider than the screen |
| First whole pass | 12:31 | `live-data-backup` made. 20 shops passed every check. One push: the expected note on unread One Piece pages. No offer push from the change of rules |
| Bot, version `2f92cb0e` | 12:49 | Runs each minute, nothing waiting or stuck, 0 dead |
| New fields of `/health` | 12:58 | The guard read the new bot: 4 sent in 24 h, 0 waiting, 0 failed, no fault. It does not store the other new fields, so those were not seen themselves |

**Not seen yet:** a new message with the line on payment, allocation and time, and a Discord message with a kept id. No news was due, and no test was sent. The first two runs of the new bot used 26 and 37 ms of processor time and the next two 9 ms; the free plan names 10 ms, and none was stopped.

## Remaining limitations

- **SUP-9** (P1): Complaints known to be about other goods hold nothing; allocation risks count by the reviews behind them. One listing (cdjapan) waits for a person to read the evidence.
- **OPP-9** (P1): The backtest used later knowledge and was deleted. In its place: a hand-made order, a property test (hot implies a passing grade) and a test that an unknown never gains. This is no historical validation; the history is too short for one.
- **SEC-2** (P1): A check in CI refuses new commits of that kind. Removing the old ones means rewriting public history, which is the owner's decision.
- **SEC-4** (P1): The four steps are in SECURITY.md. The first goes together with a small change of two workflows, or the alerts stop.
- **PRC-7** (P2): Moves under 1% are no news. Shops that convert currency are not marked as such.
- **PRC-11** (P2): The home table says "n of m listings". Pack counts still need a second source, so none was marked confirmed.
- **SUP-15** (P2): New sign: an old story at a new address without an independent source. A changed contact, bank account or company name cannot be detected from what is stored.
- **OPP-14** (P2): Fixed for words. A disabled buy button on a page without such words is still not noticed.
- **LND-11** (P2): VAT is read from one rule; rules carry valid_from and valid_to, and the data check demands exactly one of a kind per day; the 72-hour rule was added. Still from secondary sources: the $75 limit, the $1,000 commercial limit, resale.
- **MON-10** (P2): Nothing was changed: the pulse agent is a scheduled task of the owner. Recommendation: stop it, because the live monitoring does its work.
- **SEC-7** (P2): Limits written in ACCOUNTS.md. Enforcing them means drafts only, or approval per message, in the task's settings: the owner's choice.
- **UX-13** (P2): Far less drawing, and longer time limits for the live files (10 to 30 seconds). The supplier data (about 369 KB compressed) is still one piece, so the first load on a slow phone still takes 6 to 8 seconds.
- **GATES-5** (P2): An unknown share of one-star reviews counts as the most the average allows. In a few shapes a score can still rise when a weak part becomes unknown.
- **SUP-16** (P3): Two shops corrected from evidence on file. The third (the-uncommon-shop) was not, because its page could not be read.
- **OPP-15** (P3): The scoring was reordered under OPP-6 and GATES-4, and this sensitivity study was not repeated afterwards. No threshold is known to be wrong; it is unknown which ones are idle now.
- **MON-12** (P3): A run is partial only above 25% failed pages, and the publishing groups were fixed. Offers without a watch and shops without a decision are data work and remain.
- **ALR-15** (P3): 120 drawings added; open One Piece pairs without a picture: 59 to 15 (decks, which are not pushed).
- **R3-5** (P3): The stale wording is fixed. Two questions are still refused with a reason that does not fit ("Which Greek store..." and the price of "two boxes" in Hebrew). No wrong answer is given.
- 22 sub-requirements are missing, among them: alerts on a change of allocation, budget filters by region and by variety, print runs, supplier credits, a sign for unreasonable deposits.
- A box that opens and sells out between two readings is missed.
- A complaint that research files as slow post, though the order never came, does not hold an offer.
- What the ranking calls too low has a cost: a real bargain of 40% waits until a person looks.

## Assumptions that were not verified

- That the shops' pages say today what was stored: most refuse this network.
- $75 as the limit without tax since 1 June 2026, $1,000 as the commercial limit, and the rule on resale: secondary sources agree, no official page could be read.
- That ShipMyCards delivers to Israel: it does not say so. The app says it is unconfirmed.
- That Telegram and Discord answer the new code as their documentation says.
- That the live private database holds what its schema says: it was not opened.

## External dependencies

| Dependency | If it fails |
|---|---|
| GitHub Actions | No readings. The Worker tells within the hour; the site shows its age |
| Cloudflare Worker and D1, free plan | No Telegram. The guard tells on Discord |
| Shops' pages | The offer keeps its last state and is called old after 24 h |
| frankfurter.dev | The last sound rates stay, with their date; a note after 3 days |
| Bandai's site | No official news; a broken page is not news |
| Claude's scheduled tasks | No new research; monitoring goes on |

## Deployment

1. The owner agrees. The checks on the branch are green.
2. Merge the pull request. The site is up about 20 minutes later.
3. The next whole pass (about 30 minutes) creates `live-data-backup` and marks its changes "our own rules changed". Expected: one health message on unread One Piece pages, and no offer pushes caused by the rules.
4. Only then upload the Worker: in `frontend`, `npm run build:bot`, then `npx wrangler deploy dist-bot/worker.js --no-bundle -c telegram/wrangler.jsonc`.
5. Check: `#/command`, `#/agents?tab=health`, the Worker's `/health`, and the first real push and Discord round-up.
6. The owner's four steps in [SECURITY.md](../SECURITY.md).

## Rollback

- **Site and monitoring:** revert the merge commit and push. The old code reads the new files; this was tried on copies in both games. Expect one repeated message on a shop that the old rules call credible.
- **Worker:** go back to the version before in Cloudflare, Deployments. The old one does not know the new states of a delivery (`unsure`, `perhaps`); rows that wait in them are not sent again.
- **History:** `live-data.sh restore` brings back a day of the last 14. If `live-data` is gone altogether, a pass stops instead of starting from zero, unless `NT_FIRST_PASS=true` is set on purpose.
- **Deals in the four new stages:** see PLATFORM.md.

## Reports

[Defects](DEFECT_REGISTER.md) · [Requirements](REQUIREMENTS_TRACEABILITY.md) · [Data](DATA_INTEGRITY_REPORT.md) · [Security](SECURITY_AUDIT.md) · [Opportunities](OPPORTUNITY_ENGINE_VALIDATION.md) · [Money](FINANCIAL_CALCULATION_VALIDATION.md) · [Integrations](INTEGRATION_VERIFICATION.md) · [Agents](AGENT_EFFECTIVENESS_REPORT.md) · [Performance](PERFORMANCE_REPORT.md) · [Tests](REGRESSION_TEST_REPORT.md) · [Scorecard](PRODUCTION_READINESS_SCORECARD.md)
