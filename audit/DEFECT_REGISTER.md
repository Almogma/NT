# Defect register

172 defects from three rounds of review on 31 December 2026. Baseline: `a8dc354`, the release of 2.0. Corrected on `review/tcg-ma-2.0-production-hardening`.

| Severity | Found | Fixed | Partly | Open | Accepted |
|---|---|---|---|---|---|
| P0 | 12 | 12 | 0 | 0 | 0 |
| P1 | 58 | 54 | 2 | 2 | 0 |
| P2 | 75 | 66 | 8 | 1 | 0 |
| P3 | 27 | 21 | 4 | 1 | 1 |

- **FIXED** means: corrected in code, with a test that runs in CI. The corrections are live since 31 December, 11:57 UTC (site and monitoring) and 12:49 UTC (bot).
- Rounds: 1 = ten reviews of the release; 2 = attack on the corrections; 3 = second attack by a reviewer who wrote none of them. The corrections of round 3 (R3, INT-1, UX-17) were tested by their author only.
- "Live" describes the site and the data on 31 December. A **latent** defect was reproduced in a copy; no live record showed it.
- Four entries (SEC-1, SEC-2, SEC-4, GATES-9) leave out details on purpose, because this repository is public. The owner has them.
- Where a reviewer gave no separate steps or cause, the entry says so.
- Evidence are the reviewers' measurements quoted in each entry. Their scripts lived in temporary copies and are not in the repository; the regression tests are.

## Not closed

| ID | Severity | State | What is left |
|---|---|---|---|
| SUP-9 | P1 | PARTIAL | Complaints known to be about other goods hold nothing; allocation risks count by the reviews behind them. One listing (cdjapan) waits for a person to read the evidence. |
| OPP-9 | P1 | PARTIAL | The backtest used later knowledge and was deleted. In its place: a hand-made order, a property test (hot implies a passing grade) and a test that an unknown never gains. This is no historical validation; the history is too short for one. |
| SEC-2 | P1 | OPEN (owner) | A check in CI refuses new commits of that kind. Removing the old ones means rewriting public history, which is the owner's decision. |
| SEC-4 | P1 | OPEN (owner) | The four steps are in SECURITY.md. The first goes together with a small change of two workflows, or the alerts stop. |
| PRC-7 | P2 | PARTIAL | Moves under 1% are no news. Shops that convert currency are not marked as such. |
| PRC-11 | P2 | PARTIAL | The home table says "n of m listings". Pack counts still need a second source, so none was marked confirmed. |
| SUP-15 | P2 | PARTIAL | New sign: an old story at a new address without an independent source. A changed contact, bank account or company name cannot be detected from what is stored. |
| OPP-14 | P2 | PARTIAL | Fixed for words. A disabled buy button on a page without such words is still not noticed. |
| LND-11 | P2 | PARTIAL | VAT is read from one rule; rules carry valid_from and valid_to, and the data check demands exactly one of a kind per day; the 72-hour rule was added. Still from secondary sources: the $75 limit, the $1,000 commercial limit, resale. |
| MON-10 | P2 | OPEN | Nothing was changed: the pulse agent is a scheduled task of the owner. Recommendation: stop it, because the live monitoring does its work. |
| SEC-7 | P2 | PARTIAL (owner) | Limits written in ACCOUNTS.md. Enforcing them means drafts only, or approval per message, in the task's settings: the owner's choice. |
| UX-13 | P2 | PARTIAL | Far less drawing, and longer time limits for the live files (10 to 30 seconds). The supplier data (about 369 KB compressed) is still one piece, so the first load on a slow phone still takes 6 to 8 seconds. |
| GATES-5 | P2 | PARTIAL | An unknown share of one-star reviews counts as the most the average allows. In a few shapes a score can still rise when a weak part becomes unknown. |
| SUP-16 | P3 | PARTIAL | Two shops corrected from evidence on file. The third (the-uncommon-shop) was not, because its page could not be read. |
| OPP-15 | P3 | OPEN | The scoring was reordered under OPP-6 and GATES-4, and this sensitivity study was not repeated afterwards. No threshold is known to be wrong; it is unknown which ones are idle now. |
| MON-12 | P3 | PARTIAL | A run is partial only above 25% failed pages, and the publishing groups were fixed. Offers without a watch and shops without a decision are data work and remain. |
| ALR-15 | P3 | PARTIAL | 120 drawings added; open One Piece pairs without a picture: 59 to 15 (decks, which are not pushed). |
| SEC-9 | P3 | ACCEPTED | ORDERS.md documents the lock. No private data is lost by any of the three. |
| R3-5 | P3 | PARTIAL | The stale wording is fixed. Two questions are still refused with a reason that does not fit ("Which Greek store..." and the price of "two boxes" in Hebrew). No wrong answer is given. |

## Duplicates

Reviewers worked apart, so some defects have several numbers: OPP-1 = PRC-1 = SUP-3, OPP-3 = ALR-2, OPP-4 = PRC-2, PRC-3 = DAT-2, RUN-3 = SCREENS2-3. Each keeps its entry, because each was reproduced on its own.

## All defects

### PRC-1 | P0 (latent) | An implausibly low price is not quarantined; at a trusted shop it becomes the best offer

- **Component:** backend/ntintel/identity.py:44 (`UNSAFE` lacks `price_low`), :242; grade.py `dangers()` ("and not trusted"); hot.py `run_checks`/`classify` (no price gate); intel.py:318 (review only when `price_too_low` is in the grade); connectors.py `read_listing` (feeds it, see PRC-2); cloud.py `_save_listing` / monitor.py `describe_change` (no jump check). Twin: frontend/src/identity.ts:57,166.
- **Description:** Wrong: when a reading falls to 15% of its price (one pack, a deposit, the wrong edition), the code notes `price_low` but still treats the price as comparable, scores price 30/30, and ranks it first. For a shop with credibility of 70 or more the "price_too_low" danger is suppressed, so no review entry is made either. Sweep of every monitored orderable listing, one at a time: `NT_GAME=one-piece uv run python 90 cases, 19 in the first ten, 2 tier `hot` + grade `exceptional` (oupi ST-37, ST-38 at EUR 2.99), 1 `hot_forwarding` + `strong` (miniature-market OP-18 box at USD 23.99), 2 more `strong`. Naruto: 17 cases, 10 in the first ten, 1 `hot_forwarding` + `strong` (kingdom-of-the-titans NT-01 box at CAD 67.49). Alert delivery was NOT exercised. outbox.py:200-280 shows hot tiers are always told for a trusted shop with an open offer.
- **Reproduction:** `cd backend; uv run python anime-world-gr nt-01-en booster_box 2000 EUR` -> position 17 to 0 of 287, standard to interesting, score 58 to 81, -81.6%, `cmp True [price_low 82]`, change text "price down from EUR 140.00 to EUR 20.00".
- **Expected:** held for review, not comparable, no alert, no place in ranking, `low_over` or deals.
- **Actual:** As described.
- **Root cause:** The "price is low" doubt was a remark on the product match, and the grade excused every shop above the trust limit from it.
- **Correction:** 40% or more under the reference (or the market): needs_verification, insufficient_evidence, no points, no push, not "promising", review entry, at every shop. Such a price also makes no market for others. A change of price also needs a second reading.
- **Regression test:** backend/tests/test_hot.py, test_grade.py, test_outbox.py
- **Final status:** FIXED, found in round 1

### PRC-2 | P1 | The page reader takes the cheapest variant and never reads its name

- **Component:** connectors.py:69 `read_listing`, :150 `_product_offers`.
- **Description:** The page reader takes the cheapest variant and never reads its name
- **Reproduction:** `uv run python and ` "deposit" 20 + "full payment" 150 -> EUR 20.00 "Booster pack" 6 + "Booster box" 150 -> EUR 6.00 "Japanese" 65 + "English" 150 -> EUR 65.00 box sold out at 150, pack in stock at 6 -> open, EUR 6.00 (also a false restock) `shared="case"` with pack 6, box 140, case 1600 -> 140 (the box), because the threshold is 6 x the cheapest price AggregateOffer lowPrice 6 / highPrice 1600 -> 6 member-tier price 90 listed before the public 120 -> 90; `priceType: ListPrice` listed first -> the struck-out price; `valueAddedTaxIncluded: false` -> kept with no mark
- **Expected:** As the reviewer proposed: carry `name`/`sku`/`url` of each variant, run it through identity with the watch's product, unit and edition, drop variants that name another package, edition or a deposit, and raise `Unreadable` when several remain at different prices. Skip ListPrice, StrikethroughPrice and member-tier specs; record tax.
- **Actual:** See Reproduction. Live impact: see PRC-3 for one confirmed wrong price. I could not count multi-variant pages: the Shopify shops answered 429.
- **Root cause:** The reader kept only the lowest number of a page and threw away the names beside it.
- **Correction:** Each price keeps its name/sku and is matched to the watched product, unit and edition. Deposits, list/strikethrough/member prices and other packages are dropped. Both ends of a price range are read. Several different prices with none matching = state unknown, no price, unless one equals the last known price. A second top-level product counts only if it is the page's own. availabilityEnds is honoured.
- **Regression test:** backend/tests/test_reading.py, test_connectors.py
- **Final status:** FIXED, found in round 1

### PRC-3 | P1 | A 24-blister case is published at the price of one blister

- **Component:** backend/ntintel/connectors.py, identity.py
- **Description:** Record: One Piece `offer:fantasy-sphere/op-17-blister-fr/blister_case`, title "Box of 24 Blisters One Piece OP-17 (FR) - Case", published EUR 6.50 from monitoring since 2026-12-24T19:03. The same shop's single OP-17 blister is EUR 6.50 and its OP-16 case is EUR 156.00. Research had left the case price empty.
- **Reproduction:** `python3 fantasy-sphere/op-17/`
- **Expected:** As the reviewer proposed: a case priced below (pieces x 0.4) of the same shop's single unit is not comparable and goes to review. Clear this price.
- **Actual:** Record: One Piece `offer:fantasy-sphere/op-17-blister-fr/blister_case`, title "Box of 24 Blisters One Piece OP-17 (FR) - Case", published EUR 6.50 from monitoring since 2026-12-24T19:03. The same shop's single OP-17 blister is EUR 6.50 and its OP-16 case is EUR 156.00. Research had left the case price empty. State today: sold_out, so it is in no deal. The shop says sales are paused; on reopening the change text is "available again, EUR 6.50" (run with review script: tier standard, position 73, comparable True).
- **Root cause:** no check of a case against the single unit. the reviewer did not open the page, so whether the shop's own data or our reader is at fault is unknown.
- **Correction:** A case or display priced under 40% of its pieces at the same shop: no price, not comparable, never pushed, listed for review when open. Values already stored are taken back. Note added to the record, nothing invented.
- **Regression test:** backend/tests/test_reading.py, test_connectors.py
- **Final status:** FIXED, found in round 1

### PRC-4 | P1 | Listings whose edition the page does not state are published as if it did

- **Component:** data/offers.json (`language_stated` left out, default true at dataset.py:517); shown by frontend/src/cards.ts:33 and backend cards.py:98 only when false.
- **Description:** Found by matching the notes: 35 Naruto and 2 One Piece records say in words that the page does not state the language or edition, yet carry `language_stated: true`. 16 are orderable: darkwing-boardgames (5), acardtcg (3), g-point-hobby-hk (3), tc-sundries-hk (3), popimon-il OP-17, decks-y-mazos OP-18. Matched by regex on the note; the reviewer did not reopen the shops' pages. Harm: darkwing NT-01 box (MXN 2,600) is the first entry in Naruto's published `deals` and the source of `low_over` 12.8, with no "language not stated" label. Its note also says the online stock is zero and orders are by message only.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: set the flag on these records; make `find_problems` fail when a note says so and the flag is missing; treat unstated edition as not comparable unless a second source settles it.
- **Actual:** As described.
- **Root cause:** The field that says "the page does not state the language" defaults to "stated", and nobody checked notes against it.
- **Correction:** 36 Naruto and 2 One Piece offers got `language_stated: false`, 4 banana-games offers `unit_stated: false`. find_problems now checks notes against flags.
- **Regression test:** backend/tests/test_dataset.py
- **Final status:** FIXED, found in round 1

### PRC-5 | P1 | Identity accepts part payments, accessories and "case fresh" boxes as certain and comparable

- **Component:** recognition.json
- **Description:** Identity accepts part payments, accessories and "case fresh" boxes as certain and comparable
- **Reproduction:** `uv run python (Naruto), `NT_GAME=one-piece ...` (One Piece). All of these return confidence `certain`, comparable True: "... Booster Box - 50% down payment", "... partial payment", "... pre-order fee", "... señal reserva 20€", "... zaliczka" -> full box price "NT-01 Case Fresh Booster Box English", "NT-01 Booster Box 1/12 Case English" -> booster_case (one twelfth of the goods) "NT-01 English Booster Box (Display Protector)" -> booster_box "NT-01 sleeved booster case 144 English" -> booster_case of 12 boxes "OP-18 Booster Box English opened no shrink" -> comparable in spite of `not_sealed`
- **Expected:** As the reviewer proposed: json files: add down payment, partial payment, reservation fee, señal, reserva, zaliczka, zadatek, aanbetaling, handpenning to `deposit`; exclude "case fresh" and "1/12 case" from `case`; add protector/acrylic as accessory; make `not_sealed` unsafe.
- **Actual:** See Reproduction. Live impact: none found in today's titles. Alerts for newly found pages use the same function.
- **Root cause:** The list of words that make a title something else was too short, and no word lowered the certainty.
- **Correction:** in identity.py and identity.ts, with shared samples.
- **Regression test:** backend/tests/test_identity.py, frontend/src/identity.test.ts
- **Final status:** FIXED, found in round 1

### PRC-6 | P2 | Trends mix in listings that cannot be bought, and "ready" can rest on one shop

