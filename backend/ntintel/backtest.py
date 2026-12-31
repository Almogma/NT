"""Ranks what the monitoring published once more with the rules of this code, and compares.

    python -m ntintel.backtest DIRECTORY    a copy of the live-data branch, or of a game's folder

It answers one question about the weights: does a higher score go with a better price? A pair of
offers is wrong when one shop asks clearly more for the same piece, is no more credible, and still
scores higher. Nothing here predicts anything, and nothing is written.
"""

import sys
from collections import Counter
from datetime import timedelta
from itertools import combinations
from pathlib import Path

from ntintel import daily
from ntintel.agent import read_settings
from ntintel.cloud import credibility_ratings, load
from ntintel.connectors import OPEN
from ntintel.dataset import read_dataset
from ntintel.msrp import merge_readings
from ntintel.opportunities import Opportunities, Opportunity, Ranking, shekels
from ntintel.value import measure

CLEARLY = 1.10  # one price over the other
CLOSE = 5  # points of credibility


def rerank(directory: Path) -> tuple[Opportunities, Opportunities, dict[str, float]]:
    """The published ranking, and the one that this code makes of the same readings."""
    data = read_dataset()
    live, state = load(directory)
    files = daily.Files.load(directory)
    assert files.opportunities and live.ran_at
    sites = files.sites or daily.Files.load(directory.parent).sites
    data = data.model_copy(update={"msrp": merge_readings(data.msrp, live.msrp)})
    after = Ranking(
        data,
        read_settings(),
        live.ran_at,
        current=daily.current_offers(live.offers),
        ratings=credibility_ratings(data, live.ran_at, sites),
        rates=state.rates,
        before=files.opportunities,
    ).rank()
    return files.opportunities, after, state.rates


def wrong_pairs(ranked: Opportunities, rates: dict[str, float]) -> tuple[int, int]:
    """How many pairs a better price should decide, and how many of them stand the wrong way."""
    products = {p.id: p for p in read_dataset().products}
    offers: dict[tuple[str, str], list[tuple[float, Opportunity]]] = {}
    for item in ranked.items:
        size = measure(products[item.product], item.unit) if item.product in products else None
        price = shekels(item.price_minor, item.currency, rates)
        recent = ranked.generated_at - item.verified_at <= timedelta(days=7)
        alike = item.identity is None or item.identity.comparable
        if size and price and recent and alike and item.price_kind == "full":
            if item.state in OPEN and item.credibility is not None:
                key = (item.product, size.piece)
                offers.setdefault(key, []).append((price / size.count, item))
    pairs = wrong = 0
    for same in offers.values():
        for one, two in combinations(same, 2):
            (low, cheap), (high, dear) = sorted((one, two), key=lambda each: each[0])
            if high < low * CLEARLY or dear.credibility > cheap.credibility + CLOSE:
                continue
            if cheap.ships_to_israel != dear.ships_to_israel:
                continue
            pairs += 1
            wrong += dear.score > cheap.score
    return pairs, wrong


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__, file=sys.stderr)
        return 2
    before, after, rates = rerank(Path(sys.argv[1]))
    for name, ranked in (("published", before), ("this code", after)):
        pairs, wrong = wrong_pairs(ranked, rates)
        tiers = Counter(i.tier for i in ranked.items)
        print(f"{name}: {wrong} of {pairs} pairs stand the wrong way. {dict(tiers)}")
    print("grades:", dict(Counter(i.grade for i in after.items)))
    print("why:", dict(Counter(b for i in after.items if i.grade for b in i.grade_because)))
    for item in after.items:
        if item.grade in ("critical", "exceptional", "strong", "interesting"):
            piece = item.prices.per_piece
            asks = f"ILS {piece.ils:.0f} a {piece.piece}, {piece.gap}%" if piece else "no price"
            print(f"  {item.grade} {item.score} {item.id}: {asks}; {', '.join(item.grade_because)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
