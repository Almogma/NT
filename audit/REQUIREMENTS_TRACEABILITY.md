# Requirements traceability

Each requirement of the original order for TCG MA 2.0 (sections 2 to 25), one row for each sub-requirement. 441 rows: 419 from the ten reviews and 22 for sections 22, 24 and 25.

| Status | First look | After the corrections |
|---|---|---|
| VERIFIED | 132 | 230 |
| PARTIAL | 200 | 155 |
| BROKEN | 24 | 1 |
| MOCKED | 0 | 0 |
| MISSING | 27 | 22 |
| UNVERIFIABLE | 30 | 5 |
| BLOCKED | 6 | 6 |

The 22 added rows were judged once, at the end: 14 VERIFIED, 8 PARTIAL.

**How a final status was reached**

- **VERIFIED**: seen to work with real data or in a test that attacks it. For a corrected point, it means verified on the branch before its release on 31 December. Rows that say "not live yet" describe the bot before 12:49 UTC of that day; its first real message is still to be seen.
- A row moved up only if everything the reviewer missed was corrected and tested. A row with any other gap stayed PARTIAL.
- **PARTIAL** also covers what is built and tested but was never seen with the real service. No row is MOCKED: no screen showed invented data as real.
- The same requirement can stand in two rows, because two reviewers looked at it from two sides.
- "Evidence" is what the first reviewer saw. "State now" is the end of the audit.


## 2 Audit before development

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 2.1 | Separate branch with the given name | origin/feature/tcg-ma-2.0-intelligence-platform | exists | test_dataset.py, test_keep.py, test_safeguards.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 2.2 | Preserve the working version | PLATFORM.md | old code runs on 2.0 files, exit 0 in both games | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | DAT-13 | DAT-13. Rollback needs care for deals in the four new stages (PLATFORM.md). | Corrected in this audit | **VERIFIED** |
| 2.3 | No destructive changes | diff | additive files and fields | test_dataset.py, test_keep.py, test_safeguards.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 2.4 | Roadmap with dependencies, benefits, complexity, risks, acceptance criteria | ROADMAP.md | phases and states | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | - | phase table and phase 2 read: none of the five per item | Close the gap named here. | **PARTIAL** |
| 2.5 | Inspect repository, pages, pipelines, bots, private area | backend/ntintel/dataset.py, keep.py, history.py | an activity, no record of it looked for | test_dataset.py, test_keep.py, test_safeguards.py | UNVERIFIABLE | - | The 2.0 audit exists; no proof of its completeness. | Close the gap named here. | **PARTIAL** |
| 2.6 | Identify duplicated logic and debt | backend/ntintel/dataset.py, keep.py, history.py | same | test_dataset.py, test_keep.py, test_safeguards.py | UNVERIFIABLE | - | Unused modules remain. | Close the gap named here. | **PARTIAL** |

## 3 Command center

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 3.1 | Command center as main screen | views/command.ts, center.ts | opens first | frontend/e2e, screens.test.ts | PARTIAL | - | A hero and two doors stand above it. | Close the gap named here. | **PARTIAL** |
| 3.2 | Total monitored suppliers | center.ts | 346 "known"; health says 79 stores monitored | frontend/e2e, screens.test.ts | PARTIAL | - | home does not give the monitored number | Close the gap named here. | **PARTIAL** |
| 3.3 | Verified and active suppliers | intel.py | 185 against 25 | frontend/e2e, screens.test.ts | BROKEN | UX-2, UX-4 | Corrected: UX-2, UX-4. | Corrected in this audit | **VERIFIED** |
| 3.4 | Active preorder opportunities | intel.py | 58 includes posts and high risk | frontend/e2e, screens.test.ts | BROKEN | UX-4 | Corrected: UX-4. | Corrected in this audit | **VERIFIED** |
| 3.5 | Newly discovered suppliers | center.ts | 11, equals intel.json | frontend/e2e, screens.test.ts | VERIFIED | UX-5 | Limit: goes stale, UX-5 | None needed | **VERIFIED** |
| 3.6 | Confirmed restocks | center.ts | 0 shown, 0 in file | frontend/e2e, screens.test.ts | PARTIAL | - | no real restock to test with | Close the gap named here. | **PARTIAL** |
| 3.7 | Significant price reductions | center.ts | Naruto 0, One Piece 2, as in intel.json | frontend/e2e, screens.test.ts | VERIFIED | - | Limit: counts 1% drops too | None needed | **VERIFIED** |
| 3.8 | Upcoming releases | center.ts | dates list in both games | frontend/e2e, screens.test.ts | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 3.9 | High-priority opportunities | hotzone.ts | says none today; no critical, exceptional or strong grade in the files | frontend/e2e, screens.test.ts | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 3.10 | Supplier risk warnings | center.ts, review.ts | 28 and 29, as in intel.json | frontend/e2e, screens.test.ts | VERIFIED | - | Limit: double counted beside "waiting" | None needed | **VERIFIED** |
| 3.11 | Recently changed shipping policies | center.ts | 0 in 24 h, as in the file | frontend/e2e, screens.test.ts | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 3.12 | Products requiring immediate attention | review.ts | 45 questions, mostly about stores | frontend/e2e, screens.test.ts | PARTIAL | - | no product view | Close the gap named here. | **PARTIAL** |
| 3.13 | Market activity, last 24 h | home.ts | day window works | frontend/e2e, screens.test.ts | PARTIAL | UX-5 | UX-5. | Corrected in this audit | **VERIFIED** |
| 3.14 | Monitoring coverage and source health | health.ts | 40 of 174 failing shown | frontend/e2e, screens.test.ts | PARTIAL | UX-6 | Corrected: UX-6. | Corrected in this audit | **VERIFIED** |
| 3.15 | Failed or delayed jobs | health.ts, analytics.ts | contradiction | frontend/e2e, screens.test.ts | PARTIAL | UX-6 | Corrected: UX-6. | Corrected in this audit | **VERIFIED** |
| 3.16 | Upcoming allocation deadlines | center.ts | 3, 4, 5 January, marked not official | frontend/e2e, screens.test.ts | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 3.17 | Personal watchlist activity | center.ts | 0 with an empty browser | frontend/e2e, screens.test.ts | UNVERIFIABLE | - | Needs personal data in a browser. | Needs access that this audit did not have. | **UNVERIFIABLE** |
| 3.18 | Near-real-time feed | live.ts | polls every 5 min, 1 min on live stock | frontend/e2e, screens.test.ts | PARTIAL | - | read from code, not timed | Close the gap named here. | **PARTIAL** |
| 3.19 | Event: type, supplier, country, detected, confidence, evidence, URL, next step | intel.py | 150 of 150 Naruto events have each | frontend/e2e, screens.test.ts | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 3.20 | Event: product | intel.py | 86 of 150 | frontend/e2e, screens.test.ts | PARTIAL | - | store events have none | Close the gap named here. | **PARTIAL** |
| 3.21 | Event: last verification | intel.py | 86 of 150 | frontend/e2e, screens.test.ts | PARTIAL | - | rest shown as not read | Close the gap named here. | **PARTIAL** |
| 3.22 | Event: price | intel.py | 69 of 150 | frontend/e2e, screens.test.ts | PARTIAL | - | left out where unknown | Close the gap named here. | **PARTIAL** |
| 3.23 | No simulated live data | research.ts | live blocked: no sample appears | frontend/e2e, screens.test.ts | VERIFIED | UX-11 | Limit: UX-11 wording | None needed | **VERIFIED** |

## 4 Opportunity engine

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 4.1 | supplier reliability | opportunities.py _parts, hot.py | scen.py | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 4.2 | product availability | connectors.py | conn.py | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | PARTIAL | OPP-3, OPP-4 | Corrected: OPP-3, OPP-4. | Corrected in this audit | **VERIFIED** |
| 4.3 | product identity confidence | hot.comparable, grade.py | scen/alloc2 | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | PARTIAL | PRC-5, OPP-1 | PRC-5, OPP-1. | Corrected in this audit | **VERIFIED** |
| 4.4 | total landed cost | _parts shipping | code + scen | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | PARTIAL | - | Shipping weighs little; taxes and fees are shown beside the score, not in it. | Close the gap named here. | **PARTIAL** |
| 4.5 | official MSRP | hot.premium_of | test_hot, scen | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 4.6 | estimate clearly labelled | hot.explain msrp_estimated; rendered card | ui.txt | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 4.7 | historical verified pricing | _remember | code | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | PARTIAL | - | Used to catch a fall (GATES-1); no score for a historic low. | Close the gap named here. | **PARTIAL** |
| 4.8 | current market pricing | _piece_prices | live.py | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | VERIFIED | - | Limit: needs 3 credible shops | None needed | **VERIFIED** |
| 4.9 | shipping availability | _parts | unk.py | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | PARTIAL | OPP-6 | OPP-6. | Corrected in this audit | **VERIFIED** |
| 4.10 | payment protection | grade.protected | scen.py | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | PARTIAL | OPP-2, SUP-2 | OPP-2, SUP-2. | Corrected in this audit | **VERIFIED** |
| 4.11 | product scarcity indicators | backend/ntintel/hot.py, grade.py, opportunities.py, allocation.py | grep in hot, grade, opportunities | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | MISSING | - | No data source for scarcity. | Build it, or drop it from the scope. | **MISSING** |
| 4.12 | allocation reliability | _proof, preorders_broken | strong.py | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | PARTIAL | OPP-5, SUP-5 | SUP-5: Hot needs a likely allocation, Super hot a confirmed one. | Corrected in this audit | **VERIFIED** |
| 4.13 | listing freshness | run_checks recent/stale | scen.py 6 | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 4.14 | order restrictions | explain limit_per_customer | code | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | PARTIAL | - | Shown, not scored. | Close the gap named here. | **PARTIAL** |
| 4.15 | minimum order quantities | backend/ntintel/hot.py, grade.py, opportunities.py, allocation.py | grep in hot, grade, opportunities | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | MISSING | LND-9 | In the door sum and the plans (LND-9), not in the score. | Close the gap named here. | **PARTIAL** |
| 4.16 | user preferences | hotprefs.ts | rendered page | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | PARTIAL | - | English first is in the ranking; the other preferences filter in the browser. | Close the gap named here. | **PARTIAL** |
| 4.17 | seven classifications, configurable | grade.py, data/intelligence.json | live.py threshold sweep | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 4.18 | low price never compensates for danger | grade.py, hot.py | scen.py | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | BROKEN | OPP-1, OPP-2 | OPP-1, OPP-2, GATES-1. | Corrected in this audit | **VERIFIED** |
| 4.19 | mandatory gates before a priority alert | hot.run_checks, outbox.wanted | scen.py | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | PARTIAL | OPP-1, OPP-2, SUP-4, SUP-5 | OPP-1, OPP-2, SUP-4, SUP-5. | Corrected in this audit | **VERIFIED** |
| 4.20 | score breakdown and why | oppcard.factorList, grade_because | code, ui.txt | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | VERIFIED | - | Limit: coverage missing on the card | None needed | **VERIFIED** |
| 4.21 | configurable weights | agent.json | live.py | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 4.22 | rationale of the weights documented | ARCHITECTURE.md:50 | grep | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | MISSING | - | The weights are listed and the rules explained; no reason per weight is written. Halving or adding half to a weight changes 0 grades. | Build it, or drop it from the scope. | **MISSING** |
| 4.23 | validated against historical examples | backtest.py | bt.py | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | BROKEN | OPP-9 | OPP-9: the old comparison was invalid and was removed. Needs months of history. | Build it, or drop it from the scope. | **MISSING** |
| 4.24 | no invented probabilities | backend/ntintel/hot.py, grade.py, opportunities.py, allocation.py | order.py | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | PARTIAL | OPP-6, OPP-7, SUP-14 | OPP-6, OPP-7, SUP-14: no number under 30% evidence. | Corrected in this audit | **VERIFIED** |