- **Component:** market.py `_trend` (filters only `comparable`), `ENOUGH = 3` counts listings, not shops.
- **Description:** Not orderable among those compared, day window (`python3 Naruto boxes 33 of 43, cases 5 of 6; One Piece boxes 17 of 38, cases 3 of 5. The home page shows these as "Box prices: unchanged". Sold-out pages seldom reprice, so this pulls the median to 0. One Piece `all.trends.week` = ready, -2.1%, from 3 listings: two from the-one-piece-vault (OP-16 180 to 176, OP-18 193 to 189) and one unmoved fnac blister. Both falls lie between two research readings 11 hours apart on 24 December, not read since. This figure is in market.json; I found no screen that shows it.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: require orderable at both ends, at least 3 different shops, and a newest reading within a day of now.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Trends need orderable at both ends, 3 different shops, newest reading within a day.
- **Regression test:** backend/tests/test_market.py, frontend/src/market.test.ts
- **Final status:** FIXED, found in round 1

### PRC-7 | P2 | Small currency movements at some shops look like price moves

- **Component:** live.json
- **Description:** the-one-piece-vault (recorded as Romania, asks whole USD): six products read twice on 24 December each fell about 2% together (180/176, 193/189, 197/193, 215/211, 310/304, and 206/203). kantgame21 (Switzerland, USD) case: 987, 986, 982, 983, 981. That pattern fits a price converted from another currency; I infer it and did not see the base currency. Effect: 6 of Naruto's 13 published moves are under 0.5% and come from these two shops. The home page lists them for the week or month window. Related: nin-nin-game PCC-00-ja flips between USD 22.51 and CAD 32.46 in live.json history, at least 28 times from 27 to 30 December, so the shop's currency depends on where the reader runs. `like` correctly keeps these out of moves.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: ignore moves under 1%; fix the currency per shop where the shop offers it; mark converted-currency shops.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Moves under 1% are no news. Shops that convert currency are not marked as such.
- **Regression test:** backend/tests/test_market.py, frontend/src/market.test.ts
- **Final status:** PARTIAL, found in round 1

### PRC-8 | P2 | Exchange rates carry no date, and an old or damaged table is used silently

- **Component:** cloud.py:2078 `_rates_once`, review.py:175, state.json `rates`, cards.py:167.
- **Description:** Today's table looks sound (USD 0.30103, EUR 0.28303 per shekel; HKD/USD 7.85, DKK/EUR 7.48). The site keeps and shows a date; market.json, opportunities.json and cards.json have none, so the bot cannot show one.
- **Reproduction:** `uv run python feed down -> `{}` and the last saved table stays, with no age; a table dated 2025-01-02 with only USD -> accepted and replaces the full one; USD 3.32 (inverted) -> accepted.
- **Expected:** As the reviewer proposed: store date and source with the table; refuse a table without the main currencies or more than 10% off the last one; warn in health after 3 days; put the date in cards.json.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Rates carry date and source. A table that is partial, inverted, undated, older than the last, or >10% off on a main currency is refused. Date is in market.json and cards.json; health note after 3 days. No note while no date was ever received. No screen shows the date yet.
- **Regression test:** backend/tests/test_market.py, frontend/src/market.test.ts
- **Final status:** FIXED, found in round 1

### PRC-9 | P2 | Correct listings are thrown out of comparison because the title omits the game's name

- **Component:** identity.py `check_offer` passes only the title, though the page's address names the game.
- **Description:** Correct listings are thrown out of comparison because the title omits the game's name
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: when the title is silent on the game, let the record's own shop address or the known product answer; "EB05 Booster Box Display (ENGLISH)" on a page watched for EB-05 is enough.
- **Actual:** As described. Live, One Piece: 11 orderable offers fail with `not_this_game` or `product_unclear`: tcgisrael (7), the-one-piece-vault EB-05 box, EB-06 box, EB-06 case, steel-city-collectibles EB-03. They get no premium and are left out of ranges and deals, among them tcgisrael OP-17-ja at ILS 319, the only orderable OP-17-ja box, and OP-18-ja at ILS 249.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** in identity.py and identity.ts, with shared samples.
- **Regression test:** backend/tests/test_identity.py, frontend/src/identity.test.ts
- **Final status:** FIXED, found in round 1

### PRC-10 | P2 | The site's own averages do not apply the backend's comparability rule

- **Component:** frontend/src/market.ts `quote()` and `deals()` take every open price; no check of `price_kind` or `checkOffer().comparable`.
- **Description:** The site's own averages do not apply the backend's comparability rule
- **Reproduction:** prices 500, 520 and a deposit of 20 -> middle 500 from 3 listings (should be 510 from 2). A listing titled "Booster Case" filed as a box at 5000 -> middle 520 from 3.
- **Expected:** As the reviewer proposed: one shared filter for both.
- **Actual:** See Reproduction. Live: 3 Naruto listings are averaged on the home page and excluded in market.json (brickznmore NT-01 box, kantgame21 NT-01-ja box and case). No deposit-priced record exists today.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** one shared filter in market.ts.
- **Regression test:** backend/tests/test_market.py, frontend/src/market.test.ts
- **Final status:** FIXED, found in round 1

### PRC-11 | P2 | One Piece: 34 of 148 priced open offers have an official price but show no distance from it

- **Component:** data/offers.json, backend/ntintel/dataset.py
- **Description:** One Piece: 34 of 148 priced open offers have an official price but show no distance from it
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: a second source for those counts; say on screen how many offers the median covers.
- **Actual:** As described.
- **Root cause:** `_size()` needs a "confirmed" pack count, and 24 packs per box is marked `unverified` for OP-05 to OP-09, OP-13 to OP-15, OP-17 and others. The published "median 84.2% over" therefore covers only the sets with a corroborated count.
- **Correction:** The home table says "n of m listings". Pack counts still need a second source, so none was marked confirmed.
- **Regression test:** backend/tests/test_dataset.py
- **Final status:** PARTIAL, found in round 1

### PRC-12 | P2 | Four records say in words that the unit is unknown and are still filed as single items

- **Component:** data/offers.json, backend/ntintel/dataset.py
- **Description:** banana-games ST-01, ST-02, ST-03 and DP-01 at USD 65: "does not say whether that is a single item or a whole display". Sold out today. Other shops' median is about USD 20 to 24.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: allow an unknown unit, or a `unit_stated: false` flag that blocks comparison.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** 36 Naruto and 2 One Piece offers got `language_stated: false`, 4 banana-games offers `unit_stated: false`. find_problems now checks notes against flags.
- **Regression test:** backend/tests/test_dataset.py
- **Final status:** FIXED, found in round 1

### PRC-13 | P3 | Parser edges

- **Component:** msrp.py, money.ts
- **Description:** `_minor("1.234","EUR")` -> EUR 1.23 and `("1.299","PLN")` -> 1.30: a thousands dot is read as a decimal. Reject exactly three decimals. (` `parse_price("CA$5")` -> AUD 5.00 (msrp.py `BEFORE`: `A\$` matches inside `CA$`). Bandai pages only. PEN and CLP have no rate on the site (money.ts `ASKED_IN`), so 4 Naruto offers (none orderable) cannot be converted there, though the backend can.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** The behaviour under Correction.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** "1.234" is refused, CA$/AU$ are read right, PEN and CLP have a rate on the site.
- **Regression test:** backend/tests/test_reading.py, test_connectors.py
- **Final status:** FIXED, found in round 1

### SUP-1 | P0 | The top live Naruto offer is told as "accepts PayPal", and its page refuses cards

- **Component:** grade.py:52 `protected`, opportunities.py `_seller` ("paypal": supplier.accepts_paypal), hot.py `explain`/`boosts`, risks.py `_worked_out`, sites.py `_payment`.
- **Description:** Wrong: payment is one answer for the whole shop. Curiosity Video Games & More, NT-01 box, USD 119.76, is the only offer of tier "interesting" in the re-ranked Naruto file (grade standard, because it is still an interest list). Our own data (risk `irreversible_payment_only`, severity 3, and the offer's note) says that this box is payable only by ACH, cash, check, Bitcoin or store credit. Page read today: "Payment must be made via ACH, cash, check, Bitcoin, or store credit" and "Debit and credit cards are not accepted for this item." https://shop.curiosityvideogames.com/products/naruto-card-game-enter-naruto-uzumaki-booster-display-nt-01 Same shape: dracoon (PayPal and Klarna "not for pre-orders", accepts_paypal true, on the reliable page); my-hobby-my (a claim on file says its case takes only bank transfer or a Malaysian QR payment, card is on file for the shop).
- **Reproduction:** `curiosity.py`, which only changes the state from interest_list to preorder.
- **Expected:** high risk or at most interesting, and the words "no protected way to pay for this item".
- **Actual:** tier hot_forwarding, grade strong, grade_because [], pushed as shipmycards_deal, text "Why: 3.6% above our estimated price, rated 4.5 of 5 by buyers, accepts PayPal / Seller credibility: 87 of 100". Live today: opportunities.json already lists the reason `paypal` for this offer (state interest_list, so no push yet). The shop's requests close on 3 January 2027.
- **Root cause:** Payment was stored per shop, while shops decide it per product.
- **Correction:** `Offer.payments`, `Payment.preorders`; one function `ways_to_pay()` for ranking, grade, cards, signs, sites, "asked". The PayPal text and card field follow. Curiosity, my-hobby-my and dracoon filled in from evidence on file
- **Regression test:** backend/tests/test_credibility.py, test_risk.py, test_sites.py
- **Final status:** FIXED, found in round 1

### SUP-2 | P0 | A shop with only bank transfer or crypto reaches HOT and is pushed

- **Component:** hot.py `run_checks` (no payment check), `classify`; outbox.py `trusted`; hot.py `good_price`.
- **Description:** A shop with only bank transfer or crypto reaches HOT and is pushed
- **Reproduction:** "bank transfer only" and "crypto only": cred 87, tier hot, push hot_deal, grade interesting. "bank only + price -60%": the same with score 88. review script "no reviews, bank only": cred 74, push good_price.
- **Expected:** unsupported payment never becomes a hot deal (original section 4).
- **Actual:** See Reproduction. Live today: 2 shops at 70+ are unprotected: actionfiguremania-it 75 and gametrade 74. actionfiguremania-it was pushed on 25 December as "A shop found credible: Actionfiguremania, 81/100" (its score then). The event carries no payment information. No open offer of either is hot now.
- **Root cause:** the gate was added to the grade only. The payment part is 5 of 100 points in the opportunity score and 10 of 100 in credibility.
- **Correction:** Unprotected is never hot, never a deal push, and has its own first warning on the card. The owner's separate list stays
- **Regression test:** backend/tests/test_hot.py, test_grade.py, test_outbox.py
- **Final status:** FIXED, found in round 1

### SUP-3 | P0 (latent) | A price 60% or 90% too low at a "credible" shop is CRITICAL and pushed as super hot

- **Component:** grade.py `dangers` (`and not trusted`), hot.py (no gate), identity.py:242 (only a warning).
- **Description:** A price 60% or 90% too low at a "credible" shop is CRITICAL and pushed as super hot
- **Reproduction:** EUR 40 and EUR 10 against an official EUR 100: tier super_hot, grade critical, because [], push super_hot. Our own `price_low` warning and `price_far_below` sign (severity 3, waits for a person) are both present and ignored.
- **Expected:** too-low price waits for a person first (hacked page, deposit, single pack, typo).
- **Actual:** See Reproduction. Live today: 0 open offers at 25% or more under the reference.
- **Root cause:** Trust in a shop was taken as proof of a price.
- **Correction:** 40% or more under the reference (or the market): needs_verification, insufficient_evidence, no points, no push, not "promising", review entry, at every shop. Such a price also makes no market for others. A change of price also needs a second reading.
- **Regression test:** backend/tests/test_hot.py, test_grade.py, test_outbox.py
- **Final status:** FIXED, found in round 1

### SUP-4 | P0 | Open serious signs do not stop Critical/Exceptional: impersonation, fraud report, payment switched, undelivered orders

- **Component:** cloud.py:2050 `UNSAFE` (leaves out lookalike and domain_age), `credibility_ratings` (severe only from 4), allocation `broken_risks`, no use of risks.signals or trust flags in ranking.
- **Description:** Reproduce, all pushed: failed lookalike check: super_hot, critical copied VAT number and legal notice, 25 bought reviews, one-month domain, lookalike: cred 89, hot, exceptional `payment_switch` 3, `identity_not_confirmed` 3, `fraud_report_unconfirmed` 3 (without the sites check), `undelivered_orders` 3, `cancels_paid_orders` 3, `one_sided_cancellation` 3 with non-refundable terms: hot, exceptional review burst 20 to 300 and 300 reviews removed: super_hot, critical
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: a gate `sign_waits_for_review` (at most interesting, no push) for: lookalike failed AND official_address not passed; any allegation or indicator of severity 3+; any trust flag of kind review_burst, reviews_removed, one_star_rise. Keep a chance likeness with a proven address harmless.
- **Actual:** Reproduce, all pushed: failed lookalike check: super_hot, critical copied VAT number and legal notice, 25 bought reviews, one-month domain, lookalike: cred 89, hot, exceptional `payment_switch` 3, `identity_not_confirmed` 3, `fraud_report_unconfirmed` 3 (without the sites check), `undelivered_orders` 3, `cancels_paid_orders` 3, `one_sided_cancellation` 3 with non-refundable terms: hot, exceptional review burst 20 to 300 and 300 reviews removed: super_hot, critical Live today: shops at 70+ with an open sign of severity 3: 18 (names in live_check.py output), among them saga-concepts 81 and knight-and-day-games 71 (undelivered_orders), japan-figure 75 (cancels_paid_orders). 0 lookalike failures live. No hot offer now.
- **Root cause:** the risk engine only explains; nothing it finds reaches the gates.
- **Correction:** An open sign of severity 3+ (complaint, allegation, indicator, trust flag) stops recommendations and pushes until looked at. A certain harsh rule only bars strong/hot
- **Regression test:** backend/tests/test_hot.py, test_grade.py, test_outbox.py
- **Final status:** FIXED, found in round 1

### SUP-5 | P0 | "In stock" half a year before release, with no word on allocation, is Critical

- **Component:** hot.py `run_checks` availability; allocation.py marks `stock_before_release` and changes nothing.
- **Description:** The test `test_an_unconfirmed_allocation_is_said_and_bars_nothing` fixes this as intended. It contradicts original section 4 (allocation reliability, verification gates) and audit section 8 (unverified allocation, misleading availability).
- **Reproduction:** "in stock before release": NT-01 is released on 2027-06-25, state in_stock on 2026-12-24, no allocation terms: super_hot, critical, push. "allocation guarantee unverified, preorder": hot, exceptional, push.
- **Expected:** As the reviewer proposed: `stock_before_release` is a VERIFY gate. Allocation kind outside PROVEN (or unknown) bars super_hot/critical, and `exceptional` when confidence is under 45 or unknown.
- **Actual:** The test `test_an_unconfirmed_allocation_is_said_and_bars_nothing` fixes this as intended. It contradicts original section 4 (allocation reliability, verification gates) and audit section 8 (unverified allocation, misleading availability). Live today: none is hot. Any NT-01 page that says "in stock" would trigger it.
- **Root cause:** The mark "stock before release" was computed and used only for display.
- **Correction:** Stock before release needs verification. Allocation unknown/low bars hot, unproven bars super hot. Unknown or failed identity, risk, reviews, payment and product bar strong. As both findings ask, low allocation alone does NOT bar "strong"
- **Regression test:** backend/tests/test_hot.py, test_grade.py, test_outbox.py
- **Final status:** FIXED, found in round 1

### SUP-6 | P1 | A shop with no reviews is "strong" and pushed as found credible

- **Component:** scoring.json caps at 74 while hot.py CREDIBLE_SHOP and grades.min_credibility are 70; grade.py `doubts` ignores no_reviews, few_reviews, identity_unverified.
- **Description:** A shop with no reviews is "strong" and pushed as found credible
- **Reproduction:** "no reviews at all, all papers in order": cred 74, grade strong, push good_price. review script "fake identity: self-stated only, 6 reviews": cred 89 at coverage 54, strong, push.
- **Expected:** As the reviewer proposed: cap few reviews at 69, or add no_reviews/few_reviews/identity_unverified to `doubts` and to outbox.trusted. Also cap at 74 below 60% coverage: missing evidence must cost something.
- **Actual:** See Reproduction. Live today: 15 shops at 70+ have no review: gametrade, sakuraplay-sg, chococards, metamorph-center, stalozaidimai, general-card-shop-hk, fantasy-sphere, kaboom-il, popiece-il, tcgpro-inc-japan, 2-degree-studio, phoenix-tcg-ie, tcg-royal-si, sharkard-it, dragon-world-cz. Pushed: phoenix-tcg-ie, tcg-royal-si, sharkard-it ("New shop", rating null), bangerpack-se (4 reviews, "A shop found credible: Bangerpack, 74/100"), dragon-world-cz (listing).
- **Root cause:** The cap for shops without reviews (74) lies above the push line (70).
- **Correction:** The 70+ list stays; few or no reviews bar strong; the push title says "No customer reviews were found", "No reviews of online orders…" or "Few reviews…: n" (the bot does not show `details`, so it is in the title)
- **Regression test:** backend/tests/test_credibility.py, test_risk.py, test_sites.py
- **Final status:** FIXED, found in round 1

### SUP-7 | P1 | "Several buyers never got their order" does not stop the reliable-stores page

- **Component:** trust.py COMPLAINTS (no "delivery"), sites.py `_conditions`.
- **Description:** "Several buyers never got their order" does not stop the reliable-stores page
- **Reproduction:** listed.py "several recent buyers: order never arrived": listed=True, score 80. review script same theme: exceptional, push.
- **Expected:** As the reviewer proposed: condition `fulfilment`: value under 0.5 at confidence 0.4+ fails. Add "delivery" to COMPLAINTS where the theme is about goods that never came (needs its own topic, `undelivered`, so that slow post does not count). complaint_months 3 is short for pre-orders: use 12.
- **Actual:** See Reproduction. Live today: bescards-nl is LISTED with score 80 although our own record holds, from several buyers, orders not sent or never arrived (October 2026) and pre-orders cut in March 2026; its fulfilment part is 0.18. No risk was filed. Also listed with fulfilment under 50%: hikaru-distribution 0.14 (three single reports), il-covo-del-nerd 0.38, dracoon 0.40.
- **Root cause:** "Orders that never came" had no topic of its own in the review themes.
- **Correction:** Topic `undelivered`, complaints 12 months; allocation risks count as the reviews behind them say; ratings age (half after 12 months, none after 24); our own search URL proves nothing; own age limited by the domain; terms, contact and fulfilment for the strict page
- **Regression test:** backend/tests/test_credibility.py, test_risk.py, test_sites.py
- **Final status:** FIXED, found in round 1

### SUP-8 | P1 | A review count that nobody can trace lifts a shop from 69 to 88

- **Component:** credibility.py `_reviews` takes a directory's number at full weight.
- **Description:** kingdom-of-the-titans: 4.7 from 255 comes from https://hobbysupermarket.com/stores/au-royaume-des-titans . Read today: it names a Trustpilot profile as source, mentions eBay feedback, says it identified the website "by inference", and itself quotes Trustpilot 2.8 from 4 reviews. The real Trustpilot page has 4 reviews, 75% one star: https://www.trustpilot.com/review/kingdomtitans.ca Same kind: curiosity-video-games (103, no source named, nothing on online orders), atomic-empire, flipside-gaming, zcgames, dx-games, blue-mist-collectibles, knight-and-day-games. actionfiguremania-it's 1,699 reviews are Amazon sales, not its own site (https://www.trustami.com/review/teate-cash-carry-di-rating).
- **Reproduction:** counter.py: 88 with it, 69 without it. The shop was pushed twice on 28 December with "rated 4.67 of 5 by buyers".
- **Expected:** As the reviewer proposed: `basis` on ReviewProfile: own_orders / physical_store / other_channel / unsourced. Unsourced counts 0, the middle two count half and never toward "few reviews" or min_reviews.
- **Actual:** As described.
- **Root cause:** A number was stored without saying what it counts.
- **Correction:** `basis` on ratings, 30 pages labelled from notes on file
- **Regression test:** backend/tests/test_credibility.py, test_risk.py, test_sites.py
- **Final status:** FIXED, found in round 1

### SUP-9 | P1 | False positive: any pre-order risk, even severity 1 or one reviewer, makes a shop "high risk"

- **Component:** allocation.py `_past`: every risk in `broken_risks` is kept as "several" and recent; hot.py BROKEN -20; grade.py DANGER.
- **Description:** Live today, would be graded high risk as soon as they have an open offer: cdjapan (severity 2, "pre-orders of other goods"), japandco (2, two reviews), mythic-vault-gr (3, "One reviewer says"). gameology is high_risk now, and that one is supported (reviews on two sites, October 2026).
- **Reproduction:** review script: `preorders_cancelled` severity 1: cred 98, grade high_risk, push blocked. `cancelled_preorder` 3 from one reviewer: high_risk.
- **Expected:** As the reviewer proposed: take reports and recency from the matching themes; severity 1-2 counts as "one"; skip risks about other goods.
- **Actual:** As described.
- **Root cause:** Every pre-order risk was read as "several buyers, lately", whatever its evidence says.
- **Correction:** Complaints known to be about other goods hold nothing; allocation risks count by the reviews behind them. One listing (cdjapan) waits for a person to read the evidence.
- **Regression test:** backend/tests/test_credibility.py, test_risk.py, test_sites.py
- **Final status:** PARTIAL, found in round 1

### SUP-10 | P2 | Old ratings never age

- **Component:** credibility.py `_reviews` ignores as_of. Live at 70+: cardboard-collectible 89 rests on a sentence in an article of 11 September 2024 (https://thesmartlocal.com/read/cardboard-collectible-orchard/); without it the shop is unrated. az-card-games 87 (December 2024), kaissa 94 (July 2025), victory-road-collections 72, gamers-empyrean 88, miniature-market 88 (38,104 reviews as of February 2025).
- **Description:** Old ratings never age
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: halve the weight after 12 months, drop it after 24.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Ratings age: half weight after 12 months, none after 24.
- **Regression test:** backend/tests/test_credibility.py, test_risk.py, test_sites.py
- **Final status:** FIXED, found in round 1

### SUP-11 | P2 | "An independent page names this address" is passed by a map search we wrote ourselves

- **Component:** sites.py `_official_address`: looks for the domain anywhere in the review's URL.
- **Description:** "An independent page names this address" is passed by a map search we wrote ourselves
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: ignore URLs with /search, `?q=` and the like; prefer a finding's text.
- **Actual:** As described. Live: kortingopspeelgoed-nl, listed, proof = https://www.google.com/maps/search/Kortingopspeelgoed.nl+Kerk-Avezaath . listed.py shows the same with any shop. The shop itself is fine: WebwinkelKeur names kortingopspeelgoed.nl.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** A search or map address we wrote ourselves is no longer proof of anything.
- **Regression test:** backend/tests/test_credibility.py, test_risk.py, test_sites.py
- **Final status:** FIXED, found in round 1

### SUP-12 | P2 | A self-written "since 2012" outweighs a domain registered last month

- **Component:** credibility.py `_history`: min(trading + domain), any kind of source.
- **Description:** A self-written "since 2012" outweighs a domain registered last month
- **Reproduction:** review script "young domain+lookalike": domain 2026-11-01, shop's own page says 2012: cred 94, exceptional. Live: none now with a gap over two years.
- **Expected:** As the reviewer proposed: a shop's own trading date counts only up to the domain date; a gap over two years is a sign for a person.
- **Actual:** See Reproduction.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** A shop's own statement of age is limited by the age of its domain.
- **Regression test:** backend/tests/test_credibility.py, test_risk.py, test_sites.py
- **Final status:** FIXED, found in round 1

### SUP-13 | P2 | The reliable page does not need any refund or cancellation terms, or a contact

- **Component:** listed.py
- **Description:** The reliable page does not need any refund or cancellation terms, or a contact
- **Reproduction:** listed.py: terms, links and contacts emptied: listed=True. Live: the-uncommon-shop, house-of-cards-and-figures and coretcg are listed with no refund or cancellation terms on file.
- **Expected:** As the reviewer proposed: a condition `terms`, unknown until they were read.
- **Actual:** See Reproduction.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Topic `undelivered`, complaints 12 months; allocation risks count as the reviews behind them say; ratings age (half after 12 months, none after 24); our own search URL proves nothing; own age limited by the domain; terms, contact and fulfilment for the strict page
- **Regression test:** backend/tests/test_credibility.py, test_risk.py, test_sites.py
- **Final status:** FIXED, found in round 1

### SUP-14 | P2 | High separate scores on thin evidence look the same as proven ones

- **Component:** dimensions.py, views/dimensions.ts (green bar from 70 whatever the evidence).
- **Description:** High separate scores on thin evidence look the same as proven ones
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: no number under 30% evidence, a grey bar under 50%.
- **Actual:** As described. Live: 85 scores of 90+ rest on under 50% evidence (67 fulfilment, 18 business). Example: the-one-piece-vault fulfilment 94 with evidence 10%; op-official-shop-us business 100 with 10%. The small line "evidence 10%" is the only hint.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** No score under 30% evidence. Under 50% the bar is grey.
- **Regression test:** backend/tests/test_credibility.py, test_risk.py, test_sites.py
- **Final status:** FIXED, found in round 1

### SUP-15 | P2 | Signs the owner asked for that nothing detects

- **Component:** trust.json, risks.py, intel.py
- **Description:** No code compares contact details or business identities across sources, and none notices a changed contact or bank account. `payments` changes are seen only as a list of methods. Review patterns raise a flag in trust.json, but it is not among the signs in risks.py and not in the review queue of intel.py.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** The behaviour under Correction.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** New sign: an old story at a new address without an independent source. A changed contact, bank account or company name cannot be detected from what is stored.
- **Regression test:** backend/tests/test_credibility.py, test_risk.py, test_sites.py
- **Final status:** PARTIAL, found in round 1

### SUP-16 | P3 | Facts on file that drifted or were left out

- **Component:** data/suppliers.json, data/credibility.json
- **Description:** fantasiacards: a reviewer wrote on 4 December 2026 that the shop asked for extra money by direct bank transfer outside the site (https://www.trustpilot.com/review/fantasiacards.de). It is filed under "price" and raised no `payment_switch`. hikaru-distribution: one-star share is empty on file, the page shows 2%. Two buyers in July 2026 complain of the 3.7% cancellation fee, filed as "one", and no `cancellation_fee` risk (https://www.trustpilot.com/review/hikarudistribution.com). the-uncommon-shop: the 4,288 reviews are of three sites together. The .ch EN page alone shows 35 (4.96). The caution says so in part, the score uses all.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** The behaviour under Correction.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Two shops corrected from evidence on file. The third (the-uncommon-shop) was not, because its page could not be read.
- **Regression test:** backend/tests/test_credibility.py, test_risk.py, test_sites.py
- **Final status:** PARTIAL, found in round 1

### OPP-1 | P0 (latent) | An absurdly low price at a credible shop becomes super_hot + Critical and passes the push filter

- **Component:** grade.py `dangers` (price_too_low only `if not trusted`), hot.py `run_checks`/`good_price`, identity.py:243 (price_low is a warning that changes nothing), connectors.py `read_listing`/`_minor`.
- **Description:** How such a price arises, all reproduced in `conn.py`: "1.437" is read as 1.44; a ProductGroup with a pack in stock at 10 and the box SOLD OUT at 200 gives `in_stock, 10`; AggregateOffer lowPrice 9; a deposit as the price; another product's JSON-LD. `flap.py`: the monitor then announces "price down from EUR 1,437.00 to EUR 1.44".
- **Reproduction:** `alloc2.py`: a EUR 100 box at EUR 1.44, credibility 92 -> `super_hot critical 93`, `outbox.trusted True`, although identity carries `price_low 99`. review script 1c: -90% -> super_hot/critical. A monitored price that turns into EUR 20 (a deposit) under a record saying "full" -> super_hot/critical, premium -80.
- **Expected:** a price 40% or more under the reference, or a fall of more than half between two readings, is held for a person at EVERY shop.
- **Actual:** only at shops under 70. Live today: 0 records; one live price differs from the dataset by over 20% (the-one-piece-vault op-21-en box, USD 211 -> 258).
- **Root cause:** Same as SUP-3: the check of an absurd price applied only to shops that are not trusted.
- **Correction:** 40% or more under the reference (or the market): needs_verification, insufficient_evidence, no points, no push, not "promising", review entry, at every shop. Such a price also makes no market for others. A change of price also needs a second reading.
- **Regression test:** backend/tests/test_hot.py, test_grade.py, test_outbox.py
- **Final status:** FIXED, found in round 1

### OPP-2 | P0 (latent) | One offer can be "hot" and "High risk" at once, and the home page features it as passed

- **Component:** hot.py `classify` and thresholds.min_credibility 60 against grade.py min_credibility 70; views/hotzone.ts `earned = file.items.filter(isHot)`.
- **Description:** Reach: the bot's own push is safe for 60 to 69 because outbox.trusted needs 70. NOT safe: the home page, the queue item "Hot, 82 of 100" (review._add_opportunity), and any channel using NOTIFY_RULES (alerts.fits has no such check).
- **Reproduction:** review script: credibility 65 and bank transfer or crypto only -> `hot / high_risk [payment_unprotected]`; credibility 65 and -80% -> `hot / high_risk [price_too_low]`. Rendered with the real hotZone() : under "Only offers that passed every check" stands a card "82 ... High risk", while the counters above say 0 Critical, 0 Exceptional, 0 Strong.
- **Expected:** As the reviewer proposed: compute dangers before the tier; any danger or UNPROVEN reason -> needs_verification. Also hotzone: show only grades critical/exceptional/strong/interesting.
- **Actual:** Reach: the bot's own push is safe for 60 to 69 because outbox.trusted needs 70. NOT safe: the home page, the queue item "Hot, 82 of 100" (review._add_opportunity), and any channel using NOTIFY_RULES (alerts.fits has no such check). Live today: 0 (no hot offer in either game).
- **Root cause:** alerts and the hot section go by tier, the label by grade, and nothing ties them. No gate at all covers payment protection.
- **Correction:** Dangers are gates; tier and grade read the same list. Credibility limit 70 in both
- **Regression test:** backend/tests/test_hot.py, test_grade.py, test_outbox.py
- **Final status:** FIXED, found in round 1

### OPP-3 | P1 | LIVE: "unknown" turned into "orders are open". Five false opening alerts were queued for push on 29 December

- **Component:** cloud.py `_read_offer` (the branch `(before.state, now.state in OPEN) == ("unknown", True)`), outbox.py `_of_change`, daily.py `is_opening`.
- **Description:** LIVE: "unknown" turned into "orders are open". Five false opening alerts were queued for push on 29 December
- **Reproduction:** `flap.py`, first case: PreOrder -> no availability -> PreOrder gives `preorder_open: orders are open`.
- **Expected:** unknown availability never triggers an opening.
- **Actual:** the comment there assumes unknown means "not yet open". Live evidence: Anime World (Greece), five listings, read preorder on 28 Dec, unknown on 29 Dec about 14:55, preorder again about 20:15, same prices. outbox.json holds five events, category new_preorder, tag `push`, "NT-01 booster box at Anime World: orders are open, EUR 140.00" (also ST-01, ST-02, ST-03, DP-01). They had been open all along. That is 5 of the 7 new_preorder pushes in the Naruto queue. The daily report of 30 December lists all five as openings. (Tagged push is what I can prove; delivery the reviewer did not check.)
- **Root cause:** Silence of a page was compared with the state before it as if silence were a state.
- **Correction:** Command center: silence and the same state again is no opening. The push follows the same rule. One helper, `last_stated`, used by cloud, history, outbox, review, daily, intel.
- **Regression test:** backend/tests/test_outbox.py
- **Final status:** FIXED, found in round 1

### OPP-4 | P1 | The page reader takes the cheapest orderable thing on the page, whatever it is

- **Component:** connectors.py `read_listing`, `_json_ld`, `_product_offers`. Names of variants are never read.
- **Description:** A page whose data says InStock while the buy button is disabled reads as in stock unless sold_out_words are set; 71 of the 75 trusted Naruto watches and all 170 trusted One Piece watches have none.
- **Reproduction:** box OutOfStock 200 + pack InStock 10 -> `in_stock 10`. English out / Japanese in at 90 -> `in_stock 90`. Box OutOfStock + a RELATED product in its own ld+json script, or in a JSON list, InStock 5 -> `in_stock 5` (the comment says related items are excluded; they are only when nested). Page of a box and a case with a pack at 9 on it: shared=case returns the BOX price 200 as the case; shared=single returns the pack. An offer whose availabilityEnds is 2024 -> in_stock.
- **Expected:** As the reviewer proposed: carry the variant or product name into Listing; match it with identify() to the watched product, unit and language; if several stay and none matches, state unknown and no price. Use a second top-level Product only if its url or name is the page's own. Honour availabilityEnds.
- **Actual:** A page whose data says InStock while the buy button is disabled reads as in stock unless sold_out_words are set; 71 of the 75 trusted Naruto watches and all 170 trusted One Piece watches have none. Live today: which monitored pages have several variants is UNVERIFIED (hosts blocked here). Known shared pages with a live reading: Banana Games NT-01, Brints NT-01, Banana Games EB-06.
- **Root cause:** Same as PRC-2.
- **Correction:** Each price keeps its name/sku and is matched to the watched product, unit and edition. Deposits, list/strikethrough/member prices and other packages are dropped. Both ends of a price range are read. Several different prices with none matching = state unknown, no price, unless one equals the last known price. A second top-level product counts only if it is the page's own. availabilityEnds is honoured.
- **Regression test:** backend/tests/test_reading.py, test_connectors.py
- **Final status:** FIXED, found in round 1

### OPP-5 | P1 | "Strong", whose next step is "check and order", ignores failed checks

- **Component:** grade.py `UNPROVEN` and `doubts`; intel.py `GOOD`, `_next`.
- **Description:** "Strong", whose next step is "check and order", ignores failed checks
- **Reproduction:** identity unverified -> strong; risk never researched -> strong; 300 reviews at 2.0 of 5 -> strong; no reviews + identity 0 + never researched at credibility 72 -> strong, next = check_and_order. A pre-order whose shop says it may cut orders (allocation 30 of 100), or with a report of broken pre-orders (18) -> critical.
- **Expected:** As the reviewer proposed: add identity_unverified, risk_unchecked, weak_reviews, no_reviews, few_reviews to `doubts`; for goods not in hand add allocation_unknown/allocation_low, which bars critical and exceptional.
- **Actual:** See Reproduction. Live today: 0 strong or better. With grade max_premium 50, three One Piece offers would be strong.
- **Root cause:** A failed check that is no "gate" was not read by the grade.
- **Correction:** Stock before release needs verification. Allocation unknown/low bars hot, unproven bars super hot. Unknown or failed identity, risk, reviews, payment and product bar strong. As both findings ask, low allocation alone does NOT bar "strong"
- **Regression test:** backend/tests/test_hot.py, test_grade.py, test_outbox.py
- **Final status:** FIXED, found in round 1

### OPP-6 | P1 | Missing information raises score, tier, grade and position

- **Component:** opportunities.py `total`, `_parts`.
- **Description:** Coverage under 50 bars hot and interesting, and that held in every test. Above 50 nothing does.
- **Reproduction:** PayPal known "no" -> 89, hot, exceptional; PayPal unknown -> 93, super_hot, CRITICAL . Shipping confirmed 93, shipping never investigated 98 (review script 3b). Shipping "no" 62/standard, never investigated 73/interesting.
- **Expected:** As the reviewer proposed: rank on a lower bound: an unknown part earns what the worst known answer earns (or its lower quartile). Show the present number, if at all, as an upper bound.
- **Actual:** Coverage under 50 bars hot and interesting, and that held in every test. Above 50 nothing does. Live: hiding a known part RAISES the score of up to 45 of 58 orderable Naruto offers (price; shipping 32) and 94 of 148 One Piece offers (shipping; price 61), by up to 54 points. With unknown = 0, orderable offers at 65 or more fall from 3 to 0 (Naruto) and from 73 to 7 (One Piece); rank correlation with today's score is 0.65 and 0.20.
- **Root cause:** The score divided by the weight of what is known, so a missing weak part raised the rest.
- **Correction:** Score = proven / all weights; quantity only adds. 100 is reachable without it. Twin in agent.ts is equal
- **Regression test:** backend/tests/test_hot.py, test_grade.py, test_outbox.py
- **Final status:** FIXED, found in round 1

### OPP-7 | P1 | The list shows "100 of 100" on the offers known least, and the site and the published order disagree

- **Component:** views/oppcard.ts `scoreRing` (no coverage on the card), views/opportunities.ts `sorted`, opportunities.py `_firmness`.
- **Description:** Rank correlation of site order and published order: 0.68 Naruto, 0.62 One Piece , partly because the site groups by grade and the file by tier.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: one order, made in Python and used by the site; no score ring for insufficient_evidence and high_risk; coverage beside every score.
- **Actual:** Rank correlation of site order and published order: 0.68 Naruto, 0.62 One Piece , partly because the site groups by grade and the file by tier. Live, One Piece: score 100 at coverage 25 popimon-il/op-17-en and prb-02-en (unrated shop); 100 at coverage 10 fsx op-18 blister; 100 at coverage 40 fsx op-17 blister, graded HIGH RISK. 32 offers graded insufficient or high risk show 80 or more; the best offer that was checked shows 90. Naruto: brodepot nt-01-ja pack 90 at coverage 10, HIGH RISK.
- **Root cause:** The site sorted by another rule than the published file and hid the coverage.
- **Correction:** Score = proven / all weights; quantity only adds. 100 is reachable without it. Twin in agent.ts is equal
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 1

### OPP-8 | P1 | LIVE: an allocation called "confirmed by the store" that its evidence does not support

- **Component:** data/allocations.json
- **Description:** data/allocations.json, fantasiacards: basis `retailer_confirmed`, evidence "Pre-orders start only after an allocation is received. 12 displays make a sealed case." That is a policy; no allocation was received, and the offer is still "announced". It gets 65 of 100 and the reason allocation_confirmed ("The store or its distributor confirms the allocation"). It is the only "confirmed" record among live offers. The record applies to all products (`products: null`), so it covers every other pre-order of that shop too. The other 13 Naruto and 15 One Piece records (depends_on_distributor) match their text. aquitaz nt-01-ja rests on the page of the English box.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: change to `unconfirmed` or `depends_on_distributor`; validate that a confirmed basis has a quote and a named product.
- **Actual:** As described.
- **Root cause:** A label was filed by hand, and no rule asked for a quote and a product.
- **Correction:** fantasiacards → depends_on_distributor. Validation needs a quote and products. This also moved magic-omens to "expected", whose entry names no product
- **Regression test:** backend/tests/test_hot.py, test_grade.py, test_outbox.py
- **Final status:** FIXED, found in round 1

### OPP-9 | P1 | The backtest cannot validate the weights

- **Component:** backtest.py, bt.py, INTELLIGENCE.md
- **Description:** backtest.py `wrong_pairs`. It finds 2 comparable pairs (Naruto) and 7 (One Piece). Result with the price weight set to 0: the same, 0/2 and 1/7 . So it does not measure the one question it names. Circular: a "wrong" pair is defined by price and credibility, two inputs of the score. It measures no outcome. Look-ahead: rerank uses today's research and rates and passes the published result of the SAME moment as `before`. Harmless for the newest pass (0 offers dated after it); on an older copy it would leak. A reading dated 30 days ahead counts as fresh (super_hot); the dataset validator does reject future dates. What history permits: 142 readings of 83 Naruto listings since 22 Dec, 208 of 165 One Piece. 6 real sell-outs/reopenings for Naruto, 12 for One Piece. Too few to test any prediction. INTELLIGENCE.md says this honestly.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: replace by the monotonicity tests of OPP-6 and a snapshot test on hand-ranked cases; keep outcome tests for when there are 50 or more events.
- **Actual:** As described.
- **Root cause:** The comparison used what was learned about the shops later, and the history is nine days long.
- **Correction:** The backtest used later knowledge and was deleted. In its place: a hand-made order, a property test (hot implies a passing grade) and a test that an unknown never gains. This is no historical validation; the history is too short for one.
- **Regression test:** backend/tests/test_hot.py, test_grade.py, test_outbox.py
- **Final status:** PARTIAL, found in round 1

### OPP-10 | P2 | "Orderable now" counts readings up to a week old

- **Component:** intel.py, stock.ts
- **Description:** intel.py `run`/`_counts` count every open state. Live: 58 Naruto, of which 40 were read within the site's own 24-hour limit (stock.ts); 148 One Piece, of which 68. 45 of the 80 old ones are never monitored. 56 of 98 One Piece offers "in stock" are older than 36 hours; 60 are 5 to 7 days old and not yet "stale". otakura-it op-18 case (read 24 Dec) is graded interesting.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: count only what was read within 24 hours and show the rest as "was open when last read".
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** 24 h rule; first opening is not a restock; not orderable is at most standard; guaranteed only with a confirmed basis that may not be cut
- **Regression test:** backend/tests/test_hot.py, test_grade.py, test_outbox.py
- **Final status:** FIXED, found in round 1

### OPP-11 | P2 | The event feed calls a first opening a "restock"

- **Component:** intel.py, kind.py
- **Description:** intel.py `_kind`: announced -> in_stock, interest_list -> in_stock and None -> in_stock all give `restock` , counted under confirmed restocks. connectors.is_restock, which demands sold_out, is not used. Live today: 0 such changes.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: use is_restock/is_reopening there.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** 24 h rule; first opening is not a restock; not orderable is at most standard; guaranteed only with a confirmed basis that may not be cut
- **Regression test:** backend/tests/test_hot.py, test_grade.py, test_outbox.py
- **Final status:** FIXED, found in round 1

### OPP-12 | P2 | A waiting list is "interesting" and leads the daily report

- **Component:** data/agent.json, backend/ntintel/hot.py
- **Description:** hot.classify does not require an open state below hot; daily.build_report picks `top` by tier. Live: the only "top" item for Naruto is curiosity-video-games NT-01 box, an interest list, grade standard. One Piece: two of five are standard (24% over the reference).
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: pick by grade and by open state.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** 24 h rule; first opening is not a restock; not orderable is at most standard; guaranteed only with a confirmed basis that may not be cut
- **Regression test:** backend/tests/test_hot.py, test_grade.py, test_outbox.py
- **Final status:** FIXED, found in round 1

### OPP-13 | P2 | "Guaranteed" is shown on the store's word alone

- **Component:** intel.py, alloc2.py
- **Description:** intel.py `_status`: guaranteed = yes with basis unconfirmed or depends_on_distributor, even with "may be reduced", gives status "guaranteed" at confidence 25 to 30 . Live today: 0.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: require a proven basis and no "reducible"; else "store promises".
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** 24 h rule; first opening is not a restock; not orderable is at most standard; guaranteed only with a confirmed basis that may not be cut
- **Regression test:** backend/tests/test_hot.py, test_grade.py, test_outbox.py
- **Final status:** FIXED, found in round 1

### OPP-14 | P2 | The sold-out words are easy to miss

- **Component:** conn.py
- **Description:** connectors.says_sold_out needs a whole line equal to the word and stops at the first line containing "related". "Sold out - notify me" and a description with the word "related" both read as in stock .
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: match at the start of a button or label; stop only at a heading.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Fixed for words. A disabled buy button on a page without such words is still not noticed.
- **Regression test:** backend/tests/test_reading.py, test_connectors.py
- **Final status:** PARTIAL, found in round 1

### OPP-15 | P3 | Two thresholds change nothing on live data

- **Component:** data/agent.json, backend/ntintel/hot.py
- **Description:** Halving or adding half to any weight changes no grade in either game; grade fresh_hours, far_below, low_credibility and max_market_gap change none across the ranges tried. The grade is decided by gates, not by the score. This is not wrong, but the score adds little that the owner can rely on.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** The behaviour under Correction.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** The scoring was reordered under OPP-6 and GATES-4, and this sensitivity study was not repeated afterwards. No threshold is known to be wrong; it is unknown which ones are idle now.
- **Regression test:** none
- **Final status:** OPEN, found in round 1

### LND-1 | P0 | Import charges at the forwarder's border are neither counted nor named; the total reads as complete

- **Component:** frontend/src/door.ts:95-101 (toDoor), ways.ts COST_PARTS and taxes(); bot uses the same.
- **Description:** Wrong: a Canadian, Japanese or European shop is routed to Redbox/ShipMyCards in the USA. The goods are first imported into the USA. US low-value exemption is suspended and duties of 10% or 12.5% apply since 24 Jul 2026 (zonos.com/us-tariff-updates, Federal Register 2026-12669, USTR fact sheet). Same for a non-EU shop to Redbox NL: Dutch VAT, EUR 3 duty per item type since 1 Jul 2026 and a EUR 2 handling fee since 1 Nov 2026 (business.gov.nl). No cost part, no "at least", no note. Not settled: exact rate for these cards. It depends on country of origin, and "informational materials" are exempt; I could not read the exemption list. So it must be "not known", not a guessed percent.
- **Reproduction:** lnd_final.test.ts, real bot function on live cards: `banana-games op-21-en ... ≈ ₪1487 to your door through Redbox in the USA (estimate)`; eb-06-en ≈ ₪1079; `kingdom-of-the-titans nt-01-en ≈ ₪1352`.
- **Expected:** "At least ₪1487 ... without US import charges".
- **Actual:** Wrong: a Canadian, Japanese or European shop is routed to Redbox/ShipMyCards in the USA. The goods are first imported into the USA. US low-value exemption is suspended and duties of 10% or 12.5% apply since 24 Jul 2026 (zonos.com/us-tariff-updates, Federal Register 2026-12669, USTR fact sheet). Same for a non-EU shop to Redbox NL: Dutch VAT, EUR 3 duty per item type since 1 Jul 2026 and a EUR 2 handling fee since 1 Nov 2026 (business.gov.nl). No cost part, no "at least", no note. Not settled: exact rate for these cards. It depends on country of origin, and "informational materials" are exempt; I could not read the exemption list. So it must be "not known", not a guessed percent. Live: best way AND no gap named: 4 offers (banana-games eb-06, op-21, eb-07; kingdom-of-the-titans nt-01-en box), 3 of them active bot cards. 16 more have it as best way with only another gap named (skyfox, nin-nin-game, aquitaz, tcg-europe, beyondverse-it, samurai-sword-tokyo, p-rex-hobby, god-pack-games, hobby-genki, kingdom case).
- **Root cause:** suppliers.json, banana-games, shipping.usa.cost: "Duties and taxes are added at checkout". the reviewer re-read that page: "For orders to the United States, duties and taxes are added at checkout".
- **Correction:** New named part "import charges abroad": zero only when shop and warehouse share a country or are both in the EU, or the shop says that US duty is included; otherwise it is named as missing on the site and in the bot. No rate is guessed.
- **Regression test:** frontend/src/door.test.ts, routes.test.ts, plans.test.ts
- **Final status:** FIXED, found in round 1

### LND-2 | P0 | "With tax" prices add 18% import VAT to goods sold inside Israel

- **Component:** assumptions.ts:33 landedUnit (draft VAT 18% on any price). Used by answers.ts:129, explorer.ts:82, views/against.ts:88, views/opportunities.ts:62, hotprefs.ts:95.
- **Description:** The analyst, asked "what is the landed cost of a booster box?", answers: "TCGisrael, about ₪294 for a box with tax and the fees you set." Also wrong the other way: $75 exemption ignored, and shipping, clearance and handling left out, so 97 of 125 One Piece and 43 of 48 Naruto priced offers are below the door sum. The Prices table heads this column "Landed estimate / עלות משוערת עד הבית", and the opportunities sort "Lowest cost in Israel" uses it. Foreign shops without shipping therefore rank against Israeli shops with false VAT.
- **Reproduction:** `VITE_GAME=one-piece ... lnd_landed.test.ts`: tcgisrael op-18-ja asks ₪249; landedUnit ₪293.8; the door sum on the same site ₪284 with delivery. eb-05-ja ₪430 -> ₪507.4 against ₪465.
- **Expected:** As the reviewer proposed: replace landedUnit at all five uses by doorFor(...).ways[0] with its `missing`; show "at least"; sort complete sums first. Delete landedUnit.
- **Actual:** The analyst, asked "what is the landed cost of a booster box?", answers: "TCGisrael, about ₪294 for a box with tax and the fees you set." Also wrong the other way: $75 exemption ignored, and shipping, clearance and handling left out, so 97 of 125 One Piece and 43 of 48 Naruto priced offers are below the door sum. The Prices table heads this column "Landed estimate / עלות משוערת עד הבית", and the opportunities sort "Lowest cost in Israel" uses it. Foreign shops without shipping therefore rank against Israeli shops with false VAT. Live: 24 One Piece offers of Israeli shops carry the false VAT.
- **Root cause:** a second calculation remained after door.ts was built, though PURCHASING.md says "There is no second calculation".
- **Correction:** The second, wrong calculation was deleted. Every screen, the budget and the analyst use the one door sum. Goods of a shop in Israel carry no import VAT.
- **Regression test:** frontend/src/door.test.ts, routes.test.ts, plans.test.ts
- **Final status:** FIXED, found in round 1

### LND-3 | P1 | The "One order" calculator calls a sum complete although clearance is not in it

- **Component:** landedcost.ts (Part has no clearance), views/calculator.ts:58, assumptions.ts:21.
- **Description:** Also VAT stays 18% for goods of $75 or less, and duty has to be typed as 0 by hand below $500.
- **Reproduction:** lnd_misc.test.ts. $160 goods + $40 shipping, all five fields filled, rate 3: "Estimated total ₪708", nothing named as missing. The same purchase in "Compare routes", DHL: ₪800.10 complete. Difference ₪92.10 = 71.60 + 20.50 clearance.
- **Expected:** As the reviewer proposed: work the page out with routeCost (direct), or add a clearance part and use the import_rules thresholds.
- **Actual:** As described.
- **Root cause:** Two calculators with two lists of cost parts.
- **Correction:** "One order" uses the same sum as "Compare routes", with clearance and insurance, and asks who brings the parcel.
- **Regression test:** frontend/src/door.test.ts, routes.test.ts, plans.test.ts
- **Final status:** FIXED, found in round 1

### LND-4 | P1 | US sales tax is not in the sum, and the headline and the push do not say so

- **Component:** door.ts notesOf ("salestax") is shown only in details; doors.ts doorLine and telegram/door.ts doorLine/doorSum do not carry it; it is never in `missing`.
- **Description:** US sales tax is not in the sum, and the headline and the push do not say so
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: part `sales_tax`, missing for a US shop sending to a US warehouse unless the shop or state is known to charge none.
- **Actual:** As described. Live: miniature-market op-18-en: "≈ ₪754", complete, through Redbox USA. 20 more US offers have this way as best and name only domestic shipping.
- **Root cause:** The note was only in the details, not among the missing parts of the sum.
- **Correction:** US sales tax is a named missing part (Oregon: zero).
- **Regression test:** frontend/src/door.test.ts, routes.test.ts, plans.test.ts
- **Final status:** FIXED, found in round 1

### LND-5 | P1 | Private page: a cancelled order hides money that did not come back

- **Component:** desk/calc.ts `active`/`committed`; money(), exposure() and alerts() skip cancelled orders.
- **Description:** Case B: stage delivered, 6 of 10 received, paid in full: exposure [] and no alert, so 4 undelivered boxes vanish.
- **Reproduction:** lnd_desk.test.ts case A: EUR 500 deposit, cancelled, nothing refunded: paid 0, exposure [], alerts [], left = the full ₪10,000 budget; balance() itself knows paid 500.
- **Expected:** As the reviewer proposed: keep cancelled orders with paid - refunded > 0 in paid, atRisk and left (as "to be refunded"), with an alert. For received < allocated keep the unreceived share at risk even at stage delivered.
- **Actual:** Case B: stage delivered, 6 of 10 received, paid in full: exposure [] and no alert, so 4 undelivered boxes vanish. Live impact: unverifiable, the reviewer did not open private records.
- **Root cause:** Cancelled orders were left out of all money sums, also of what was already paid.
- **Correction:** Optional refund reason (owed / goodwill); old records read as before
- **Regression test:** frontend/desk/*.test.ts
- **Final status:** FIXED, found in round 1

### LND-6 | P1 | Site CRM totals count an unknown price as zero and subtract one store's overpayment from another's debt

- **Component:** views/crm.ts sums(): `sum + (pick(d) ?? 0)`; due not floored per order.
- **Description:** Site CRM totals count an unknown price as zero and subtract one store's overpayment from another's debt
- **Reproduction:** lnd_final.test.ts. Three EUR orders: 100 owed; price unknown; 100 with 400 paid. Shown: "Order total = €200, Paid = €400, Still to pay = -€200". Nothing says one price is missing.
- **Expected:** As the reviewer proposed: count unknowns and show them (desk `add` already does); sum max(0, due), show overpaid apart.
- **Actual:** See Reproduction.
- **Root cause:** "Unknown" was added as zero, and debts were summed before they were floored.
- **Correction:** An unknown price is counted apart. An overpayment at one store no longer reduces the debt to another.
- **Regression test:** frontend/desk/*.test.ts
- **Final status:** FIXED, found in round 1

### LND-7 | P2 | Private page: "Left of the budget" reads exact when it is only a maximum

- **Component:** desk/calc.ts money(), views.ts:79 and :182. outcomeCard already says "at most" for scenarios.
- **Description:** Private page: "Left of the budget" reads exact when it is only a maximum
- **Reproduction:** review script case F: an order with no price and no shipping: orders.unknown 1, shipping.unknown 1, left 10000 printed plainly. Import VAT and clearance on orders are not in it or named. Case I: an order in a currency with no rate leaves "left" untouched.
- **Expected:** As the reviewer proposed: carry unknown into left, print "at most", name import tax as not included.
- **Actual:** See Reproduction.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** The figure says "at most" when a sum is unknown.
- **Regression test:** frontend/desk/*.test.ts
- **Final status:** FIXED, found in round 1

### LND-8 | P2 | Exact thresholds are missed by floating point

- **Component:** ways.ts: goods go to shekels and back to dollars, then `<=` 75/150/500/1000.
- **Description:** Exact thresholds are missed by floating point
- **Reproduction:** lnd_edge.test.ts: 5 x $100 at 3.3219 (the live rate) -> missing [duty]; 2 x $250 at the unrounded live rate 1/0.30103 -> missing [duty], at 3.3219 -> none. Exactly $500 judged above in 5118 of 40000 cases. The budget planner then drops the offer as "unsure"; at $1,000 it adds the over-$1,000 fees (₪216 in a grid case with Redbox). Insurance can also gain one extra $100 step.
- **Expected:** As the reviewer proposed: round goodsUsd, cif and insurance dollars to cents before comparing.
- **Actual:** See Reproduction.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Sums are rounded to cents before they are compared with a limit.
- **Regression test:** frontend/src/door.test.ts, routes.test.ts, plans.test.ts
- **Final status:** FIXED, found in round 1

### LND-9 | P2 | Minimum order is ignored in the price to the door and in budget plans

- **Component:** door.ts, plans.ts never read shipping.minimum_order. phd ($400), gametrade (below EUR 100 not shipped), coqui ($550), carta ($250), tcgpro-inc-japan (5 boxes) have one.
- **Description:** Minimum order is ignored in the price to the door and in budget plans
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: structured minimum (money or units); below it a way is not open; planner starts at the first allowed count.
- **Actual:** As described. Live: none of the five shops has an offer in either game today (checked). By code reading; no failing record exists now.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** `minimum_order` holds a sum or a number of boxes. No way is open below it, and plans start from it. Filled for 5 shops from text already on file.
- **Regression test:** frontend/src/door.test.ts, routes.test.ts, plans.test.ts
- **Final status:** FIXED, found in round 1

### LND-10 | P2 | Goods over $1,000 get no commercial-import warning in the door sum or the push

- **Component:** door.ts summed() drops RouteCost.warnings (also israel_unconfirmed, so ShipMyCards is offered as a way though forwarders.json has ships_to_israel null).
- **Description:** Official background missing from the rules: Knesset research paper: up to 30 units of one kind count as reasonable up to $1,000 and 5 units above it.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: pass warnings through and show them in the one-line text.
- **Actual:** Official background missing from the rules: Knesset research paper: up to 30 units of one kind count as reasonable up to $1,000 and 5 units above it. Live: best way for 17 offers over $1,000 (3 Naruto, 14 One Piece), e.g. universe-tcg cases ≈ ₪12,458+. Only "duty" is named.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** The warning over $1,000 is in the line of the site and of the bot.
- **Regression test:** frontend/src/door.test.ts, routes.test.ts, plans.test.ts
- **Final status:** FIXED, found in round 1

### LND-11 | P2 | Tax rules: weak sources, the 72-hour rule is absent, VAT is written in three places

- **Component:** ways.ts, import_rules.json, door.ts:104,
- **Description:** Values are right today (see Held up), but vat_exempt, duty_exempt, vat and resale rest on third-party pages, not the Tax Authority. ImportRule has no valid_from/valid_to. Two parcels from one supplier within 72 hours are taxed as one (kolzchut.org.il, updated 29 Dec 2026; Knesset paper). ways.ts taxes each order alone, and no text warns. VAT 18 is in import_rules.json, 1.18 in door.ts:104, 18 in assumptions.ts:22. ynet, 28 Dec 2026: a rise to 19% is under discussion, possibly from early 2027, not decided.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: read the percent from the rule everywhere; add valid_from/valid_to; add the 72-hour rule as a rule and a note.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** VAT is read from one rule; rules carry valid_from and valid_to, and the data check demands exactly one of a kind per day; the 72-hour rule was added. Still from secondary sources: the $75 limit, the $1,000 commercial limit, resale.
- **Regression test:** backend/tests/test_dataset.py
- **Final status:** PARTIAL, found in round 1

### LND-12 | P2 | The saved-scenario tag "Cheapest per unit" goes to an incomplete one

- **Component:** views/calculator.ts saved(): `each === best` ignores cost.missing.
- **Description:** The saved-scenario tag "Cheapest per unit" goes to an incomplete one
- **Reproduction:** $100 without shipping, fees and duty, ₪354, gets the tag over a complete $90 + $20 one, ₪389.40.
- **Expected:** As the reviewer proposed: only complete scenarios compete, as compareRoutes does.
- **Actual:** See Reproduction.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** An incomplete scenario cannot be called the cheapest.
- **Regression test:** frontend/src/door.test.ts, routes.test.ts, plans.test.ts
- **Final status:** FIXED, found in round 1

### LND-13 | P3 | DHL service tiers are measured on goods; the guide points to value with shipping

- **Component:** data/import_rules.json, frontend/src/routes.ts
- **Description:** import_rules dhl-service-75/150/1000 measured_on "goods". The guide's $75-1,000 section says value for customs (CIF), while its table says goods value: ambiguous. For $140 goods + $30 shipping the app takes ₪31; by CIF it is ₪71.60. No live offer has a complete direct way from abroad, so no exact total is affected now.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: ask DHL; until then use CIF or mark as assumed.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** The step is marked "assumed" where the two readings give different steps.
- **Regression test:** frontend/src/door.test.ts, routes.test.ts, plans.test.ts
- **Final status:** FIXED, found in round 1

### LND-14 | P3 | The budget planner misses a plan that fits exactly when the budget has a fraction

- **Component:** budget.ts, lnd_grid.test.ts
- **Description:** budget.ts: size = floor(budget/step), order costs are rounded up. lnd_grid.test.ts: 29 of 16,000 brute-force comparisons differ, e.g. budget 333.33 and an order of 333.33 for 12 boxes: planner gives 2 boxes. A dollar budget is always fractional in shekels. Never over budget.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: work in agorot, or give the last cell the full budget.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** The planner counts in cents. 16,000 brute-force cases: 0 differences.
- **Regression test:** frontend/src/door.test.ts, routes.test.ts, plans.test.ts
- **Final status:** FIXED, found in round 1

### MON-1 | P1 | another product on the watched address becomes this product's price and a push alert

- **Component:** `backend/ntintel/fetch.py:67-90` (`get` follows redirects on the host and does not return the final address), `connectors.py:62` `read_listing` (never looks at the product's name), `cloud.py` `_read_offer`.
- **Description:** No sanity limit on the price either: 1.40 instead of 140.00 gives score 81 and the same push. Breadth: 59 priced Naruto pages tried one at a time, each redirected to "Pokemon Elite Trainer Box" at 60% of the last price: 42 created an own `push` event, 14 of these pages came out `hot` or `hot_forwarding` (Oupi NT-01 box "Hot, 91 of 100").
- **Reproduction:** review script, `full2.py`. The page of `shop-anime-world-gr` (NT-01 box, EUR 140) redirects to a page whose JSON-LD is "One Piece OP-10 Booster Box", 99.90, InStock.
- **Expected:** unreadable / review queue.
- **Actual:** health `ok`, NT-01 becomes EUR 99.90, score 58 -> 77, tier `interesting`, outbox event `price_drop` prio 1 tag `push`: "Got cheaper: NT-01 booster box at Anime World". Same with a Kayou box on the same address (95.00: score 80). Live impact today: none proven. Pages and product names are not kept, so nobody can tell afterwards (that is itself a gap).
- **Root cause:** The address after a redirect was not returned to the caller, and the product name on the page was not compared.
- **Correction:** The final address is returned. Clearly another product, by name (or by address after a redirect) = unreadable, and the offer keeps its old state. No name = old behaviour. A redirect to another package is unreadable, the offer keeps its state
- **Regression test:** backend/tests/test_reading.py, test_connectors.py
- **Final status:** FIXED, found in round 1

### MON-2 | P1 | One Piece is mostly not being watched, and nothing says so

- **Component:** health.json, cloud.py, review.py:770
- **Description:** Consequence: 35 of 148 open offers are `monitored: true` with a last reading over 24 h old, 18 of them over 72 h, 15 still `stage: active`. E.g. `fantasiacards/op-08-en/booster_box` in_stock/`interesting`, 156 h; `s-games/op-20-en`, `s-games/eb-06-en`, `s-games/eb-07-en` 160 h; `banana-games/eb-06-en` 161 h; `aquitaz/op-14-en`, `op-16-en` 56 h; eight `universe-tcg` cases/boxes 161-164 h (`pending`). With offers never watched: 36 open + `active` offers over 24 h old. `health.json` of One Piece: `worker.status: ok`, `incidents: []`, `unread: []`.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: run (d) for every game; add an incident when the median age of open offers exceeds 24 h or over 40% of sources are unread for 24 h; `monitored` only when the last good reading is younger than e.g. 3x the target; stage of an open offer unread for 24-36 h becomes `pending`. Start a pass with the longest-refused page, and let the games take turns at going first. Drop pages that cannot be read from GitHub's addresses, or say "checked by hand".
- **Actual:** Consequence: 35 of 148 open offers are `monitored: true` with a last reading over 24 h old, 18 of them over 72 h, 15 still `stage: active`. E.g. `fantasiacards/op-08-en/booster_box` in_stock/`interesting`, 156 h; `s-games/op-20-en`, `s-games/eb-06-en`, `s-games/eb-07-en` 160 h; `banana-games/eb-06-en` 161 h; `aquitaz/op-14-en`, `op-16-en` 56 h; eight `universe-tcg` cases/boxes 161-164 h (`pending`). With offers never watched: 36 open + `active` offers over 24 h old. `health.json` of One Piece: `worker.status: ok`, `incidents: []`, `unread: []`. Live: 104 of 204 sources failing, 103 of them HTTP 429. 23 pages never read once, 33 more last read over 3 days ago. `latency_minutes`: median 821 (13.7 h), p90 9570 (6.6 days). Shopify pages outside the short list: 98 pages, target median 720 min, real median age 3706 min, 18 within target. fantasiacards.de: 24 of 26 pages on 429, 9 never read.
- **Root cause:** (a) `cloud.py` main: patience is 1 once Naruto's pass was refused (`SHOPS_BUSY`), so a whole One Piece pass stops Shopify at its first 429. Six of the last six passes show exactly 1 failure and 5-15 pages. (b) refused pages go last (`_due`), so they are never reached. (c) `health.MOST_SHOPS = 0.9`, so 51% failing is no incident. (d) `_follow_shops` (unread > 12 h) runs only `if GAME.id == "naruto"` (`review.py:770`).
- **Correction:** Unread-shop alert and incident `old` for every game (starts above 40% of pages older than a day, or median age of open offers above 24 h; ends at 30%). `monitored` only while read lately. Open and unread for 36 h = `pending`. Games take turns on Shopify; the 2 longest-refused pages start; at most 3 pages of a shop in another game's whole-pass turn
- **Regression test:** backend/tests/test_cloud.py, test_keep.py, test_guard.py
- **Final status:** FIXED, found in round 1

### MON-3 | P1 | a captcha or maintenance page on Bandai's site is told as verified official news

- **Component:** backend/ntintel/cloud.py
- **Description:** `cloud.py` `_read_official` takes any text with status 200; `connectors.read_lines` only refuses an empty page. Also: `ops.py` "captcha 200 everywhere": 169 of 174 fail, the Bandai pages stay `ok`, so the incident "Bandai's pages can't be read" cannot open.
- **Reproduction:** review script. `bandai-news` answers 200 "Scheduled maintenance: the site returns soon. We apologise for the delay to pre-orders." -> source `ok`, item `official_update`, `status: verified`, outbox `official` prio 1 `push`: "Bandai news: news about release date, orders and supply". A captcha text gives "news about price, release date".
- **Expected:** As the reviewer proposed: the page must still hold most of the known lines/links (e.g. at least 30% of the last reading, or a known link of the site); otherwise `Unreadable`. Tell new lines only after two equal readings, as `_read_shipping` already does.
- **Actual:** `cloud.py` `_read_official` takes any text with status 200; `connectors.read_lines` only refuses an empty page. Also: `ops.py` "captcha 200 everywhere": 169 of 174 fail, the Bandai pages stay `ok`, so the incident "Bandai's pages can't be read" cannot open. Live impact: 0 `official_update` items in today's feeds.
- **Root cause:** Any change of text on an official page counted as news, whatever page came back.
- **Correction:** A page that lost over 70% of its lines, or a short maintenance/captcha page, is unreadable (accepted if identical for 7 days). New lines need two readings, or a new link on the site. Plain-text official news therefore comes one reading later.
- **Regression test:** backend/tests/test_reading.py, test_connectors.py
- **Final status:** FIXED, found in round 1

### MON-4 | P1 | if One Piece's pass dies, nobody is told

- **Component:** monitor.yml, quick.yml, guard.py
- **Description:** `monitor.yml` runs it with `continue-on-error`, `quick.yml` with `|| echo warning`; `guard.py` and the Worker (`frontend/telegram/watch.ts`) read only Naruto's `health.json`.
- **Reproduction:** `misc.sh`: `one-piece/state.json` = `{` -> the pass exits with a ValidationError; `guard.faults(...)` = `{}`. The GitHub run stays green.
- **Expected:** As the reviewer proposed: guard reads `ran_at` of every game in `games.json` and tells a fault `game:one-piece` after 75 min.
- **Actual:** `monitor.yml` runs it with `continue-on-error`, `quick.yml` with `|| echo warning`; `guard.py` and the Worker (`frontend/telegram/watch.ts`) read only Naruto's `health.json`. Not happened so far: largest gap between One Piece passes in 300 runs is 34.5 min.
- **Root cause:** The guard looked at the whole pass of the first game only.
- **Correction:** The guard tells when another game was not read for 75 min
- **Regression test:** backend/tests/test_cloud.py, test_keep.py, test_guard.py
- **Final status:** FIXED, found in round 1

### MON-5 | P2 | no backup, and one damaged file stops everything until a person repairs it

- **Component:** .github/scripts/live-data.sh
- **Description:** `live-data.sh save` makes one commit and force-pushes; the failed-pass step publishes the directory again. `load`/`Files.load` raise on a damaged file. `state.json` = `{}` loads silently with 0 sources: all known lines, cool-downs and sent-alert memory are gone without a word.
- **Reproduction:** `attack_state.sh`, `kill.sh`. Damaged `state.json`, `changes.json`, `runs.json` or `health.json` each raise before a page is read. A damaged file is published over the good one, and the branch then holds 1 commit: the last good state is reachable only by a SHA nobody recorded. With `runs.json` damaged the step "Record a failed pass" fails too.
- **Expected:** As the reviewer proposed: validate all files before `save`, refuse on error or when sources/offers/history shrink by more than half; keep a daily copy on a second branch (`live-data-backup`, last 14); fall back to it on load and say so.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** `keep.py` + `live-data.sh load/save/backup/restore`: checks before publishing, refuses a shrink, repairs from `live-data-backup` (14 days, one commit), never starts from zero by itself
- **Regression test:** backend/tests/test_cloud.py, test_keep.py, test_guard.py
- **Final status:** FIXED, found in round 1

### MON-6 | P2 | a removed page (404/410) leaves the offer open for a week

- **Component:** backend/ntintel/cloud.py
- **Description:** a removed page (404/410) leaves the offer open for a week
- **Reproduction:** review script "404", "404 5 days", "404 10d": state stays `preorder`, stage `active` after 5 days, `pending` only once `stale` (7 days). There is a `page_gone` entry in `problems`, no change of the offer.
- **Expected:** As the reviewer proposed: two 404/410 readings at least an hour apart -> state `unknown`, stage `unavailable`, reason "page removed", and one message if it had been open.
- **Actual:** See Reproduction. Live: 3 gone pages (shumiya x2, onytcg), all already `sold_out`, so no harm today.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Two 404/410 answers an hour apart: state unknown, stage unavailable, `gone_at`, one message if it was open
- **Regression test:** backend/tests/test_reading.py, test_connectors.py
- **Final status:** FIXED, found in round 1

### MON-7 | P2 | research that is refused is lost for hours, and nobody is told

- **Component:** res.py
- **Description:** 4 of the last 500 "Publish research" runs were refusals: 2 "checks failed", 2 "The data changed in the meantime and could not be merged" (29 Dec 10:50 and 22:45). The workflow does not retry. In three of the four the run ended up published after a second push; the one of 22:45 did not. (The run of 24 Dec 10:23 is also logged as not published; cause not looked up.) Damage: the 29 Dec 22:23 run noted Spielwarenparadies24 with an English NT-01 box at EUR 199.99. Refused. It entered as "new shop" in the run of 30 Dec 16:23, 18 hours later. `_miss_research` and `_down` look only at `started_at`. Repro `res.py`: every research run of 4 days `failed`, not published -> no incident, no message (only `runs_failed` 4 of 55 = degraded in 2.0).
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: merge records by id instead of by text line; on conflict rebase and check again once; open the `research` incident after 2 unpublished runs in a row.
- **Actual:** As described.
- **Root cause:** research and the 3-hour shop search both append at the end of the same JSON files.
- **Correction:** Merge by record id, one retry, incident `refused` after two refused runs in a row, one concurrency group per branch
- **Regression test:** backend/tests/test_cloud.py, test_keep.py, test_guard.py
- **Final status:** FIXED, found in round 1

### MON-8 | P2 | priority does not reach most pages

- **Component:** prio.py
- **Description:** Real age against target , Naruto: urgent pages on the shops' own servers 14 of 18 within target (median 1 min). Urgent Shopify pages in the short list: 1 of 17 within target, median 175 min against 5. Shopify pages of normal pace outside it: 25 of 73. One Piece urgent Shopify pages: 0 of 41, medians 1194 and 491 min. So priority works for own-server shops and is an intention for Shopify, which is most of the shops. The site and `every_minutes` show the target. 51 (Naruto) and 106 (One Piece) sources are more than an hour overdue; the oldest One Piece one 147 h. `health.due_at` was already in the past in both files.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: publish the measured interval per source (last 5 readings) and show that, not the target.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** `measured_minutes` in live.json; appears after two good readings of a page
- **Regression test:** backend/tests/test_cloud.py, test_keep.py, test_guard.py
- **Final status:** FIXED, found in round 1

### MON-9 | P2 | Retry-After as a date is ignored

- **Component:** backend/ntintel/fetch.py
- **Description:** `fetch.py` accepts digits only. Repro review script: 429 with `Retry-After: Sat, 02 Jan 2027 06:30:00 GMT` -> next look in 6 minutes. With `3600` it waits an hour, correctly.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: `email.utils.parsedate_to_datetime`; same cap of 7 days.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** As proposed: `email.utils.parsedate_to_datetime`; same cap of 7 days.
- **Regression test:** backend/tests/test_cloud.py, test_keep.py, test_guard.py
- **Final status:** FIXED, found in round 1

### MON-10 | P2 | the three-hour pulse agent has produced nothing on record

- **Component:** doubts.md
- **Description:** It fires on time, 8 times a day (18 of its threads since 29 Dec 02:53, about 20-40 s each, all closed without a word in the two the reviewer opened). Its ledger, which keeps 60 days, holds `"told": {}` after a week; `doubts.md` is empty (research may have emptied it). The bot already sends every good price and opening.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: stop it, or run it only when the outbox has a hot event, as a check before the push (which would also cover MON-1).
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Nothing was changed: the pulse agent is a scheduled task of the owner. Recommendation: stop it, because the live monitoring does its work.
- **Regression test:** none (an operating choice)
- **Final status:** OPEN, found in round 1

### MON-11 | P2 | clock running behind lets an older reading replace a newer one

- **Component:** order.py
- **Description:** Repro `order.py`: pass clock 2 h behind -> `last_checked_at` moves from 06:15 back to 04:00, a point dated 04:00 is appended after later ones, and the state changes to `sold_out`. Unlikely on GitHub's machines.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: refuse a pass whose clock is behind `ran_at`/`quick_at`; never move `last_checked_at` back.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** A pass whose clock is over 2 min behind the last one stops; less than that takes the later time
- **Regression test:** backend/tests/test_cloud.py, test_keep.py, test_guard.py
- **Final status:** FIXED, found in round 1

### MON-12 | P3 | smaller ones

- **Component:** rhythm.py, openings.json
- **Description:** `rhythm.py`/`openings.json`: 6 shops, at most 2 known days, 0 openings, 0 windows. It changes no order today. Counting `hint:` in the logs is wrong: git itself prints 9 `hint:` lines per job. In 27 sampled short passes there were 0 real hints, so the stock lists confirmed nothing in that sample. A scheduled task for 1 January counts these lines. 21 of 54 game passes in those 27 short runs ended "out of time". `publish-research` has one concurrency group for every push to `claude/`; a waiting research publish can be cancelled by an unrelated push. 5 cancelled runs, none near a research run. Whole passes are `partial` in 47 of 48, so the word tells nothing. 46 (Naruto) and 102 (One Piece) reliable shops are "undecided": no page read and no reason noted (`watch_coverage`). 171 of 272 Naruto offers have no page watched.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** The behaviour under Correction.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** A run is partial only above 25% failed pages, and the publishing groups were fixed. Offers without a watch and shops without a decision are data work and remain.
- **Regression test:** backend/tests/test_cloud.py, test_keep.py, test_guard.py
- **Final status:** PARTIAL, found in round 1

### ALR-1 | P1 | In-stock One Piece blisters at a reliable shop were never told on Telegram

- **Component:** frontend/telegram/categories.ts:54 (`about`)
- **Description:** What: for another game `about()` returns nothing unless the event has a card that is a blister. A shop that becomes credible is told as `credible:<shop>` with no card and its open blisters in `also` (outbox.py `build`, rises). The monitoring marks it `push`, the bot throws it away. Live, in D1: all three rows are `skipped / category`. MGH Collectibles (84/100, 30 Dec 08:00): six ENGLISH blisters in stock (EB-05, OP-14, 15, 16, 17, 18; USD 10.95 to 14.95). HamaCards (86, 30 Dec 15:35): OP-10 French. Steel City (80, 24 Dec): EB-03 and OP-17 English. They are in stock in opportunities.json now. This is exactly the owner's One Piece wish (blisters, 70+, English first). Discord did take the three events. The offers can be found in the bot's lists (/onepiece).
- **Reproduction:** `npx vitest run -c vitest.red.ts telegram/mgh.test.ts` runs the published events through the real `decide` with default settings: `credible:mgh-collectibles push=true about=[] {"send":"no","because":"category"}`; same for `credible:hamacards-fr` and `credible:steel-city-collectibles`.
- **Expected:** one message naming the open blisters.
- **Actual:** nothing, and no trace except a D1 note.
- **Root cause:** two filters that disagree about what a One Piece push is; no check that a `push` event ends as sent.
- **Correction:** A One Piece shop found credible with open blisters is told. Before: 3 such events, 0 told. After: MGH Collectibles (6 blisters named) and HamaCards pass; Steel City, which has no blister listed, stays out. `/health` counts `skipped_push`.
- **Regression test:** frontend/telegram/*.test.ts
- **Final status:** FIXED, found in round 1

### ALR-2 | P1 | Five false "Pre-order opened" alerts after our own reading failed to state the stock

- **Component:** backend/ntintel/cloud.py:825, outbox.py:572
- **Description:** What: `unknown -> preorder/in_stock` is announced as an opening. The state before `unknown` is ignored. Held: `unknown` never gives the word "restock" (`is_restock` needs sold_out), nor passes `/radar` or `/urgent`.
- **Reproduction:** py_checks.py part A: `unknown->preorder: new_preorder`, `unknown->in_stock: new_preorder`. red.test.ts R12 shows `unknown -> in_stock` rendered as "Pre-order opened / In stock", which is wrong in its own words.
- **Expected:** As the reviewer proposed: in `_read_offer`, compare with the last STATED state in `history.points` (skip `unknown`). Same orderable state: no news. sold_out/announced/interest_list before: opening as now. Nothing stated before: a separate kind "stock now stated", worded "can be ordered (first time the page says so)". Do the same in `_of_change`/`build`, which work from Change.before.
- **Actual:** What: `unknown -> preorder/in_stock` is announced as an opening. The state before `unknown` is ignored. Held: `unknown` never gives the word "restock" (`is_restock` needs sold_out), nor passes `/radar` or `/urgent`. Live: Anime World (GR), 29 Dec 20:05 to 20:22 UTC: NT-01 box, DP-01, ST-01, ST-02, ST-03. History in live.json: `preorder 28 Dec 09:24 -> unknown 29 Dec 14:52-15:02 -> preorder 20:05-20:22`, same price throughout. Each was sent as "🟢 Pre-order opened" to the owner, to the friend, and to Discord. NT-01, DP-01 and ST-01 had been told on 28 Dec, so they are also duplicates (the only three offers sent twice in all of D1).
- **Root cause:** Same as OPP-3.
- **Correction:** One helper, `last_stated`, used by cloud, history, outbox, review, daily, intel.
- **Regression test:** backend/tests/test_outbox.py
- **Final status:** FIXED, found in round 1

### ALR-3 | P1 | One malformed event stops all alerts for ever, silently

- **Component:** frontend/telegram/deliver.ts:66-104
- **Description:** What: `decide`, `outdated`, `JSON.parse` run in the first loop without a guard. An exception there leaves the whole batch at `sending`; after ten minutes it is taken again, oldest first, and fails again. The three-day age check comes after `decide`, so the event never ages out. Nobody would know: `owner_failed_at` stays unset, no row is `dead`, guard.py does not look at `waiting`. Trigger in practice: a change of the card's shape between backend and an older or newer Worker, as now with 2.0.
- **Reproduction:** red.test.ts R1: event without `card.purchase` plus two good ones: 0 sends at minutes 0, 1, 5, 11 ... and still 0 after 5 days; all three rows `sending`, attempts 0. R1b: the same when `product`, `shipping` or `verification` is missing. Missing `price` only delays that event; missing `supplier`, `url`, `tier` is survived.
- **Expected:** As the reviewer proposed: try/catch per row in that loop, settle a throwing row as `dead` with the error; do the age check first; drop malformed cards in `Store.add`. guard.py: a fault when `waiting` > 0 and the oldest is over 15 minutes.
- **Actual:** As described.
- **Root cause:** The loop that decides had no protection per row, and the age check came after the step that can fail.
- **Correction:** Rows are judged one by one, age first; an unreadable row becomes `dead` and is counted. `/health` -> `delivery.oldest_waiting_minutes`. Live files: 546 events and 77 cards rendered, 0 malformed, 0 thrown.
- **Regression test:** frontend/telegram/*.test.ts
- **Final status:** FIXED, found in round 1

### ALR-4 | P1 | A price far above the reference is pushed in green without saying so

- **Component:** frontend/telegram/render.ts:297, backend/ntintel/discord.py `_price`
- **Description:** What: the comparison with the reference is shown only when `premium <= 0`. When we know that a price is far above it, the message is silent (Discord only turns its stripe orange).
- **Reproduction:** red2.test.ts S7 (`says 171%: false`), and the rendered live events in live.test.ts.
- **Expected:** As the reviewer proposed: always show the line when a premium is known, with 🔴 from a threshold (for example 50%); same in discord.py.
- **Actual:** What: the comparison with the reference is shown only when `premium <= 0`. When we know that a price is far above it, the message is silent (Discord only turns its stripe orange). Live messages sent: Kingdom of the Titans NT-01 box CAD 449.99 and case CAD 5,399.99, both 171% above our estimate, 28 Dec; Anime World ST-01, 133% above, 28 Dec, and ST-01/02/03, 132%, 29 Dec; MasterPacks PEB-01, 100% above Bandai's calculated price, 29 Dec; EB-06, 51% above.
- **Root cause:** The message was written before premiums existed and was never given the figure.
- **Correction:** Telegram and Discord always say the premium when it is known; 🔴 from 50%. Of 33 open cards 12 have a known premium, all above the reference, 11 of them 50% or more. Before, a premium over 50% was not said.
- **Regression test:** frontend/telegram/*.test.ts
- **Final status:** FIXED, found in round 1

### ALR-5 | P2 | A One Piece message is never corrected when the offer closes

- **Component:** cloud.py `share_with_bot` (only `push` events), radar.ts:42 (only active offers)
- **Description:** TELEGRAM.md: sold out "still correct[s] a message that was sent". For Naruto it does (5 live edits). For One Piece the closing event never reaches the queue.
- **Reproduction:** red.test.ts R11: opening sent, closing arrives in one-piece/outbox.json, no edit, no row.
- **Expected:** As the reviewer proposed: pass closing events of any key that was sent (`message_id` not null) into the queue, for radar and shared events alike.
- **Actual:** TELEGRAM.md: sold out "still correct[s] a message that was sent". For Naruto it does (5 live edits). For One Piece the closing event never reaches the queue. Live: MasterPacks PEB-01 box told 29 Dec 21:09 as open; sold out 30 Dec 01:57 (one-piece/live.json). D1 holds only the opening, so the message still says 🟢.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** One Piece messages that were sent are corrected, from one-piece/outbox.json.
- **Regression test:** frontend/telegram/*.test.ts
- **Final status:** FIXED, found in round 1

### ALR-6 | P2 | The One Piece switch does not switch One Piece off

- **Component:** deliver.ts:80-88, settings.ts `decide(..., radar=true)`
- **Description:** With `/radar on`, categories are skipped, so with the One Piece switch off both blisters and boxes of One Piece are still sent. Reproduction: red2.test.ts S2: `one_piece off, radar on: blister sent, booster_box sent`. Without the radar the two games are independent (R10).
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: in `decide`, when the event is One Piece and `one_piece` is off, return no, also for the radar; or `/radar naruto`.
- **Actual:** With `/radar on`, categories are skipped, so with the One Piece switch off both blisters and boxes of One Piece are still sent. Reproduction: red2.test.ts S2: `one_piece off, radar on: blister sent, booster_box sent`. Without the radar the two games are independent (R10). Live: the radar is on since 28 Dec; the owner never changed settings, so no wrong message yet. Boxes through the radar are by the owner's own spec.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** The One Piece switch and the reader's radar count on every way (push, radar, lists, round-up, briefing, mails). Followed and saved offers still pass.
- **Regression test:** frontend/telegram/*.test.ts
- **Final status:** FIXED, found in round 1

### ALR-7 | P2 | Round-up, briefing and monitoring notices have no backoff: one copy a minute

- **Component:** deliver.ts `round`, `daily`, watch.ts `tell`; worker.ts tick
- **Description:** They are outside the queue. When the call throws, the next minute tries again. If Telegram took the message but answered after 15 s, the owner gets it every minute. A 429 with `retry_after` 3600 is ignored. Related: a 429 pause covers only the rows of that run. News that arrives a minute later is sent anyway (R3), against "the pause is kept" in TELEGRAM.md.
- **Reproduction:** red2.test.ts S1: 89 sends in 60 minutes of late answers (the round-up each minute, plus the notice that health.json is unread from minute 31, because the test has none); 120 calls in the next 60 minutes although Telegram asked to wait 3600 s. A slot lasts 3 hours.
- **Expected:** As the reviewer proposed: keep `paused_until` per chat in meta, set from retry_after or a doubling wait, and check it before every send. Write the slot before sending (`claim`), and release it only on a definite refusal.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** A pause per chat is kept across runs. Without an answer: 2 sends at most, 3 if critical, then the state `perhaps`. Round-up, briefing and notices are noted before they are sent.
- **Regression test:** frontend/telegram/*.test.ts
- **Final status:** FIXED, found in round 1

### ALR-8 | P2 | Timeout after Telegram accepted: up to 10 copies of one alert

- **Component:** api.ts (15 s timeout), deliver.ts `retry`/`failed`
- **Description:** Timeout after Telegram accepted: up to 10 copies of one alert
- **Reproduction:** red.test.ts R4: one event, ten copies over 511 minutes, then `dead`, so it also counts as failed. TELEGRAM.md admits "may come twice". The mail way has the same, without a limit: 3 of 3 posts sent again (S5).
- **Expected:** As the reviewer proposed: count code 0 apart and stop after 2 tries for non-critical news; keep the note "perhaps delivered".
- **Actual:** See Reproduction. Live: 0 rows with attempts > 0, so never happened.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** A pause per chat is kept across runs. Without an answer: 2 sends at most, 3 if critical, then the state `perhaps`. Round-up, briefing and notices are noted before they are sent.
- **Regression test:** frontend/telegram/*.test.ts
- **Final status:** FIXED, found in round 1

### ALR-9 | P2 | Shops' mails go around the One Piece limit, sold-out rule, quiet hours and switches

- **Component:** mail.ts `mailMessage`, worker.ts `onMail`
- **Description:** The Gmail filter also matches the body, so a newsletter with one word "Naruto" is enough. Live: only 1 test mail ever arrived, so 0 wrong messages.
- **Reproduction:** red2.test.ts S4, with quiet hours 0 to 23 and all categories off: "One Piece OP-15 booster boxes back in stock" sent; "Pokemon Prismatic Evolutions now available" sent; "NT-01 is back in stock" sent with a card whose state is sold_out, without saying so.
- **Expected:** As the reviewer proposed: refuse subjects that name another game; for One Piece require blister/sleeved/anniversary; show our last reading of the card's state with its time; hold the message in quiet hours; give mails a switch.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Shop mails follow the kinds, the One Piece switch and quiet hours (held, at most 20). Other games, and One Piece that is no blister, are refused.
- **Regression test:** frontend/telegram/*.test.ts
- **Final status:** FIXED, found in round 1

### ALR-10 | P2 | Discord: "sent" is not a confirmed delivery, and retries repeat or go stale

- **Component:** alerts.py `_discord`, `_post`; cloud.py `send_events`
- **Description:** (a) The webhook is called without `?wait=true`, where Discord does not report a message that was not saved. "sent" means a 2xx answer only. No message id is kept. (b) More than ten embeds go in parts. If part 2 fails, all events stay pending and part 1 is sent again. py_checks.py C. (c) A late answer: 3 copies in one pass, then again next pass. py_checks.py D. (d) What was pending is sent without looking at the offer again. discord_stale.py: the Brints case event of 28 Dec sent on 31 Dec as "🟢 New offer / Pre-order open", while the offer is now `unknown`. Telegram checks this (`outdated`), Discord does not. Discord messages are never corrected either.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: `?wait=true` and keep the ids; drop pending ids part by part; in `send_events` skip an event whose offer is not OPEN now or that is over 12 hours old.
- **Actual:** (a) The webhook is called without `?wait=true`, where Discord does not report a message that was not saved. "sent" means a 2xx answer only. No message id is kept. (b) More than ten embeds go in parts. If part 2 fails, all events stay pending and part 1 is sent again. py_checks.py C. (c) A late answer: 3 copies in one pass, then again next pass. py_checks.py D. (d) What was pending is sent without looking at the offer again. discord_stale.py: the Brints case event of 28 Dec sent on 31 Dec as "🟢 New offer / Pre-order open", while the offer is now `unknown`. Telegram checks this (`outdated`), Discord does not. Discord messages are never corrected either. Live: 36 Naruto and 5 One Piece deliveries recorded, none failed.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** `?wait=true`, message ids kept in the delivery record, parts that arrived are not repeated, no answer = 2 copies at most. What waited is sent only if the offer is open now, the shop is still trusted and the news is under 12 h old (official news: 3 days).
- **Regression test:** frontend/telegram/*.test.ts
- **Final status:** FIXED, found in round 1

### ALR-11 | P2 | A burst loses news

- **Component:** outbox.py:176 (`[-MOST:]`), render.ts:334 (`slice(0, 5)`), store.ts `take`
- **Description:** py_checks.py B: 1,000 restocks in one pass: the file keeps 400 events. The six that should have had a message of their own and three earlier unsent pushes are cut. One line "994 more updates" is left. The bot names 5 of a list and never says that there are more (R14: 94 announced, 5 named). Discord names 8. With 12 openings in one pass the owner would not learn 1 of them by name. `take` is oldest first, 40 a minute: a critical event behind 2,000 is sent after 50 minutes (R6). Nothing was lost or doubled there.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: cut events without `push` first and never one from this pass; say "and N more" with a link to the list; order `take` by critical, then time.
- **Actual:** py_checks.py B: 1,000 restocks in one pass: the file keeps 400 events. The six that should have had a message of their own and three earlier unsent pushes are cut. One line "994 more updates" is left. The bot names 5 of a list and never says that there are more (R14: 94 announced, 5 named). Discord names 8. With 12 openings in one pass the owner would not learn 1 of them by name. `take` is oldest first, 40 a minute: a critical event behind 2,000 is sent after 50 minutes (R6). Nothing was lost or doubled there. Live: no `rest` event so far.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** `push` events are never cut. Quiet events go first, those of the present pass last. They can still be cut, because an unlimited file would cost the Worker its 10 ms CPU. Test with 1,000 in one pass: 3 earlier unsent pushes and all new messages stay, 400 events in all. Both channels say "and N more" with a link. The bot sends critical news first.
- **Regression test:** backend/tests/test_outbox.py
- **Final status:** FIXED, found in round 1

### ALR-12 | P2 | The alert leaves out facts the owner asked for

- **Component:** render.ts `alertLines`
- **Description:** Missing in the default message although the data is in the card: payment protection (PayPal known for 17 of the 30 checked), when the offer was read (shown only for radar news), allocation, why it was sent. Of the 30 checked, 28 have no reading time, and offers were read 0 to 1,346 minutes before the event (ArlyToys 22 hours, PokeBox 10 hours), and the message does not say so. When no way to the door is known it says so ("The price to your door is not known"). That is honest.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: one line: "💳 PayPal ✅/❔ · 🕐 checked 10:26".
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** One line: `💳 PayPal ✅/❌/❔ · 📊 allocation (only if stated and not the default) · 🕐 time read`, in the owner's time zone. PayPal comes from the card only. Telegram only; Discord already shows the time in its footer.
- **Regression test:** frontend/telegram/*.test.ts
- **Final status:** FIXED, found in round 1

### ALR-13 | P3 | Values from fixed lists are not escaped

- **Component:** words.ts `state`, `unit`, `edition`, `sum`; render.ts changeLines, allocation level
- **Description:** red.test.ts R8: markup in `unit`, `language`, `state`, `currency`, `category`, `allocation.level` is passed into the HTML. Not reachable today: the backend's types and `_listing` (three letters) limit them. Names, codes, titles, cities, links and `also` are escaped.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: escape the fallbacks.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Fallback texts are escaped.
- **Regression test:** frontend/telegram/*.test.ts
- **Final status:** FIXED, found in round 1

### ALR-14 | P3 | `/daily` lists One Piece boxes that came for the radar, also to a friend whose radar is off

- **Component:** screens.ts `briefing`
- **Description:** red2.test.ts S3. `events` is shared; the briefing does not filter `radar-only`.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: filter by the reader's radar.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** The briefing leaves out radar-only news when the reader's radar is off.
- **Regression test:** frontend/telegram/*.test.ts
- **Final status:** FIXED, found in round 1

### ALR-15 | P3 | 48 open product-and-unit pairs have no picture, mostly One Piece boxes

- **Component:** pictures.ts
- **Description:** Both radar messages that were sent (PEB-01, EB-06) had none.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** The behaviour under Correction.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** 120 drawings added; open One Piece pairs without a picture: 59 to 15 (decks, which are not pushed).
- **Regression test:** frontend/telegram/*.test.ts
- **Final status:** PARTIAL, found in round 1

### SEC-1 | P0 (latent) | A false record from a deceived research run could have been published and recommended

- **Component:** backend/ntintel/research.py, dataset.py, asked.py
- **Description:** The publishing gate checked form, counts and deletions, but not whether the content was plausible for the shop it names. Latent: no such record was found in the data.
- **Reproduction:** Reproduced in a copy without network; the cases are tests now. Steps are kept outside this public repository.
- **Expected:** Refused, or held for a person.
- **Actual:** Accepted by the gate.
- **Root cause:** The gate trusted a well-formed record.
- **Correction:** Offers must sit on an address of their shop or on a reviewed list; changes of a shop's address, contact, risks or warnings, and evidence that belongs to another shop, are refused from research and wait for a person; the advice in the bot stays careful until the present address was checked.
- **Regression test:** backend/tests/test_research.py, test_asked.py
- **Final status:** FIXED, found in round 1

### SEC-2 | P1 | A private detail of the owner is in the public history

- **Component:** Git history
- **Description:** Told to the owner in private; not described here on purpose.
- **Reproduction:** Not described here.
- **Expected:** No private detail in public history.
- **Actual:** Present.
- **Root cause:** Set-up of a personal machine.
- **Correction:** A check in CI refuses new commits of that kind. Removing the old ones means rewriting public history, which is the owner's decision.
- **Regression test:** .github/scripts/check-branch.sh
- **Final status:** OPEN (owner), found in round 1

### SEC-3 | P1 | The analyst dropped an unknown product or a "not" in silence and answered another question

- **Component:** frontend/src/answers.ts
- **Description:** 62 questions on live data: a code that does not exist got the price of NT-01; "which stores do not ship to Israel" got the stores that do; of the ten questions in the original order 3 worked.
- **Reproduction:** Ask `#/ask` the listed questions.
- **Expected:** "Not in the records", or a refusal.
- **Actual:** A confident answer to another question.
- **Root cause:** The first keyword won, and what was not understood was not reported.
- **Correction:** New reader of questions and new vocabulary: every word must be used, or there is no answer. The ten original questions work in both languages.
- **Regression test:** frontend/src/asking.test.ts, answers.test.ts (414 questions)
- **Final status:** FIXED, found in round 1

### SEC-4 | P1 | Protection of secrets and of the default branch depends on settings that are not switched on

- **Component:** GitHub settings of the repository
- **Description:** The workflows are written well, but GitHub's own protections around them are not enabled. Needs write access to the repository to matter.
- **Reproduction:** Read of the public branch settings.
- **Expected:** Secrets limited to the default branch; default branch protected.
- **Actual:** Neither is set.
- **Root cause:** Settings that only the owner can change.
- **Correction:** The four steps are in SECURITY.md. The first goes together with a small change of two workflows, or the alerts stop.
- **Regression test:** a check in CI that lists which jobs use secrets
- **Final status:** OPEN (owner), found in round 1

### SEC-5 | P1 | Most data reached the site around the research gate

- **Component:** .github/workflows/site.yml
- **Description:** 146 merged pull requests changed data; 28 passed the gate of the daily research. None of them was shown to be wrong.
- **Reproduction:** `git log --first-parent` over data/.
- **Expected:** The same content rules on every branch.
- **Actual:** Only form was checked.
- **Root cause:** The gate was called by one workflow.
- **Correction:** `check-branch.sh data` runs the content rules on every branch. An intended exception is named in the commit.
- **Regression test:** .github/scripts/check-branch.sh (run in CI)
- **Final status:** FIXED, found in round 1

### SEC-6 | P2 | Text written by one research run became instructions for the next

- **Component:** backend/ntintel/research.py
- **Description:** A free-text note was printed in the task list as it was written.
- **Reproduction:** A note with an instruction was printed unchanged in a copy.
- **Expected:** Marked as untrusted data.
- **Actual:** Printed as a task.
- **Root cause:** Free text in a trusted place.
- **Correction:** Notes are quoted, cut and labelled as data that is no instruction.
- **Regression test:** backend/tests/test_research.py
- **Final status:** FIXED, found in round 1

### SEC-7 | P2 | The limits of the mail agent are written, not enforced

- **Component:** A scheduled task outside the repository
- **Description:** The task reads mail of strangers and may answer. Its limits are wording.
- **Reproduction:** Read of the task text; the mailbox was not opened.
- **Expected:** Limits that code or settings enforce.
- **Actual:** Limits in the prompt only.
- **Root cause:** The task runs with the full rights of its connectors.
- **Correction:** Limits written in ACCOUNTS.md. Enforcing them means drafts only, or approval per message, in the task's settings: the owner's choice.
- **Regression test:** none possible in the repository
- **Final status:** PARTIAL (owner), found in round 1

### SEC-8 | P2 | A damaged backup file made the site unusable

- **Component:** frontend/src/mine.ts, store.ts
- **Description:** `{"bookmarks":5}` in a backup was accepted, and the next opening stopped with a script error.
- **Reproduction:** Restore that file.
- **Expected:** Refused with a reason.
- **Actual:** Site stops until browser storage is cleared.
- **Root cause:** Values were stored unchecked.
- **Correction:** Every known value is checked on load and before a restore; a full browser rolls back.
- **Regression test:** frontend/src/shapes.test.ts
- **Final status:** FIXED, found in round 1

### SEC-9 | P3 | Smaller points on privacy and supply chain

- **Component:** orders service, workflows
- **Description:** Shops asked about in the bot appear in a public file; the orders page can be locked for an hour by many wrong tries; actions are pinned to major versions.
- **Reproduction:** Read of code; the lock was reproduced in a copy.
- **Expected:** -
- **Actual:** -
- **Root cause:** Documented design choices.
- **Correction:** ORDERS.md documents the lock. No private data is lost by any of the three.
- **Regression test:** none
- **Final status:** ACCEPTED, found in round 1

### UX-1 | P0 | "Price per box now" uses sold-out listings

- **Component:** `frontend/src/views/products.ts:84,109`
- **Description:** `boxes` takes `perBox` of every listing, with no check of state or age. The label is "מחיר לבוקס עכשיו". Rendered: NT-01 EN "332 to 1,943"; 332 is many-realms, sold out, read 23 Dec. Cheapest orderable is 433. OP-17 EN "424 to 1,400"; 424 is sold out at universe-tcg, cheapest orderable 1,237. OP-19 EN 399 against 600. OP-21 EN about 421 against 857. Impact: by the data files the low end is not orderable in 14 of 35 products with box prices (2 of 2 Naruto, 12 of 33 One Piece). Four were confirmed on the rendered page; the 14 come from booster-box rows only. "Orderable" here means state preorder/in_stock, whatever its age. The same line is in so it is not new in 2.0.
- **Reproduction:** `#/products?id=nt-01-en`; `one-piece/#/products?id=op-17-en` (review script).
- **Expected:** As the reviewer proposed: build the range from `stockOf(offer) === "open"`; if none, label it "last known price".
- **Actual:** As described.
- **Root cause:** The range was built from every listing without a look at state or age.
- **Correction:** Only offers that can be ordered and were read within 24 hours enter the range; otherwise the page says "last known price" with its date. NT-01 EN box: ₪332 to 1,943 became ₪433 to 1,272.
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 1

### UX-2 | P1 | "185 verified" on the home page, 25 on the Verified stores page

- **Component:** `backend/ntintel/intel.py` `_counts` (`suppliers_verified`), `frontend/src/views/center.ts`
- **Description:** Same Hebrew word, "מאומתות". 185 = named by Bandai OR score at or above the grade minimum. The Verified page needs all six conditions; `sites.json` lists 25 of 346. Impact: 160 stores are called verified that the site's own strict check does not list. Both games.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: count `sites.suppliers[*].listed`, or call the 185 "named by Bandai or credible".
- **Actual:** As described.
- **Root cause:** Two meanings of "verified": credible by score, and passed every check.
- **Correction:** The tile says "25 passed every check" and is counted from the list the Verified page shows. (After the stricter rules of round 2 the list holds 19.)
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 1

### UX-3 | P1 | Old readings are shown as open

- **Component:** `views/oppcard.ts:122`, `views/opportunity.ts`, `views/allocations.ts`
- **Description:** These pages print the stored state. Stores and hunter use the 24-hour rule and say "היה פתוח, צריך לבדוק שוב". Today: 10 of the 50 rows under "ההזמנות פתוחות" on the allocation page are older than 24 h: brodepot NT-01 JA pack 244 h, skyfox NT-01 box 192 h, arcane 169 h, three acardtcg 97 h, and four more. Hunter marks the same 10. With the clock 3 days on (review script): opportunities, the offer page and allocations still show "הזמנה מוקדמת פתוחה" with no warning; only small dates per card. The store page of the same Anime World offer says to check again.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: one shared state label that applies `stockOf`, plus an age banner when `generated_at` is over 3 h old.
- **Actual:** As described.
- **Root cause:** Each view printed the stored state itself.
- **Correction:** One state label on every page, by the 24-hour rule, and a banner when the live file is over 3 hours old.
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 1

### UX-4 | P1 | Seven different answers to "what can I order now"

- **Component:** intel.py, views/center.ts, views/home.ts
- **Description:** At the same moment Naruto showed 25, 58, 50, 40, 18, 16 and 4, by different rules; 13 of the 58 were graded high risk.
- **Reproduction:** Open home, hunter, stores and live stock.
- **Expected:** One definition.
- **Actual:** Seven numbers.
- **Root cause:** Each screen had its own count.
- **Correction:** One definition: open and read within 24 hours. Each home tile opens exactly the rows it counted.
- **Regression test:** frontend/e2e (tile = rows on its page)
- **Final status:** FIXED, found in round 1

### UX-5 | P1 | When monitoring stops, the home page keeps "now" and "last 24 hours" numbers

- **Component:** `views/center.ts` `centerBlock`
- **Description:** Clock +3 days: "עוד לא נמדד, חושב לפני 3 ימים", and below it still 25 stores, 58 open, "ב-24 השעות האחרונות: 11 חנויות חדשות". The door above says "כרגע אין מה להזמין". Same at +5 h (review script, `states.json`). "Not measured yet" is also wrong: it was measured and is old.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: past `TOO_OLD` replace the tiles with one line "monitoring stopped at ...", recount 24 h from `events`.
- **Actual:** As described.
- **Root cause:** Counts were written into the file as numbers, not recounted by the clock of the reader.
- **Correction:** The last 24 hours are counted by the reader's clock. An old file shows no counts, only "no update since".
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 1

### UX-6 | P1 | Health says processing works; analytics says 8 of 330 runs were clean

- **Component:** `intel.py:257`, `backend/ntintel/operations.py`, `views/analytics.ts:67`
- **Description:** Health: "עיבוד: הכול עובד", failed 0 of 55. Analytics: "8 מתוך 330 הריצות האחרונות הסתיימו בלי תקלה". `runs.json`: 320 partial, 8 ok, 2 failed. Health counts only `failed`; analytics counts anything but `ok` as a problem, though one refused page makes a run partial. Neither tells the owner whether to worry.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: show ok / partial / failed with the share of pages read, same words on both.
- **Actual:** As described.
- **Root cause:** One screen counted failed runs, the other counted everything but perfect ones.
- **Correction:** Health and analytics share one sentence and one count.
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 1

### UX-7 | P1 | The first opportunity cannot be ordered

- **Component:** `views/opportunities.ts`, `messages/agent.ts:5`
- **Description:** The lead says "כל הצעה פתוחה". Of the 25 in the default tab only 7 are pre-orders; 10 are announced, 8 waiting lists. First is Curiosity Video Games NT-01, 398, score 73, waiting list. The state pill is on the card.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: open offers first, the rest under "not open yet"; correct the lead.
- **Actual:** As described.
- **Root cause:** The site ignored the published order.
- **Correction:** The published rank is used; no score ring for high risk or too little evidence; "N% known" stands under each score.
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 1

### UX-8 | P1 | "Lowest price now" can be a whole case at 8,815

- **Component:** `frontend/src/cards.ts:128-143`
- **Description:** OP-16 EN card: "הכי זול עכשיו 8,815 קייס בוסטרים" and "6 פתוחות". Its detail page: 585 to 850 per box. The four box offers are older than 24 h, so the card drops them from the price but not from "6 open". Five One Piece cards show a case: op-16-en, eb-03-, op-14-, op-11- and eb-02-blister-fr. For the four blisters the reviewer did not check whether a single one was on sale.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: compare per piece, count "open" by the same 24-hour rule, and show the older box price with its date. Screenshot `UX-op16-lowest.png`.
- **Actual:** As described.
- **Root cause:** The card compared prices of packages, not of pieces.
- **Correction:** Lowest price per piece; a case shows the price of one box.
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 1

### UX-9 | P2 | "Reliable" starts at 70 on one page and 75 on another

- **Component:** frontend/src/explorer.ts
- **Description:** Chip 153, stores scoring 75+ 139, group heading 56.
- **Reproduction:** Open the page in a phone-size browser with live data.
- **Expected:** -
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** The chip says what it counts: "Score 70+, with reviews".
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 1

### UX-10 | P2 | "In stock 40" when nothing is in stock

- **Component:** messages/explorer.ts
- **Description:** The button counts open pre-orders of an unreleased game.
- **Reproduction:** Open the page in a phone-size browser with live data.
- **Expected:** -
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** The label is the owner's wording and stays. The button now counts stock and open pre-orders apart.
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 1

### UX-11 | P2 | When the live files cannot be read, the home page barely says so

- **Component:** views/center.ts, views/home.ts
- **Description:** The live block disappears without a word and counts come from the built-in data.
- **Reproduction:** Open the page in a phone-size browser with live data.
- **Expected:** -
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** One banner when files cannot be read. "Not published yet" is no longer said of a file that failed to load.
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 1

### UX-12 | P2 | The stores page builds all 346 cards and every key redraws the page

- **Component:** views/suppliers.ts, src/main.ts
- **Description:** 59,262 elements; 552 to 1,047 ms per key on a slow phone.
- **Reproduction:** Open the page in a phone-size browser with live data.
- **Expected:** -
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Rows and long lists are drawn when opened, and typing waits 150 ms. Stores page: 59,262 elements became 4,142.
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 1

### UX-13 | P2 | Scale: the browser is the first bottleneck

- **Component:** data loading
- **Description:** At 1,000 suppliers on a slow phone the stores page takes 14.9 s to its heading.
- **Reproduction:** Open the page in a phone-size browser with live data.
- **Expected:** -
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Far less drawing, and longer time limits for the live files (10 to 30 seconds). The supplier data (about 369 KB compressed) is still one piece, so the first load on a slow phone still takes 6 to 8 seconds.
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** PARTIAL, found in round 1

### UX-14 | P2 | Phone charts are cut, and the newest day is the part lost

- **Component:** src/style.css
- **Description:** Card 360 px, content 486 px.
- **Reproduction:** Open the page in a phone-size browser with live data.
- **Expected:** -
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Charts stay inside their cards on a phone.
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 1

### UX-15 | P2 | Very long pages

- **Component:** several views
- **Description:** Product NT-01 EN: 84,803 px on a phone.
- **Reproduction:** Open the page in a phone-size browser with live data.
- **Expected:** -
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Long lists fold, 20 rows at a time.
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 1

### UX-16 | P3 | small ones

- **Component:** several views in frontend/src/views/
- **Description:** Raw ids: `teostore/nt-01-en/booster_box` in `sources?tab=quality`; `blister_case=144 blister` in One Piece changes and reports; an English parser error in the Hebrew health table. English phone, One Piece `#/reliable`: the to-your-door price prints over the product name (OP-16, OP-18, OP-10, EB-03, OP-11). Hebrew is fine. axe: heading-order on 8 kinds of page; label-content-name-mismatch (serious) on `calculator?view=routes` and on the follow button of an offer page. Search: choosing "NT-01 box, Anime World" opens all shops for that product, and focus drops to the page body. Home: the 28 risk signs are also inside the 45 "waiting for you", side by side. Home, Naruto: 4 of the first 6 events are low-confidence listings with unclear stock from one shop. Trust is answered on three pages (reliable, verified, stores) and "what can I buy" on five (hunter, reliable, live stock, opportunities, allocations), by different rules.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** The behaviour under Correction.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** All listed texts, headings and focus errors fixed. Merging pages that overlap is the owner's choice.
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 1

### UX-17 | P3 | A button lay under the next element when a card came into view

- **Component:** frontend/src/style.css
- **Description:** axe target-size failure on the NT-01 EN product page, desktop, real data.
- **Reproduction:** Accessibility test on commit 7652cbd.
- **Expected:** No violation.
- **Actual:** 1 violation.
- **Root cause:** The reserved height of an unseen card was too small.
- **Correction:** Reserved height 460 to 620 px.
- **Regression test:** frontend/e2e accessibility test
- **Final status:** FIXED, found in round 3

### DAT-1 | P1 | An old reading overwrites a newer one, and is pushed as "Pre-order open again"

- **Component:** `cloud.py` `_publish` (keeps only `live.history` of pages still watched), then `opportunities.py` `_from_offer` (falls back to data/offers.json when there is no current reading).
- **Description:** What: when a page leaves `watch.json` (terms, blocked, address changed), its monitored history is dropped and the offer goes back to the older researched state, with the older date. The change log sees sold_out -> preorder and tells it as news.
- **Reproduction:** `trusted.py kingdom-of-the-titans/nt-01-en/booster_box` (last reading made sold_out, 31 Dec 06:00; research said preorder on 28 Dec), one pass, then a pass with that watch row removed; `s4show.py run/pre run/pre0`: `OUTBOX new_preorder ['push','trusted','shipmycards','estimate'] Pre-order open again: NT-01 booster box at Kingdom of the Titans` `OFFER ... sold_out 2026-12-31T05:37 => preorder 2026-12-28T08:54 standard active` removing the watch rows of sold-out offers whose research says open turns nosolomerch NT-01 box from sold_out (30 Dec 19:33) to preorder (24 Dec 09:35), with an outbox event (no push, the shop is not trusted) and an intel event `preorder_opened`.
- **Expected:** the newest reading stands until a newer one replaces it; no opening event from an older date.
- **Actual:** What: when a page leaves `watch.json` (terms, blocked, address changed), its monitored history is dropped and the offer goes back to the older researched state, with the older date. The change log sees sold_out -> preorder and tells it as news. Live impact today: none has fired. The only offer watch switched off since 23 Dec (tcg-royal-si, 888e668) had never been read. nosolomerch NT-01 box is one edit of watch.json away from it.
- **Root cause:** Readings were kept only for pages still watched, so the older record won when a watch was removed.
- **Correction:** An offer whose watch was removed keeps its last reading, so no false opening arises.
- **Regression test:** backend/tests/test_cloud.py, test_keep.py, test_guard.py
- **Final status:** FIXED, found in round 1

### DAT-2 | P1 | A case of 24 blisters is recorded at the price of one blister, and nothing notices

- **Component:** no plausibility check between a unit and its case (`cloud.py` `_read_offer`, `opportunities.py`).
- **Description:** Also suspicious: playshop op-18-blister-fr, single at EUR 2.50 against EUR 138 for the case (the single price appears and disappears in the log).
- **Reproduction:** append an in_stock point at the same price to live.json and run a pass: outbox gets `sealed_case ['push','sealed_case','trusted'] Back in stock: OP-17 case of blisters at Fantasy Sphere ... Price: EUR 6.50`, copied to the bot's queue. Grade is only `insufficient_evidence (price_unmeasured)`; intel makes no price review.
- **Expected:** As the reviewer proposed: when a shop has both units, or per-piece is under ~40% of the median of all known sellers or of the shop's own single, add a gate `price_implausible`, do not push, and open a review.
- **Actual:** Also suspicious: playshop op-18-blister-fr, single at EUR 2.50 against EUR 138 for the case (the single price appears and disappears in the log). Live: `offer:fantasy-sphere/op-17-blister-fr/blister_case` = EUR 6.50; the single blister there is EUR 6.50 too; the same shop's OP-16 case is EUR 156. `prices.per_piece.ils` = 1.00. It is sold out now.
- **Root cause:** UNVERIFIED (the reviewer did not open the shop's page; it may state 6.50).
- **Correction:** A case or display priced under 40% of its pieces at the same shop: no price, not comparable, never pushed, listed for review when open. Values already stored are taken back. Note added to the record, nothing invented. Case at the price of one piece: no price, review
- **Regression test:** backend/tests/test_reading.py, test_connectors.py
- **Final status:** FIXED, found in round 1

### DAT-3 | P1 | Alerts call French cards "English edition"

- **Component:** `review.py` `_lines`: `lines = ["English edition"]`, changed only for `ja`. Same in base, so not a 2.0 regression.
- **Description:** Alerts call French cards "English edition"
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: a word for each language, and no line for an unknown one.
- **Actual:** As described. Live: 3 pushed messages on 30 Dec 07:57 (EB-02, EB-03, OP-09 case of blisters at PlayShop, all `fr`) say "English edition"; 2 more unpushed in one-piece/outbox.json. 15 One Piece products are French. `discord.py:254` and `alerts.py:270` print these details.
- **Root cause:** One language was the default text.
- **Correction:** en/ja/fr named, no line for any other language
- **Regression test:** backend/tests/test_outbox.py
- **Final status:** FIXED, found in round 1

### DAT-4 | P2 | The change log says "read by the monitoring" for what research wrote

- **Component:** `history.py` `compare`: `method = "monitoring" if entity.monitored or new.program`. Any change on a watched offer gets it, whoever made it.
- **Description:** Effect: intel.py turns that method into evidence `shop_page` and confidence `high`. No event in today's intel.json is wrong because of it, since preorder -> unknown makes no event.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: take the method from the source of the winning reading (`Current` or `Offer`). Do not log quantity None as a change when only the source changed.
- **Actual:** Effect: intel.py turns that method into evidence `shop_page` and confidence `high`. No event in today's intel.json is wrong because of it, since preorder -> unknown makes no event. Live: of the changes with method=monitoring on state/price/quantity, about 30 of 88 (Naruto) and 3-4 of 48 (One Piece) have no reading in live.json near that moment. The count depends on the match: 34 and 4 by exact match, 29 and 3 within one hour. In the one-hour count 20 are quantities, 8 states, 1 price. Examples: brints NT-01 box and case preorder -> unknown (29 Dec 11:04), opss-market (30 Dec 08:43), decks-y-mazos preorder -> sold_out (28 Dec 22:43). A few of the oldest rows may be readings the monitoring made before its kept history began; the reviewer did not separate them.
- **Root cause:** quantity flips None/7 for brickznmore 7 times, because `_from_offer` drops the quantity whenever the monitor's reading is newer. The stock did not change.
- **Correction:** The author comes from who made the reading; a quantity the program never saw is not logged
- **Regression test:** backend/tests/test_outbox.py
- **Final status:** FIXED, found in round 1

### DAT-5 | P2 | No backup of the monitoring's history; a lost branch silently starts from zero

- **Component:** `.github/scripts/live-data.sh` (one commit, `push --force`; a missing branch means "First pass"), `daily.Files.load` (a missing file becomes an empty one).
- **Description:** ARCHITECTURE.md says "If they cannot be read, the pass stops instead of starting over": true for damaged files, not for missing ones. No document gives a way to restore.
- **Reproduction:** delete the branch in a local bare repository, load, run, save: changes 0, history 0, published over the old name, exit 0. With only changes.json, runs.json or outbox.json missing: exit 0, and 1755 changes become 10, 330 runs become 1.
- **Expected:** As the reviewer proposed: a daily copy to a second branch or a release asset, kept 30 days; refuse to save when history/changes/evidence shrink by more than 10% unless a flag is given; write the restore steps down.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** `keep.py` + `live-data.sh load/save/backup/restore`: checks before publishing, refuses a shrink, repairs from `live-data-backup` (14 days, one commit), never starts from zero by itself
- **Regression test:** backend/tests/test_cloud.py, test_keep.py, test_guard.py
- **Final status:** FIXED, found in round 1

### DAT-6 | P2 | One damaged file that can be rebuilt stops all monitoring until a person repairs it

- **Component:** cards.json, health.json, freshness.json
- **Description:** `watchdog.json` damaged: the pass goes on, but `guard` crashes on every run (ValidationError) and `gather_intelligence` fails, so intel.json and profiles.json are never refreshed. Only a log warning says so, and the guard is the part that would tell.
- **Reproduction:** empty each file in turn. The pass exits 1 for live, state, opportunities, changes, runs, outbox, trust, sites, reports/index (right: they hold history) and also for `cards.json`, `health.json`, `freshness.json`, whose absence costs little or nothing. Nothing repairs them, so every later pass fails too.
- **Expected:** As the reviewer proposed: treat cards, health and watchdog as rebuildable: log, start fresh. Keep the days of freshness if readable.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Rebuildable files are dropped with a warning; a damaged guard memory no longer stops the guard
- **Regression test:** backend/tests/test_cloud.py, test_keep.py, test_guard.py
- **Final status:** FIXED, found in round 1

### DAT-7 | P2 | A pass that stops while saving loses its changes and alerts for good

- **Component:** `cloud.main`: `store(live, state)` runs before `files.store()`. `state.facts` has then moved on, but changes.json and outbox.json have not. monitor.yml's "Record a failed pass" publishes that folder; its comment says the last good files stay as they were.
- **Description:** The window is short. The One Piece pass runs under `timeout 240` and is published after a kill, so it is exposed as well. Discord messages are sent before the save, so they can also be sent twice (by reading, not run).
- **Reproduction:** `CRASH` that raises in `Files.store`: state.facts moved, 0 changes written; the next good pass also adds 0, where an undisturbed pass adds 10.
- **Expected:** As the reviewer proposed: write everything to a new folder and swap it, or write state.json last. In the failure step, load the branch again before adding the failed run.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** All files of a pass are saved or none; "Record a failed pass" fetches the last good files again
- **Regression test:** backend/tests/test_cloud.py, test_keep.py, test_guard.py
- **Final status:** FIXED, found in round 1

### DAT-8 | P2 | Evidence: an older reading that disagrees is filed as the newest

- **Component:** `evidence.py` `_observe`: an older reading is refused only when its value is the same.
- **Description:** Evidence: an older reading that disagrees is filed as the newest
- **Reproduction:** `./h.sh outoforder.py`: sold_out at 12:00, then a late preorder of 06:00 -> newest first is [preorder 06:00, sold_out 12:00]. It also happens in DAT-1's run for nosolomerch.
- **Expected:** As the reviewer proposed: insert by `first_at`; refuse a reading older than the newest one as "now".
- **Actual:** See Reproduction. Live: 0 records in the wrong order by last_at beyond one tie (bangerpack-se israel, same minute).
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** An older contradicting reading goes below the newest
- **Regression test:** backend/tests/test_cloud.py, test_keep.py, test_guard.py
- **Final status:** FIXED, found in round 1

### DAT-9 | P2 | Command center events that mislead

- **Component:** intel.json, events.py, intel.py
- **Description:** Checked on intel.json made by the 2.0 code from live files . `intel.py` `_kind`, `_next`, `_events`. a) `announced -> in_stock` and `interest_list -> in_stock` are called "restock" ; `connectors.is_restock` says no. None live yet; on release day every first sale would be one. b) `unknown -> preorder/in_stock` gives no event, though the monitoring and the outbox treat it as an opening. Live: 9 (Naruto) and 5 (One Piece) in the log, 5 of them at anime-world-gr on 29 Dec. c) One Piece shows `price_drops_24h: 2`. Both are sold-out PlayShop cases (OP-17 204 -> 202, OP-13 310 -> 307), about 1% each: 0.98% passes the 1% limit because the percent is rounded first. d) New suppliers are events in both games: 59 of 66 in One Piece and 24 of 44 in Naruto have no offer in that game's offers.json. With the cap of 150, Naruto's list ends after 2.9 days instead of 7, and the reopening at rgfk on 27 Dec is not in it. e) A new `high_risk` shop (Mystic Card Vault) gets the next step "wait_for_score", not "avoid". f) "New listing" covers listings that were already sold out when found (e.g. 5 at HobbyDigi).
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: use is_restock/is_opening from connectors; compute the limit from the raw numbers; count drops only for open offers; leave out suppliers without an offer in the game; cap per kind; `high_risk -> avoid`.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Sold-out finds, shops without offers of the game and rounding are no news; high risk → "avoid"; at most 60 of one kind; counts; dictionaries by id
- **Regression test:** backend/tests/test_outbox.py
- **Final status:** FIXED, found in round 1

