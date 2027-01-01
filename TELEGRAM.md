# The Telegram bot

The bot `tcg_ma_bot` is the site on a phone: the same offers, shops, prices and scores, from the same files. It lives in `frontend/telegram/` and runs as the Cloudflare Worker `tcg-ma-bot`, on the free plan.

## What is immediate and what is not

- **Commands and buttons are answered at once.** Telegram calls the Worker when one is pressed.
- **News is polled.** GitHub Actions reads the shops in rounds, and publishes `outbox.json`, `cards.json` and `health.json` on the `live-data` branch. The Worker looks for a new file every minute. With the secret `GITHUB_TOKEN` it asks GitHub's API, which has the newest at once; without it, or when the API fails, GitHub's file host, which may keep an old copy for five minutes.
- **News is also pushed.** Right after publishing, GitHub sends the news of the last 15 minutes to the Worker (`POST /event`, `backend/ntintel/direct.py`), which delivers it at once. When that fails, the minute's look above brings the same news. An event has one id on both ways, so it is told once.
- **The Worker watches the monitoring from outside.** When no pass was published for the time in `health.json`, it writes once that the monitoring stopped, since when, and what GitHub answered to starting it again, and once that it is back (`watch.ts`). The same goes for the short passes, when `quick_ok_at` is older than 30 minutes while whole passes go on, and for a `health.json` that could not be read for 30 minutes. `/health` shows `owner_failed_at`, since when Telegram takes no message for the owner, which GitHub watches in turn. A time in `health.json` that is more than ten minutes ahead of the clock is told once, and so is its end, because it would hide a stop.
- **A short look every three minutes.** With the secret `GITHUB_TOKEN` the Worker starts `quick.yml` on GitHub, which reads the awaited pages between two whole passes, and `monitor.yml` when the monitoring stopped. When GitHub refuses the key, it says so once. Without the key only the whole passes run.

## Files

| File | What it does |
| --- | --- |
| `render.ts` | News and offers as messages. The site's preview (`#/alerts?tab=telegram`) calls the same code. |
| `screens.ts` | Menu, lists, shops, prices, status, briefing, round-up, settings, and the answer to a forwarded post. |
| `settings.ts` | The owner's choices, their code in a link, and which news to send when. |
| `deliver.ts` | The queue: send, answer an earlier message, rewrite it, try again, the briefing, the watch on the monitoring. |
| `store.ts`, `schema.sql` | What the bot remembers, in the D1 database `tcg-ma-bot`. |
| `trust.ts` | Which shops count as reliable (score 70 or more), which One Piece offers belong here, and the order of every list. |
| `app/`, `../tg/` | The designed page that opens inside Telegram: `https://almogma.github.io/NT/tg/`. It reads `cards.json` and holds nothing private. |
| `plan.ts`, `planpage.ts` | The owner's buying plan: whether an offer fits it and how many to buy, and the page `/plan`. |
| `orders.ts`, `orderspage.ts` | Reminders on the owner's orders, and the page `/orders`. |
| `door.ts` | The price to the owner's door in every push, by the same sums as the site (`src/door.ts`, see [PURCHASING.md](PURCHASING.md)). |
| `mail.ts` | Turns the headings of shops' "back in stock" mails into a push. |
| `check.ts` | Answers "may I pay at this shop?" for a link, and follows up on shops without a score. |
| `post.ts` | Reads a sale post with fixed rules. |
| `worker.ts`, `index.ts` | The Worker itself. |
| `draw-pictures.mjs` | Makes `public/bot/*.jpg` from the site's own drawings, over the official picture of a set where the owner chose one (`sets.json`), because Telegram shows no SVG. Run it after a product is added, and then once more with `VITE_GAME=one-piece`. |

## Rules of delivery

