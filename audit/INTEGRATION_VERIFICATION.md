# Verification of the integrations

"Proven" means data was seen on the other side. An internal function that ran without an error counts for nothing here.

| Integration | Release, live | Corrected code | Evidence |
|---|---|---|---|
| Telegram, sending | **Proven** | Stand-ins only | 530 events: 66 sent with Telegram's own ids, 5 edited, 429 skipped with a reason, 30 older than the bot, 0 lost. 31 December 11:27 UTC: 3 sent in 24 h, 0 waiting, 0 failed |
| Telegram, commands | Connected | Stand-ins only | A friend joined and switched the radar on. The audit sent nothing |
| Discord, sending | Accepted, **not confirmed** | Keeps Discord's message id; stand-ins only | 41 deliveries accepted, no ids kept (ALR-10) |
| Discord, followed channels | Connected, no useful data yet | unchanged | 0 posts from it so far |
| GitHub, started by the Worker | **Proven** | unchanged | Short pass every 3.0 minutes, 500 runs in 25 hours |
| Bandai's pages | **Proven** | A broken page is no news | 8 pages read |
| Exchange rates | **Proven** | Date and source kept, wrong tables refused | 5 rates compared |
| Kunai.gg, NARUTORECA | **Proven** | unchanged | 3 items, 2 of them sent |
| Shops' own mail | Configured, unproven | Follows the preferences now | 1 row, the test of 30 December; no real shop mail yet |
| Questions to shops by mail | Runs on time | unchanged | Its output is private and was not opened |
| eBay | Not connected | - | The owner decided to leave it |
| Instagram, Facebook, X, YouTube, Reddit | Not connected | - | Lists of links only. No code reads them, and the site says so |
| Telegram channels as a source | Not possible | - | Terms |
| Email and web push out | No keys | - | `configured: false` |
| Completed sales, Cardmarket, TCGplayer | Not connected | - | Asking prices only, and marked so |
| ShipMyCards, Redbox | No connection | - | Prices read by hand, 23 to 30 December |
| Cloudflare D1 | **Proven** for the bot | Same tables; new queries, live since 12:49 UTC | Orders database not opened |
| Shopify's catalog | Switched off | - | Last round 30 December |

## From a find to the message

Measured on the live system: 27 to 214 seconds from the event to Telegram's confirmation, 67 on average. The larger part is before it: a page is read again after 25 minutes (median, Naruto boxes at reliable shops) or 45 minutes (One Piece), and for one page in ten of One Piece only after 21 hours.

## Failures played through, in copies

Telegram silent, busy, blocked by the reader, refusing one message; 2,001 events at once; two runs at the same moment; one malformed event; a refused save; Discord without an answer. After the correction: none lost, none sent more than three times, and a message without an answer is marked "perhaps".

## What must be seen after the upload

1. The new fields of `/health`.
2. One real push with the line on payment, allocation and time.
3. One Discord round-up with a kept id.
4. One edited message after an offer closes.
