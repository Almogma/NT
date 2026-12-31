# Production readiness scorecard

31 December 2026. **NOT READY: 78 of 100** (at the release: 51).

The score is a judgement of the auditor on the evidence in the other reports. It was not rounded up, and points were taken off for what could not be seen, not only for what is broken.

| Area | Weight | At the release | Corrected branch | What earned it | What is missing |
|---|---|---|---|---|---|
| Data accuracy | 20 | 11 | 16.5 | Reader, units, languages and stale data corrected; 0 problems in both data sets; 24 shops sampled without an invented number. | Few real shop pages could be read again from here (10). 109 of 204 One Piece sources and 44 of 174 Naruto sources fail live. Some records wait for a person or a second source (SUP-9, SUP-16, PRC-11). |
| Supplier and transaction | 15 | 7 | 12 | "Verified" means passed every check: 185 became 19. Payment is judged per offer. Open signs hold recommendations. | Changed bank accounts, contacts and names cannot be detected (SUP-15). SUP-9 waits for a person. |
| Opportunity engine | 15 | 6 | 12 | Every path that was found by which an absurd price, a risky shop or missing data ranks high is closed. 23 of 23 mutants of the gates die. | No historical proof that a grade predicts anything (OPP-9). No offer has ever reached Strong, so the top grades were only tried on test cases. |
| Financial | 10 | 5.5 | 8.5 | 4,242 live ways and 45,142 random purchases against an independent calculator: 0 differences. | Duty rate for cards unknown. Two limits and the resale rule rest on secondary sources. Redbox tariff could not be read. |
| Monitoring | 10 | 6 | 7 | Backup, refusal of damaged saves, a guard for each game, honest incidents. | Live coverage is poor for One Piece. A median of 30 minutes between whole passes misses quick sell-outs. If GitHub and the Worker both stop, nobody is told. |
| Security and privacy | 10 | 4 | 6.5 | The gate now checks content on every branch. No key, order or supplier letter is exposed. | SEC-2 and SEC-4 (P1) are open and need the owner. SEC-7 rests on wording. |
| Integration | 5 | 2.5 | 3 | Telegram, GitHub, Bandai, rates and two news feeds are proven. | Discord is not confirmed. The new bot code has never run against Telegram, Discord or D1. eBay and social networks are not connected. |
| Architecture | 5 | 3.5 | 4 | Fits the size; one rule of the ranking now has one place on each side. | Site and backend still hold twins of some rules. The supplier file is one piece (UX-13). |
| Automated testing | 5 | 3 | 4.5 | Backend 891 to 1,226 tests, frontend 629 to 851, browser tests in both games. | Bot and Discord are tested against stand-ins only. |
| UI and UX | 5 | 2.5 | 4 | One meaning for each count; long pages cut; charts fit; accessibility checks pass. | 6 to 8 seconds to the heading on a slow phone. Pages overlap. No screen reader, Safari or real phone was tried. |
| **Total** | **100** | **51** | **78** | | |

## Release gates

| Gate | Result | Why |
|---|---|---|
| 0 open P0 | PASS | 12 found, 12 fixed. The four that were live (SUP-1, LND-1, LND-2, UX-1) were live until the merge on 31 December, 11:57 UTC. |
| 0 open P1 | **FAIL** | SEC-2 and SEC-4 open; OPP-9 and SUP-9 partly. |
| Financial calculations validated | PASS with limits | Independent calculator, 0 differences. Unknown costs are named, not guessed. |
| Security validated | **FAIL** | SEC-4 needs settings of the owner. SEC-7 is not enforced. |
| Suppliers and availability sampled | PARTIAL | 24 shops and 10 product pages compared. Most shop pages could not be read from this network, and that was not circumvented. |
| Integrations tested end to end | **FAIL** | Old code: Telegram proven. New code: tested against stand-ins. Discord: no confirmed delivery yet. |
| Delivery of alerts verified | PARTIAL | Telegram: 66 sent with Telegram's own ids, 0 lost. The corrected Worker has not been uploaded. |
| Recovery from failure tested | PASS on copies | Damaged, missing and shrunken files, refused saves, stopped passes, dead pages. Not rehearsed on the live system. |
| Regression passes | PASS | See REGRESSION_TEST_REPORT.md. |
| Score of at least 95 | **FAIL** | 78. |

## Why it is not ready

1. Two serious points need the owner and no code can close them: a private detail in the public history (SEC-2), and GitHub settings that protect the secrets and the default branch (SEC-4).
2. The corrected bot has never sent a message to the real Telegram or Discord. Sending tests to live subscribers was forbidden, so this can only be seen after the upload.
3. The ranking has no historical proof. The history is nine days old.
4. Live monitoring misses about half of the One Piece sources, because shops refuse GitHub's addresses.

## What "not ready" means here

2.0 was already live, by the owner's choice. The corrected code was safer than it in every area measured, so it was released on 31 December with the owner's approval although it does not reach the bar. The score is from before that release. "Not ready" says that the product may not yet be trusted without a look at the shop's page before paying.

## What would raise the score

| Step | Who | About |
|---|---|---|
| Merge, watch one whole pass, upload the Worker, see one real push and one Discord id | Owner's yes, then the project | +4 to 6 |
| The four GitHub settings in SECURITY.md, and a decision on the history | Owner | +2 to 3 |
| Drafts only for the mail task | Owner | +1 |
| 60 to 90 days of history, then a real test of the grades | Time | +2 to 3 |
| A second source for pack counts, duty rate from customs | Research, owner | +1 to 2 |
| Supplier data in parts, for slow phones | Development | +1 |

These steps together end near 90. The bar of 95 also needs far better coverage of One Piece, which depends on the shops.
