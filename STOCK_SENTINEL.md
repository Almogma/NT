# Stock Sentinel

Written by Codex on `feature/stock-sentinel`, reviewed and joined with the bot's direct route by Claude.
The offline quick audit from `feature/gnz-comparison` is included. No dependency on GnzBot or its credentials.
Keep both the signed direct notification path and the scheduled outbox fallback. Both use the same
event IDs and owner settings. No new queue, database migration, scraper or additional store permissions.

## Staged rollout

1. Run the backend tests for sentinel, quick_audit, cloud and outbox. In frontend run
   `npm test && npm run build && npm run build:bot`. Check both games.
2. Publish through the existing monitor. Check live.json and one-piece/live.json for
   sources with offer (supplier, product, unit) and status_reliable. Check matching cards.json
   in each directory. These fields publish even with the scheduling switch off.
3. Deploy the existing Worker following [Radar activation](RADAR_TELEGRAM.md). In the paired
   private chat try /monitorhealth, /stock (60 minutes: in stock first, then open pre-orders) and /urgent (15 minutes, requires a recorded
   reopening or preorder transition). Each game shows up to four results. Failed, stale or mismatched
   readings cannot confirm availability. These commands read published files. They do not query stores.
4. The rotation is on in quick and full passes unless the Actions variable NT_STOCK_SENTINEL is off.
   Keep NT_RADAR_PRIORITY independent. The quick queue reserves up to a quarter of each pool for
   reliable pages overdue by 15 minutes, one per host, within existing limits. Check the health counts
   across several cycles and watch for rate limits. Explicit retry delays can postpone a host, and a
   shop of Shopify's only by the delay it named, because its refusals speak of the machine.
5. Owner can enable /radar on, then /reminders on. Try /track NT-01 or /track OP-19 box @oupi
   or /track shop oupi. Use /tracking to inspect and /untrack NT-01 to remove a rule.
   Rules narrow extra radar alerts only. /untrack all restores unrestricted radar coverage.
   Normal subscriptions and manual queries remain independent.

For a qualifying individual alert tap Seen or reply /ack to dismiss that event only. Bundles
have no reminder. A timer may reply once from minute 2 through minute 15 after delivery while
the event is still eligible and a newer successful matching check exists. Up to three per tick.
The claim precedes sending, so a failed reminder send is not retried. Verify with a controlled
test chat before enabling notifications. Delivery latency depends on check and publication cadence.

## Rollback

Use /reminders off or /radar off. Set NT_STOCK_SENTINEL to off to restore the prior scheduling
policy on subsequent passes. Redeploy the previous Worker if needed. Preserve D1 and pairing.
