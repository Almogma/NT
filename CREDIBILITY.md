# Supplier credibility

Every supplier has a verification report at `#/suppliers?report=<id>`. The score sums up evidence. It is never a guarantee.

## Where things are

| What | Where |
| --- | --- |
| Independent research, one record per supplier | `data/credibility.json` |
| Weights, bands, penalties and limits | `data/scoring.json` |
| The method, in Python for the scheduled jobs | `backend/ntintel/credibility.py` |
| The same method in the browser | `frontend/src/credibility.ts` |
| Cases both must agree on | `frontend/src/samples/credibility_cases.json` |
| How scores and reviews change over time | `backend/ntintel/trust.py` |
| Who may be shown as verified, and the website checks | `backend/ntintel/sites.py`, `frontend/src/sites.ts` |
| The report, the badge and the weights form | `frontend/src/views/report.ts` |

What the shop itself says about shipping, payments, terms and contacts stays in `data/suppliers.json` and counts too.

## How the score works

- Seven parts, with the weights 15 identity, 25 independent reviews, 20 trading history, 15 orders delivered, 10 payment protection, 10 published policies, 5 contact details.
- Each part has a value and a confidence. A part with no evidence is left out of the score and lowers the **coverage** instead. Missing is not counted as bad, with one exception: when a page's share of one star reviews is unknown, the largest share that its average allows is used. An average of 4.8 allows 5%, and one of 3.0 allows 50%.
- So a score can still rise by a few points when something weak is no longer known, because the other parts then weigh more. No honest small rule closes that: to count what is unknown as bad would punish every shop that nobody looked into yet. What is known to be weak therefore also works outside the score, whatever the score says. Orders that mostly go wrong (`fulfilment_weak`), a payment that is not protected or not known, a serious risk and an open sign each keep an offer from being hot.
- No score is given below 50% coverage, or when nothing comes from an independent source. A domain date alone is not enough.
- "Highly credible" needs 75% coverage. Without it the score stops at 89.
- "Credible" needs at least 5 reviews of orders at the shop itself. With fewer the score stops at 74, because papers in order do not show that buyers were served.
- What a rating is of is its `basis`: `own_orders`, `physical_store`, `other_channel` (such as its shop on eBay), or `unsourced` when nobody says where the number comes from. Google counts as `physical_store` unless the page shows otherwise, and every other page as `own_orders`. Ratings of a place or of another site yield to ratings of orders, and show no orders. An unsourced one counts for nothing.
- A rating that a directory quotes is judged by one rule for every shop on it. It is a Google rating when the page says so, of the number or of the reviews it shows. When the page gives no date, the date of the newest review it shows is its `as_of`. When it names no source, it is `unsourced`.
- A review page weighs half when it was last read more than 12 months ago, and nothing after 24.
- What a shop says of its own age counts only as far back as its domain goes, and not at all while no domain date is on file.
- Risks take off 1 to 25 points each by severity, 40 at most. A risk of severity 4 or 5 keeps the score at 59 or below.
- When 40% or more of all reviews are one star, the score stops at 69. Google ratings are mostly about the physical store, so they are left out of this count when the other pages hold at least 20 reviews.
- Several recent reports of goods that never came are a sign that waits for a person, even when nobody filed a risk. Until then nothing is recommended of that shop.
- A complaint that is known to be about other goods than cards (`cards` is `false`) stays on the shop's page, and does not make the shop a high risk for cards. When `cards` is left out it may be about cards, so it counts.
- A high price is not a credibility risk.
- Reviews that a store asked for weigh half. Complaints older than 12 months, or with no date, weigh half.

## Adding evidence

1. Open the source and read it. A search result that you did not open is not evidence.
2. Add it to the supplier's record in `data/credibility.json`:
   - `reviews`: one entry per review page. Copy the rating and count. Put the date of the copy you read in `as_of`. Sum up themes in your own words, in both languages. `reports` is `several` only for two or more buyers. Leave out `latest` when the page gives no date. `delivery` is for slow or careless post, and `undelivered` for goods that never came. Set `basis` whenever the rating is not of orders at this shop.
   - `findings`: one background fact. Use `third_party_report` or `official_statement` only when the source is not the store. `registration` needs the register, or a site that republishes it.
   - `risks`: a pattern that a buyer should weigh. Severity 4 and up needs an independent source. One unproven accusation is 3 at most, and the text must say it is unconfirmed.
   - `searched`: places that gave nothing (`nothing`) or do not allow reading (`barred`).
3. Never copy a review's text, and never name a reviewer or a private person.
4. Set `checked_at` to the time you really looked.
5. Run `uv run python -m ntintel.dataset` and `uv run pytest` in `backend`, then `npm test` in `frontend`.

If you change the method, change both languages and add a case to the shared file.

## Keeping it fresh

- `python -m ntintel.trust due` lists whose reviews or background to read again, the most overdue first. Suppliers with something on offer are due daily, others weekly, backgrounds monthly. The limits are `recheck_days` in `data/scoring.json`.
- File what a review page shows now with a command, never by hand, so that the earlier numbers are kept in the page's `history`:

  ```sh
  uv run python -m ntintel.trust reading STORE https://www.trustpilot.com/review/example.com --rating 4.5 --count 210 --recent 80 --one-star 3 --as-of 2026-12-20T10:00:00Z
  ```

  Then bring the themes and the risks up to date. A copy older than the last one is refused.
