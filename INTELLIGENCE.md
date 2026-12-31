# The intelligence layer

What the command center shows is worked out in each monitoring pass, from what the pass already holds. No page is read for it. The limits and weights are in [data/intelligence.json](data/intelligence.json), and a misspelt name there fails the tests.

| Part | Code | Published as |
|---|---|---|
| Price of one box, blister or deck | `value.py`, `opportunities.py` | `prices.per_piece` in `opportunities.json` |
| What stands in the way of an offer | `hot.py` | `gates`, `tier` in `opportunities.json` |
| Seven grades | `grade.py` | `grade`, `grade_because` in `opportunities.json` |
| The one order of all offers | `opportunities.py` | `rank` in `opportunities.json`, 1 is the best |
| Warning signs | `risks.py` | `risks` in `profiles.json` |
| Seven scores of a supplier | `dimensions.py` | `dimensions` in `profiles.json` |
| Health in four steps | `operations.py` | `operations` in `intel.json` |
| Events, review queue, allocations, deadlines, counts | `intel.py` | `intel.json` |
| Market: 90 days, spread, restocks, participation | `market.py` | `market.json` |

## The price of one piece

A case and a box of the same set hold the same goods, so prices are compared per piece: a box for boosters, one deck, one double pack, one blister. How many are in a package comes from `products.json`, with its source. Where no source says it, there is no comparison. A single pack is never compared with a box.

The market is the median of what **other** shops ask, one price for each shop, of those that can be ordered, were read within `stale_days`, are not a deposit, and are credible enough. Under three shops there is no market.

The price part of the score goes by the reference price (Bandai's, or the owner's estimate). Without one it goes by the market: 20% under the median earns all of it and 30% over earns nothing. An offer whose price nobody can compare is never called interesting.

## The score of an offer

Seven parts with the weights of `agent.json`. **What is not known earns nothing.** The score is what is proven out of all the weights, so it can only fall when a part becomes unknown, and `coverage` says how much is known. The quantity is the one part left out of the scale: before a release nobody can prove it, so it adds points when it is proven and is not missed when it is not. The other six fill the scale to 100. The site has the same sum in `agent.ts`.

A price is more often one pack, a deposit or a mistake than a bargain when it is 40% or more under the reference, under what other credible shops ask for the same package or for one piece, or under what the offer itself cost before. **At every shop, however credible,** it earns nothing, makes no market for others, is not pushed, is in no deal and no price drop, and waits in the review queue (`price_too_low`). A price that is less than 10% under the reference is explained by it, however much more the others ask.

What the ranking holds back for a danger of the shop or for such a price (`HOLDS`) is recommended nowhere else either: no answer, plan, lowest price, map or door sum on the site, and no list or message of the bot, not even to who follows the product. It stays listed, with the reason beside its price. A deposit is never shown as the price of a box.

A fall is measured from the last price that there was no reason to doubt, so a fall in steps counts as one. It ends when at least three other credible shops ask at most a quarter more for a piece, when the price stood for 14 days, or when a person saw it in the shop's cart (`item_price` in `data/checkouts.json`, which no program and no research may file). The offer then says which of the three it was. A price that is too low beside the reference or the market stays held until a person saw it.

Without a reference price an offer is at most Standard, and its price earns nothing: the other shops may all ask too much. A number of pieces that only one source gives may make an offer look worse, never better.

`rank` is the order for every list: ended offers last, then the grade, English first, what can be ordered, the tier, what was tried in the cart or has a likely allocation, the score and the coverage. Of the two lowest grades a price near the reference comes first, because it is worth checking.

## Grades

The tier decides what may be sent as an alert. The grade says how far a buyer can rely on an offer. Both follow from one list of gates, so a hot tier never stands beside the grades High risk, Insufficient evidence or Standard. The limit of credibility is 70 in both, as for pushes. The checks run in this order, so **a low price never makes up for a doubt**:

