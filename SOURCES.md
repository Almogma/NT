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
| News sites on the game | Connected: Kunai.gg, NARUTORECA | Their own RSS feeds. Shonen TCG's terms bar it |
| Discord | Built, waits for the owner's server and bot ([steps](SOCIAL.md)) | Only announcement channels followed into that server. Automating a personal account is banned |
| Telegram | Posts forwarded to the bot, or a bot an admin adds | Its [content terms](https://telegram.org/tos/content-licensing) bar scraping and collecting, so channel pages are not polled, and bar using content for AI, so rules only |
| Premium Bandai | The dates Bandai publishes, told at the opening hour | The [terms of its European site](https://p-bandai.com/eu/cont/guide/website_rule) bar robots; those of the American, Singaporean and Australian sites could not be read, so no page of it is polled |
| Reddit | None | Reported to have closed its API to new requests on 31 October 2026 ([source](https://superframeworks.com/articles/reddit-api-shutdown-founder-migration-plan), not confirmed on Reddit) |
| YouTube | Possible with a free key, not built | Its policies require a public privacy notice, and channels bring videos rather than offers |
| eBay | Built, waits for the owner's keys ([steps](EBAY.md)) | The site bars robots and AI agents, so its pages are never opened. Its API license bars comparing eBay with other shops |
| X | Paid, $0.005 per post read | |
| Instagram, Facebook pages | Meta review | No keyword search |
| Facebook groups, trade portals | By hand | No permitted automatic access |

## Social sources and posts

`data/channels.json` lists the pages, accounts, groups and feeds, and `data/posts.json` the real posts found on them.

| Channel status | Meaning |
|---|---|
| Confirmed | The owner's own site links to it |
| Found | Seen in search or on the platform only |
| Backlog | Still needs checking before you rely on it |

"Automatic" in a channel record means the platform permits it. It does not mean a monitor is running: `data/watch.json` says that.

- X posts were read in public search results, not on X. Their dates come from the post number.
- Facebook and Instagram bar automated reading in robots.txt, so their pages were not opened. Reddit could not be reached. Only the addresses were checked, through the owner's site or search.
- Private sellers are not named. Members-only groups were not entered.

## Audit direct inventory coverage

From `backend`, run `uv run python -m ntintel.watch_coverage` for Naruto or
`NT_GAME=one-piece uv run python -m ntintel.watch_coverage` for One Piece.
The local JSON report includes every supplier, including those with no offers.
It reads the dataset offline. Check the latest job log separately for actual page health.

Each offer matches a product page by supplier, product, unit and URL. A shared box and case
page needs a watch for each unit. The public scheduled job can check stock for offers marked
`stock`. This says nothing about whether the item is currently available.
The `gaps` list gives the last recorded state, date and URL for the remaining offers.

| Coverage | Follow-up |
|---|---|
| `unmapped` | Review the page and its terms before adding a direct watch. |
| `blocked` | Automated checks are disallowed. Keep the page out of the job. |
| `private_only` | Keep the reading private. |
| `price_only` | Verify availability manually because the page's stock signal is unreliable. |

## Shops reviewed for monitoring

Read on 23 December 2026. The full notes and links are in `data/watch.json`.
At Turol Games only the price is followed, because its status data contradicts the page.

| Monitored | Not monitored, their terms rule it out |
|---|---|
| NoSoloMerch, Turol Games, FantasiaCards, Universe TCG, Gameology | TCG Haven, Jumanji Games, Arcane Maid Café, Skyfox Games, TeoStore, 401 Games |

This is a plain reading of the terms, not legal advice.

## Not used

- "Naruto Mythos" and Kayou cards: different games.
- hokagetcg.com: a fan site. Quoted only where marked as unofficial.
