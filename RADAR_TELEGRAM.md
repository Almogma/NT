# Private stock alerts

The optional radar runs in the existing Telegram Worker. Its default is off. It uses the paired
owner's chat, the current D1 database and the same delivery queue. No additional credentials,
database migration or second bot are needed.

## Activation

1. Deploy the branch containing the monitor changes and the site through the normal release process.
2. From `frontend`, run `npm test && npm run build:bot`. With permission to deploy the existing
   Cloudflare Worker, run `npx wrangler deploy dist-bot/worker.js --no-bundle -c telegram/wrangler.jsonc`.
   Existing secrets and pairing are described in [TELEGRAM.md](TELEGRAM.md).
3. In the paired owner's private chat, send `/radar on`. Check with `/radar` or open
   [stock alert settings](https://t.me/tcg_ma_bot?start=radar). Opening the link leaves the setting
   unchanged. Send `/radar off` to end the extra alerts. Normal subscriptions continue.

## Scope

Boxes, cases, blisters and blister cases for Naruto and One Piece qualify. A restock needs a move
from sold out to in stock. Preorders can reopen from sold out, an announcement or an interest list.
The item must be active, at a trusted shop, without unresolved conflicts, and verified in the same
second as the change. Events older than 15 minutes or preceding activation do not qualify.

The Worker polls published events each minute. Actual notification time depends on the store check,
publication, caching and Telegram delivery. The radar requests immediate delivery for eligible events
regardless of category and digest interval. A hot offer or a good price keeps its own heading.
An opening that waits is dropped once a later reading shows the offer closed, not for a new price. Existing quiet hours, mutes, destination, score, price
and followed-item rules still apply. An expired event can still qualify independently under normal
subscriptions. The radar reads One Piece's separate outbox while enabled, since the main bot otherwise
receives only selected One Piece news. Both use the producer's original event IDs for deduplication.
Delivery retries follow the existing bot policy.

See [Stock Sentinel](STOCK_SENTINEL.md) for tracking rules, reminders and rollout.
