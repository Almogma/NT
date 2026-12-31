# Validation of the financial calculations

**Result:** the arithmetic is right. What stays uncertain is what nobody publishes, and the sum now says so.

## Method

A second calculator was written from the published rules with exact decimals, without reading the app's code, and compared with it.

| Check | Cases | Differences at the release | After |
|---|---|---|---|
| To the door, live offers, several quantities | 4,242 ways | 0 (but parts were missing, below) | 0 |
| Random purchases: 1 to 3 shops, 7 currencies, 5 forwarders, at the edges of every limit | 45,142 | 94 in the first 20,000 | 0 |
| Third round, another reviewer's own calculator | 2,472 ways | - | 8, all because one shop includes the US duty |
| Budget plans against brute force | 16,000 | 29 | 0 |
| Site against bot, same offer | 123 | 0 | - |
| ShipMyCards "cheaper under X" | 22 | 0 | - |
| Official premiums by hand | 77 | 0 | - |

## What was wrong

| ID | Severity | What was wrong | Final |
|---|---|---|---|
| LND-1 | P0 | Import charges at the forwarder's border are neither counted nor named; the total reads as complete | FIXED |
| LND-2 | P0 | "With tax" prices add 18% import VAT to goods sold inside Israel | FIXED |
| LND-3 | P1 | The "One order" calculator calls a sum complete although clearance is not in it | FIXED |
| LND-4 | P1 | US sales tax is not in the sum, and the headline and the push do not say so | FIXED |
| LND-5 | P1 | Private page: a cancelled order hides money that did not come back | FIXED |
| LND-6 | P1 | Site CRM totals count an unknown price as zero and subtract one store's overpayment from another's debt | FIXED |
| LND-7 | P2 | Private page: "Left of the budget" reads exact when it is only a maximum | FIXED |
| LND-8 | P2 | Exact thresholds are missed by floating point | FIXED |
| LND-9 | P2 | Minimum order is ignored in the price to the door and in budget plans | FIXED |
| LND-10 | P2 | Goods over $1,000 get no commercial-import warning in the door sum or the push | FIXED |
| LND-11 | P2 | Tax rules: weak sources, the 72-hour rule is absent, VAT is written in three places | PARTIAL |
| LND-12 | P2 | The saved-scenario tag "Cheapest per unit" goes to an incomplete one | FIXED |
| LND-13 | P3 | DHL service tiers are measured on goods; the guide points to value with shipping | FIXED |
| LND-14 | P3 | The budget planner misses a plan that fits exactly when the budget has a fraction | FIXED |
| MONEY-1 | P1 | "not" is tied to the wrong part of the question | FIXED |
| MONEY-2 | P1 | Sums of money misread, and the sum understood is not said | FIXED |
| MONEY-3 | P1 | Hebrew "אנגלי" / "יפני" ignored in silence | FIXED |
| MONEY-4 | P2 | Money owed back after a cut allocation is lost | FIXED |
| MONEY-5 | P2 | The Excel export hides what the screens now say | FIXED |
| MONEY-6 | P2 | Two codes, no unit, missing apostrophe, quantity | FIXED |
| MONEY-7 | P2 | A deposit is averaged as a price | FIXED |
| MONEY-8 | P2 | Damaged records still pass and stop the page | FIXED |
| MONEY-9 | P3 | "Per unit" printed as exact beside a total that is "at least" | FIXED |
| MONEY-10 | P3 | Gaps in the check of rates | FIXED |
| MONEY-11 | P2 | Bot lists show a deposit as the price | FIXED |
| MONEY-12 | P3 | Unknown amounts not beside the headline | FIXED |

## Rules in use

| Rule | Value | Source |
|---|---|---|
| VAT | 18% | Official |
| No duty up to | $500 | Official (Knesset paper) |
| Orders within 72 hours count as one; unit limits | yes | Official (Knesset paper) |
| No tax up to | $75, goods without shipping | Secondary, several agree |
| Like a commercial import | over $1,000 | Secondary |
| Duty and purchase tax on cards | **unknown** | No official rate could be read. Named as missing |

Rules carry the dates they are valid from and to, and the data check demands exactly one of a kind for each day.

## Limits

- Missing on purpose, and named beside the sum: US sales tax, duty at the border of a forwarder in another country, postage that ShipMyCards does not publish.
- Redbox's tariff could not be read again.
- Clearance uses DHL's fee for direct ways; other carriers may differ.
- The Excel export was tested as rows, not opened in Excel.
- The private page was tested with test records. The owner's records were not opened.
- This is no tax advice.