### DAT-10 | P2 | Tests do not notice wrong money or a closed page called open

- **Component:** mut.py, mut2.py, history.py
- **Description:** 28 single-line mutants in scratch copies : 13 killed, 15 survived. the reviewer ran the related test files, not the whole suite, so a survivor may still be caught elsewhere. The critical survivors were run against further files as well. Survivors: exchange rate multiplied instead of divided in `shekels`; yen treated as having cents (both also survive further related test files) `comparable()` left out of the market price per piece; stale prices let into it `_price_change` across two currencies the sold-out words of a page ignored in `_read_offer` (cloud.py; also survives further related test files) `age > lasts` removed, so nothing goes stale by age ; "checked in the future" removed `far_below` for trusted shops, the 1% limit, `_next` for closed offers, released goods in allocations, `over_market` limit, open_hours in market.py, the older-reading rule in evidence.py Killed: newest-reading rule, 3-seller minimum, box/case division, unmeasured price, high risk, unknown payment, hot_forwarding, preorder/restock, drop/rise, operations limits, research vs shop change.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: one test for each; start with `shekels(4550, "JPY")` and `shekels(10000, "EUR")` against fixed rates.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** for the listed survivors. Also found: an OFFER dated in the future was never refused, although it would beat every later reading. Fixed in dataset.py; no live record is affected
- **Regression test:** backend/tests/test_dataset.py
- **Final status:** FIXED, found in round 1

