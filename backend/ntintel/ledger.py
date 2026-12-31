"""What the history keeps for good: `python -m ntintel.ledger DIRECTORY`, before publishing.

One small file for all the games, ledger.json: how every offer is graded in this pass, and the last
two weeks of readings of the pages. A Worker of its own reads it from the live-data branch and adds
what is new to a database, which nothing here can change or empty. See HISTORY.md.

A grade can be judged later only by what was known when it was given. So the file says how the offer
stood in this pass and never what was learned afterwards.
"""

import json
import os
import sys
from collections.abc import Iterator
from datetime import datetime, timedelta
from pathlib import Path

from ntintel.cloud import Live
from ntintel.games import read_games
from ntintel.opportunities import Opportunities, Opportunity
from ntintel.runs import write_text

FILE = "ledger.json"
# The Worker may miss passes for this long, and still nothing is lost.
SENT = timedelta(days=14)
Row = list[str | int | None]


def rank(item: Opportunity, game: str) -> dict[str, str | int | None]:
    """The columns of `current` in frontend/history/schema.sql, in the order of its worker.ts."""
    measure = item.prices.msrp or item.prices.estimate
    return {
        "game": game,
        "supplier": item.supplier,
        "product": item.product,
        "unit": item.unit,
        "state": item.state,
        "stage": item.stage,
        "price_minor": item.price_minor,
        "currency": item.currency,
        "price_kind": item.price_kind,
        "tier": item.tier,
        "grade": item.grade,
        "score": item.score,
        "coverage": item.coverage,
        "credibility": item.credibility,
        "measure": ("official" if item.prices.msrp else "estimate") if measure else None,
        "measure_minor": measure.minor if measure else None,
        "measure_currency": measure.currency if measure else None,
        "gates": " ".join(sorted(item.gates)),
        "read_at": stamp(item.verified_at),
    }


def stamp(at: datetime) -> str:
    """Of one length, so that the database can compare them as text."""
    return f"{at:%Y-%m-%dT%H:%M:%S}Z"


def points(live: Live) -> Iterator[Row]:
    """Every change of the last weeks, and before them the last one that still held."""
    since = live.ran_at - SENT
    for each in live.history:
        older = [p for p in each.points if p.at < since][-1:]
        for point in (*older, *(p for p in each.points if p.at >= since)):
            offer = f"offer:{each.supplier}/{each.product}/{each.unit}"
            yield [offer, stamp(point.at), point.state, point.price_minor, point.currency]


def build(root: Path, code: str) -> dict:
    """A game whose files cannot be read is left out, so its offers do not count as gone."""
    games, ranks, read, at = [], [], [], None
    for game in read_games():
        if game.live is None:
            continue
        try:
            ranked = Opportunities.model_validate_json(
                (root / game.live / "opportunities.json").read_bytes()
            )
            live = Live.model_validate_json((root / game.live / "live.json").read_bytes())
        except (OSError, ValueError) as error:
            print(f"::warning::{game.id} is left out of the history: {type(error).__name__}")
            continue
        games.append(game.id)
        ranks += [[item.id, *rank(item, game.id).values()] for item in ranked.items]
        read += points(live)
        at = max(filter(None, (at, ranked.generated_at)))
    return {
        "version": 1,
        "at": stamp(at) if at else None,
        "code": code,
        "games": games,
        "ranks": ranks,
        "points": read,
    }


def main() -> int:
    root = Path(sys.argv[1])
    found = build(root, os.environ.get("GITHUB_SHA", "")[:10])
    if not found["at"]:
        return 0
    write_text(root / FILE, json.dumps(found, ensure_ascii=False, separators=(",", ":")))
    print(f"{len(found['ranks'])} offers and {len(found['points'])} readings for the history")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