- A page that could not be read changes nothing here. Only the failed visit is recorded, by the monitoring.
- Domain dates can be read automatically. `domain_since()` reads a registry's RDAP answer, such as `https://rdap.verisign.com/com/v1/domain/<name>`.
- Trustpilot, Google, Facebook, Instagram and Reddit restrict automated reading. A scheduled job must use their official APIs. Until those are connected, reviews are refreshed in research sessions.

## What changed, and what to look at

`trust.update()` scores every supplier again and returns the content of `trust.json` on the `live-data` branch. A new entry is written only when the score, its class or its coverage moved. Each entry says why: a review page, a finding, a risk, the shop's own record, age alone, or a change in our method.

**When our own rules or weights change**, scores, classes and risks move although nothing happened at a shop. `rules.marks()` is a digest of the code and the settings that decide them, and `state.json` keeps the one of the last pass. In a pass where it differs, or where none is known yet, such a move is logged with `rules` and low importance: "our own rules changed". It is no event, no alert and not part of the daily report. What did happen in the same pass, such as a price or a new review, is told as always. If a file that is not in `CODE` in `rules.py` changes an outcome, raise `VERSION` there.

It also raises flags for a person to look at, with the limits in `watch` in `data/scoring.json`: a falling rating, more one-star reviews, reviews that disappeared, many reviews at once, repeated complaints of the last 12 months about refunds, cancellations, allocations, pre-orders or goods that never came, and a falling score. A flag never changes the score and never calls a business fraudulent. A sudden change of the reviews keeps the shop's offers from being recommended until a person looked.

In a review theme, `cards` is true when the buyers write about card games and false when they write only about other goods. Leave it out when the page does not say.

## Verified stores

A score is not enough to be shown as a verified store. `sites.update()` applies one strict rule and writes `sites.json` to the `live-data` branch. The limits are `listing` in `data/scoring.json`. A store is listed only when all nine hold:

1. A credibility score of 75 or more.
2. The company is confirmed by a business register or a site that republishes one. The store's own statement does not count.
3. At least 25 independent reviews of orders at the shop itself, 4 of 5 on average, some of them from the last year.
4. No open risk of severity 3 or more, and no flag.
5. It sells to regular customers.
6. The website passed all seven safety checks:
   - It is not on the phishing and malware lists of CERT Polska, Quad9 and Cloudflare. All three must answer.
   - Its certificate is valid.
   - The address is at least two years old, by the domain register or the Internet Archive.
   - The address does not imitate a known brand or another store.
   - An independent page names this very address. Our own search for the address on a map or a review site does not count.
   - The review pages we read lately hold no report of fraud.
   - It takes PayPal, a card or the like for pre-orders of this game.
7. At least half of what buyers say about their orders is good.
8. Its refund or cancellation terms were read.
9. It says how to contact it.

The last three are in `extra` in `sites.json`, because an older copy of the site has no words for them.

What could not be checked is "not checked". It never counts as passed, and keeps the store off the page. The website checks are repeated about once a day. An answer is kept for three days when a source is silent, and then it lapses. A failed check is a suspicion with its source, not a verdict.

Quad9 and Cloudflare are first asked about one good name and one test name that they block, because some networks answer in their place. OpenPhish is left out: its terms bar showing its data to others. No page of a store is opened for these checks, so they do not see a store that was taken over without being reported.

`registration` with the direction `neutral` records a register entry that may belong to someone else. It does not count. A German or Spanish VAT number is always neutral: the EU register says that it is active, but not whose it is, so a copied number would pass.

## Allocation confidence

How sure it is that a store will get the goods it sells ahead of release is another question than whether the store is honest, so it has its own number and never moves the credibility score. `data/allocations.json` holds what each store says about it, `backend/ntintel/allocation.py` and `frontend/src/allocation.ts` read it, and the points are under `allocation` in `data/scoring.json`.

- Each offer gets one of seven classes: in stock, confirmed by the distributor, confirmed by the store, expected, dependent on the distributor, not confirmed, or an interest list only. Each class has a starting value.
- Points come off when the store may cut orders, and when buyers report trouble with earlier pre-orders. They are added when earlier pre-orders arrived. Reports older than a year count half.
- Your own settled orders with the store count too, on your device only.
- Without a confirmation the confidence stays at 60 or less, and at 15 or less for a store marked as high risk.
- `retailer_confirmed` and `distributor_confirmed` need the words of the page in `quote` and the products they are about. "We take pre-orders" confirms nothing.
- A risk about cancelled or missing orders counts as the reviews behind it say: once for one buyer, half when old, and not at all when they are about other goods or another game.
- A stock number on a page is never counted. "In stock" before the release date is not counted as stock.
- With no statement and no experience the confidence is unknown, not low.

The points are a judgement, not a measured probability.

## Not covered yet

- Google, Facebook, Instagram, Reddit, and closed Discord and Telegram groups. The report links to a search on each.
- Company numbers in the Australian register, which bars automated reading. Japanese numbers can be read in the government's gBizINFO, and EU VAT numbers in VIES.
