# The lasting history

What the platform said about every offer, and what the shop's page showed afterwards, kept for good. Its purpose is one question that only time answers: **were the grades right?**

The monitoring's own files can't answer it. They hold each offer as it is graded now, and copies of the last 14 days.

## How it is kept

```
whole pass ──> ledger.json on live-data ──> Worker tcg-ma-history, every 10 minutes ──> D1 database of the same name
                                                        └── /health <── guard.py, in every whole pass
```

- `backend/ntintel/ledger.py` writes one small file for all the games in every whole pass: the state, price, grade, score and open doubts of each offer, the version of the rules, and the last two weeks of readings.
- `frontend/history/worker.ts` takes it in. No key is needed, because the file is public and the Worker fetches it. Nobody can write to the database from outside. The only address it answers is `/health`: two dates and a count.
- A row is added only when something changed. Rows are never deleted. A reading that the monitoring took back as a mistake stays, with the time it was `withdrawn`.
- The Worker does one step in a run: it fetches the file, or takes in the one it fetched.
- An older file never replaces a newer one. A file is taken in whole or not at all.
- If the Worker stands still for less than two weeks, no reading is lost. Grades that came and went meanwhile are, and the gap shows in `passes`. After six hours the guard tells Discord, once, and the health tab of the site shows it.

| Table | Holds |
|---|---|
| `ranks` | Every grade that was given: from the pass `at` until the offer's next row. `code` is the commit of the rules |
| `readings` | Every change of price or stock that a program read on a page |
| `passes` | Which passes were taken in |
| `current` | The newest row of each offer, to compare with |

Only facts that are public on `live-data` already are here. Nothing of eBay's, whose rules allow no history, and nothing private: no orders, deals or letters.

## Reading it

`frontend/history/check.sql` compares, for each grade, what happened in the 14 days after an offer first got it while it could be ordered: how many sold out, became dearer or became cheaper. Paste it into the console of the database in Cloudflare, or ask Claude to run it.

- A row shows only once its two weeks are over, so the first ones come 14 days after the first pass that was kept.
- Under 30 offers or 10 shops the answer says "too few to judge". Then it is not a result.
- A good offer that sells out is a sign that the grade was right, not proof. The table doesn't know whether the goods arrived.
- The rules change. Compare within one `code`, or say that you did not.

## What it costs

Nothing: Cloudflare's free plan. Limits as of 31 December 2026, for the whole account: 100,000 written rows and 5 million read rows a day, 500 MB in one database. The bot writes about 5,000 rows a day. The first pass wrote about 2,000 rows (550 offers, 359 readings), and the second, half an hour later, seven grades. A run may use 10 ms of processor time, so one run fetches the file and the next takes it apart; together they came to 9.5 ms.

## Putting it up again

1. Create a D1 database and run `schema.sql` in it.
2. Publish `worker.ts` with the settings in `wrangler.jsonc`. The name `tcg-ma-history` must stay: the guard finds it beside the bot.
3. Within half an hour `/health` shows a date.

To stop it, remove its schedule. Nothing else depends on it.
