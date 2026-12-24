# More than one card game

The same code serves several games. Each game has its own data and is built into its own folder of the site, and the button in the top bar leads from one to the other:

| Game | Data | Address | State |
|---|---|---|---|
| Naruto | `data/` | `/NT/`, as before | Live and monitored |
| One Piece | `games/one-piece/data/` | `/NT/one-piece/` | Researched by hand on 24 December 2026, not monitored |
| Pokémon | none yet | none yet | Named in the switch as "soon" |

`games/games.json` lists the games. `VITE_GAME` chooses one for the website and `NT_GAME` for the backend. Without them it is Naruto.

## What is shared and what is not

**Shared files**, always read from `data/`: `suppliers`, `credibility`, `accounts`, `forwarders`, `import_rules`, `scoring`, `monitoring`. They are about stores, money and shipping. The Hebrew of these files stays in `data/he.json`, and every game reads it too.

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
2. Add icons and a manifest in `games/pokemon/public/`. Use drawings of our own: publishers bar copying their pictures.
3. In `games/games.json`, fill in the official sites, the product codes and the word that shops use in addresses, and change `status` to `ready`.
4. Colours are in `frontend/src/style.css` under `[data-game="…"]`, and the drawings in `frontend/src/art.ts`.
5. Run the dataset check and the tests. Add the game to the dataset step in `.github/workflows/site.yml`.

Two things need code first. A publisher other than Bandai has its own regions and words: the texts say "Bandai" in many places. And `bandai_game`, which finds a game's stores in `suppliers.json`, knows only Bandai's games.

## Turn on monitoring for a game

It is prepared and off. `games/one-piece/data/watch.json` holds the pages to read, all from sites whose terms were reviewed, and `agent.json` has both `paused` switches on. To turn it on:

1. Set `monitor.paused` to `false` in the game's `agent.json`.
2. In `.github/workflows/monitor.yml`, add a step after "Check the pages" that runs the same command with `NT_GAME=one-piece` on `"$RUNNER_TEMP/live/one-piece"`. In `.github/scripts/live-data.sh`, add that folder to the files that `save` keeps.
3. Set `live` to `"one-piece/"` in `games/games.json`. The note about missing monitoring then goes away by itself.

Web research is a separate choice, because every run uses the owner's Claude plan. The research task needs `NT_GAME=one-piece` and a run of its own.
