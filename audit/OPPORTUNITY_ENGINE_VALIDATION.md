# Validation of the opportunity engine

**Result:** the logic holds against every attack that was tried. **Its power to predict is not proven**, and cannot be before months of history exist.

## Scenarios

A perfect test shop, one thing changed.

| Scenario | 2.0 as released | Corrected |
|---|---|---|
| 60% or 90% too cheap, trusted shop | Super hot, Critical, pushed | Needs verification, not pushed, in the review queue |
| Very cheap, shop at 65 | Hot and High risk at once | High risk, not hot |
| Payment by bank transfer only | Hot | Never hot, never pushed |
| Pre-order, allocation unknown | Super hot, Critical | Hot needs a likely allocation, Super hot a confirmed one |
| "In stock" half a year before release | Critical | Needs verification |
| Shipping never looked at | Score rises to 98 | Score falls |
| No reference price | Interesting | Standard at most |
| Open serious sign, or several orders never came | Critical | Held until a person looked |
| Read 40 hours or 8 days ago | Interesting, needs verification | The same |
| Sold out | Ended | The same |
| Waiting list | Interesting, led the daily report | Standard at most |

## Properties that tests hold

- What is unknown never raises a score, a tier or a grade. Forgetting the reference price raised 143 scores before and none now.
- A hot offer never has a poor grade: both follow from one list of gates.
- What the ranking holds back is recommended nowhere: not by the analyst, the budget, the map, the price pages or the bot (R3-1, R3-2).
- 23 mutants of the gates, all noticed by the tests.
- Halving a weight or adding half to it: rank correlation 0.96 to 0.999, no change of grade.

## On live data

| | Naruto | One Piece |
|---|---|---|
| Hot or better, before and after | 0 | 0 |
| Rank 1 | unchanged | was a dear case at 86, now 62; first is oupi st-37 |
| Offers that may be pushed | 9 | 18 |

## Defects

| ID | Severity | What was wrong | Final |
|---|---|---|---|
| OPP-1 | P0 | An absurdly low price at a credible shop becomes super_hot + Critical and passes the push filter | FIXED |
| OPP-2 | P0 | One offer can be "hot" and "High risk" at once, and the home page features it as passed | FIXED |
| OPP-3 | P1 | LIVE: "unknown" turned into "orders are open". Five false opening alerts were queued for push on 29 December | FIXED |
| OPP-4 | P1 | The page reader takes the cheapest orderable thing on the page, whatever it is | FIXED |
| OPP-5 | P1 | "Strong", whose next step is "check and order", ignores failed checks | FIXED |
| OPP-6 | P1 | Missing information raises score, tier, grade and position | FIXED |
| OPP-7 | P1 | The list shows "100 of 100" on the offers known least, and the site and the published order disagree | FIXED |
| OPP-8 | P1 | LIVE: an allocation called "confirmed by the store" that its evidence does not support | FIXED |
| OPP-9 | P1 | The backtest cannot validate the weights | PARTIAL |
| OPP-10 | P2 | "Orderable now" counts readings up to a week old | FIXED |
| OPP-11 | P2 | The event feed calls a first opening a "restock" | FIXED |
| OPP-12 | P2 | A waiting list is "interesting" and leads the daily report | FIXED |
| OPP-13 | P2 | "Guaranteed" is shown on the store's word alone | FIXED |
| OPP-14 | P2 | The sold-out words are easy to miss | PARTIAL |
| OPP-15 | P3 | Two thresholds change nothing on live data | OPEN |
| GATES-1 | P1 | A price that crashed is praised when the reference does not call it absurd, or there is none | FIXED |
| GATES-2 | P1 | A shop held by a serious sign still pushes when it has no offer in this game | FIXED |
| GATES-3 | P1 | Several recent "never arrived" complaints without a filed risk do not stop a hot push | FIXED |
| GATES-4 | P1 | Knowing less ranks higher | FIXED |
| GATES-5 | P2 | Forgetting a weak part raises credibility, also over the push line | PARTIAL |
| GATES-6 | P2 | "Booster Box (24 Packs)" beside a pack variant makes the offer unreadable for good | FIXED |
| GATES-8 | P1 | A price held as price_too_low heads the published deals, and the site lists it as a good one | FIXED |
| GATES-9 | P1 | The rule against copied review evidence could be passed | FIXED |
| GATES-10 | P2 | A captcha that lasts a week becomes Bandai's page, and its end is pushed as news | FIXED |
| GATES-11 | P3 | Rates: PLN x3, PLN 0 or PLN missing is accepted (only 6 main currencies are checked); first table ever with EUR inverted is accepted | FIXED |
| GATES-12 | P2 | Three safety lines can go and all backend tests stay green (every test file run) | FIXED |

## Limits

- The old comparison with history used what was learned later. It was removed, not repaired (OPP-9).
- A real bargain of 40% or more waits for a person or for proof. This is on purpose.
- Credibility can still rise in a few shapes when a weak part becomes unknown (GATES-5).
- A complaint filed as slow delivery, though orders never came, does not hold an offer.
- Which thresholds change nothing was studied before the correction and not again (OPP-15).