1. **High risk**: an open severe risk, pre-orders that several buyers lost, credibility under 40, only unprotected payment at a shop under 70, or a price 40% under the reference at a shop under 70.
2. **Insufficient evidence**: an unknown or unrated seller, a reading that is old or dated in the future, no price, no comparison, a price 40% under the reference, goods "in stock" before their release, a title that does not match, or unknown ways to pay at a shop under 70.
3. **Critical** and **Exceptional**: super hot and hot, when none of the doubts below holds.
4. **Strong**: none of the doubts holds. The doubts: not orderable, not read for 36 hours, the product or the business not confirmed, risks nobody looked for, a serious sign or a harsh rule, orders that mostly go wrong, too few or poor reviews of orders, credibility under 70, payment unprotected or unknown, no known way to the owner, more than 10% over the reference, or no reference to compare with.
5. **Interesting**: a good score with a doubt that can be cleared up.
6. **Standard**: everything else.

On the readings of 31 December 2026 no offer reaches Strong. The limits were not lowered to fill the list.

Hot also needs an allocation that is at least likely, and Super hot one that the shop or its distributor confirms.

The history starts on 22 December 2026, which is too short to test whether a grade predicts anything, so nothing here claims that. An earlier comparison with old data was removed, because it ranked old offers with what was learned about the shops later. `tests/test_ranking.py` holds what must be true instead: an order made by hand, that no hot offer has a poor grade, and that nothing gains from being unknown.

### Payment belongs to the offer

A shop can take PayPal for its cards and only a bank transfer for one box. `ways_to_pay()` in `credibility.py` answers for one offer: first `payments` of the offer in `offers.json`, which its page says, then the shop's `payments` without those marked `"preorders": false`, and nothing protected when the shop has a risk `irreversible_payment_only` for this game. The ranking, the grade, the cards, the signs, the website checks and the bot all use it. An offer without a protected way to pay is never hot and never pushed. The site still lists such shops on a page of their own.

## Seven scores of a supplier

Business trust, payment safety, fulfilment, allocation confidence, pricing, shipping, and completeness of the evidence. Each has a score, how much evidence there is, what raised or lowered it, and up to four pages. No evidence means no score, never zero, and neither does evidence under 30%. Credibility (`credibility.py`) stays the score that alerts go by.

An open risk takes points off the scores it is about: 4, 8, 18, 35 or 60 by its severity. What nobody confirmed takes half.

## Warning signs

| Category | Means |
|---|---|
| Confirmed fact | A register, Bandai or the shop's own page says it |
| Verified complaint | Several buyers report the same thing on an independent page |
| Allegation | Somebody reports it, and nothing confirms it |
| Automated indicator | A program worked it out, and nobody has looked |

An allegation, complaint or indicator of severity 3 and above waits for a person, and until then no offer of the shop is recommended or pushed. A confirmed fact of that severity, such as a harsh cancellation rule, only keeps its offers below Strong, because the buyer can read it. Payment has its own gate. No text calls a shop a fraud. That we have not read a shop's refund terms is told as such, and is not held against the shop.

What we do **not** notice, because the stored data cannot show it: a changed phone number, address or bank account, two shops that share a company number or a bank account, and a company name that differs between the page, the register and the invoice. Only the contacts that were read once are on file. Compare them yourself before a bank transfer.

## Counts

| Count in `intel.json` | Means |
|---|---|
| `suppliers_verified` | Shops that pass the strict rule of the verified page (`listed` in `sites.json`) |
| `suppliers_credible` | Named by Bandai, or with a credibility score of 70 or more |
| `offers_open`, `preorders`, `in_stock` | Listings read within 24 hours that can be ordered and are not high risk. The first is the sum of the other two |
| `stores_open` | Shops with such a listing. `suppliers_active` is the same number for older copies of the site |
| `offers_unread` | The same listings when the last reading is older. They are not counted as open |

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

Every event has its kind, product, shop, country, when it was detected and last verified, price, confidence, what it rests on, its page and a next step. Confidence is about whether it happened, and not about how good it is. What research learned or corrected is told as learned, never as a change at the shop. A page that says again, after some hours of silence, what it said before opened nothing. A listing that was already sold out when it was found is no news, and neither is a new score of a shop that sells nothing of the game. One kind of event takes 60 places at most.
