# Effectiveness of the agents

Measured on 31 December 2026 from the run history, not from the documents.

| Agent | Planned | Measured | Output | Judgement |
|---|---|---|---|---|
| Whole pass | about 30 min | 403 runs: 401 good, 1 cancelled, 0 failed. Median 29.9 min, longest lately 33.8 | About 1,700 pages in 24 h | Needed. Good at running, weak in coverage of One Piece |
| Short pass | 3 min | 500 runs in 25 h. Median 3.0, one in ten over 5.8, longest 9.0 | Up to 32 awaited pages | Needed |
| Grading | each whole pass | Every pass | `intel.json` | Needed. Its rules were the main subject of this audit |
| Bot Worker | each minute | Running | 66 messages, 0 lost | Needed |
| Guard | each whole pass | Running | Faults to both channels | Needed. It did not see One Piece; now it does (MON-4) |
| Web research | every 6 h | 29 runs, all within a minute of plan, 5 to 15 min each | 27 published; by its own count 32 shops and 101 offers | Needed. The count is its own; nothing checks it |
| Shop search | every 3 h | On time | Finds through pull requests | Useful, overlaps with research: same files, and that lost work (MON-7, fixed) |
| Shop mail | every 5 h | On time | Private | Unique. Its limits are wording only (SEC-7) |
| Pulse | every 3 h | On time | **Nothing on record** | Redundant (MON-10). Stop it |

## Findings

| ID | Severity | What was wrong | Final |
|---|---|---|---|
| MON-1 | P1 | another product on the watched address becomes this product's price and a push alert | FIXED |
| MON-2 | P1 | One Piece is mostly not being watched, and nothing says so | FIXED |
| MON-3 | P1 | a captcha or maintenance page on Bandai's site is told as verified official news | FIXED |
| MON-4 | P1 | if One Piece's pass dies, nobody is told | FIXED |
| MON-5 | P2 | no backup, and one damaged file stops everything until a person repairs it | FIXED |
| MON-6 | P2 | a removed page (404/410) leaves the offer open for a week | FIXED |
| MON-7 | P2 | research that is refused is lost for hours, and nobody is told | FIXED |
| MON-8 | P2 | priority does not reach most pages | FIXED |
| MON-9 | P2 | Retry-After as a date is ignored | FIXED |
| MON-10 | P2 | the three-hour pulse agent has produced nothing on record | OPEN |
| MON-11 | P2 | clock running behind lets an older reading replace a newer one | FIXED |
| MON-12 | P3 | smaller ones | PARTIAL |
| RUN-1 | P1 | A refused save repeats the same Discord alert every three minutes | FIXED |
| RUN-2 | P1 | The bot still lists week-old readings as "In stock / can be ordered now" | FIXED |
| RUN-3 | P2 | The rule change is shown as today's market news | FIXED |
| RUN-4 | P2 | Incident `old` has no hysteresis on the median, and health messages have no cooldown | FIXED |
| RUN-5 | P2 | The data check fails this very branch, and one empty file turns it off | FIXED |
| RUN-6 | P3 | One machine with a clock ahead stops all passes until that time, silently | FIXED |
| RUN-7 | P3 | Mail edges | FIXED |
| RUN-8 | P3 | A live-data branch without the one-piece folder is not mended | FIXED |

## Is an agent really working around the clock?

- Monitoring and the bot: yes, by GitHub and Cloudflare. 29 of 403 runs came from GitHub's own clock; the rest from the chain that restarts itself.
- Research, shop search, mail: only at their hours, and only while the owner's plan allows it.
- "Ran" was not taken for "worked": live health says `degraded` for both games, and that is honest.

## Recommendations

1. Stop the pulse agent.
2. Give the shop search and the mail task a published count, so that silence can be told from success.
3. Keep research and shop search apart: each its own field.
4. No new agent is needed.