## 5 Market intelligence

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 5.1 | current prices | cloud.py, connectors.py | 10 pages read match live | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | PRC-2, PRC-3 | Reader and choice of variant corrected. Only 10 real product pages could be compared with the source, because most shops refuse this network. | Close the gap named here. | **PARTIAL** |
| 5.2 | historical prices | evidence.py, market.py `_series` | 224 + 249 series | test_market.py, test_identity.py, test_reading.py, market.test.ts | VERIFIED | - | Limit: history is 8 days old | None needed | **VERIFIED** |
| 5.3 | verified completed transactions | market.py docstring says asking prices only | no source of sales found in backend or data | test_market.py, test_identity.py, test_reading.py, market.test.ts | MISSING | - | needs a source | Build it, or drop it from the scope. | **MISSING** |
| 5.4 | asking prices kept apart from completed sales | market.py, ebay.py | nothing infers a sale from a listing | test_market.py, test_identity.py, test_reading.py, market.test.ts | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 5.5 | change over 24 hours | market.py | recomputed exactly | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | PRC-6 | PRC-6 | Corrected in this audit | **VERIFIED** |
| 5.6 | change over 7 days | market.py | recomputed exactly | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | PRC-6 | Corrected: PRC-6. | Corrected in this audit | **VERIFIED** |
| 5.7 | change over 30 days | market.py | "collecting" until 2027-01-22 (Naruto), 2027-01-23 (One Piece) | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | - | The history starts on 22 December 2026. | Close the gap named here. | **PARTIAL** |
| 5.8 | change over 90 days | market.py `quarter` is in the reviewed code | not in the published file yet | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | - | The history starts on 22 December 2026. | Close the gap named here. | **PARTIAL** |
| 5.9 | differences across countries | views/prices.ts, analytics.ts | code read, not rendered | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | - | Computed and shown; the rendered comparison was not checked by hand. | Close the gap named here. | **PARTIAL** |
| 5.10 | dispersion across suppliers | market.py `Activity.spread` | computed; I found no screen or bot use | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | - | Computed; not prominent on a screen. | Close the gap named here. | **PARTIAL** |
| 5.11 | restock frequency | `Activity.opened` | computed; no use found | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | - | Computed; no real restock yet. | Close the gap named here. | **PARTIAL** |
| 5.12 | availability trends | analytics.ts daily columns | code read | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | - | Read in code only. | Close the gap named here. | **PARTIAL** |
| 5.13 | sellout frequency | `Activity.sold_out`, `open_hours` | computed; no use found | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | - | Computed; not prominent on a screen. | Close the gap named here. | **PARTIAL** |
| 5.14 | new preorder activity | market.py `openings` | 16 + 13 openings published; not checked one by one | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | - | The 29 published openings were not checked one by one. | Close the gap named here. | **PARTIAL** |
| 5.15 | allocation changes | allocation.py | not tested here | test_market.py, test_identity.py, test_reading.py, market.test.ts | UNVERIFIABLE | - | Changes are kept and published; no real change of an allocation has happened to test with. | Close the gap named here. | **PARTIAL** |
| 5.16 | supplier participation by release | `Activity.sellers` | computed; no use found | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | - | Computed; no screen uses it. | Close the gap named here. | **PARTIAL** |
| 5.17 | regional supply differences | `Activity.countries`, analytics.ts | code read | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | - | Read in code only. | Close the gap named here. | **PARTIAL** |
| 5.18 | charts per product | views/history.ts, prices.ts | code read, not rendered | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | UX-14 | Read in code; the width of charts on a phone is tested (UX-14), the values in them were not compared by eye. | Close the gap named here. | **PARTIAL** |
| 5.19 | charts per category | backend/ntintel/market.py, connectors.py, identity.py; data/ | not checked | test_market.py, test_identity.py, test_reading.py, market.test.ts | UNVERIFIABLE | - | Charts exist per product and per kind of move, not per category. | Build it, or drop it from the scope. | **MISSING** |
| 5.20 | compare by country, currency, supplier, language, configuration | views/prices.ts, versus.ts | code partly read | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | PRC-10 | Corrected: PRC-10. | Corrected in this audit | **VERIFIED** |
| 5.21 | compare by shipping method | backend/ntintel/market.py, connectors.py, identity.py; data/ | shipping reviewer | test_market.py, test_identity.py, test_reading.py, market.test.ts | UNVERIFIABLE | - | "Compare routes": 4,242 live ways against an independent calculator, 0 differences. | Corrected in this audit | **VERIFIED** |
| 5.22 | compare by time period | home.ts windows | code read | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | PRC-6 | Corrected: PRC-6. | Corrected in this audit | **VERIFIED** |
| 5.23 | official MSRP apart from estimate | msrp.py, premiums.ts, telegram/words.ts | separate wording read in site and bot code | test_market.py, test_identity.py, test_reading.py, market.test.ts | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 5.24 | landed cost apart from price | opportunities.py `Landed` | lists unknown parts | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | LND-2 | One door sum everywhere (LND-2). | Corrected in this audit | **VERIFIED** |
| 5.25 | no Naruto estimate shown as Bandai's price | same | all 40 measured Naruto offers in the summary carry kind "estimate", none official | test_market.py, test_identity.py, test_reading.py, market.test.ts | VERIFIED | - | Limit: the analyst's answers were not run | None needed | **VERIFIED** |

## 6 Product identity

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 6.1 | stable internal id | products.json | 17 + 114 products | test_market.py, test_identity.py, test_reading.py, market.test.ts | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 6.2 | game, set code, name, language | dataset.py `Product` | fields present | test_market.py, test_identity.py, test_reading.py, market.test.ts | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 6.3 | region | `sold_in`, msrp `region` | "Asia English" reads as plain English, certain | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | - | regional variants | Close the gap named here. | **PARTIAL** |
| 6.4 | edition (print runs) | backend/ntintel/market.py, connectors.py, identity.py; data/ | OP-01 "blue bottom" and "white bottom" give the same id | test_market.py, test_identity.py, test_reading.py, market.test.ts | MISSING | - | Print runs of one set share one identifier. Needs a field and evidence per listing. | Build it, or drop it from the scope. | **MISSING** |
| 6.5 | display, pack, case | identity.py CHAINS | basic titles read right | test_market.py, test_identity.py, test_reading.py, market.test.ts | VERIFIED | PRC-5 | Limit: odd titles: PRC-5 | None needed | **VERIFIED** |
| 6.6 | starter deck, double pack, blister | same | FR 24 and EN 144 per case are separate and right | test_market.py, test_identity.py, test_reading.py, market.test.ts | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 6.7 | anniversary, premium | kind `premium` | OP: 2 records | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | - | OP: 2 records | Close the gap named here. | **PARTIAL** |
| 6.8 | promotional and exclusive | kind `promo` is only refused | no catalogue entries | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | - | no catalogue entries | Close the gap named here. | **PARTIAL** |
| 6.9 | quantity per case and display | `units` | many `unverified` (PRC-11) | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | PRC-11 | many `unverified` (PRC-11) | Close the gap named here. | **PARTIAL** |
| 6.10 | official release date | backend/ntintel/market.py, connectors.py, identity.py; data/ | missing for 6 of 17 and 9 of 114 | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | - | missing for 6 of 17 and 9 of 114 | Close the gap named here. | **PARTIAL** |
| 6.11 | regional release dates | one date per language edition | none per region | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | - | none per region | Close the gap named here. | **PARTIAL** |
| 6.12 | SKU, UPC, EAN, JAN | `barcodes` | 9 of 17 and 8 of 114 | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | - | no SKU field | Close the gap named here. | **PARTIAL** |
| 6.13 | no EN/JP mix-up | identity.py | titles: held; page variants: PRC-2; labels: PRC-4 | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | PRC-2, PRC-4, DAT-3 | PRC-2, PRC-4, DAT-3. | Corrected in this audit | **VERIFIED** |
| 6.14 | no box/case mix-up | backend/ntintel/market.py, connectors.py, identity.py; data/ | PRC-2, PRC-3, PRC-5 | test_market.py, test_identity.py, test_reading.py, market.test.ts | BROKEN | PRC-2, PRC-3, PRC-5, DAT-2 | PRC-2, PRC-3, PRC-5, DAT-2, GATES-6. | Corrected in this audit | **VERIFIED** |
| 6.15 | duplicate detection | opportunities.py `_join` | code read | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | - | Read in code; 0 duplicates in the data. | Close the gap named here. | **PARTIAL** |
| 6.16 | matching confidence | identity.py | exists; "certain" is wrong in PRC-5 | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | PRC-5 | PRC-5. | Corrected in this audit | **VERIFIED** |
| 6.17 | review queue for unidentified products | intel.py `_reviews` | exists; a trusted shop's implausible price never enters it (PRC-1) | test_market.py, test_identity.py, test_reading.py, market.test.ts | PARTIAL | PRC-1 | PRC-1, GATES-1: such a price now enters the queue. | Corrected in this audit | **VERIFIED** |