### DAT-11 | P2 | The history has an end that is not told

- **Component:** changes.json
- **Description:** changes.json keeps 5000 rows. Naruto has 1755 after 8 days, about 190 a day, so the oldest go in roughly 17 days, for good (DAT-5). The live feed keeps 300 items: Naruto's begins on 27 Dec. "Quarter" trends rest on evidence/, 40 readings a fact. nin-nin-game's PCC-00 price already used 29 points on nothing but USD 22.51 / CAD 32.46 swaps: 28 price changes in the log and 4 quiet events, no push.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: archive cut rows by month; treat a currency swap back to a price known in that currency as the same price.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Older changes go to `archive/changes-YYYY-MM.json`; a currency swap back is no price change
- **Regression test:** backend/tests/test_cloud.py, test_keep.py, test_guard.py
- **Final status:** FIXED, found in round 1

### DAT-12 | P2 | Evidence lacks fields that original section 18 asks for

- **Component:** several files of backend/ntintel/
- **Description:** No parser version anywhere in code, data or docs. No original extracted text: 0 of 761 price/state readings in the Naruto opportunity evidence have an excerpt, 218 of them read by the program. No verification status of its own, only confidence. 370 readings have no run id.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: `reader` = connector plus a version constant, and `raw` = the matched price/availability strings.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Optional `reader` and `raw` (160 characters at most)
- **Regression test:** backend/tests/test_reading.py, test_connectors.py
- **Final status:** FIXED, found in round 1

