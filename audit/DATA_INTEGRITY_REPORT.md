# Data integrity

**Result:** no invented record was found. The errors were in what a value was taken to mean: a price of one pack as a case, an old reading as an open offer, a shop's payment as an offer's payment. These are corrected on the branch.

## Sampled against the source

| Sample | Compared | Result |
|---|---|---|
| Shops, all groups | 24 | No invented number or registration. 3 wrong in meaning: payment of one box (SUP-1), what a review count covers (SUP-8, SUP-16). 2 could be read only in part |
| Product pages | 10, at 3 shops | Price, currency and product equal the record |
| Official prices | 77 premiums by hand | None off by more than 0.11 points |
| Sent offer messages | 30 | Price and currency right in 30, link right in 30. 6 wrong headings: 5 of ALR-2 and one restock that was a reopening |
| Market file | recomputed with separate code | 116 groups and 21 moves, 0 differences |
| Exchange rates | 5 currencies | Equal to the service |

**Not sampled:** pages of shops that refuse this network or answered 429. They were not read by another way.

## Rules in both data sets

`python -m ntintel.dataset`: sound in both games. No duplicate offer, watch, price record or site. No price without a currency, none at or below zero, no time in the future.

## Defects of this area

| ID | Severity | What was wrong | Final |
|---|---|---|---|
| PRC-1 | P0 | An implausibly low price is not quarantined; at a trusted shop it becomes the best offer | FIXED |
| PRC-2 | P1 | The page reader takes the cheapest variant and never reads its name | FIXED |
| PRC-3 | P1 | A 24-blister case is published at the price of one blister | FIXED |
| PRC-4 | P1 | Listings whose edition the page does not state are published as if it did | FIXED |
| PRC-5 | P1 | Identity accepts part payments, accessories and "case fresh" boxes as certain and comparable | FIXED |
| PRC-6 | P2 | Trends mix in listings that cannot be bought, and "ready" can rest on one shop | FIXED |
| PRC-7 | P2 | Small currency movements at some shops look like price moves | PARTIAL |
| PRC-8 | P2 | Exchange rates carry no date, and an old or damaged table is used silently | FIXED |
| PRC-9 | P2 | Correct listings are thrown out of comparison because the title omits the game's name | FIXED |
| PRC-10 | P2 | The site's own averages do not apply the backend's comparability rule | FIXED |
| PRC-11 | P2 | One Piece: 34 of 148 priced open offers have an official price but show no distance from it | PARTIAL |
| PRC-12 | P2 | Four records say in words that the unit is unknown and are still filed as single items | FIXED |
| DAT-1 | P1 | An old reading overwrites a newer one, and is pushed as "Pre-order open again" | FIXED |
| DAT-2 | P1 | A case of 24 blisters is recorded at the price of one blister, and nothing notices | FIXED |
| DAT-3 | P1 | Alerts call French cards "English edition" | FIXED |
| DAT-4 | P2 | The change log says "read by the monitoring" for what research wrote | FIXED |
| DAT-5 | P2 | No backup of the monitoring's history; a lost branch silently starts from zero | FIXED |
| DAT-6 | P2 | One damaged file that can be rebuilt stops all monitoring until a person repairs it | FIXED |
| DAT-7 | P2 | A pass that stops while saving loses its changes and alerts for good | FIXED |
| DAT-8 | P2 | Evidence: an older reading that disagrees is filed as the newest | FIXED |
| DAT-9 | P2 | Command center events that mislead | FIXED |
| DAT-10 | P2 | Tests do not notice wrong money or a closed page called open | FIXED |
| DAT-11 | P2 | The history has an end that is not told | FIXED |
| DAT-12 | P2 | Evidence lacks fields that original section 18 asks for | FIXED |

## Attacks that held

- 18 kinds of broken answer from a shop (timeout, 403, 429, 503, empty, captcha, changed page, loop, foreign address, 6 MB): no price or state was invented.
- Every file of a pass is saved or none. A history that shrinks is refused and told once.
- All offers cut to 15% of their price: Naruto 14 of 17 held, One Piece 82 of 91. The other 12 are cases whose price is removed as impossible. None reached the first ten.
- Rates multiplied by 3, missing or zero: the last sound rate stays.
- No test data is in `data/`, `live-data` or the live site. Tests run on their own copies.

## Open

- **cdjapan**: one finding on this shop was left out of the data, because a person should read the evidence first (SUP-9).
- **the-uncommon-shop**: its count covers three sites; the page could not be read again (SUP-16).
- **Pack counts** of many One Piece sets rest on one source (PRC-11).
- An offer without a watch, or a shop without a decision, is still possible (MON-12).
- 109 of 204 One Piece and 44 of 174 Naruto sources failed on 31 December at 11:27 UTC. Their offers are shown as old, not as open.

## Shops that leave the lists

Stricter rules move shops. From the list at 70 or more: cardboard-collectible, curiosity-video-games, pokebox-au, mypops-ca, kritik, zcgames, master-of-games, victory-road-collections, kingdom-of-the-titans, does-cards and southern-hobby leave; gamescape-gr returns. This says that the evidence on file does not carry the score. It is no accusation: old reviews, too few of them, or no word on what they cover.
