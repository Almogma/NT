# Sources

## How facts are graded

| Grade | Meaning |
|---|---|
| Verified | Stated by Bandai on its own page |
| Corroborated | Stated by a distributor document or by independent shops, not yet by Bandai |
| Unverified | One shop's claim. Every asking price is in this group |

For suppliers, "verified supplier" means Bandai names the company as a distributor. It does not mean the company sells to you or ships to Israel. A shop having a listing is not evidence that it holds stock.

The records and their links are in `data/`. `python -m ntintel.dataset` rejects a record without a source, a check time in the future, or a verified claim without primary evidence.

## Official

| Source | Used for |
|---|---|
| [English site](https://www.naruto-cardgame.com/en/) | Products, dates, news |
| [Retailers page](https://www.naruto-cardgame.com/en/retailers/) | The 16 named distributors |
| [Tokyo event sales page](https://www.bandaicardgames-fest.com/26-27/jp/tokyo/news/sales.html) | Premium Bandai sale windows in Japan |
| X: [English](https://x.com/narutotcg_eng), [Japanese](https://x.com/narutotcg_jp) | Announcements, not monitored yet |

## Monitoring options

Bandai pages and shops are connected. The rest are not. Details and terms links are in `data/monitoring.json`.

| Source | Access | Limit |
|---|---|---|
| Bandai pages, shop websites | Connected | Only shops whose terms allow it |
| Shopify catalog API | Open, no key | Prices may be kept for 10 minutes only, so no history |
| Rakuten, Yahoo! Japan | Ready with a free key | Request limits |
| Newsletters | Ready with a dedicated inbox | |
| Discord | A bot an admin adds, or followed announcement channels | Automating a personal account is banned |
| Telegram | A bot an admin adds, or forwarded posts | Its terms bar using content to deploy AI, so rules only |
| Reddit | Approval first | Commercial use needs written approval |
| eBay | Partner approval first | |
| X | Paid, $0.005 per post read | |
| Instagram, Facebook pages | Meta review | No keyword search |
| Facebook groups, trade portals | By hand | No permitted automatic access |

## Shops reviewed for monitoring

Read on 23 December 2026. The full notes and links are in `data/watch.json`.
At Turol Games only the price is followed, because its status data contradicts the page.

| Monitored | Not monitored, their terms rule it out |
|---|---|
| NoSoloMerch, Turol Games, FantasiaCards, Universe TCG, Gameology | TCG Haven, Jumanji Games, Arcane Maid Café, Skyfox Games, TeoStore, 401 Games |

This is a plain reading of the terms, not legal advice.

## Not used

- "Naruto Mythos" and Kayou cards: different games.
- The fan Discord "Naruto Card Game - Bandai": not confirmed as official.
- hokagetcg.com: a fan site. Quoted only where marked as unofficial.