### DAT-13 | P3 | A malformed value in the browser blanks the whole site, in old and new: `nt.deals=null` or `nt.bookmarks={}` -> no page at all

- **Component:** PLATFORM.md, intel.json
- **Description:** A malformed value in the browser blanks the whole site, in old and new: `nt.deals=null` or `nt.bookmarks={}` -> no page at all. `restore()` checks only the file's name field, so a bad backup file can do this. Check the types and fall back. Going back to the old site hides deals in the four new stages. PLATFORM.md says so. It does not say that the supplier page of such a deal then crashes (`reading 'replace'`). Files of a damaged shape: `intel.json` without its lists throws on the command page (`reading 'filter'`); the rest of the page is drawn. After a rollback the last intel.json stays on the branch and no longer changes. research_backlog holds `dragon-world-store` and `two-degree-studio-hk`, which are already suppliers under other ids (name and country match). The check compares only ids and websites. PLATFORM.md names a `quick.py` that does not exist and "up to 10 awaited pages"; the code has QUICK_PAGES = 16 for each of two groups. PostgreSQL: see "Architecture" below.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** The behaviour under Correction.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Browser values and backups are checked on load; a damaged backup is refused before anything is written.
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 1

### GATES-1 | P1 | A price that crashed is praised when the reference does not call it absurd, or there is none

