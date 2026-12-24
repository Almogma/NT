# The Telegram bot

The bot `tcg_ma_bot` is the site on a phone: the same offers, shops, prices and scores, from the same files. It lives in `frontend/telegram/` and runs as the Cloudflare Worker `tcg-ma-bot`, on the free plan.

## What is immediate and what is not

- **Commands and buttons are answered at once.** Telegram calls the Worker when one is pressed.
- **News is polled.** GitHub Actions reads the shops in rounds, and publishes `outbox.json`, `cards.json` and `health.json` on the `live-data` branch. The Worker looks for a new file every two minutes. GitHub's file host may keep an old copy for five minutes.
- **The Worker watches the monitoring from outside.** When no pass was published for the time in `health.json`, it writes once that the monitoring stopped, and once that it is back.

## Files

| File | What it does |
| --- | --- |
| `render.ts` | News and offers as messages. The site's preview (`#/alerts?tab=telegram`) calls the same code. |
| `screens.ts` | Menu, lists, shops, prices, status, briefing, settings, and the answer to a forwarded post. |
| `settings.ts` | The owner's choices, their code in a link, and which news to send when. |
| `deliver.ts` | The queue: send, answer an earlier message, rewrite it, try again, the briefing, the watch on the monitoring. |
| `store.ts`, `schema.sql` | What the bot remembers, in the D1 database `tcg-ma-bot`. |
| `trust.ts` | Which offers count as reliable (score 70 or more, and no open question), and the order of every list. |
| `app/`, `../tg/` | The designed page that opens inside Telegram: `https://almogma.github.io/NT/tg/`. It reads `cards.json` and holds nothing private. |
| `post.ts` | Reads a sale post with fixed rules. |
| `worker.ts`, `index.ts` | The Worker itself. |
| `draw-pictures.mjs` | Makes `public/bot/*.jpg` from the site's own art, because Telegram shows no SVG. Run it after a product is added. |

## Rules of delivery

- An event has one id, and its row says what became of it. It is marked as sent only after Telegram confirmed it. If the Worker breaks off between those two, the message may come twice; that is better than losing it.
- A failure is tried again after 1, 2, 4 minutes and so on, up to six hours, ten times in all. When Telegram asks for a pause, the pause is kept.
- News about an offer that was sent before answers the earlier message. A change the owner did not ask to hear of rewrites that message in silence.
- More than four at one time become one message. Critical news always comes alone.
- News from before the bot was connected, and news older than three days, is not sent.
- Until the owner chooses otherwise, three kinds of news are sent (`DEFAULTS` in `settings.ts`): good deals, official announcements, and every box or case at a reliable shop that opens, returns or gets cheaper. The monitoring marks the last kind, and the official news that matters, with the tag `push`. The rest is only in the lists.

## Security

- **Who may use it:** one chat. It becomes the owner's with a link that works once and for a short time. The database holds only the hash of that link.
- **Who may call it:** Telegram only. Each call carries a secret that follows from the token.
- **Secrets:** `TELEGRAM_BOT_TOKEN`, `ADDRESS` (where Telegram finds the Worker; it names its owner's Cloudflare account), and `GITHUB_TOKEN` if wanted, are secrets of the Worker. They are never in this repository, in a log or in an error.
- **Private:** the settings, saved offers and muted shops are in the database and nowhere else. `/health` shows counts only.
- **Links from the site** (`?start=test_…`, `?start=set_…`) hold no secret. Settings from a link are shown first and change only after a press.
- Text from shops and posts is escaped, and only `https` addresses become buttons. A forwarded post is not stored. No AI reads anything here.
- The bot never buys, pays or writes to a shop.

## Publishing a new version

1. `cd frontend && npm test && npm run build:bot` makes `dist-bot/worker.js`.
2. `npx wrangler deploy dist-bot/worker.js --no-bundle -c telegram/wrangler.jsonc` with an account that may change the Worker. Its secrets stay.
3. After a change in `schema.sql`: `npx wrangler d1 execute tcg-ma-bot --remote --file telegram/schema.sql`.

**A new owner's link:** put `{"hash": "<SHA-256 of a random code>", "until": <time in ms>}` under `pair` in the table `meta`, delete the row `owner`, and open `https://t.me/tcg_ma_bot?start=pair_<code>`.
