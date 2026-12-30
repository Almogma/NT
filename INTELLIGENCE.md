# The intelligence layer

What the command center shows is worked out in each monitoring pass, from what the pass already holds. No page is read for it. The limits and weights are in [data/intelligence.json](data/intelligence.json), and a misspelt name there fails the tests.

| Part | Code | Published as |
|---|---|---|
| Price of one box, blister or deck | `value.py`, `opportunities.py` | `prices.per_piece` in `opportunities.json` |
| Seven grades | `grade.py` | `grade`, `grade_because` in `opportunities.json` |
| Warning signs | `risks.py` | `risks` in `profiles.json` |
| Seven scores of a supplier | `dimensions.py` | `dimensions` in `profiles.json` |
| Health in four steps | `operations.py` | `operations` in `intel.json` |
| Events, review queue, allocations, deadlines, counts | `intel.py` | `intel.json` |
| Market: 90 days, spread, restocks, participation | `market.py` | `market.json` |

## The price of one piece

A case and a box of the same set hold the same goods, so prices are compared per piece: a box for boosters, one deck, one double pack, one blister. How many are in a package comes from `products.json`, with its source. Where no source says it, there is no comparison. A single pack is never compared with a box.

The market is the median of what **other** shops ask, one price for each shop, of those that can be ordered, were read within `stale_days`, are not a deposit, and are credible enough. Under three shops there is no market.

The price part of the score goes by the reference price (Bandai's, or the owner's estimate). Without one it goes by the market: 20% under the median earns all of it and 30% over earns nothing. Until 31 December 2026 an unmeasured price was simply left out, so a dear case could score 95 beside a cheap box with 63. An offer whose price nobody can compare is now never called interesting.

## Grades

The tier decides what may be sent as an alert and is unchanged in that. The grade says how far a buyer can rely on an offer. The checks run in this order, so **a low price never makes up for a doubt**:

1. **High risk**: an open severe risk, pre-orders that several buyers lost, credibility under 40, only unprotected payment at a shop under 70, or a price 40% under the reference at a shop under 70.
2. **Insufficient evidence**: an unknown or unrated seller, an old reading, no price, no comparison, or a title that does not match.
3. **Critical** and **Exceptional**: super hot and hot, when none of the doubts below holds.
4. **Strong**: none of the doubts holds. The doubts: not orderable, not read for 36 hours, identity not confirmed, credibility under 70, payment unprotected or unknown, no known way to the owner, more than 10% over the reference, or less than 5% under the market.
5. **Interesting**: a good score with a doubt that can be cleared up.
6. **Standard**: everything else.

On the readings of 31 December 2026 no offer reaches Strong. The limits were not lowered to fill the list.

`python -m ntintel.backtest DIRECTORY` ranks a copy of the live data again with the rules of this code and compares. The history starts on 22 December 2026, which is too short to test whether a grade predicts anything, so nothing here claims that.

## Seven scores of a supplier

Business trust, payment safety, fulfilment, allocation confidence, pricing, shipping, and completeness of the evidence. Each has a score, how much evidence there is, what raised or lowered it, and up to four pages. No evidence means no score, never zero. Credibility (`credibility.py`) stays the score that alerts go by.

An open risk takes points off the scores it is about: 4, 8, 18, 35 or 60 by its severity. What nobody confirmed takes half.

## Warning signs

| Category | Means |
|---|---|
| Confirmed fact | A register, Bandai or the shop's own page says it |
| Verified complaint | Several buyers report the same thing on an independent page |
| Allegation | Somebody reports it, and nothing confirms it |
| Automated indicator | A program worked it out, and nobody has looked |

An allegation or indicator of severity 3 and above waits for a person. No text calls a shop a fraud. That we have not read a shop's refund terms is told as such, and is not held against the shop.

## Health

The platform is healthy only when it collects, processes, validates **and** delivers. The state of the whole is that of the weakest step.

| Step | Healthy when |
|---|---|
| Collecting | At most 15% of the sources fail, and 80% of the orderable offers were read within 24 hours |
| Processing | At least 70% of the passes due in a day came, and none failed |
| Validating | The title or address confirms at least 80% of the orderable offers |
| Delivering | The bot's Worker reports no failed message, within the last two hours, and Discord takes messages |

Telegram's count comes from the Worker, through `guard.py`. A message counts as sent only once Telegram accepted it.

## Events

Every event has its kind, product, shop, country, when it was detected and last verified, price, confidence, what it rests on, its page and a next step. Confidence is about whether it happened, and not about how good it is. What research learned or corrected is told as learned, never as a change at the shop.