- **Component:** backend/ntintel/hot.py, grade.py, safeguards.py
- **Description:** `hot.value_of` reads premium or per_piece.gap only. It ignores market_gap and the offer's own last price. The hold lets any price through on the second equal reading. Full passes, read twice, no review entry in any: rgfk/nt-01-en/booster_box PLN 840 to 299 (-64%, 52% under the market): interesting 77, PUSH "Got cheaper". Also rgfk st-01 display. oupi/st-37-en/starter_deck EUR 19.99 to 9.99: hot / exceptional 92, hot_deal event (no push: One Piece pushes only blisters, blister cases and premium). miniature-market/op-18-en/booster_box USD 159.99 to 73.60: interesting/interesting 87, good_price event (59% under the market). fantasiacards/eb-05-ja/booster_box EUR 139.99 to 21 (-85%): interesting 78, "price_drop 85" given as a reason for it. No reference: playshop/eb-02-blister-fr/blister_case EUR 449.90 to 44.99: sealed_case PUSH. All 18 One Piece offers that can push have no measure; in Naruto rgfk dp-01 display and anime-world-gr dp-01 double pack. A case page redirected to the single blister (17.99): PUSH. masterpacks/op-20-en box to 14.99: market gap -90, no gate, no review; good_price() is True as soon as it ships to Israel (function call, not a full pass). Scripts: a1, a3, a8, b3, b6, b7, b8, pricing/review script.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: too low = the lowest of premium, per-piece gap, market gap; and a fall of 40% or more against the offer's own last confirmed price sets price_too_low and a review until a person clears it or N days pass. After a redirect, refuse a page that names another package.
- **Actual:** As described.
- **Root cause:** The first correction measured only against the reference.
- **Correction:** Lowest of reference, per-piece and market, or a fall of 40% from the offer's own last plausible price, sets `price_too_low`: tier, grade, push, good_price, deals, price_drop event. Steps add up. A fall ends with 3 other credible shops at up to 1.25x the price, 14 days at the price, or a person's `item_price` fact in checkouts.json; the offer says which
- **Regression test:** backend/tests/test_hot.py, test_grade.py, test_outbox.py
- **Final status:** FIXED, found in round 2