- An event has one id, and its row says what became of it. It is marked as sent only after Telegram confirmed it. If the Worker breaks off between those two, or Telegram gives no answer, the message is sent once more (critical news twice more), and then its row says `perhaps`: it may have arrived. No news comes more often than that.
- A failure is tried again after 1, 2, 4 minutes and so on, up to six hours, ten times in all. When Telegram asks for a pause, or does not answer, nothing goes to that chat until the pause is over, in this run or the next.
- **One bad row never blocks the queue.** Each row is judged by itself, its age first. A row that cannot be read becomes `dead` and is counted; the rest go on. Critical news goes first, then the oldest.
- `/health` shows under `delivery`: `oldest_waiting_minutes` (`null` when nothing waits; news held for the end of quiet hours counts from then), `skipped_push` (news that the monitoring marked for a message and the owner's switches left out) and `unconfirmed` (sent without an answer), besides `failed`.
- A round-up, a briefing and a notice about the monitoring are noted before they are sent. A round-up without an answer is not repeated: the next one comes in three hours.
- News about an offer that was sent before answers the earlier message. A change the owner did not ask to hear of rewrites that message in silence.
- News of an offer is a low, wide photo (1280×480) with a few short lines below it: shop and status, product, price with code and edition, credibility and shipping (`alertLines` in `render.ts`). A price change, a good price and a deadline add a line. The distance from the reference price is always said when it is known, with 🔴 from 50% above it (`FAR_ABOVE`). The last line says whether PayPal is taken (✅, ❌, or ❔ when nobody knows), the allocation when a shop states one, and when the offer was read, in the owner's time zone. One row of buttons: the shop, and the details, where the offer can be saved and the shop muted. What is longer than 1,024 characters comes as text with the picture as a preview.
- More than eight at one time become one message. A list names eight things (fifteen when one pass found too much) and says how many more there are, with a link to all of them.
- Critical news always comes alone.
- News from before the bot was connected, and news older than three days, is not sent.
- **Only shops with a score of 70 or more.** Neither a message nor a list shows another shop, or one without a score; the site does. Two exceptions: offers the owner saved stay in `/watchlist`, and a warning about a shop is sent whatever its score.
- **Only what can be ordered now.** In stock, or a pre-order that is open: `orderable` in `trust.ts`, and `wanted` in `backend/ntintel/outbox.py` for the tag `push`. Sold out, announced and unstated stock are neither sent nor listed, but still correct a message that was sent. And it was read within the last 24 hours, as on the site (`OPEN_FOR`). What was read longer ago is left out of these lists, and where it is still shown it says "was open, last read" with the time. Exceptions: offers the owner saved, that something they follow sold out, and warnings. The first page of a product at a reliable shop is told before its stock is known.
- **What is sent** until the owner chooses otherwise (`DEFAULTS` in `settings.ts`): good deals, listings, openings, restocks and price drops, order deadlines, new shops, shipping, official and other Naruto news. The monitoring marks what matters with the tag `push`; the rest is only in the lists. Each kind has a switch in `/settings`.
- **One Piece** comes as blisters, single or by the case, and the 4th Anniversary Set (`isBlister` in `trust.ts`), with its own list (`/onepiece`) and its own switch. The switch counts on every way: news, `/radar`, lists, round-ups and mails; what the owner follows or saved still comes. A shop found reliable is told when it has blisters open. A message that was sent is corrected from `one-piece/outbox.json`.
- **A round-up** comes at 8, 11, 14, 17, 20 and 23 o'clock (`ROUNDS` in `deliver.ts`): what is new since the last one, what can be ordered, what is watched and what closes soon. It always comes with a sound, so that silence never looks like a fault. The bot makes it itself and skips events tagged `roundup`, which are for Discord.

## The buying plan

`/plan` keeps the highest price to the door for a box and for a case, how many of each, and a budget for all of it. A price can be a range, such as `100-200`: great up to the first, worth a thought up to the second, and within 5% of the second "probably too dear". From then on every message about a Naruto box or case opens with what the plan says, and the button to the shop leads to the product's own page.

- **Set by a message**, in Hebrew or English: `/plan box <price> <count> case <price> <count> budget <sum>`, in any order and any part of it. What is not clear changes nothing. `none` removes a limit. Sums are in shekels.
- **The price is the price to the door** of `door.ts`, for the number that would be bought, because a few together share the shipping and a larger order can owe more tax. The count is what the owner wants at least, and no cap. While some are missing, the answer is the largest number in the best band that the count, the budget and the shop's own limit allow (`judge` in `plan.ts`). When an offer would leave less of the budget than the rest of the plan costs at great prices, the message says how much would be missing. Without a count, or when all were bought, it is the price of one and no number is proposed: the message only says how many the rest of the budget can pay for at most.
- **A sure answer only when every part is known.** When shipping, duty or another part is missing, or the offer still needs to be verified, it says "may be", and how much the missing parts may come to. No duty rate for cards was verified, so every order of goods above the duty exemption, which a case nearly always is, gets this answer.
- **Too dear is still told**, with by how much. The plan hides nothing and changes no setting of what is sent. An offer at a great price, sure or not, is never put inside a long list of updates.
- **English only**, until the owner lets every language count with the button on the page.
- **What was bought** is noted with "I bought it" under the message, or `/plan bought box <count> <sum>`, and is taken off the count and the budget. Nothing else tells the bot of an order: not the private page, and not the shop. The plan counts only what is noted here.
- **Private:** the plan and the purchases are in the bot's database, in the table `meta` (`plan`, `plan_bought:…`), and nowhere else. Friends have no such command, and their messages never mention it.

## Reminders on orders

Once a day, from 10:00 in Israel and never in quiet hours, the Worker reads the orders and sends what is due. Nothing has to be turned on: an order that is recorded for the first time is announced with the days of its reminders.

| Reminder | When | Until |
| --- | --- | --- |
| The allocation is not confirmed | 60, 30, 14 and 7 days before the release | The order says it is confirmed |
| Shipping is not paid | Every 3 days once its price is known, or every 7 days from the confirmed allocation while it is not | It is paid, or the goods were sent |
| The last day to dispute the payment (`disputeBy`) | 30, 14, 7, 3 and 1 days before, and on the day | The goods arrived or the money came back |

- **The source is the copy of the orders** in the database `tcg-ma-orders` ([ORDERS.md](ORDERS.md)), which the Worker has as `ORDERS` and only reads. So a change on the private page counts here once the copy was brought up to date.
- **A press settles a reminder**, under the message or on `/orders`, and can be taken back. Such a mark stays in the bot's own table `meta` (`order:<hash>:<kind>`) and does not change the order. A confirmed allocation starts the reminder about shipping.
- **A day that was missed is made up for once.** When the orders cannot be read for a day, the bot says so once.
- **Private:** friends have no such command, button or message, and a press from a friend is refused.
- What was noted with "I bought it" gives no reminder until the order itself is recorded, because it has no number and no day of payment.

## A shop by its link

Send the bot a link to a shop, or `/check example.com`. The answer has the score, the warning signs with their sources, and an advice: fine to pay by card or PayPal, only with care, do not pay, or not enough is known. The advice follows fixed rules (`advise` in `backend/ntintel/asked.py`) and is made with every pass, in `shops.json` on `live-data`. Here a low score is told, unlike in every list. The shop is found by its registered domain, so an address that only contains a shop's name is not that shop.

- **A shop without a score is never called safe.** It enters the table `asks`. The Worker hands its host name to `quick.yml` as the input `asked`, together with the short pass that it starts anyway. GitHub checks the website from outside, without opening a page of it: lists of dangerous sites, the certificate, the age of the address, and whether it resembles a known one. That result comes to whoever asked, usually within a quarter of an hour.
- **Then the research.** The shop stands first in the list of the research that runs every six hours (`research/AGENT.md`), and the bot writes by itself when there is a score. After a month without enough evidence it says so and stops.
- A person may have ten shops waiting (`MOST_ASKED`). Marketplaces, social networks and short links are explained and not checked, because there the seller counts and not the site.
- **Public:** `asked.json` holds the host name, the time and the checks, and nothing about who asked.
- Nobody opens the link: not the Worker, and not GitHub.

## Security

- **Who may use it:** the owner's chat, and friends whom the owner let in. The chat becomes the owner's with a link that works once and for a short time. The database holds only the hash of that link.
- **English first:** in every list, round-up and bundle, offers in English stand before the rest (`englishFirst` in `trust.ts`), by the owner's wish of 30 December 2026. French and Japanese offers are not hidden, and none of the two stands before the other. Only a sort by price that the reader chose, dates and urgency go before it.
- **Friends:** `/invite` makes a link that lets in one friend, once, within 24 hours; the database holds only its hash. The owner is told who came, and `/friends` lists and removes them, with all that is kept of them. A friend gets the same news, lists and commands, with settings, marks, queue and stock alerts of their own (`FriendStore` in `store.ts`). `/plan`, `/orders`, `/mail`, `/invite` and `/friends` stay with the owner (`OWNER_ONLY` in `screens.ts`), and news with the tag `owner-only` is never passed on. At most ten friends (`MOST_FRIENDS`). The owner is served first in every run. Who blocks the bot gets nothing until they write to it again. While an invite is open, somebody who writes to the bot without its link is not turned away: the owner is asked once, with buttons to approve or refuse (`knock` in `worker.ts`, at most five waiting at a time). Approving uses up one invite. A new friend's first screens are a welcome, the menu and a round-up of what can be ordered now.
- **Who may call it:** Telegram, apart from the two signed ways below. Each of its calls carries a secret that follows from the token.
- **Secrets:** `TELEGRAM_BOT_TOKEN`, `ADDRESS` (where Telegram finds the Worker; it names its owner's Cloudflare account), and `GITHUB_TOKEN` if wanted, are secrets of the Worker. They are never in this repository, in a log or in an error.
- **Shops' mails:** `POST /mail` takes them from a script in the owner's own Google account ([MAIL.md](MAIL.md)), with a key that the script makes and nobody sees; `/mail` takes its fingerprint. The database holds that fingerprint, of each mail its id and time, and of the last one that was not passed on the sender's domain. In quiet hours it also holds the sender and the subject, until the mail is told in the morning; at most twenty. Only a shop scored 70 or more is told of. The sender and the subject are strangers' text: escaped, cut to 200 signs, and never a link. The button leads to the product or the shop at the address in our own data.
- **Pushed news:** each call to `POST /event` is signed with a key that follows from the bot's token, and is refused when the signature is wrong or it is older than five minutes. GitHub learns the Worker's address from Telegram, and writes neither it nor the token in a log.
- **Private:** the settings, saved offers and muted shops are in the database and nowhere else. `/health` shows counts only.
- **Links from the site** (`?start=test_…`, `?start=set_…`) hold no secret. Settings from a link are shown first and change only after a press.
- Text from shops and posts is escaped, and only `https` addresses become buttons. A forwarded post is not stored. No AI reads anything here.
- The bot never buys, pays or writes to a shop.

## Publishing a new version

1. `cd frontend && npm test && npm run build:bot` makes `dist-bot/worker.js`.
2. `npx wrangler deploy dist-bot/worker.js --no-bundle -c telegram/wrangler.jsonc` with an account that may change the Worker. Its secrets stay.
3. After a change in `schema.sql`: `npx wrangler d1 execute tcg-ma-bot --remote --file telegram/schema.sql`.

**A new owner's link:** put `{"hash": "<SHA-256 of a random code>", "until": <time in ms>}` under `pair` in the table `meta`, delete the row `owner`, and open `https://t.me/tcg_ma_bot?start=pair_<code>`.
