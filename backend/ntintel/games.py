"""Which card game this run is about, from games/games.json. NT_GAME chooses it, or else Naruto.

A game has data of its own, and shares with the others what is about stores, money and shipping.
See GAMES.md.
"""

import json
import os
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).parents[2]
# Keep in step with SHARED in frontend/game-data.ts.
SHARED = {
    "suppliers",
    "credibility",
    "accounts",
    "forwarders",
    "import_rules",
    "scoring",
    "monitoring",
}


@dataclass(frozen=True)
class Game:
    id: str
    data: str  # its folder in the repository
    path: str  # its folder on the site
    bandai_game: str | None  # its name in suppliers.json; None for Naruto, which has fields there
    official_sites: frozenset[str]
    codes: frozenset[str]  # what its product codes start with
    shop_word: str  # what a shop's address says when a page is about it


def read_games() -> list[Game]:
    rows = json.loads((ROOT / "games/games.json").read_text("utf-8"))
    return [
        Game(
            id=row["id"],
            data=row["data"],
            path=row["path"],
            bandai_game=row["bandai_game"],
            official_sites=frozenset(row["official_sites"]),
            codes=frozenset(row["codes"]),
            shop_word=row["shop_word"],
        )
        for row in rows
        if row["status"] == "ready"
    ]


def _chosen() -> Game:
    wanted = os.environ.get("NT_GAME") or "naruto"
    for game in read_games():
        if game.id == wanted:
            return game
    raise SystemExit(f"NT_GAME: games/games.json has no game {wanted!r} that is ready")


GAME = _chosen()


def data_path(name: str, game: Game = GAME) -> str:
    """The file of one subject, from the root of the repository."""
    return f"{'data' if name in SHARED else game.data}/{name}.json"


def data_file(name: str, game: Game = GAME) -> Path:
    return ROOT / data_path(name, game)