### GATES-2 | P1 | A shop held by a serious sign still pushes when it has no offer in this game

- **Component:** backend/ntintel/outbox.py
- **Description:** `outbox.build`: `risky` comes from the gates of offers. Live: philibert (75, open sign, no Naruto offer, menu watched): new_product, PUSH "New at Philibert: Naruto Card Game NT-01 Booster Box". Same position: southern-hobby, gametrade, japan-figure, mythic-vault-gr, knight-and-day-games, tbhstore-nl; in One Piece also gameology, gamers-guild-az, saga-concepts.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: take risky from the ratings and signs.
- **Actual:** As described.
- **Root cause:** The list of held shops was built from offers, so a shop without one was missing from it.
- **Correction:** Held shops come from status, risks, signs and broken pre-orders, with or without an offer
- **Regression test:** backend/tests/test_hot.py, test_grade.py, test_outbox.py
- **Final status:** FIXED, found in round 2

### GATES-3 | P1 | Several recent "never arrived" complaints without a filed risk do not stop a hot push

- **Component:** backend/ntintel/hot.py, trust.py
- **Description:** review script, theme undelivered/several/recent, no risk: 90-91, super_hot/critical, PUSH. Live shape: bescards-nl (80, fulfilment 0.18, no sign; no open offer now).
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: that theme is itself a sign; or fulfilment under 0.5 bars hot and push.
- **Actual:** As described.
- **Root cause:** The push looked at filed risks, not at the themes of the reviews.
- **Correction:** Several recent "undelivered" reports are a sign (severity 3); weak fulfilment is a new gate `fulfilment_weak`, which bars hot and strong
- **Regression test:** backend/tests/test_hot.py, test_grade.py, test_outbox.py
- **Final status:** FIXED, found in round 2

### GATES-4 | P1 | Knowing less ranks higher

- **Component:** backend/ntintel/opportunities.py, hot.py
- **Description:** One Piece rank 1, the only "interesting" by grade: otakura-it/op-18-en/booster_case, EUR 1,799.90 = ILS 530 a box, the same per box as those at +33% over the official price, which are "standard" (57-64). Its count of 12 boxes is unverified, so the official price is not applied, but the same count is used for the -9.2% market gap that earns points. Property test on live offers: forgetting the official price lifts miniature-market op-18 from 64 standard to 80 interesting. Naruto with offers opened: forgetting the estimate raises 143 scores, 17 tiers, 13 grades.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: use the count for both or for neither; without a reference, at most standard.
- **Actual:** As described.
- **Root cause:** The first correction covered the score, not the tier and the grade.
- **Correction:** Unverified count only lowers. Without a reference: tier and grade at most standard, price earns 0
- **Regression test:** backend/tests/test_hot.py, test_grade.py, test_outbox.py
- **Final status:** FIXED, found in round 2

### GATES-5 | P2 | Forgetting a weak part raises credibility, also over the push line

- **Component:** backend/ntintel/hot.py, grade.py, safeguards.py
- **Description:** review script: up to +13. Shops that go from under 70 to 70+: reviews 5, themes 6, one-star share 7, basis 7, payments 2, domain 2, findings 1, trading 1. lorenzone 69 to 80 and funside-it 69 to 81 when the one-star share is unknown; game-room-lt 64 to 75 without payments. Judgement: more than "a point or so". Of 160 shops at 70+, 74 have no one-star share for most reviews and 26 no known payment.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: for the push line only, count an unknown share or payment at a cautious value.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** An unknown share of one-star reviews counts as the most the average allows. In a few shapes a score can still rise when a weak part becomes unknown.
- **Regression test:** backend/tests/test_hot.py, test_grade.py, test_outbox.py
- **Final status:** PARTIAL, found in round 2

### GATES-6 | P2 | "Booster Box (24 Packs)" beside a pack variant makes the offer unreadable for good

- **Component:** backend/ntintel/hot.py, grade.py, safeguards.py
- **Description:** a8.py: after any real price change or sell-out: unknown/None on every later pass, no review. Without the count in the title it reads right. 16 Naruto and 67 One Piece watches have such a title; how many have a pack variant is UNVERIFIED.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: in `_unit`, the variant's own words decide before a count in the product name.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** A price's own words decide the package first
- **Regression test:** backend/tests/test_reading.py, test_connectors.py
- **Final status:** FIXED, found in round 2

### GATES-8 | P1 | A price held as price_too_low heads the published deals, and the site lists it as a good one

- **Component:** backend/ntintel/market.py, frontend/src/market.ts
- **Description:** review script, full pass, rgfk box to PLN 84: opportunity needs_verification with review, but market.json deals[0] = -82.6%, `low_over` -82.6 (all, booster_box, region). Same with masterpacks eb-05: -86.7. frontend/src/market.ts `deals()`: no check of gates; the home board "Boxes and cases at reliable stores" shows "zł 84" with no warning (vitest in my copy, credibility stubbed at 80).
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: skip price_too_low in market.py `comparable` use, in `deals()` and in `quote().best`.
- **Actual:** As described.
- **Root cause:** The market tables were built before the gates were known, and the site has a second implementation.
- **Correction:** market.py and frontend/src/market.ts (deals, best, middle, low_over). Before the ranking loads, the site uses the reference alone
- **Regression test:** backend/tests/test_market.py, frontend/src/market.test.ts
- **Final status:** FIXED, found in round 2

### GATES-9 | P1 (latent) | The rule against copied review evidence could be passed

- **Component:** backend/ntintel/research.py, dataset.py
- **Description:** A small change to an address was enough. Latent; nothing of the kind is in the data. Details are kept outside this public repository.
- **Reproduction:** Reproduced in a copy.
- **Expected:** Refused.
- **Actual:** Accepted.
- **Root cause:** Addresses were compared as text.
- **Correction:** Addresses are normalised; an equal rating and count on another page is flagged; softened complaints and removed findings are held.
- **Regression test:** backend/tests/test_research.py
- **Final status:** FIXED, found in round 2

### GATES-10 | P2 | A captcha that lasts a week becomes Bandai's page, and its end is pushed as news

- **Component:** backend/ntintel/hot.py, grade.py, safeguards.py
- **Description:** review script: day 7 accepts the captcha text as the page (error cleared, 82 known lines become 2). When the real page returns: PUSH official "Bandai news: news about price, release date, orders and supply (NT-02)", all old.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: never accept a page with challenge words; keep the old lines beside the new ones.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** A page with challenge words is never accepted; known lines stay
- **Regression test:** backend/tests/test_reading.py, test_connectors.py
- **Final status:** FIXED, found in round 2

### GATES-11 | P3 | Rates: PLN x3, PLN 0 or PLN missing is accepted (only 6 main currencies are checked); first table ever with EUR inverted is accepted

- **Component:** backend/ntintel/hot.py, grade.py, safeguards.py
- **Description:** Rates: PLN x3, PLN 0 or PLN missing is accepted (only 6 main currencies are checked); first table ever with EUR inverted is accepted.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: same 10% check for every known currency. Hold: a price that moves more than 1% between every two readings after a jump is held for ever, and the old price shows as just read . A stable true price is never lost: published on the second reading. A single whose price is read three times too high wipes every earlier price in the case's history, and that stays after the single is right again; only the current price returns. turol pages titled "starter deck 1 decks" with several worded variants read as unreadable (6 pages, template test).
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Every currency checked, first table checked for all six main ones; second reading may differ 10%; earlier case prices are compared with the box price of that time; turol pages read
- **Regression test:** backend/tests/test_hot.py, test_grade.py, test_outbox.py
- **Final status:** FIXED, found in round 2

### GATES-12 | P2 | Three safety lines can go and all backend tests stay green (every test file run)

- **Component:** outbox.py, intel.py, cloud.py:985
- **Description:** outbox.py `risky = {...}` set to `set()`: the only thing that keeps a held shop's new listing quiet. intel.py `if "price_too_low" in item.gates` set to False: no review entry for a price that is too low. cloud.py:985 `history.too_low = self._too_low(...)` set to None: the case-at-single price is then caught only when the next pass loads the files.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: one test for each, through a full pass.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** The 3 surviving mutants now die
- **Regression test:** backend/tests/test_reading.py, test_connectors.py
- **Final status:** FIXED, found in round 2

### RUN-1 | P1 | A refused save repeats the same Discord alert every three minutes

- **Component:** cloud.py, live-data.sh
- **Description:** Messages leave in `notify` (cloud.py main), the shrink/damage check runs later in `live-data.sh save`. A refusal is by design lasting until a person acts, so nothing remembers what was sent.
- **Reproduction:** 69 of 287 Naruto offers removed from the data with a sound dataset, one shop back in stock. whole, quick, quick, quick: each "opportunities: 218 left of 287. Nothing is published", each sent Discord "La Cité des Nuages, שוב פתוח" (3 of them the identical ST-01 link). Control without the shrink: one message, then none. Telegram gets nothing at all meanwhile (it reads the branch). The shrink itself is not for ever: one manual run with accept_shrink published, and the next quick pass was ok.
- **Expected:** As the reviewer proposed: run `keep`'s damage and size check on the new files before `notify`, and send nothing when it fails; or publish first and send after. Tell the refusal once (guard).
- **Actual:** As described.
- **Root cause:** Sending came before the check that may refuse the save.
- **Correction:** A pass runs the check of the save on its own result before it sends. If it would be refused, nothing is sent or stored, and the refusal is told once.
- **Regression test:** backend/tests/test_cloud.py, test_keep.py, test_guard.py
- **Final status:** FIXED, found in round 2

### RUN-2 | P1 | The bot still lists week-old readings as "In stock / can be ordered now"

