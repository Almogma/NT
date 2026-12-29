# Shopify's catalog: how fresh is it?

Shopify refuses most of what the monitoring asks of product pages on its servers, so some are read hours apart. Its official [Global Catalog](https://shopify.dev/docs/agents/catalog) answers for many addresses at once. Whether it can tell the owner about an opening depends on how soon it knows of one, and Shopify doesn't publish that. `frontend/catalog/` measures it.

## What it does

A Worker of its own, `tcg-ma-catalog`, on Cloudflare's free plan with its own D1 database. Every five minutes it asks the catalog about the 34 addresses in `measure.json`, without a key, and notes when an answer changed. It has no address of its own and sends nothing to anyone.

`moves` holds, for each change, the last look before it (`before_at`) and the look that saw it (`at`). Compared with our own readings of the same page, it shows how late the catalog is. What the answer changed to is not kept, and each row is deleted after three days. The bot will use the catalog only if changes arrive within ten minutes.

## Shopify's rules

- Price and availability may be kept for ten minutes. So `state` is one row that every round replaces, and an older one is not used. No price is kept at all.
- No standing database of products and no passing on. So nothing of it goes to `live-data`, the site or this repository.
- Without a key a request holds ten addresses. The first refusal ends a round, and nothing works around it. With 12 requests in a round, Shopify refused after 5 to 7 (429, 29 December 2026), so a round has four.
- The documents don't say whether stock alerts for one person are allowed. Shopify is asked before anything runs for good.

## Asking

- A shop is found in its own country (`context.address_country`), and what is sold out only with `filters.available: false`.
- The address is the product's, without a language (`/en-us/`).

## Publishing and stopping

`frontend/catalog/wrangler.jsonc` and `schema.sql` describe the Worker and its database. When the measurement ends, delete both.
