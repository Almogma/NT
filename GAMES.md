# More than one card game

The same code serves several games. Each game has its own data and is built into its own folder of the site, and the button in the top bar leads from one to the other:

| Game | Data | Address | State |
|---|---|---|---|
| Naruto | `data/` | `/NT/`, as before | Live and monitored |
| One Piece | `games/one-piece/data/` | `/NT/one-piece/` | Its pages are monitored. No web research yet |
| Pokémon | none yet | none yet | Named in the switch as "soon" |

`games/games.json` lists the games. `VITE_GAME` chooses one for the website and `NT_GAME` for the backend. Without them it is Naruto.

## What is shared and what is not

**Shared files**, always read from `data/`: `suppliers`, `credibility`, `accounts`, `forwarders`, `import_rules`, `parcels`, `scoring`, `monitoring`, `intelligence`. They are about stores, money and shipping. The Hebrew of these files stays in `data/he.json`, and every game reads it too.

**Files of each game**: products, prices, offers, dates, news, channels, watched pages, recognition rules, agent settings and the rest. A game that lacks one fails to build, so it can never show another game's facts.

What a store says about one game goes into that game's `listings.json`. `forGame` (`frontend/src/data.ts`) and `for_game` (`backend/ntintel/dataset.py`) combine it with the shared record: what a store says about Naruto alone is left out, and a store counts as a verified distributor only of the games for which Bandai names it.

**In the browser**, language, theme, currency, blocked and followed stores, collections of stores and notes are the same in every game. Purchases, watchlists, alerts and the user's own collection belong to one game. Naruto's keys did not change (`nt.deals`), so what is stored now stays. One Piece has `nt.one-piece.deals`. One backup file holds every game, and older backup files still work.

**Offline**, each game keeps a cache of its own.

## Work on another game

```sh
cd frontend && VITE_GAME=one-piece npm run dev
cd backend && NT_GAME=one-piece uv run python -m ntintel.dataset
```

`npm run build` builds every game that is ready: Naruto into `dist/`, the others into `dist/<path>`.

## Add a game, such as Pokémon

1. Copy the file names of `games/one-piece/data/` into `games/pokemon/data/`. Files without facts yet hold `[]`; `he.json` holds `{}`. `recognition.json` and `agent.json` need rules of their own.
2. Add icons and a manifest in `games/pokemon/public/`. Use drawings of our own: publishers bar copying their pictures. The logos of Naruto and One Piece are there because the owner chose them.
3. In `games/games.json`, fill in the official sites, the product codes and the word that shops use in addresses, and change `status` to `ready`.
4. Colours are in `frontend/src/style.css` under `[data-game="…"]`, and the drawings in `frontend/src/art.ts`.
5. Run the dataset check and the tests. Add the game to the dataset step in `.github/workflows/site.yml`.

Two things need code first. A publisher other than Bandai has its own regions and words: the texts say "Bandai" in many places. And `bandai_game`, which finds a game's stores in `suppliers.json`, knows only Bandai's games.

## Blisters and other editions

A blister is one booster pack in a hanging card package. It is a product of its own (`op-18-blister-fr`, kind `blister`, sold also as `blister_case`), because it shares the set's code with the booster box and must never be compared with one. The blisters found in Europe are of the French edition, so `fr` is a language of products. The English edition calls it a sleeved booster (`op-18-blister-en`): it was found only in shops in the USA, Canada and Australia, nearly always one at a time. The one sealed case found, of OP-17, holds 144, so only that product has a `blister_case`. A French case holds 24, or 20 for PRB sets. When a listing does not say its edition, a seller in a country of `home_of` (in `recognition.json`) is read as French and any other as English, and neither is compared with other prices unless the country is known to be outside `home_of`. Filters offer an edition only where the game has it (`EDITIONS` in `frontend/src/data.ts`). A French booster box is still not followed, and a listing of one is refused and not read as English. The words that name a blister are in the game's `recognition.json`, and `frontend/src/samples/blister_cases.json` tests both readers.

## Monitoring

`.github/workflows/monitor.yml` reads Naruto's pages and then One Piece's, in the same pass. One Piece's results go to the folder `one-piece/` of the `live-data` branch, which `live` in `games/games.json` names. A failure there does not hold back Naruto. Only Naruto's pass checks the stores' own websites, because stores are shared.

To monitor another game: list its pages in `watch.json`, only from sites whose terms were reviewed, add a step like One Piece's to the workflow, and set `live`. Until then the site says that the game is not monitored. `monitor.paused` in the game's `agent.json` stops the readings.

Shops are read slowly, because several games ask from one address: at most 20 shop pages of Naruto and 10 of another game in one pass (`SHOP_PAGES` in `backend/ntintel/cloud.py`).

What a store says about its own rules, such as refunds when an allocation is cut, was collected for Naruto and holds for every game. What it says about one allocation does not pass on. A game's own `allocations.json` comes first.

Web research of One Piece is off, because every run uses the owner's Claude plan. It needs the owner's yes, `NT_GAME=one-piece` and a run of its own.

## Sets

`sets.json` says what each set is about in our own words, in English and Hebrew, with the year, the number of cards and the new Leaders, read from Bandai's page of the set. One record serves all editions of a set, and `counted_in` names the edition that the numbers are of. Do not copy Bandai's text.

`picture` is an official picture that the owner chose, cut to 640 by 480 and kept in `public/sets` of the game. Set it to null and the site shows its own drawing. The packages that Naruto's site showed on 2026-12-24 for NT-01 and the three starter decks were the same white placeholder, so those keep our drawings until Bandai shows the real ones.
