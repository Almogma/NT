# My orders, behind a password

The page `#/orders` shows the owner's orders inside the app, and where things stand with each store. The site and this repository are public, so neither of them holds an order: the page shows nothing until the password is typed, and then reads the orders from a small service of its own.

## Where each thing is

| What | Where |
|---|---|
| The page | `frontend/src/views/orders.ts` and `frontend/src/orders.ts`, here |
| The service: checks the password and hands out the orders | `orders/worker.mjs`, on the owner's Cloudflare account (a Pages project, free plan) |
| The orders shown in the app | The D1 database `tcg-ma-orders` in the same account |
| Where orders are added and changed | The private page on claude.ai, see [PRIVATE.md](PRIVATE.md) |

The Telegram bot reads the same copy once a day for its reminders ([TELEGRAM.md](TELEGRAM.md#reminders-on-orders)), and only its owner gets them.

The app shows a copy. Whoever records an order on the private page has to bring the copy up to date too, as described below. A contact, private reminders and what was known about the store are left out of the copy.

## How it is locked

- The owner chooses the password on the page, through a link that works once and ends after a set time. Nobody else sees it.
- The browser stretches the password (PBKDF2, SHA-256, 600,000 rounds, a random salt) and sends only the result. The database holds the SHA-256 of that result.
- Eight wrong tries from one address in an hour, or 60 from everyone together, and the door waits. An open session goes on meanwhile. Someone who tries on purpose from many addresses can therefore keep the owner out of this page for a while. The private page still opens.
- A session lasts up to 12 hours and ends with the tab. The orders themselves are kept only in memory.
- A new password closes every open session.
- Answers go only to the site's own address and are never cached.
- The orders are not encrypted in the database. Whoever can sign in to the Cloudflare account can read them, and so can Claude when it works for the owner with that account connected.
- Someone who can change the site's code could make the page send the password elsewhere. That is true of any password typed on a website, so protect the GitHub account too.

## Changing the copy

1. Save the private page's collection `orders` to a file outside this repository, one JSON document on each line.
2. `node orders/copy.mjs <file>` prints the rows.
3. Replace the rows of the table `orders` (`id`, and the row as JSON in `data`) in one batch, and set `updated` in `meta` to the time.

## Where we stand with stores

The second tab, `#/orders?view=stores`, shows every store scored 70 or more that the owner may buy from: what it answered, the next step, whose turn it is and the date. It comes from the store letters, so it stands behind the same password and never in this repository.

The rows are the table `shops`: `id` is the store's id on this site, or a name of its own when the site does not have the store, and `data` is a `Shop` of `frontend/src/orders.ts`, as JSON. After a change set `shops_updated` in `meta` to the time. The page takes the score from the site's data, and hides a store that fell below 70.

| `stand` | Means |
|---|---|
| `ordered` | An order was placed |
| `open` | Can be ordered now |
| `ask` | The store asked us to come back later |
| `back` | The store said it will write to us |
| `will` | It will have the game, orders are not open |
| `maybe` | It does not know yet |
| `silent` | Asked, no answer |

## A new link for choosing a password

```sh
code=$(openssl rand -hex 32)
printf %s "$code" | sha256sum   # goes to the database, never the code
```

In the table `meta`, delete every key that begins with `setup:`, add the key `setup:<sha256>` with an empty value, and set `setup_until` to the time it ends, in milliseconds. The link is `<site>/#/orders?setup=<code>`. Give it to the owner only.

## Publishing the service

`orders/schema.sql` makes the tables. Upload `orders/worker.mjs` as the project's `_worker.js`, to the branch `main`. It is not part of the GitHub Pages build.

`node orders/check.mjs` tests the lock without Cloudflare, and `frontend/e2e/orders.spec.ts` tests the page against the real service code. Both run in CI.
