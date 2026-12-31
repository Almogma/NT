# Regression tests

## Last full run

GitHub Actions, [run 52956858731](https://github.com/almogma/NT/actions/runs/52956858731), 31 December 2026, commit `ecfc488`, the last one that changes code. After it only documents changed.

| Check | Result |
|---|---|
| Backend tests, with PostgreSQL | 1,226 passed, 0 failed, 0 skipped |
| Linting of the backend | Clean |
| Rules of both data sets | Sound |
| Frontend unit tests | 823 passed, and 28 for One Piece |
| Types | Clean |
| Browser tests, both games, desktop and phone | 826 passed, 0 failed, 4 skipped on purpose |
| Known holes in frontend packages | 0 |
| Docker compose | Passed |
| Data against the default branch, authors of commits | Passed |

## How the numbers moved

| Suite | Release | Corrected |
|---|---|---|
| Backend | 891 passed, 16 skipped without a database | 1,226 passed, 0 skipped (CI has PostgreSQL) |
| Frontend, unit | 629 | 851 (823 and 28 for One Piece) |

## Run it yourself

```
cd backend && uv sync && uv run pytest && uv run ruff check .
uv run python -m ntintel.dataset
cd ../frontend && npm ci && npx tsc --noEmit && npm test
npm run build && npm run e2e -- --trace off
```
The full list of steps is `.github/workflows/site.yml`.

## Do the tests notice a break?

- First round: 28 faults were put into the released code on purpose. The tests of the same area noticed 13 and missed 15 (DAT-10). The missed ones on the reviewer's list were put in again after the correction, and all were noticed.
- Second round: 3 safety lines could still be removed unnoticed; now they cannot. 23 more faults in the gates were all noticed.
- Corrections of costs, bot and desk were taken out one by one: 11 of 11 tried were noticed.

## Old against new on the same data

- The new code ran on live files of 31 December, 11:02 UTC: whole, short, short, whole, short. No crash. No push caused by the change of rules. One health message per game: One Piece's unread pages, which is true, and "bot stopped", which comes from the stand-in.
- Old code on files of the new code, then new again, both games: no error. So a rollback is possible.
- 33 addresses on 29 routes open in both versions, with old saved deals, follows, notes and settings in place.

## Tests that were changed

Tests changed where they held wrong behaviour, for example a cancelled paid order that counted as nothing (LND-5), or a price that earned points without a reference (GATES-4). None was skipped or switched off to get a green run. No time limit was raised, except in reviewers' local runs under load.

## Problems found by the tests themselves

- INT-1: the corrections of the second round broke three of five builds. The build caught it; it was never live.
- UX-17: one accessibility fault on the last run but one. Corrected.
- One test (`shapes.test.ts`) failed at times under load, because it loaded the whole app inside its own limit. Loading was moved out.

## Not covered

- The real Telegram, Discord, Cloudflare D1 and GitHub settings.
- Safari, Firefox, screen readers, real phones.
- The corrections of the third round were not attacked by an independent reviewer.