## 7 Supplier intelligence

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 7.1 | Business identity | dataset, credibility | sample above | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | SUP-4, SUP-15 | Evidence that belongs to another shop is refused now; a registration under another name is not detected (SUP-15). | Close the gap named here. | **PARTIAL** |
| 7.2 | Website | suppliers.json, sites.py | 7 checks per shop in sites.json | test_credibility.py, test_sites.py, test_trust.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 7.3 | Country and location | suppliers.json | matched in the sampled registers | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | - | city not checked for all | Close the gap named here. | **PARTIAL** |
| 7.4 | Contact information | suppliers.json | 13 shops at 70+ have none | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | - | 13 shops at 70+ have none | Close the gap named here. | **PARTIAL** |
| 7.5 | Supported languages | backend/ntintel/credibility.py, trust.py, sites.py; data/suppliers.json | not examined | test_credibility.py, test_sites.py, test_trust.py | UNVERIFIABLE | - | Field exists; its accuracy was not sampled. | Close the gap named here. | **PARTIAL** |
| 7.6 | Relevant product categories | naruto_listed, sells_cases, bandai_games | fields exist | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | - | accuracy not examined | Close the gap named here. | **PARTIAL** |
| 7.7 | Verified reviews | credibility.json | counts right in the sample | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | SUP-8, SUP-10 | SUP-8, SUP-10. | Corrected in this audit | **VERIFIED** |
| 7.8 | Review sources | ReviewProfile.url | pages opened | test_credibility.py, test_sites.py, test_trust.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 7.9 | Business registration evidence | findings | 8 register or register-copy pages read, all match | test_credibility.py, test_sites.py, test_trust.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 7.10 | Social media presence | channels.json | not examined | test_credibility.py, test_sites.py, test_trust.py | UNVERIFIABLE | - | Links exist; their accuracy was not sampled. | Close the gap named here. | **PARTIAL** |
| 7.11 | Shipping destinations | shipping.py | shipping reviewer's area | test_credibility.py, test_sites.py, test_trust.py | UNVERIFIABLE | - | Records carry links; not sampled against the shops' pages in this audit. | Close the gap named here. | **PARTIAL** |
| 7.12 | Forwarding warehouse compatibility | reaches_warehouse | shipping reviewer's area | test_credibility.py, test_sites.py, test_trust.py | UNVERIFIABLE | - | Rule of the owner applied in one place; ShipMyCards itself does not confirm delivery to Israel. | Close the gap named here. | **PARTIAL** |
| 7.13 | Payment methods | Payment | SUP-1 | test_credibility.py, test_sites.py, test_trust.py | BROKEN | SUP-1 | Per product and per pre-order (SUP-1). | Corrected in this audit | **VERIFIED** |
| 7.14 | Buyer protection | PROTECTION, protected() | SUP-1, SUP-2 | test_credibility.py, test_sites.py, test_trust.py | BROKEN | SUP-1, SUP-2 | SUP-1, SUP-2. | Corrected in this audit | **VERIFIED** |
| 7.15 | Refund policies | terms | 34 shops at 70+ have no policies | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | SUP-13 | Corrected: SUP-13. | Corrected in this audit | **VERIFIED** |
| 7.16 | Preorder policies | terms | present where read | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | - | Shown; has no effect on the ranking. | Close the gap named here. | **PARTIAL** |
| 7.17 | Cancellation policies | terms, risks | same | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | - | Shown; has no effect on the ranking. | Close the gap named here. | **PARTIAL** |
| 7.18 | Allocation policies | allocations.json | base classes work | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | SUP-5 | SUP-5. | Corrected in this audit | **VERIFIED** |
| 7.19 | Historical pricing | backend/ntintel/credibility.py, trust.py, sites.py; data/suppliers.json | market reviewer's area | test_credibility.py, test_sites.py, test_trust.py | UNVERIFIABLE | - | Kept since 22 December. | Close the gap named here. | **PARTIAL** |
| 7.20 | Historical availability | backend/ntintel/credibility.py, trust.py, sites.py; data/suppliers.json | monitoring reviewer's area | test_credibility.py, test_sites.py, test_trust.py | UNVERIFIABLE | - | Kept since 22 December. | Close the gap named here. | **PARTIAL** |
| 7.21 | Previously detected risks | trust.json, risks | history kept | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | SUP-4 | SUP-4: an open serious sign holds the shop. | Corrected in this audit | **VERIFIED** |
| 7.22 | Last successful verification | checked_at everywhere | - | test_credibility.py, test_sites.py, test_trust.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 7.23 | Source reliability | Finding.kind | independent or not | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | - | no reliability of review directories | Close the gap named here. | **PARTIAL** |
| 7.24 | Personal purchase history | allocation.ts | private area reviewer | test_credibility.py, test_sites.py, test_trust.py | UNVERIFIABLE | - | The private database was not opened. | Needs access that this audit did not have. | **UNVERIFIABLE** |
| 7.25 | Reputation separate from transaction safety | dimensions.py | seven scores exist | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | SUP-1, SUP-2, SUP-4 | SUP-1, SUP-2, SUP-4: the push now depends on payment, signs and fulfilment too. | Corrected in this audit | **VERIFIED** |
| 7.26 | Business trust score | dimensions.py | works | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | SUP-14 | Corrected: SUP-14. | Corrected in this audit | **VERIFIED** |
| 7.27 | Payment safety score | dimensions.py | curiosity 82 although its box is unprotected | test_credibility.py, test_sites.py, test_trust.py | BROKEN | SUP-1 | SUP-1. | Corrected in this audit | **VERIFIED** |
| 7.28 | Fulfilment score | dimensions.py | works | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | SUP-14 | SUP-14, GATES-3: weak fulfilment bars hot and strong. | Corrected in this audit | **VERIFIED** |
| 7.29 | Allocation confidence score | allocation.py | curiosity 10, interest list | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | SUP-5, SUP-9 | SUP-5 fixed; SUP-9 leaves one listing for a person. | Close the gap named here. | **PARTIAL** |
| 7.30 | Pricing competitiveness score | backend/ntintel/credibility.py, trust.py, sites.py; data/suppliers.json | not in depth | test_credibility.py, test_sites.py, test_trust.py | UNVERIFIABLE | - | Computed and shown; not recalculated independently. | Close the gap named here. | **PARTIAL** |
| 7.31 | Shipping suitability score | backend/ntintel/credibility.py, trust.py, sites.py; data/suppliers.json | not in depth | test_credibility.py, test_sites.py, test_trust.py | UNVERIFIABLE | - | Computed and shown; not recalculated independently. | Close the gap named here. | **PARTIAL** |
| 7.32 | Evidence completeness score | coverage | recomputed | test_credibility.py, test_sites.py, test_trust.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 7.33 | Ratings explainable and traceable | because, proof | pages open and match | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | SUP-11 | SUP-11. | Corrected in this audit | **VERIFIED** |

## 8 Fraud and risk

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 8.1 | Suspiciously low prices | risks, grade | detected, then Critical (SUP-3) | test_credibility.py, test_sites.py, test_trust.py | BROKEN | SUP-3, PRC-1 | PRC-1, GATES-1, GATES-8, R3-1. | Corrected in this audit | **VERIFIED** |
| 8.2 | Recently created domains | young_domain, domain_age | detected | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | SUP-12 | Counts in the score (SUP-12); no gate of its own. | Close the gap named here. | **PARTIAL** |
| 8.3 | Impersonation indicators | lookalike | detected | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | SUP-4 | SUP-4: bars recommendation until a person looked. | Corrected in this audit | **VERIFIED** |
| 8.4 | Inconsistent business identities | backend/ntintel/credibility.py, trust.py, sites.py; data/suppliers.json | only a hand-written rule | test_credibility.py, test_sites.py, test_trust.py | MISSING | SUP-15 | SUP-15: names of the business in different sources are not compared. | Build it, or drop it from the scope. | **MISSING** |
| 8.5 | Missing refund policies | terms_unread | bars only super_hot | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | SUP-13 | Corrected: SUP-13. | Corrected in this audit | **VERIFIED** |
| 8.6 | Suspicious review patterns | trust flags | bars the reliable page | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | - | Copied review evidence is caught (GATES-9); other patterns are not used in the ranking. | Close the gap named here. | **PARTIAL** |
| 8.7 | Unsupported payment methods | backend/ntintel/credibility.py, trust.py, sites.py; data/suppliers.json | SUP-1, SUP-2 | test_credibility.py, test_sites.py, test_trust.py | BROKEN | SUP-1, SUP-2 | SUP-1, SUP-2. | Corrected in this audit | **VERIFIED** |
| 8.8 | Unexpected changes to payment details | safe_payment_gone | lost method is a sign | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | SUP-15 | SUP-15: a changed bank account cannot be seen from public pages. | Close the gap named here. | **PARTIAL** |
| 8.9 | Unreasonable deposit requirements | backend/ntintel/credibility.py, trust.py, sites.py; data/suppliers.json | terms are text, no rule | test_credibility.py, test_sites.py, test_trust.py | MISSING | - | No limit for an unreasonable deposit. A deposit is never read as a price. | Build it, or drop it from the scope. | **MISSING** |
| 8.10 | Unverified allocation promises | allocation.py | labelled | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | SUP-5, OPP-8 | SUP-5, OPP-8. | Corrected in this audit | **VERIFIED** |
| 8.11 | Changes in supplier behaviour | trust.py | flags | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | - | Logged; not used. | Close the gap named here. | **PARTIAL** |
| 8.12 | Inconsistent contact information | backend/ntintel/credibility.py, trust.py, sites.py; data/suppliers.json | no code | test_credibility.py, test_sites.py, test_trust.py | MISSING | SUP-15 | SUP-15. | Build it, or drop it from the scope. | **MISSING** |
| 8.13 | Reports of undelivered orders | risks | severity 4 works | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | SUP-4, SUP-7 | SUP-4, SUP-7, GATES-3. A complaint that research files as "slow post" still escapes. | Corrected in this audit | **VERIFIED** |
| 8.14 | Four classes of proof | risks.py `_category` | read and run; matches its tests | test_credibility.py, test_sites.py, test_trust.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 8.15 | Never label as fraudulent | texts | "could not confirm" wording in sites.py, risks.py | test_credibility.py, test_sites.py, test_trust.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 8.16 | Manual review workflow | intel.py `_reviews` | queue is built | test_credibility.py, test_sites.py, test_trust.py | PARTIAL | SUP-3, SUP-4 | SUP-3, SUP-4, GATES-2: an open serious question holds the push. | Corrected in this audit | **VERIFIED** |

## 9 Allocation center

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 9.1 | registration of interest | intel._status | alloc.py, 21 live | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 9.2 | waitlist | intel.AllocationRow | code | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | MISSING | - | Waiting list and registration of interest are one stage, `interest_list`. | Build it, or drop it from the scope. | **MISSING** |
| 9.3 | pre-order | intel._status | alloc.py, 84 rows (includes unknown state, which the published table leaves out) | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 9.4 | deposit-based reservation | price_kind | alloc.py | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | PARTIAL | - | Never shown as a price (R3-3); 1 live offer is a deposit. | Close the gap named here. | **PARTIAL** |
| 9.5 | supplier-requested allocation | views/allocations.ts mine() | code | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | PARTIAL | - | Only in the private area. | Close the gap named here. | **PARTIAL** |
| 9.6 | supplier-confirmed | allocations.json | OPP-8 | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | PARTIAL | OPP-8 | OPP-8: the one live record did not support it and was corrected. None is confirmed today. | Close the gap named here. | **PARTIAL** |
| 9.7 | customer-confirmed | views/allocations.ts mine() | code | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | PARTIAL | - | Only in the private area. | Close the gap named here. | **PARTIAL** |
| 9.8 | guaranteed inventory | intel._status | alloc2.py | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | BROKEN | OPP-13 | OPP-13. | Corrected in this audit | **VERIFIED** |
| 9.9 | released inventory | in_hand | alloc.py | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 9.10 | sold-out inventory | _status | scen.py | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 9.11 | deposit required / refundable | AllocationTerms.deposit | 39 records | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | PARTIAL | - | most shops unread, said so on the row | Close the gap named here. | **PARTIAL** |
| 9.12 | allocation guaranteed? | AllocationTerms.guaranteed | alloc.py | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | PARTIAL | OPP-13 | Most shops do not say; the row says so. | Close the gap named here. | **PARTIAL** |
| 9.13 | final pricing confirmed? | backend/ntintel/hot.py, grade.py, opportunities.py, allocation.py | code | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | MISSING | - | No field for it. | Build it, or drop it from the scope. | **MISSING** |
| 9.14 | later payment | allocations.ts mine() | code | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | PARTIAL | - | own orders only | Close the gap named here. | **PARTIAL** |
| 9.15 | cancellation conditions | terms, allocations | allocations.ts row | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | VERIFIED | - | Limit: where read | None needed | **VERIFIED** |
| 9.16 | international shipping | allocations.ts row | code | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 9.17 | track allocation changes | changes.json field allocation | live rows | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | VERIFIED | - | Limit: supplier level | None needed | **VERIFIED** |
| 9.18 | notify on allocation changes | outbox.py | found no allocation event in the queue | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | UNVERIFIABLE | - | No alert kind for a change of allocation; the change log has it. | Close the gap named here. | **PARTIAL** |
| 9.19 | interest never shown as a pre-order | settle, _status | conn.py | test_hot.py, test_grade.py, test_ranking.py, test_doubts.py | PARTIAL | - | A page that itself says "in stock" on a waiting list is read as a pre-order. | Close the gap named here. | **PARTIAL** |