- **Component:** cards.py:92
- **Description:** `cards.py:92` gives `active: true` to `pending` as well, and the Worker's `orderable` looks only at that. Live files after the new pass: 7 of 33 orderable Naruto-file cards are older than 36 h. First answer of /onepiece: Steel City EB-03 "📦 In stock", read 157 h ago (24 Dec); also Steel City OP-17 157 h, Skyfox NT-01 box 196 h (shop 84). The round-up's "27 open" uses the same filter. The time is printed, the state is not doubted.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: `orderable` also needs a reading under 36 h (or a `stage` field in the card), else "was in stock on 24/12". Test with a pending card.
- **Actual:** As described.
- **Root cause:** The card said "active" for readings of any age.
- **Correction:** Bot, Mini App, Discord and pushes: open and read within 24 hours, as on the site. Older ones say "was open, last read".
- **Regression test:** frontend/telegram/*.test.ts
- **Final status:** FIXED, found in round 2

### RUN-3 | P2 | The rule change is shown as today's market news

- **Component:** backend/ntintel/cloud.py, guard.py; frontend/telegram/
- **Description:** First pass: "new risk" events 19 (Naruto) and 27 (One Piece; 19 are `complaints` flags), credibility events 14 and 7 ("Brints 87 -> 74", "S-Games 89 -> 74", "MGH 84 -> 74") in intel.json, all dated now, for complaints on file for days. 213 change rows. Not pushed. Reported in round 1 for tiers (10+38), now larger.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: keep a version of the scoring rules in state.json; when it changed, store the new scores without change rows or with method `rules` that intel.py leaves out.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** A fingerprint of the rules is kept. When it changes, moves of score, class and flag alone are marked "our own rules changed" and are no news.
- **Regression test:** backend/tests/test_cloud.py, test_keep.py, test_guard.py
- **Final status:** FIXED, found in round 2

### RUN-4 | P2 | Incident `old` has no hysteresis on the median, and health messages have no cooldown

- **Component:** backend/ntintel/cloud.py, guard.py; frontend/telegram/
- **Description:** health.py:196: `median(ages) > OLD_AFTER` ignores `already`. Median moving 23.5, 24.2, 23.8, 24.3, 23.7, 24.1 h: 5 changes, each opening a push. One Piece's median is 22.0 h now, 2 h under the limit, so expect it soon after deployment.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: end below 20 h.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** The incident starts at 24 h and ends at 20 h, with 3 hours between messages about one part.
- **Regression test:** backend/tests/test_cloud.py, test_keep.py, test_guard.py
- **Final status:** FIXED, found in round 2

### RUN-5 | P2 | The data check fails this very branch, and one empty file turns it off

- **Component:** backend/ntintel/cloud.py, guard.py; frontend/telegram/
- **Description:** (a) check-branch.sh data on 6acb04e: exit 1, "complaints were removed: delivery" for 9 shops (aquitaz, bescards-nl, cherry-collectables, da-card-world, hobbydigi, knight-and-day-games, tcg-market-it, toywiz, wafuu-japan). The theme was renamed to the stricter `undelivered`, so it is a false alarm. No `Reviewed-Data` trailer in the branch. Job `branch` will be red; deploy does not depend on it. (b) Any branch with a file research/run.json, even `{}`, is only told: a changed website of gaming-galaxy-gr exits 1 without the file and 0 with it, on any branch name.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: (a) let `undelivered` stand for `delivery`, or add the trailer. (b) relax only for branches that publish-research.sh takes (claude/ and a valid run record). Replay: last 60 commits of the default branch: 37 change data, 37 pass; 60 of 60 merged branches pass the author check. (parcels.json, which older commits lack, was filled in.)
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** The data check runs on every branch, may not be switched off by an empty file, and an intended change is named in the commit by `Reviewed-Data:`.
- **Regression test:** .github/scripts/check-branch.sh, backend/tests/test_research.py
- **Final status:** FIXED, found in round 2

### RUN-6 | P3 | One machine with a clock ahead stops all passes until that time, silently

- **Component:** backend/ntintel/cloud.py, guard.py; frontend/telegram/
- **Description:** A pass 5 h ahead publishes `ran_at` 15:04; the next correct pass: "This machine's clock is behind the last pass", exit 1, and so on for 5 h. Every "too old" test sees a time in the future and stays quiet.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: guard and Worker treat a `ran_at` over 10 min ahead as a fault.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** A clock more than 10 minutes ahead is told once, and its end once.
- **Regression test:** backend/tests/test_cloud.py, test_keep.py, test_guard.py
- **Final status:** FIXED, found in round 2

### RUN-7 | P3 | Mail edges

- **Component:** backend/ntintel/cloud.py, guard.py; frontend/telegram/
- **Description:** "Naruto Kayou boxes and Bandai NT-01 available" is dropped; "Shop anniversary: One Piece OP-15 boxes -10%" passes as a wanted anniversary product.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** The behaviour under Correction.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Both edges fixed.
- **Regression test:** frontend/telegram/*.test.ts
- **Final status:** FIXED, found in round 2

### RUN-8 | P3 | A live-data branch without the one-piece folder is not mended

- **Component:** backend/ntintel/cloud.py, guard.py; frontend/telegram/
- **Description:** `keep.folders` lists only folders that exist, so load says nothing and One Piece starts over (10 of 204 pages known). Only outside damage can cause it: `save` refuses it.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: compare with the newest copy's folders.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** A lost game folder comes back whole from the newest copy.
- **Regression test:** backend/tests/test_cloud.py, test_keep.py, test_guard.py
- **Final status:** FIXED, found in round 2

### MONEY-1 | P1 | "not" is tied to the wrong part of the question

- **Component:** src/asking.ts
- **Description:** "Which stores ship to Israel but don't accept PayPal?" -> "45 stores say they do not ship to Israel". "stores outside japan that ship to israel" -> 8 stores, all in Japan. Marked as facts.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: bind a negation to the nearest following topic; with two topics or a negated country, refuse or answer each apart.
- **Actual:** As described.
- **Root cause:** One "not" was applied to the whole question.
- **Correction:** Each condition has its own yes or no; sums are read with k, thousand, אלף, £, ¥ and the sum understood is shown; every word must be one the answer uses, otherwise there is no answer and the words are named. 414 test questions, 0 known wrong.
- **Regression test:** frontend/src/asking.test.ts, answers.test.ts
- **Final status:** FIXED, found in round 2

### MONEY-2 | P1 | Sums of money misread, and the sum understood is not said

- **Component:** src/asking.ts
- **Description:** "5k", "5 אלף" -> budget 5 -> "No order to the door fits this sum". "£500" and "1000 ליש\"ט" taken as shekels; "10000 yen" -> "₪10,000" (about ₪200).
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: read k/אלף/thousand, "3.000", £ and ¥; any other currency is refused; always repeat the sum understood.
- **Actual:** As described.
- **Root cause:** Digits were read without their unit or currency.
- **Correction:** Each condition has its own yes or no; sums are read with k, thousand, אלף, £, ¥ and the sum understood is shown; every word must be one the answer uses, otherwise there is no answer and the words are named. 414 test questions, 0 known wrong.
- **Regression test:** frontend/src/asking.test.ts, answers.test.ts
- **Final status:** FIXED, found in round 2

### MONEY-3 | P1 | Hebrew "אנגלי" / "יפני" ignored in silence

- **Component:** src/asking.ts
- **Description:** "מה מחיר בוקס אנגלי של NT-01" -> KantGame21, ₪309, Japanese box; nothing listed as not understood. "באנגלית" gives ₪433, English.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: add the masculine adjectives; an edition word never passes silently.
- **Actual:** As described.
- **Root cause:** Only one Hebrew form of the word was known, and an unknown word was passed over.
- **Correction:** Each condition has its own yes or no; sums are read with k, thousand, אלף, £, ¥ and the sum understood is shown; every word must be one the answer uses, otherwise there is no answer and the words are named. 414 test questions, 0 known wrong.
- **Regression test:** frontend/src/asking.test.ts, answers.test.ts
- **Final status:** FIXED, found in round 2

### MONEY-4 | P2 | Money owed back after a cut allocation is lost

- **Component:** desk/calc.ts held(), alerts()
- **Description:** 10 x EUR 100 paid, 6 allocated, rate 4. Before delivery: left ₪7,600 of 10,000 although ₪4,000 was paid, alert only "short". Delivered with 6 received: at risk ₪0, no alert, home says "Nothing to check right now". The order card shows "Still to pay -€400".
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: paid over the total is a refund due: into `refund`, into `left`, and an alert.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Money paid over the order is a refund due: in the sums, in what is left, and an alert
- **Regression test:** frontend/desk/*.test.ts
- **Final status:** FIXED, found in round 2

### MONEY-5 | P2 | The Excel export hides what the screens now say

- **Component:** desk/main.ts:92-111 workbook(), orderRows()
- **Description:** Budget sheet writes `left` and the known sums as exact, with no "at most", no count of unknown, no refund row; the risk sheet the same. A cancelled order says "Still to pay" EUR 500 (also on its card, desk/views.ts orderCard; EUR 1,000 after a full refund). Code read; the card and the underlying values were run, the .xlsx itself was not opened.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: a column for unknown amounts, a refund row, "at most" in the label; no amount due on a cancelled order.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** "At most", unknown counts, refund row, nothing due on a cancelled order. The .xlsx was tested as rows, not opened in Excel
- **Regression test:** frontend/desk/*.test.ts
- **Final status:** FIXED, found in round 2

### MONEY-6 | P2 | Two codes, no unit, missing apostrophe, quantity

- **Component:** src/asking.ts, answers.ts
- **Description:** "price of NT-01 and ST-01" -> "Not in the records: ST-01", which is false. "how much is NT-01" -> ₪3,259, a case, while its box is ₪309. "stores that dont accept paypal" -> those that do. "door price of 3 boxes" -> the sum for one.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: say "one product at a time"; name the unit or give one line per unit; read dont/wont/cant/doesnt; use or refuse the quantity.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Each condition has its own yes or no; sums are read with k, thousand, אלף, £, ¥ and the sum understood is shown; every word must be one the answer uses, otherwise there is no answer and the words are named. 414 test questions, 0 known wrong.
- **Regression test:** frontend/src/asking.test.ts, answers.test.ts
- **Final status:** FIXED, found in round 2

### MONEY-7 | P2 | A deposit is averaged as a price

- **Component:** src/views/against.ts:71
- **Description:** 500, 520 and a deposit of 20 USD -> "3 sellers, lowest ₪60, average ₪1,040" (should be ₪1,530 from 2). The row above shows ₪60 without "deposit". No live record is a deposit today.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: `leads.filter((l) => comparable(l.offer))`, and a deposit label on the row.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Fixed as proposed.
- **Regression test:** backend/tests/test_market.py, frontend/src/market.test.ts
- **Final status:** FIXED, found in round 2

### MONEY-8 | P2 | Damaged records still pass and stop the page

- **Component:** desk/vault.ts checkBackup(); src/shapes.ts `scenarios`
- **Description:** Desk: a backup whose order has `payments: "x"` is accepted; then the sums throw "deal.payments.reduce is not a function". An order without `createdAt` throws in orders(). Every desk page reads these. Site: `scenarios: {a:{lines:5}}` is accepted; the calculator then throws "number 5 is not iterable".
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: check each desk record as shapes.ts does; check the lines of a scenario.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Fixed as proposed.
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 2

### MONEY-9 | P3 | "Per unit" printed as exact beside a total that is "at least"

- **Component:** src/views/calculator.ts:72, :149
- **Description:** "Per unit" printed as exact beside a total that is "at least"
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: the same "at least".
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Fixed as proposed.
- **Regression test:** frontend/src/door.test.ts, routes.test.ts, plans.test.ts
- **Final status:** FIXED, found in round 2

### MONEY-10 | P3 | Gaps in the check of rates

- **Component:** backend/ntintel/cloud.py _wrong_rates
- **Description:** Only six main currencies are checked: KRW x10, KRW 0 or KRW missing are accepted. With no earlier table, a full table dated 2025-01-02 is accepted. The date is the newest row's, so one fresh row hides old ones.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: the jump test for every currency; refuse anything older than 7 days; use the oldest date of the main six.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Every currency in use is checked; a table older than 7 days is refused, also as the first one. Improved again by R3-4.
- **Regression test:** backend/tests/test_outbox.py
- **Final status:** FIXED, found in round 2

### MONEY-11 | P2 | Bot lists show a deposit as the price

- **Component:** telegram/render.ts:427 line()
- **Description:** Bundle: "$20 USD (≈ ₪398)" with no "deposit only"; the single alert does say it. Also used by the shop screen and the digest. No live record today. (₪398 is the test card's old shekel value, not a fault.)
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: add `price.deposit` in line().
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** "Deposit only" stands in every list line of the bot, the Mini App and Discord.
- **Regression test:** frontend/telegram/*.test.ts
- **Final status:** FIXED, found in round 2

### MONEY-12 | P3 | Unknown amounts not beside the headline

- **Component:** desk/views.ts:214 exposureCard, months()
- **Description:** ₪4,000 plus PLN 5,000 without a rate -> card headline "₪4,000"; a month with only PLN 500 -> "₪0", the gap named only when opened.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: use `sum()`, or "not known" when nothing is known.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Fixed as proposed.
- **Regression test:** frontend/desk/*.test.ts
- **Final status:** FIXED, found in round 2

### SCREENS2-1 | P1 | `frontend/e2e/data/scoring.json` lacks the new rules (`review_basis`, `review_months`, `unhappy_least`, `allocation.several_from`, `listing.fulfilment*`)

- **Component:** frontend/e2e/data/scoring.json, data/scoring.json
- **Description:** `frontend/e2e/data/scoring.json` lacks the new rules (`review_basis`, `review_months`, `unhappy_least`, `allocation.several_from`, `listing.fulfilment*`). In the fixed-data build pages with a store throw `Cannot read properties of undefined (reading 'own_orders')`. The suite fails, and `deploy` depends on it. The real build is fine.
- **Reproduction:** run e2e as merged.
- **Expected:** As the reviewer proposed: copy `data/scoring.json` over it and add a test that both have the same keys. After the copy: 824 passed, 4 skipped, 0 failed.
- **Actual:** As described.
- **Root cause:** The fixed test data was a copy by hand, and nothing compared it with the original.
- **Correction:** Frozen scoring.json and recognition.json taken from the real files. New fixed.test.ts: frozen and real files must have the same keys (2 failed before)
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 2

### SCREENS2-2 | P1 | Every opening of the site records false changes

- **Component:** main.ts:252
- **Description:** Every opening of the site records false changes. `main.ts:252` records from the bundled data and `:300` again after the live data, so the snapshot flips. 5, 15, 25, 35 changes after 4 loads. "Since my last visit" says "Orders opened, important: NT-01 box, NoSoloMerch", which is sold out; it reaches the watchlist too.
- **Reproduction:** review script. Shot: `S2-false-changes-every-visit.png`.
- **Expected:** As the reviewer proposed: record once, after the live reading was applied or failed.
- **Actual:** As described.
- **Root cause:** The snapshot was written twice: from the built-in data and again from the live data.
- **Correction:** Changes since the last visit are recorded only after the live readings arrive or fail; an older reading is not news; what an older page kept wrongly is dropped
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 2

### SCREENS2-3 | P2 | The first pass tells our own rule change as news: 19 "risk sign, repeated complaints, 11 minutes ago" fill the head of home in each game, and 69 stores' scores change (Anime World 83 to 74 shown to a follower as an update)

- **Component:** frontend/src/
- **Description:** The first pass tells our own rule change as news: 19 "risk sign, repeated complaints, 11 minutes ago" fill the head of home in each game, and 69 stores' scores change (Anime World 83 to 74 shown to a follower as an update). No extra pushes (outbox: Naruto 0, One Piece 1, unrelated). Shot: `S2-home-risk-flood.png`.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: no events when only the rules changed.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** See RUN-3.
- **Regression test:** frontend/src/rulechange.test.ts, backend/tests/test_outbox.py
- **Final status:** FIXED, found in round 2

### SCREENS2-4 | P2 | Until the first new pass, the new site with the old `sites.json` shows 25 stores under "passed: most buyers say orders came, terms read, contact"

- **Component:** frontend/src/
- **Description:** Until the first new pass, the new site with the old `sites.json` shows 25 stores under "passed: most buyers say orders came, terms read, contact". Those were never checked; the new check drops Dracoon, Il Covo del Nerd, BesCards and others. Shot: `S2-verified-claims-unchecked.png`.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: show the extra conditions only when the records have `extra`.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Conditions of extras are shown only when the file has them
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 2

### SCREENS2-5 | P2 | `explorer.ts:60 READY_SCORE = 65`: the stock chip on stores says 3 and its page "reliable, 65 or more" (includes Kingdom of the Titans, 69, with a warning)

- **Component:** explorer.ts:60
- **Description:** `explorer.ts:60 READY_SCORE = 65`: the stock chip on stores says 3 and its page "reliable, 65 or more" (includes Kingdom of the Titans, 69, with a warning). Beside it: 144 at 70+, legend 75-89 "reliable", 18 can be ordered, 2 on Reliable stores, both 74 "check first". Shot: `S2-stores-three-counts.png`.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: one threshold.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** 65 for "In stock" was the owner's earlier choice and stays. The chip now says "In stock, score 65+" and no longer "Reliable".
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 2

### SCREENS2-6 | P3 | Allocations 41 open pre-orders, elsewhere 40: tcghaven ST-01, whose watch was removed

- **Component:** frontend/src/views/allocations.ts
- **Description:** Allocations 41 open pre-orders, elsewhere 40: tcghaven ST-01, whose watch was removed. The ranking keeps the 30 Dec reading, the site falls back to 29 Dec.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** The behaviour under Correction.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Fixed as proposed.
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 2

### SCREENS2-7 | P3 | One Piece: chip 27 + 28 = 55, home 57 (2 pre-orders of released sets)

- **Component:** frontend/src/views/allocations.ts
- **Description:** One Piece: chip 27 + 28 = 55, home 57 (2 pre-orders of released sets). Allocations show "Expected release 30 Oct 2026" and "20 Nov 2026" with "Pre-order open". Shot: `S2-allocations-past-release.png`.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** The behaviour under Correction.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Fixed as proposed.
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 2

### SCREENS2-8 | P3 | One damaged deal refuses the whole backup with "This file is not a backup from this site"

- **Component:** frontend/src/
- **Description:** One damaged deal refuses the whole backup with "This file is not a backup from this site". Safe, but misleading.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: name the damaged part.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Fixed as proposed.
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 2

### SCREENS2-9 | P3 | `shapes.test.ts` "no kept value of 5 stops the page" passed the 5 s limit once under load, and passed on rerun

- **Component:** frontend/src/
- **Description:** `shapes.test.ts` "no kept value of 5 stops the page" passed the 5 s limit once under load, and passed on rerun.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: longer limit.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Cause: the first test paid for compiling every module and the data inside its own 5 s limit. They are now loaded before the tests. No timeout was raised
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 2

### SCREENS2-10 | P3 | Nothing protects UX-2: `center.ts:96` changed to `suppliers_credible` passes unit tests and center + verified e2e (15 of 15)

- **Component:** frontend/src/
- **Description:** Nothing protects UX-2: `center.ts:96` changed to `suppliers_credible` passes unit tests and center + verified e2e (15 of 15).
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: fixed data where the two counts differ.
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Fixed as proposed.
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 2

### SCREENS2-11 | P3 | `views/fresh.ts` shows the status from the file as it is

- **Component:** frontend/src/
- **Description:** `views/fresh.ts` shows the status from the file as it is. +3 days: "Offers and prices: Current, last confirmed 3 days ago", with "Changed lately" on top.
- **Reproduction:** review script, offer anime-world-gr NT-01.
- **Expected:** As the reviewer proposed: when the record is due or the file too old, show "Due for another check".
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** Fixed as proposed.
- **Regression test:** frontend/src/screens.test.ts, frontend/e2e
- **Final status:** FIXED, found in round 2

### R3-1 | P1 | The analyst and the price screens recommend offers the ranking holds back

- **Component:** frontend/src/market.ts, answers.ts, plans.ts, views/prices.ts, command.ts, map.ts, reliable.ts, hunter.ts
- **Description:** Repro, live One Piece: ask "cheapest EB-07 box"; ask the landed price of an OP-20 box. Live Naruto: "הכי זול ST-01 באנגלית". Then cut the rgfk NT-01 box from PLN 840 to 84, confirmed twice (` Actual, live: "Turol Games asks the least: ₪494 (€140)", and the prices page has "Lowest box ₪494 Turol Games". "the nearest is ToyWiz, at least ₪1,068". TCG Market €19.99 for ST-01. All three are `supplier_high_risk`, with a pre-order record or a sign. Only the credibility number (55-59) hints at it. Actual, crash: "RGFK asks the least ₪67 (zł 84)"; "For ₪2,000: 12 boxes to the door, for ₪1,323"; prices page "Lowest box ₪67 RGFK"; Reliable stores "₪67 ≈ ₪179 to your door / To the store"; bot /prices row 1 "zł 84 (≈ ₪67) · 83% below our estimate". No warning on any of them.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** an offer gated `supplier_high_risk`, `sign_waits_for_review`, `preorders_broken` or `price_too_low` is not the answer, or its danger is said in the same sentence.
- **Actual:** As described.
- **Root cause:** the check `doubted()`/`sound()` (frontend/src/market.ts:25, 30) is used only inside market.ts and knows only `price_too_low`. Not used by answers.ts:106 (cheapest), :126 (landed); plans.ts:17 (`pool`, budget); views/prices.ts:92; views/command.ts:104, 165; views/map.ts:51; views/reliable.ts; views/hunter.ts; telegram/screens.ts:340.
- **Correction:** New `held.ts`: the four holds of the ranking are recommended nowhere, on any price screen or by the analyst, and the reason is shown.
- **Regression test:** frontend/src/held.test.ts, answers.test.ts
- **Final status:** FIXED, found in round 3

### R3-2 | P1 | Telegram sends a held-back price as "Price drop" to followers and to preset "all"

- **Component:** frontend/telegram/settings.ts:123-153, categories.ts:45-51
- **Description:** Actual, same for both events: `default: {"send":"no","because":"category"}`, `preset all: {"send":"now"}`, `follows NT-01: {"send":"now"}`; a saved offer sends too (run on `d_crash`). Message: "🟢 Price drop ... zł 840 → zł 84 · 83% below our estimate". Its only caution is the generic "This offer still needs to be verified". For the high-risk shop the risk is not mentioned.
- **Reproduction:** `decide()` and the renderer on the event of `d_crash`; again on `d_held` (rgfk marked high_risk, PLN 840 to 630).
- **Expected:** the backend kept both events without the `push` tag, so nobody gets them as a bargain.
- **Actual:** As described.
- **Root cause:** frontend/telegram/settings.ts:123-153. `decide()` never reads the `push` tag, gates or tier, and followed or saved skips the category check. categories.ts:45-51 `about()` returns the category without the tag.
- **Correction:** Cards carry `held`; the bot treats such an offer as not orderable, so it is neither listed nor told as a price drop.
- **Regression test:** frontend/telegram/*.test.ts
- **Final status:** FIXED, found in round 3

### R3-3 | P1 | A deposit is shown as the lowest price of a box

- **Component:** frontend/src/offers.ts:34, views/prices.ts:27,, views/map.ts:51
- **Description:** A deposit is shown as the lowest price of a box
- **Reproduction:** live Naruto, `#/prices?only=open&product=nt-01-en`, and the map (seen in Chromium).
- **Expected:** the €20 deposit of tpk-hobby-games is no box price, as the analyst, the budget and the bot already treat it.
- **Actual:** "Lowest box ₪71 TPK Hobby & Games", "Middle ... 900% above the lowest", first bar of the chart; map "Spain ₪71"; hunter, launch and store card "₪71 (€20)" without the word deposit. The product page does say it.
- **Root cause:** frontend/src/offers.ts:34 computes `perBox` for deposits (only `perPiece`, line 40, excludes them). Users: views/prices.ts:27, 69, 92; views/map.ts:51; views/command.ts:104, 165; stores.ts:28.
- **Correction:** A deposit has no price per box, so it cannot be the lowest price; the row says "deposit only".
- **Regression test:** backend/tests/test_market.py, frontend/src/market.test.ts
- **Final status:** FIXED, found in round 3

### R3-4 | P2 | A small currency freezes for ever after one move over 10%, or after a wrong first value

- **Component:** backend/ntintel/cloud.py:2460-2462
- **Description:** A small currency freezes for ever after one move over 10%, or after a wrong first value
- **Reproduction:** 120 daily tables; MXN 6.0, then 6.72 from day 1, later 7.8. Separately, a new currency first read as 0.6, then 6.0 (40 days).
- **Expected:** taken after some equal tables, or a notice that the rate is old.
- **Actual:** 6.0 still used on day 120 while `rates_on` says 2027-04-29; 0.6 stays. No log, no notice. The site fetches its own rates, so site and bot disagree.
- **Root cause:** backend/ntintel/cloud.py:2460-2462 `_sound_rates`: `known` is measured from `state.rates_on`, which moves daily with the main currencies.
- **Correction:** A doubted rate is held for 3 days and then accepted if it stays; the table no longer freezes.
- **Regression test:** backend/tests/test_outbox.py
- **Final status:** FIXED, found in round 3

### R3-5 | P3 | Analyst wording

- **Component:** answers.ts:118
- **Description:** A stale listing is called "Pre-order open" under "cannot be ordered now" (live, Universe TCG op-20). Cause: the fallback at answers.ts:118 prints the stored state.
- **Reproduction:** No separate steps recorded; the description has the case.
- **Expected:** As the reviewer proposed: "was open, last read on ...". Wrong reasons for a refusal: "Which Greek store..." gives "Not in the records: Greek store"; "כמה יעלו לי שני בוקסים..." gives "no predictions".
- **Actual:** As described.
- **Root cause:** Not recorded apart; see the component and the description.
- **Correction:** The stale wording is fixed. Two questions are still refused with a reason that does not fit ("Which Greek store..." and the price of "two boxes" in Hebrew). No wrong answer is given.
- **Regression test:** frontend/src/asking.test.ts, answers.test.ts
- **Final status:** PARTIAL, found in round 3

### INT-1 | P1 | Three of the five builds of round 2 failed

- **Component:** frontend/src/market.ts, vite.config.ts, games.py
- **Description:** `market.ts` read `data/intelligence.json`, which only the real Naruto build could find. Never live: caught by the build on this branch.
- **Reproduction:** `npm run build` for One Piece at c12f569.
- **Expected:** All builds pass.
- **Actual:** Build error, hidden by a later message.
- **Root cause:** A new shared file was not on the list of shared files.
- **Correction:** File added to the list in both places and to the fixed test data; the first error is no longer hidden.
- **Regression test:** frontend/src/fixed.test.ts and the build in CI
- **Final status:** FIXED, found in round 3