## 10 Landed cost

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 10.1 | product cost, quantity | ways.ts | 20,000-case grid | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 10.2 | domestic shipping | shopRate | grid and live | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 10.3 | international shipping | shopRate, postage | grid and live | door, routes, plans, budget, desk tests | VERIFIED | - | Limit: many shops publish none, named as missing | None needed | **VERIFIED** |
| 10.4 | forwarding warehouse fees | forwarders.json | ShipMyCards fees match its page (package fee plus contents fee, $3 out) | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 10.5 | consolidation fees | ways.ts | grid | door, routes, plans, budget, desk tests | VERIFIED | - | Limit: ShipMyCards publishes none, shown missing | None needed | **VERIFIED** |
| 10.6 | payment processing fees | ways.ts | base correct in grid | door, routes, plans, budget, desk tests | PARTIAL | - | not in door sums, said only in a note | Close the gap named here. | **PARTIAL** |
| 10.7 | currency conversion costs | same | same | door, routes, plans, budget, desk tests | PARTIAL | - | same | Close the gap named here. | **PARTIAL** |
| 10.8 | applicable taxes and duties | ways.ts, assumptions.ts | LND-1, 2, 3, 4 | door, routes, plans, budget, desk tests | BROKEN | LND-1, LND-2, LND-3, LND-4 | LND-1, LND-4 fixed. The duty rate for trading cards could not be found in an official source and is named as missing. | Close the gap named here. | **PARTIAL** |
| 10.9 | insurance | ways.ts | grid | door, routes, plans, budget, desk tests | VERIFIED | LND-8 | Limit: float step, LND-8 | None needed | **VERIFIED** |
| 10.10 | handling fees | ways.ts | grid | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 10.11 | package weight and dimensions | parcels.json | volumetric (/5000) matches reference | door, routes, plans, budget, desk tests | PARTIAL | - | packaging weight not added; said in Compare routes only | Close the gap named here. | **PARTIAL** |
| 10.12 | destination restrictions | door.ts | refusing shops never routed via a forwarder (existing test) | door, routes, plans, budget, desk tests | PARTIAL | LND-10 | LND-10: said in the line. Limits per item are not. | Close the gap named here. | **PARTIAL** |
| 10.13 | other confirmed required costs | frontend/src/door.ts, routes.ts, plans.ts; frontend/desk/ | LND-1, LND-3 | door, routes, plans, budget, desk tests | BROKEN | LND-1, LND-3, LND-4 | LND-1, LND-3, LND-4 fixed. Duty on cards stays unknown. | Close the gap named here. | **PARTIAL** |
| 10.14 | direct to Israel | door.ts | live comparison | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 10.15 | ShipMyCards | door.ts | fees verified | door, routes, plans, budget, desk tests | PARTIAL | - | postage unpublished, delivery to Israel unconfirmed | Close the gap named here. | **PARTIAL** |
| 10.16 | Redbox | door.ts | arithmetic verified | door, routes, plans, budget, desk tests | PARTIAL | - | tariff itself not verifiable | Close the gap named here. | **PARTIAL** |
| 10.17 | additional forwarders | forwarders.json | Planet Express, Shipito, MyUS in grid | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 10.18 | total and per-product cost | RouteCost.perBox/perCase | existing tests | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 10.19 | several products, boxes, cases, suppliers, consolidated | ways.ts | grid | door, routes, plans, budget, desk tests | VERIFIED | LND-11 | Limit: 72-hour rule, LND-11 | None needed | **VERIFIED** |
| 10.20 | confirmed / estimated / unavailable | views/routes.ts | three states in Compare routes | door, routes, plans, budget, desk tests | PARTIAL | - | door line has two | Close the gap named here. | **PARTIAL** |
| 10.21 | exchange-rate time and tax assumptions | doors.ts, views/routes.ts | date in details and rule list | door, routes, plans, budget, desk tests | PARTIAL | - | not on the line or push | Close the gap named here. | **PARTIAL** |
| 10.22 | range or incomplete quote when something is missing | door.ts, answers.ts, calculator.ts | LND-1..4 | door, routes, plans, budget, desk tests | BROKEN | LND-1, LND-4 | LND-1 to LND-4: every missing part is named beside the sum. 4,242 live ways: 0 differences. | Corrected in this audit | **VERIFIED** |
| 10.23 | rules configurable, versioned, authoritative | import_rules.json | LND-11 | door, routes, plans, budget, desk tests | PARTIAL | LND-11 | no validity dates, third-party sources | Close the gap named here. | **PARTIAL** |

## 11 Budget optimizer

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 11.1 | budget in USD, ILS, EUR, other | views/budget.ts | code read | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 11.2 | suitable combinations of products and suppliers | plans.ts | one product at a time, one listing per store | door, routes, plans, budget, desk tests | PARTIAL | - | several products | Close the gap named here. | **PARTIAL** |
| 11.3 | most displays | budget.ts | brute force | door, routes, plans, budget, desk tests | VERIFIED | LND-14 | Limit: LND-14 | None needed | **VERIFIED** |
| 11.4 | lowest landed cost per unit | budget.ts | brute force | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 11.5 | lowest procurement risk | budget.ts | filter at score 85, then most boxes | door, routes, plans, budget, desk tests | PARTIAL | - | The plan leaves out held offers (R3-1); it has no objective "lowest risk". | Close the gap named here. | **PARTIAL** |
| 11.6 | highest allocation certainty | frontend/src/door.ts, routes.ts, plans.ts; frontend/desk/ | GOALS has 4 | door, routes, plans, budget, desk tests | MISSING | - | Not built. | Build it, or drop it from the scope. | **MISSING** |
| 11.7 | diversification between product types | frontend/src/door.ts, routes.ts, plans.ts; frontend/desk/ | - | door, routes, plans, budget, desk tests | MISSING | - | Not built. | Build it, or drop it from the scope. | **MISSING** |
| 11.8 | diversification between suppliers | budget.ts "spread" | brute force | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 11.9 | filter Naruto / One Piece | separate builds | both run | door, routes, plans, budget, desk tests | VERIFIED | - | Limit: not together | None needed | **VERIFIED** |
| 11.10 | filter language | views/budget.ts | through the product only | door, routes, plans, budget, desk tests | PARTIAL | - | through the product only | Close the gap named here. | **PARTIAL** |
| 11.11 | filter region | views/budget.ts | - | door, routes, plans, budget, desk tests | MISSING | - | Not built. | Build it, or drop it from the scope. | **MISSING** |
| 11.12 | filter product type | views/budget.ts | boxes and cases only | door, routes, plans, budget, desk tests | PARTIAL | - | boxes and cases only | Close the gap named here. | **PARTIAL** |
| 11.13 | filter shipping destination | views/budget.ts | - | door, routes, plans, budget, desk tests | MISSING | - | Not built; plans end at the owner's door. | Build it, or drop it from the scope. | **MISSING** |
| 11.14 | filter supplier reliability | views/budget.ts | 70/80/90 | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 11.15 | alternatives and trade-offs | planCard | code read | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 11.16 | comparison only, no returns promised | budget.note | text read | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |

## 12 Release radar

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 12.1 | official Bandai announcements | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | 8 + 4 pages read < 1 h ago | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | MON-3 | Corrected: MON-3. | Corrected in this audit | **VERIFIED** |
| 12.2 | catalog updates | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | product lists read < 1 h ago | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 12.3 | distributor announcements | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | `monitoring.json`: trade logins | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | BLOCKED | - | an account | Needs an account or key from the owner. | **BLOCKED** |
| 12.4 | supplier preorder pages | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | 79 of 272 Naruto offers have a stock check | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | MON-2 | MON-2, coverage | Close the gap named here. | **PARTIAL** |
| 12.5 | opening patterns / likely windows | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | `openings.json`: 0 windows | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | - | data | Close the gap named here. | **PARTIAL** |
| 12.6 | allocation timelines, schedule changes | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | not tested here | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | UNVERIFIABLE | - | Changes of release dates are logged; no timeline of allocations. | Close the gap named here. | **PARTIAL** |
| 12.7 | registration and payment deadlines | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | passes run with a clock 5 and 10 days ahead created deadline events | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | - | the dates were not checked against their sources | Close the gap named here. | **PARTIAL** |
| 12.8 | restock announcements | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | works, but MON-1 makes false ones | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | MON-1, OPP-3, OPP-11 | MON-1, OPP-3, OPP-11 fixed; no real restock yet to prove it live. | Close the gap named here. | **PARTIAL** |

## 13 Adaptive monitoring

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 13.1 | priority by supplier, activity, value | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | MON-8 | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | MON-8 | Measured time between readings is shown now (MON-8). | Close the gap named here. | **PARTIAL** |
| 13.2 | tiers critical/high/normal/low | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | pace 0, 1/3, 1, 2 exist | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | MON-8 | Corrected: MON-8. | Corrected in this audit | **VERIFIED** |
| 13.3 | rate limiting | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | 5 s per host, 4 s on Shopify; stops after refusals | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 13.4 | exponential backoff | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | doubles, cap 24 h | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 13.5 | retry policy | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | - | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | MON-9 | Corrected: MON-9. | Corrected in this audit | **VERIFIED** |
| 13.6 | circuit breaker | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | host cool-down, Shopify stop | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 13.7 | timeouts | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | 20 s / 10 s; job limits | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 13.8 | conditional requests | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | ETag only, whole read once a day; not measured live | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | - | ETag only, whole read once a day; not measured live | Close the gap named here. | **PARTIAL** |
| 13.9 | change detection | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | - | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | MON-1, MON-3 | Corrected: MON-1, MON-3. | Corrected in this audit | **VERIFIED** |
| 13.10 | deduplication | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | one request per address per pass | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 13.11 | queue prioritization | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | - | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | MON-2 | Corrected: MON-2. | Corrected in this audit | **VERIFIED** |
| 13.12 | error isolation | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | one bad page never stopped a pass | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 13.13 | respects terms and robots | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | no watched host in `closed.json` (0 of 378); robots 5xx = no read | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |

## 14 Events and alerts

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 14.1 | One event system for all channels | outbox.py, deliver.ts, cloud.py | Telegram and Discord read one queue | telegram/*.test.ts, test_outbox.py | PARTIAL | ALR-7, ALR-9 | ALR-7, ALR-9 fixed: mails follow the same preferences but do not go through the queue. | Close the gap named here. | **PARTIAL** |
| 14.2 | Alert: new preorder | cloud.py:825 | 12 sent, 5 of them false | telegram/*.test.ts, test_outbox.py | BROKEN | ALR-2 | Corrected: ALR-2. | Corrected in this audit | **VERIFIED** |
| 14.3 | Alert: restock | outbox.py, radar.ts | only sold_out to in_stock; 1 sent | telegram/*.test.ts, test_outbox.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 14.4 | Alert: significant price reduction | outbox.py `_real_drop` | 1% threshold; none pushed so far, 2 recorded | telegram/*.test.ts, test_outbox.py | PARTIAL | - | no live proof; no threshold for the owner | Close the gap named here. | **PARTIAL** |
| 14.5 | Alert: new product | outbox.py | 14 sent | telegram/*.test.ts, test_outbox.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 14.6 | Alert: new verified supplier | categories.ts | Naruto 21 sent; 3 of 3 One Piece lost | telegram/*.test.ts, test_outbox.py | BROKEN | ALR-1 | ALR-1 fixed and tested; not yet sent by the live Worker. | Close the gap named here. | **PARTIAL** |
| 14.7 | Alert: allocation availability | outbox.py KINDS | no such kind | telegram/*.test.ts, test_outbox.py | MISSING | - | No such kind. | Build it, or drop it from the scope. | **MISSING** |
| 14.8 | Alert: allocation reduction | backend/ntintel/outbox.py; frontend/telegram/ | no such kind | telegram/*.test.ts, test_outbox.py | MISSING | - | No such kind. | Build it, or drop it from the scope. | **MISSING** |
| 14.9 | Alert: changed payment policy | outbox.py `update` | recorded, not pushed | telegram/*.test.ts, test_outbox.py | PARTIAL | - | a category of its own | Close the gap named here. | **PARTIAL** |
| 14.10 | Alert: changed shipping eligibility | backend/ntintel/outbox.py; frontend/telegram/ | 6 sent | telegram/*.test.ts, test_outbox.py | VERIFIED | - | Limit: losing shipping comes only as `update` | None needed | **VERIFIED** |
| 14.11 | Alert: approaching deadline | backend/ntintel/outbox.py; frontend/telegram/ | 1 sent (10 hours late, first night) | telegram/*.test.ts, test_outbox.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 14.12 | Alert: supplier risk change | outbox.py `risk` | 1 event, skipped: `risk` is off by default | telegram/*.test.ts, test_outbox.py | PARTIAL | - | the owner is not told of risks by default | Close the gap named here. | **PARTIAL** |
| 14.13 | Alert: monitoring failure | watch.ts, guard.py | 3 `health` sent | telegram/*.test.ts, test_outbox.py | VERIFIED | ALR-3 | Limit: a stuck queue is not noticed (ALR-3) | None needed | **VERIFIED** |
| 14.14 | Product image | pictures.ts | 28 of 30 | telegram/*.test.ts, test_outbox.py | PARTIAL | ALR-15 | ALR-15 | Close the gap named here. | **PARTIAL** |
| 14.15 | Product name and language | render.ts | 30 of 30 | telegram/*.test.ts, test_outbox.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 14.16 | Supplier name and country | backend/ntintel/outbox.py; frontend/telegram/ | flag and name | telegram/*.test.ts, test_outbox.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 14.17 | Supplier reliability | backend/ntintel/outbox.py; frontend/telegram/ | n/100 | telegram/*.test.ts, test_outbox.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 14.18 | Original price | backend/ntintel/outbox.py; frontend/telegram/ | 30 of 30 equal | telegram/*.test.ts, test_outbox.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 14.19 | Converted price | backend/ntintel/outbox.py; frontend/telegram/ | rate checked | telegram/*.test.ts, test_outbox.py | VERIFIED | - | Limit: no date of the rate | None needed | **VERIFIED** |
| 14.20 | Landed cost when available | door.ts | 2 of 30 | telegram/*.test.ts, test_outbox.py | PARTIAL | - | mostly unknown, and says so | Close the gap named here. | **PARTIAL** |
| 14.21 | Shipping eligibility | backend/ntintel/outbox.py; frontend/telegram/ | Israel, USA with ❔ | telegram/*.test.ts, test_outbox.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 14.22 | Payment protection | render.ts | only in the details | telegram/*.test.ts, test_outbox.py | MISSING | ALR-12 | ALR-12: built and tested; the live Worker does not have it yet. | Close the gap named here. | **PARTIAL** |
| 14.23 | Allocation status | backend/ntintel/outbox.py; frontend/telegram/ | only in the details | telegram/*.test.ts, test_outbox.py | MISSING | ALR-12 | ALR-12: built and tested; the live Worker does not have it yet. | Close the gap named here. | **PARTIAL** |
| 14.24 | Reason for the alert | backend/ntintel/outbox.py; frontend/telegram/ | the heading only | telegram/*.test.ts, test_outbox.py | PARTIAL | - | the heading only | Close the gap named here. | **PARTIAL** |
| 14.25 | Last verification time | backend/ntintel/outbox.py; frontend/telegram/ | radar news only | telegram/*.test.ts, test_outbox.py | MISSING | ALR-12 | ALR-12: built and tested; the live Worker does not have it yet. | Close the gap named here. | **PARTIAL** |
| 14.26 | Evidence | backend/ntintel/outbox.py; frontend/telegram/ | behind a button | telegram/*.test.ts, test_outbox.py | PARTIAL | - | behind a button | Close the gap named here. | **PARTIAL** |
| 14.27 | Direct product link | backend/ntintel/outbox.py; frontend/telegram/ | 30 of 30 | telegram/*.test.ts, test_outbox.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 14.28 | Duplicate prevention | store.ts, outbox.py | same id once, two runs at once send once | telegram/*.test.ts, test_outbox.py | PARTIAL | ALR-2, ALR-7, ALR-8, ALR-10 | ALR-2, 7, 8, 10, RUN-1 fixed and tested; not yet run against the real Telegram. | Close the gap named here. | **PARTIAL** |
| 14.29 | Cooldowns | outbox.py `_said` | 24 h, 3 h for stock that flaps | telegram/*.test.ts, test_outbox.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 14.30 | Event fingerprints | outbox.py `_signature` | - | telegram/*.test.ts, test_outbox.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 14.31 | Subscriptions | settings.ts, tracking.ts | R10 | telegram/*.test.ts, test_outbox.py | PARTIAL | ALR-6 | ALR-6 fixed and tested, not live yet. Discord has no settings of its own. | Close the gap named here. | **PARTIAL** |
| 14.32 | Price thresholds | settings.ts maxPremium | percent over the reference only | telegram/*.test.ts, test_outbox.py | PARTIAL | - | no sum | Close the gap named here. | **PARTIAL** |
| 14.33 | Severity | `priority`, `critical` | - | telegram/*.test.ts, test_outbox.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 14.34 | Keep the One Piece preferences | trust.ts, categories.ts | boxes stay out without the radar | telegram/*.test.ts, test_outbox.py | PARTIAL | ALR-1, ALR-6, ALR-9, ALR-14 | ALR-1, 6, 9, 14 fixed and tested; not live yet. | Close the gap named here. | **PARTIAL** |
| 14.35 | Validate just before sending | deliver.ts `outdated` | the published cards are read again | telegram/*.test.ts, test_outbox.py | PARTIAL | - | not the shop's page; not One Piece boxes; not Discord | Close the gap named here. | **PARTIAL** |
| 14.36 | Pipeline verified to delivery, Telegram | backend/ntintel/outbox.py; frontend/telegram/ | D1 message ids | telegram/*.test.ts, test_outbox.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 14.37 | Pipeline verified to delivery, Discord | backend/ntintel/outbox.py; frontend/telegram/ | 2xx only | telegram/*.test.ts, test_outbox.py | PARTIAL | ALR-10 | ALR-10: the new code keeps Discord's message id; not yet run against the real Discord. | Close the gap named here. | **PARTIAL** |

## 15 Social sources

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 15.1 | Discord | social.py | reads, 0 posts | telegram/*.test.ts, test_outbox.py | PARTIAL | - | shop channels must be followed | Close the gap named here. | **PARTIAL** |
| 15.2 | Telegram | post.ts | forwarded posts only | telegram/*.test.ts, test_outbox.py | BLOCKED | - | terms | Needs an account or key from the owner. | **BLOCKED** |
| 15.3 | Reddit | SOCIAL.md | documented | telegram/*.test.ts, test_outbox.py | BLOCKED | - | API access | Needs an account or key from the owner. | **BLOCKED** |
| 15.4 | Facebook | SOCIAL.md | documented | telegram/*.test.ts, test_outbox.py | BLOCKED | - | authorization | Needs an account or key from the owner. | **BLOCKED** |
| 15.5 | Instagram | SOCIAL.md | documented | telegram/*.test.ts, test_outbox.py | BLOCKED | - | professional account | Needs an account or key from the owner. | **BLOCKED** |
| 15.6 | YouTube | channels.json | a directory of 11 | telegram/*.test.ts, test_outbox.py | MISSING | - | No code reads it and no key is set. 11 channels are kept as links only. | Build it, or drop it from the scope. | **MISSING** |
| 15.7 | eBay | ebay.py | built and tested offline, no keys | telegram/*.test.ts, test_outbox.py | BLOCKED | - | the owner's keys | Needs an account or key from the owner. | **BLOCKED** |
| 15.8 | TCG marketplaces | backend/ntintel/outbox.py; frontend/telegram/ | 2 entries, `manual` | telegram/*.test.ts, test_outbox.py | MISSING | - | No authorised source of market data. | Build it, or drop it from the scope. | **MISSING** |
| 15.9 | Official Bandai sources | cloud.py | 8 pages ok | telegram/*.test.ts, test_outbox.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 15.10 | Public retailer announcements | mail.ts, listing pages | listings yes; 0 real mails | telegram/*.test.ts, test_outbox.py | PARTIAL | - | listings yes; 0 real mails | Close the gap named here. | **PARTIAL** |
| 15.11 | Rumours told apart | items `status` | the owner's message has a heading and a link only | telegram/*.test.ts, test_outbox.py | PARTIAL | - | the owner's message has a heading and a link only | Close the gap named here. | **PARTIAL** |
| 15.12 | Attribution and confidence | social.py | link always; no confidence in the message | telegram/*.test.ts, test_outbox.py | PARTIAL | - | link always; no confidence in the message | Close the gap named here. | **PARTIAL** |
| 15.13 | No invented integrations | SOCIAL.md, EBAY.md | they say what is off | telegram/*.test.ts, test_outbox.py | VERIFIED | - | Limit: CHANGELOG on the catalog Worker | None needed | **VERIFIED** |
| 15.14 | Missing dependencies documented | SOCIAL.md, EBAY.md, MAIL.md | - | telegram/*.test.ts, test_outbox.py | VERIFIED | - | Limit: YouTube | None needed | **VERIFIED** |

## 16 Supplier CRM

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 16.1 | contact people | mine.ts | one free-text field | door, routes, plans, budget, desk tests | PARTIAL | - | no list of people | Close the gap named here. | **PARTIAL** |
| 16.2 | email conversations | desk "replies" | documented | door, routes, plans, budget, desk tests | PARTIAL | - | not opened | Close the gap named here. | **PARTIAL** |
| 16.3 | quotes | desk/quotes.ts | desk tests pass | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 16.4 | negotiations | stage and log | - | door, routes, plans, budget, desk tests | PARTIAL | - | no record of offers back and forth | Close the gap named here. | **PARTIAL** |
| 16.5 | requested allocations | calc.progress | desk tests | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 16.6 | confirmed allocations | confirmedUnits | desk tests | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 16.7 | paid deposits | calc.money | sums right | door, routes, plans, budget, desk tests | PARTIAL | LND-5 | LND-5. | Corrected in this audit | **VERIFIED** |
| 16.8 | remaining balances | crm.ts, calc.ts | LND-6; a refund of EUR 100 on a paid order reads as EUR 100 owed (case D) | door, routes, plans, budget, desk tests | BROKEN | LND-6, LND-5 | LND-5, MONEY-4. Checked with test records; the live database was not opened. | Corrected in this audit | **VERIFIED** |
| 16.9 | supplier credits | frontend/src/door.ts, routes.ts, plans.ts; frontend/desk/ | overpaid EUR 400 (case E) gives only the "short" alert | door, routes, plans, budget, desk tests | MISSING | - | Not built. | Build it, or drop it from the scope. | **MISSING** |
| 16.10 | refunds | balance() | LND-5, case D | door, routes, plans, budget, desk tests | PARTIAL | LND-5 | LND-5: reason of a refund; MONEY-4. Test records only. | Corrected in this audit | **VERIFIED** |
| 16.11 | purchase commitments | committed() | desk tests | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 16.12 | shipping arrangements | carrier, tracking, shipping | code read | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 16.13 | payment deadlines | dues, alerts | desk tests | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 16.14 | previous orders | shelf relation | desk tests | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 16.15 | follow-up reminders | followUpOn | code read | door, routes, plans, budget, desk tests | VERIFIED | - | Limit: page must be open | None needed | **VERIFIED** |
| 16.16 | personal notes | shelf notes | desk tests | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 16.17 | relational data model | desk/model.ts | ids link order, quote, supplier | door, routes, plans, budget, desk tests | PARTIAL | - | contacts and messages are not linked | Close the gap named here. | **PARTIAL** |
| 16.18 | pipeline stages | mine.ts STAGES | all ten present, more added | door, routes, plans, budget, desk tests | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 16.19 | negotiation assistant | letters.ts | templates only | door, routes, plans, budget, desk tests | PARTIAL | - | does not use the conversation | Close the gap named here. | **PARTIAL** |
| 16.20 | never accepts, pays or sends | desk, letters.ts | no send or pay code in the files read | door, routes, plans, budget, desk tests | VERIFIED | - | Limit: not a full search | None needed | **VERIFIED** |

## 17 AI analyst

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 17.1 | suppliers offering NT-01 in English | answers.ts | returns unknown | test_research.py, answers.test.ts, asking.test.ts | MISSING | SEC-3 | SEC-3. | Corrected in this audit | **VERIFIED** |
| 17.2 | verified suppliers that ship to Israel | answers.ts | 76 listed | test_research.py, answers.test.ts, asking.test.ts | PARTIAL | SEC-3 | SEC-3, MONEY-1. | Corrected in this audit | **VERIFIED** |
| 17.3 | significant price changes this week | answers.ts | returns every change of 24 h | test_research.py, answers.test.ts, asking.test.ts | BROKEN | SEC-3 | SEC-3. | Corrected in this audit | **VERIFIED** |
| 17.4 | lowest deposit | answers.ts | returns lowest full price | test_research.py, answers.test.ts, asking.test.ts | BROKEN | SEC-3 | SEC-3. | Corrected in this audit | **VERIFIED** |
| 17.5 | lowest complete landed cost | answers.ts | about 320 ILS a box, says shipping is left out | test_research.py, answers.test.ts, asking.test.ts | PARTIAL | SEC-3, LND-2 | SEC-3, LND-2. | Corrected in this audit | **VERIFIED** |
| 17.6 | changed payment conditions | answers.ts | returns all changes | test_research.py, answers.test.ts, asking.test.ts | BROKEN | SEC-3 | SEC-3. | Corrected in this audit | **VERIFIED** |
| 17.7 | stores to contact on allocations | answers.ts | 33 with contacts | test_research.py, answers.test.ts, asking.test.ts | PARTIAL | - | The list can hold stores that do not ship to Israel. | Close the gap named here. | **PARTIAL** |
| 17.8 | what changed since yesterday | answers.ts, news.ts | 192 changes, sources | test_research.py, answers.test.ts, asking.test.ts | VERIFIED | - | Limit: page-reading noise comes first | None needed | **VERIFIED** |
| 17.9 | suppliers not verified recently | answers.ts | unknown | test_research.py, answers.test.ts, asking.test.ts | MISSING | SEC-3 | SEC-3. "Recently" means 7 days, a choice of the implementer. | Corrected in this audit | **VERIFIED** |
| 17.10 | why an opportunity got its ranking | answers.ts | lists five offers, no reasons | test_research.py, answers.test.ts, asking.test.ts | BROKEN | SEC-3 | SEC-3. | Corrected in this audit | **VERIFIED** |
| 17.11 | answers rest on stored records with sources | answers.ts | no model; each fact had url and time | test_research.py, answers.test.ts, asking.test.ts | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 17.12 | tell facts, calculations, predictions and gaps apart | answers.ts, ask.ts | a "what the records do not say" line | test_research.py, answers.test.ts, asking.test.ts | PARTIAL | SEC-3 | SEC-3: each answer is marked fact, calculation, estimate or not known. | Corrected in this audit | **VERIFIED** |
| 17.13 | never fabricate | answers.ts | no invented record in 62 questions | test_research.py, answers.test.ts, asking.test.ts | PARTIAL | SEC-3 | 0 known wrong in 414 test questions; the third round found 3 misleading in 40 new ones, since corrected. A rare wrong one on new wording must be expected. | Close the gap named here. | **PARTIAL** |

## 18 Data quality and evidence

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 18.1 | Source URL | evidence.py | `url` on each reading | test_dataset.py, test_keep.py, test_safeguards.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 18.2 | Retrieval timestamp | evidence.py | first_at, last_at | test_dataset.py, test_keep.py, test_safeguards.py | VERIFIED | DAT-8 | Limit: order can be wrong, DAT-8 | None needed | **VERIFIED** |
| 18.3 | Source type | evidence.py, history.py | method, connector | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | DAT-4 | wrong in the change log, DAT-4 | Close the gap named here. | **PARTIAL** |
| 18.4 | Original extracted value | evidence.py | 0 of 761 price/state readings | test_dataset.py, test_keep.py, test_safeguards.py | MISSING | DAT-12 | DAT-12, for readings made after the corrections go live. | Corrected in this audit | **VERIFIED** |
| 18.5 | Normalized value | evidence.py | amount minor + currency | test_dataset.py, test_keep.py, test_safeguards.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 18.6 | Parser version | backend/ntintel/dataset.py, keep.py, history.py | no match in the repository | test_dataset.py, test_keep.py, test_safeguards.py | MISSING | DAT-12 | DAT-12, for readings made after the corrections go live. | Corrected in this audit | **VERIFIED** |
| 18.7 | Confidence level | evidence.py | high/medium/low | test_dataset.py, test_keep.py, test_safeguards.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 18.8 | Verification status | dataset.py | on offers, products, events | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | - | not on a reading | Close the gap named here. | **PARTIAL** |
| 18.9 | Historical changes | changes.json, evidence/ | kept, with limits | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | DAT-5, DAT-11 | no backup, DAT-5, DAT-11 | Close the gap named here. | **PARTIAL** |
| 18.10 | Entity: suppliers, products, offers | dataset.py | typed, find_problems = 0 in both games | test_dataset.py, test_keep.py, test_safeguards.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 18.11 | Entity: product variants | dataset.py Unit | units, language | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | - | no entity of its own | Close the gap named here. | **PARTIAL** |
| 18.12 | Entity: price and availability snapshots | live.json points | state and price in one point | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | DAT-1 | DAT-1. | Corrected in this audit | **VERIFIED** |
| 18.13 | Entity: shipping quotes | IsraelRate, ShippingRate | rates with source | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | - | quotes to the owner are on the private page, not checked | Close the gap named here. | **PARTIAL** |
| 18.14 | Entity: evidence | evidence/ | 674 and 791 records | test_dataset.py, test_keep.py, test_safeguards.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 18.15 | Entity: risk assessments | risks.py, profiles.json | made in the run | test_dataset.py, test_keep.py, test_safeguards.py | VERIFIED | - | Limit: quality not judged here | None needed | **VERIFIED** |
| 18.16 | Entity: intelligence events | intel.py | made in the run | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | DAT-9 | Corrected: DAT-9. | Corrected in this audit | **VERIFIED** |
| 18.17 | Entity: alerts | outbox.json | unique ids | test_dataset.py, test_keep.py, test_safeguards.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 18.18 | Entity: personal procurement records | orders/schema.sql, mine.ts | JSON rows; deals in the browser | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | - | live D1 not read | Close the gap named here. | **PARTIAL** |
| 18.19 | Stale-data detection | freshness.py, gate stale | present in code and output | test_dataset.py, test_keep.py, test_safeguards.py | VERIFIED | DAT-10 | Limit: not covered by a test, DAT-10 | None needed | **VERIFIED** |
| 18.20 | Anomaly detection | grade.py price_too_low | only for untrusted shops with a reference | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | DAT-2 | Corrected: DAT-2. | Corrected in this audit | **VERIFIED** |
| 18.21 | Duplicate prevention | find_problems | 0 duplicate offers, watches, supplier sites | test_dataset.py, test_keep.py, test_safeguards.py | VERIFIED | DAT-13 | Limit: backlog by name, DAT-13 | None needed | **VERIFIED** |
| 18.22 | Currency validation | history.py | no rise or fall across currencies | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | DAT-10, DAT-11 | DAT-10, DAT-11, MONEY-10, R3-4. | Corrected in this audit | **VERIFIED** |
| 18.23 | Unit validation | find_problems | unknown units refused | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | DAT-2 | DAT-2. | Corrected in this audit | **VERIFIED** |
| 18.24 | Conflicting-source resolution | opportunities.py | newest wins | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | DAT-1, DAT-8 | DAT-1, DAT-8. | Corrected in this audit | **VERIFIED** |
| 18.25 | Unavailable stays unavailable | cloud.py | all shops 503: no price or state invented | test_dataset.py, test_keep.py, test_safeguards.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 18.26 | Last-updated times in the interface | backend/ntintel/dataset.py, keep.py, history.py | not part of my look | test_dataset.py, test_keep.py, test_safeguards.py | UNVERIFIABLE | UX-3, UX-5 | UX-3, UX-5, SCREENS2-11. | Corrected in this audit | **VERIFIED** |

## 19 Design

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 19.1 | Visual hierarchy | frontend/src/views/ | screens viewed | frontend/e2e, screens.test.ts | PARTIAL | UX-16 | noise first on home, UX-16 | Close the gap named here. | **PARTIAL** |
| 19.2 | Clear navigation | pages.ts | 3,909 internal links, 0 bad targets | frontend/e2e, screens.test.ts | VERIFIED | - | Limit: overlapping pages | None needed | **VERIFIED** |
| 19.3 | Consistent design system | style.css | screens viewed | frontend/e2e, screens.test.ts | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 19.4 | Reduced clutter | frontend/src/views/ | 28 pages; 7 selects on opportunities | frontend/e2e, screens.test.ts | PARTIAL | UX-15, UX-16 | Corrected: UX-15, UX-16. | Corrected in this audit | **VERIFIED** |
| 19.5 | Responsive layouts | frontend/src/views/ | 0 page overflow in 760 visits | frontend/e2e, screens.test.ts | PARTIAL | UX-14, UX-16 | Corrected: UX-14, UX-16. | Corrected in this audit | **VERIFIED** |
| 19.6 | Fast loading | frontend/src/views/ | tables above | frontend/e2e, screens.test.ts | PARTIAL | UX-12, UX-13 | UX-12 fixed; UX-13 leaves 6 to 8 s to the heading on a slow phone. | Close the gap named here. | **PARTIAL** |
| 19.7 | Mobile usability | frontend/src/views/ | 390 px | frontend/e2e, screens.test.ts | PARTIAL | UX-14, UX-15 | Corrected: UX-14, UX-15. | Corrected in this audit | **VERIFIED** |
| 19.8 | Accessible typography | frontend/src/views/ | axe on about 100 routes a game | frontend/e2e, screens.test.ts | PARTIAL | - | One page (allocations) still skips a heading level. | Close the gap named here. | **PARTIAL** |
| 19.9 | Dark and light | theme | both crawled, paired with language | frontend/e2e, screens.test.ts | VERIFIED | - | Limit: not every pairing | None needed | **VERIFIED** |
| 19.10 | RTL and LTR | frontend/src/views/ | both crawled, prices read right where I looked | frontend/e2e, screens.test.ts | PARTIAL | UX-16 | UX-16. | Corrected in this audit | **VERIFIED** |
| 19.11 | Clear filters | filters.ts | work | frontend/e2e, screens.test.ts | PARTIAL | UX-10 | Corrected: UX-10. | Corrected in this audit | **VERIFIED** |
| 19.12 | Search across suppliers and products | palette.ts, hunter.ts | tried 8 queries in Hebrew and English | frontend/e2e, screens.test.ts | VERIFIED | - | Limit: Hebrew spelling of a shop name finds nothing | None needed | **VERIFIED** |
| 19.13 | Saved filters | listform.ts | button present | frontend/e2e, screens.test.ts | UNVERIFIABLE | - | The button is there; saving was not followed to the end. | Needs access that this audit did not have. | **UNVERIFIABLE** |
| 19.14 | Compact and expanded views | view.ts | cards and table present | frontend/e2e, screens.test.ts | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 19.15 | Consistent charts | charts.ts | - | frontend/e2e, screens.test.ts | PARTIAL | UX-14 | Corrected: UX-14. | Corrected in this audit | **VERIFIED** |
| 19.16 | Product imagery where authorized | art.ts | images and credits shown | frontend/e2e, screens.test.ts | UNVERIFIABLE | - | The rights to the pictures were not checked. The owner was told of the risk when they chose them. | Needs access that this audit did not have. | **UNVERIFIABLE** |
| 19.17 | Accessible status colors and labels | frontend/src/views/ | icon and word on each pill; axe reported no contrast violation | frontend/e2e, screens.test.ts | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 19.18 | View: Command Center | command.ts | exists | frontend/e2e, screens.test.ts | PARTIAL | UX-2, UX-4, UX-5 | Corrected: UX-2, UX-4, UX-5. | Corrected in this audit | **VERIFIED** |
| 19.19 | View: Hot Opportunities | opportunities.ts | exists | frontend/e2e, screens.test.ts | PARTIAL | UX-3, UX-7 | Corrected: UX-3, UX-7. | Corrected in this audit | **VERIFIED** |
| 19.20 | View: Live Availability | hunter.ts, radar.ts | exists | frontend/e2e, screens.test.ts | PARTIAL | UX-4, UX-10 | Corrected: UX-4, UX-10. | Corrected in this audit | **VERIFIED** |
| 19.21 | View: Market Intelligence | prices.ts, analytics.ts | exists | frontend/e2e, screens.test.ts | PARTIAL | UX-14 | Corrected: UX-14. | Corrected in this audit | **VERIFIED** |
| 19.22 | View: Supplier Directory | suppliers.ts | exists | frontend/e2e, screens.test.ts | PARTIAL | UX-9, UX-12 | Corrected: UX-9, UX-12. | Corrected in this audit | **VERIFIED** |
| 19.23 | View: Shipping Optimizer | calculator.ts | opens, no errors | frontend/e2e, screens.test.ts | UNVERIFIABLE | - | 4,242 live ways, 0 differences. | Corrected in this audit | **VERIFIED** |
| 19.24 | View: Allocation Intelligence | allocations.ts | exists | frontend/e2e, screens.test.ts | PARTIAL | UX-3 | Corrected: UX-3. | Corrected in this audit | **VERIFIED** |
| 19.25 | View: Release Radar | launch.ts, calendar.ts | opens in both games | frontend/e2e, screens.test.ts | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 19.26 | View: My Procurement | crm.ts, orders.ts | opens empty | frontend/e2e, screens.test.ts | UNVERIFIABLE | - | Passes its own check with test records; the live private page was not opened. | Close the gap named here. | **PARTIAL** |
| 19.27 | View: System Operations | agents.ts, health.ts | exists | frontend/e2e, screens.test.ts | PARTIAL | UX-6 | Corrected: UX-6. | Corrected in this audit | **VERIFIED** |
| 19.28 | No unnecessary pages | pages.ts | - | frontend/e2e, screens.test.ts | PARTIAL | UX-16 | Three pages answer "which shop", five "what can I buy". Merging them is the owner's choice. | Close the gap named here. | **PARTIAL** |

## 20 Security and backend

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 20.1 | persistent database | orders/, telegram/, private page | D1 schemas, page collections | test_research.py, answers.test.ts, asking.test.ts | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 20.2 | secure authentication | orders/worker.mjs | orders_attack.mjs, orders/check.mjs | test_research.py, answers.test.ts, asking.test.ts | VERIFIED | - | Limit: live service unreachable from here | None needed | **VERIFIED** |
| 20.3 | authorization | private page rules | all 15 collections read/write owner, page read=owner | test_research.py, answers.test.ts, asking.test.ts | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 20.4 | background workers, scheduling | workflows, wrangler | runs seen today | test_research.py, answers.test.ts, asking.test.ts | PARTIAL | SEC-4 | SEC-4 | Close the gap named here. | **PARTIAL** |
| 20.5 | API services | api.py | local only, no sign-in | test_research.py, answers.test.ts, asking.test.ts | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 20.6 | secrets management | workflows | masked in 16 logs; not branch-scoped | test_research.py, answers.test.ts, asking.test.ts | PARTIAL | SEC-4 | SEC-4 | Close the gap named here. | **PARTIAL** |
| 20.7 | audit logs | private page `history`, `log` | rules seen, content not read | test_research.py, answers.test.ts, asking.test.ts | PARTIAL | - | rules seen, content not read | Close the gap named here. | **PARTIAL** |
| 20.8 | user preferences, notifications | orders/, .github/workflows/, backend/ntintel/research.py | - | test_research.py, answers.test.ts, asking.test.ts | UNVERIFIABLE | - | See rows of section 14. | Close the gap named here. | **PARTIAL** |
| 20.9 | observability | health.json | read | test_research.py, answers.test.ts, asking.test.ts | PARTIAL | - | another reviewer | Close the gap named here. | **PARTIAL** |
| 20.10 | no client-side password check | orders/worker.mjs | /orders without a session gives 401 | test_research.py, answers.test.ts, asking.test.ts | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 20.11 | no keys, tokens, letters, addresses or records in assets or history | whole history | no secret or order found | test_research.py, answers.test.ts, asking.test.ts | PARTIAL | SEC-2 | SEC-2: a private detail is in the history; the owner decides. No key, token, letter or address was found. | Close the gap named here. | **PARTIAL** |
| 20.12 | migration path, costs, dependencies documented | PLATFORM.md | not read | test_research.py, answers.test.ts, asking.test.ts | UNVERIFIABLE | - | See the row of the data review. | Close the gap named here. | **PARTIAL** |
| 20.13 | Public and private data separated | orders/worker.mjs | orders behind a session | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | SEC-2, SEC-7 | SEC-2, SEC-7. | Close the gap named here. | **PARTIAL** |
| 20.14 | Persistent database | D1 for bot and orders; JSON for the market | see Architecture | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | - | history and backup | Close the gap named here. | **PARTIAL** |
| 20.15 | Authentication, authorization | orders/worker.mjs | read only, not attacked here | test_dataset.py, test_keep.py, test_safeguards.py | UNVERIFIABLE | - | See the security rows: checked in a copy; the live service was not attacked. | Corrected in this audit | **VERIFIED** |
| 20.16 | Background workers, job scheduling | monitor.yml, quick.yml | 51 whole passes in 24 h of 48 due | test_dataset.py, test_keep.py, test_safeguards.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 20.17 | API services | api.py | local only | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | - | not in production | Close the gap named here. | **PARTIAL** |
| 20.18 | Secrets management | workflows | secrets come from GitHub settings | test_dataset.py, test_keep.py, test_safeguards.py | UNVERIFIABLE | SEC-4 | SEC-4. | Close the gap named here. | **PARTIAL** |
| 20.19 | Audit logs | changes.json, runs.json | kept with limits | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | DAT-4 | wrong author, DAT-4 | Close the gap named here. | **PARTIAL** |
| 20.20 | User preferences | store.ts | survive the upgrade | test_dataset.py, test_keep.py, test_safeguards.py | VERIFIED | - | Limit: one browser only | None needed | **VERIFIED** |
| 20.21 | Notifications | outbox | the queue was checked, delivery was not | test_dataset.py, test_keep.py, test_safeguards.py | UNVERIFIABLE | - | See the rows of section 14. | Close the gap named here. | **PARTIAL** |
| 20.22 | Observability | operations.py, guard.py | works | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | DAT-6 | DAT-6. | Corrected in this audit | **VERIFIED** |
| 20.23 | Migration path with costs | PLATFORM.md | D1 path and price given | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | - | operational effect is brief | Close the gap named here. | **PARTIAL** |

## 21 Reliability

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 21.1 | operations dashboard | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | runs on live copy; not in production at 06:32Z | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | - | Live since the release; read on 31 December, 11:27 UTC. | Corrected in this audit | **VERIFIED** |
| 21.2 | workers, jobs, source failures, freshness | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | `runs.json`, `health.json` | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 21.3 | research agents monitored | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | only "did it start" | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | MON-7 | MON-7 fixed; the shop search, the pulse and the mail task are not measured. | Close the gap named here. | **PARTIAL** |
| 21.4 | parser failures told apart | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | error text per source, no count | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | - | error text per source, no count | Close the gap named here. | **PARTIAL** |
| 21.5 | alert delivery, bot | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | bot counts not in `watchdog.json` yet | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | - | Live: 3 sent, 0 waiting, 0 failed in 24 h (old Worker). The new code has not sent yet. | Close the gap named here. | **PARTIAL** |
| 21.6 | email integration health | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | - | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | MISSING | - | No health check of the mail task. | Build it, or drop it from the scope. | **MISSING** |
| 21.7 | resource use, requests | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | passes, pages, minutes; short passes not counted | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | - | passes, pages, minutes; short passes not counted | Close the gap named here. | **PARTIAL** |
| 21.8 | queue backlog | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | `queue` | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 21.9 | heartbeats | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | GitHub and the Worker watch each other | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | MON-4 | MON-4 fixed. If GitHub and the Worker both stop, only the age on the site tells. | Close the gap named here. | **PARTIAL** |
| 21.10 | healthy differs from running | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | 2.0 does it; `worker.status` is always ok | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | MON-2 | MON-2: an alert when over 40% of pages are unread for a day. | Close the gap named here. | **PARTIAL** |

## 22 Agents

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 22.1 | roles defined with schedule, inputs, outputs | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | research and pulse in files; shop search and mail only in the task text | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | - | research and pulse in files; shop search and mail only in the task text | Close the gap named here. | **PARTIAL** |
| 22.2 | no redundant agents | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | MON-10, MON-7 | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | BROKEN | MON-10, MON-7 | MON-10: the pulse agent repeats what monitoring does. Recommendation: stop it (owner). | Owner's choice. | **BROKEN** |
| 22.3 | Roles considered: discovery, verification, research per game, price, availability, allocation, shipping, fraud, community, evidence, quality, alert check, reliability | PLATFORM.md | Nine processes cover the 14 roles; rules cover those that need no agent. | PLATFORM.md table; AGENT_EFFECTIVENESS_REPORT.md | - | - | Nine processes cover the 14 roles; rules cover those that need no agent. | None needed | **VERIFIED** |
| 22.4 | Performance indicators per agent | PLATFORM.md | Measured for monitoring, short pass, guard, bot; not for shop search, pulse and mail. | AGENT_EFFECTIVENESS_REPORT.md | - | MON-7 | Measured for monitoring, short pass, guard, bot; not for shop search, pulse and mail. | Give each a published count | **PARTIAL** |
| 22.5 | No claim of continuous operation without infrastructure | PLATFORM.md | Each start time measured in the run history. | AGENT_EFFECTIVENESS_REPORT.md | - | - | Each start time measured in the run history. | None needed | **VERIFIED** |

## 23 Independent QA

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 23.1 | failed background jobs tested | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | - | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | MON-4, MON-5, DAT-7 | MON-4, MON-5, DAT-7. | Corrected in this audit | **VERIFIED** |
| 23.2 | Duplicate suppliers | find_problems | none live | test_dataset.py, test_keep.py, test_safeguards.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| 23.3 | Duplicate alerts | outbox | no duplicate ids live | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | DAT-7 | DAT-7, RUN-1. | Corrected in this audit | **VERIFIED** |
| 23.4 | Wrong currencies | tests | live values sound | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | DAT-10 | mutants survive, DAT-10 | Close the gap named here. | **PARTIAL** |
| 23.5 | Box-to-case calculations | value.py | division is tested | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | DAT-2 | Corrected: DAT-2. | Corrected in this audit | **VERIFIED** |
| 23.6 | False restocks | opportunities.py, intel.py | DAT-1, DAT-9a | test_dataset.py, test_keep.py, test_safeguards.py | BROKEN | DAT-1, DAT-9, OPP-3, MON-1 | OPP-3, MON-1, DAT-1. | Corrected in this audit | **VERIFIED** |
| 23.7 | Stale listings | freshness.py | gate works | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | DAT-1 | DAT-1, RUN-2. | Corrected in this audit | **VERIFIED** |
| 23.8 | Unavailable products | cloud.py | sold-out words read | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | DAT-10 | untested, DAT-10 | Close the gap named here. | **PARTIAL** |
| 23.9 | Failed background jobs | backend/ntintel/dataset.py, keep.py, history.py | damaged files stop the pass | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | DAT-6, DAT-7 | Corrected: DAT-6, DAT-7. | Corrected in this audit | **VERIFIED** |
| 23.10 | Misleading rankings | hot.py | regression explained | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | OPP-1, OPP-8, OPP-9 | OPP-1 to OPP-8 fixed; no historical proof (OPP-9). | Close the gap named here. | **PARTIAL** |
| 23.11 | Product matching, shipping, tax, MSRP, preorders, allocations, supplier ratings, integrations, mobile, RTL, security | backend/ntintel/dataset.py, keep.py, history.py | other reviewers' areas | test_dataset.py, test_keep.py, test_safeguards.py | UNVERIFIABLE | - | Split over the rows of the other reviews. | Close the gap named here. | **PARTIAL** |
| 23.12 | Automated tests of each kind | backend/tests, e2e | 492 backend test functions | test_dataset.py, test_keep.py, test_safeguards.py | PARTIAL | DAT-10 | Corrected: DAT-10. | Corrected in this audit | **VERIFIED** |
| 23.13 | Acceptance criteria for each critical feature | backend/ntintel/dataset.py, keep.py, history.py | not searched for in full | test_dataset.py, test_keep.py, test_safeguards.py | UNVERIFIABLE | - | No list of acceptance criteria per feature was found in the repository. The defect register now holds "expected" for each corrected point. | Build it, or drop it from the scope. | **MISSING** |

## 24 Execution rules

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 24.1 | No fake listings, reviews, prices or opportunities | data/ | No invented record found: 24 shops, 10 product pages and 30 sent messages compared. | DATA_INTEGRITY_REPORT.md | - | - | No invented record found: 24 shops, 10 product pages and 30 sent messages compared. | None needed | **VERIFIED** |
| 24.2 | Small, meaningful commits | git log | Read. | - | - | - | Read. | None needed | **VERIFIED** |
| 24.3 | Documentation kept up to date | *.md | Documents updated with the corrections; ROADMAP has no acceptance criteria per item. | - | - | - | Documents updated with the corrections; ROADMAP has no acceptance criteria per item. | Add criteria | **PARTIAL** |
| 24.4 | No purchase, reservation, order or payment | whole repository | No code path places an order; the research guide forbids carts. | SECURITY_AUDIT.md | - | - | No code path places an order; the research guide forbids carts. | None needed | **VERIFIED** |
| 24.5 | No breaking production change without approval | release | 2.0 went live after the owner's choice on a card. | - | - | - | 2.0 went live after the owner's choice on a card. | None needed | **VERIFIED** |
| 24.6 | Not marked complete when it only works with mock data | - | Several rows here were marked done and are PARTIAL: kinds of alerts, Discord delivery, private area. | - | - | - | Several rows here were marked done and are PARTIAL: kinds of alerts, Discord delivery, private area. | See those rows | **PARTIAL** |

## 25 Deliverables

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| 25.1 | 1. Architecture audit | ARCHITECTURE.md, PLATFORM.md | Exists; matches the code where it was compared. | - | - | - | Exists; matches the code where it was compared. | None needed | **VERIFIED** |
| 25.2 | 2. Prioritized roadmap | ROADMAP.md | No dependencies, benefits, complexity, risks and criteria per item. | - | - | - | No dependencies, benefits, complexity, risks and criteria per item. | Complete it | **PARTIAL** |
| 25.3 | 3. Implemented improvements | CHANGELOG.md | Listed. | - | - | - | Listed. | None needed | **VERIFIED** |
| 25.4 | 4. Updated architecture diagram | PLATFORM.md | Exists. | - | - | - | Exists. | None needed | **VERIFIED** |
| 25.5 | 5. Database and data-flow documentation | PLATFORM.md, ALERTS.md | Exists; files and history described. | - | - | - | Exists; files and history described. | None needed | **VERIFIED** |
| 25.6 | 6. Agent responsibility matrix | PLATFORM.md | Exists. | - | - | - | Exists. | None needed | **VERIFIED** |
| 25.7 | 7. Security assessment | PLATFORM.md, SECURITY.md | Said more than was true about the limits of research agents (SEC-1, SEC-4); corrected now. | SECURITY_AUDIT.md | - | SEC-1, SEC-4 | Said more than was true about the limits of research agents (SEC-1, SEC-4); corrected now. | Owner's settings | **PARTIAL** |
| 25.8 | 8. Automated testing results | CI | 891 backend and 629 frontend tests at the release. | REGRESSION_TEST_REPORT.md | - | - | 891 backend and 629 frontend tests at the release. | None needed | **VERIFIED** |
| 25.9 | 9. Integration verification results | PLATFORM.md | Discord delivery was called working without a confirmed delivery (ALR-10). | INTEGRATION_VERIFICATION.md | - | ALR-10 | Discord delivery was called working without a confirmed delivery (ALR-10). | See that report | **PARTIAL** |
| 25.10 | 10. Performance assessment | - | No figures for many suppliers or slow phones before this audit. | PERFORMANCE_REPORT.md | - | UX-13 | No figures for many suppliers or slow phones before this audit. | See that report | **PARTIAL** |
| 25.11 | 11. Limitations and dependencies | PLATFORM.md | Listed; extended in AUDIT_REPORT.md. | - | - | - | Listed; extended in AUDIT_REPORT.md. | None needed | **VERIFIED** |
| 25.12 | 12. Production readiness assessment | PLATFORM.md | Was a list, not an assessment against criteria. | PRODUCTION_READINESS_SCORECARD.md | - | - | Was a list, not an assessment against criteria. | This audit | **PARTIAL** |
| 25.13 | 13. Deployment and rollback instructions | PLATFORM.md | Old code reads the new files in both games; tried on copies. | - | - | DAT-13 | Old code reads the new files in both games; tried on copies. | None needed | **VERIFIED** |

## Audit order 18: outside text

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| A18.1 | external text treated as untrusted | AGENT.md, desk/quotes.ts | desk is sound | test_research.py, answers.test.ts, asking.test.ts | PARTIAL | SEC-1, SEC-6, SEC-7 | SEC-1, 6, 7 | Close the gap named here. | **PARTIAL** |

## Audit order 19: privacy

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| A19.1 | private records cannot appear in public | PRIVATE.md | no private record found in public data | test_research.py, answers.test.ts, asking.test.ts | PARTIAL | - | separation of letters is by prompt only | Close the gap named here. | **PARTIAL** |
| A19.2 | cannot buy, pay or accept terms by itself | desk, bot, prompts | no such code; prompts forbid it | test_research.py, answers.test.ts, asking.test.ts | VERIFIED | - | Limit: mail replies are sent without preview | None needed | **VERIFIED** |

## Audit order 12: failure recovery

| # | Requirement | Files | Evidence at first look | Tests | First | Defects | State now | Corrective action | Final |
|---|---|---|---|---|---|---|---|---|---|
| A12.1 | network down, timeout, 5xx, 403, invalid HTML, changed structure | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | 18 stubs | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| A12.2 | rate limiting | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | - | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | MON-9 | Corrected: MON-9. | Corrected in this audit | **VERIFIED** |
| A12.3 | removed pages | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | - | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | BROKEN | MON-6 | MON-6. | Corrected in this audit | **VERIFIED** |
| A12.4 | duplicate executions | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | 147 writing jobs, 0 overlaps | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| A12.5 | crashes | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | half-written file is not published | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | PARTIAL | MON-5 | Corrected: MON-5. | Corrected in this audit | **VERIFIED** |
| A12.6 | scheduler restart | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | a cancelled check (28 Dec 10:44) did not break the chain | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | VERIFIED | - | Works as asked | None needed | **VERIFIED** |
| A12.7 | database down | backend/ntintel/cloud.py, fetch.py, live.py, guard.py; .github/workflows/monitor.yml, quick.yml | production has none; local worker not run | test_cloud.py, test_keep.py, test_guard.py, test_reading.py | UNVERIFIABLE | - | Production has no server database for monitoring. The 16 PostgreSQL tests run in CI only; an outage of the database was not simulated. | Needs access that this audit did not have. | **UNVERIFIABLE** |
