"""What changed since the last pass of Claude, short enough to judge in a minute or two.

The monitoring reads prices and stock by rules, and rules cannot say whether a deal is worth it.
A Claude session does that every three hours (`research/PULSE.md`) from what this prints: each
listing that changed, beside what is known about its shop and what others ask for the same thing.
When nothing worth judging changed it prints one line, and the session ends there.

    uv run python -m ntintel.pulse FOLDER SINCE

FOLDER holds the published files of the `live-data` branch. No network here.
"""

import sys
from collections.abc import Iterable
from datetime import datetime, timedelta
from pathlib import Path

from ntintel.closed import why_closed
from ntintel.cloud import Live, Problem
from ntintel.connectors import OPEN
from ntintel.dataset import Dataset, Supplier, comes_later, read_dataset
from ntintel.history import Change, Changes
from ntintel.items import Item, money
from ntintel.opportunities import Opportunities, Opportunity

NOTHING = "NOTHING CHANGED"
LONGEST = timedelta(days=2)  # after a longer break, older news is no longer worth telling
MOST = 25  # listings in one pass
CHEAPEST = 4  # other shops shown beside a listing
FACTS = ("added", "price", "state", "quantity")  # of a listing, apart from our own calculations
SHOP = ("risks", "flag", "israel", "restrictions", "cancellation", "refund")
NEWS = (  # about the game or a shop, not about a listing
    "new_product",
    "official_update",
    "deadline",
    "social_post",
    "msrp_published",
    "msrp_changed",
)
TERMS = ("cancellation", "refund", "preorder")


def pulse(
    changes: Iterable[Change], ranked: Opportunities, live: Live, data: Dataset, since: datetime
) -> str:
    """The list for one pass, or `NOTHING`."""
    since = max(since, ranked.generated_at - LONGEST)
    recent = [c for c in changes if c.at > since]
    items = {i.id: i for i in ranked.items}
    open_shops = {i.supplier for i in ranked.items if i.state in OPEN}
    listings: dict[str, list[Change]] = {}
    for change in recent:
        if (
            change.record == "opportunity"
            and change.field in FACTS
            and change.after is not None
            and (item := items.get(change.ref))
            and (item.state in OPEN or change.field == "state")
        ):
            listings.setdefault(change.ref, []).append(change)
    shops = [
        c for c in recent if c.record == "supplier" and c.field in SHOP and c.supplier in open_shops
    ]
    news = [i for i in live.feed if i.found_at > since and i.kind in NEWS]
    # A page that says otherwise than the data: one of the two is wrong.
    doubts = [p for p in live.problems if p.kind == "price_differs" and p.since > since]
    if not (listings or shops or news or doubts):
        return NOTHING

    suppliers = {s.id: s for s in data.suppliers}
    lines = [f"Since {since:%Y-%m-%d %H:%M} UTC, as published {ranked.generated_at:%H:%M} UTC", ""]
    # What can be ordered comes first, and among those what is asked furthest below the others.
    order = sorted(listings, key=lambda ref: _order(items[ref]))
    for ref in order[:MOST]:
        item = items[ref]
        lines += _listing(item, listings[ref], suppliers.get(item.supplier or ""), ranked)
    if len(order) > MOST:
        lines += [f"and {len(order) - MOST} more listings changed", ""]
    lines += _section("Shops with something to order", map(_change, shops))
    lines += _section("Prices that differ from the data", map(_doubt, doubts))
    lines += _section("News", map(_news, news))
    return "\n".join(lines).rstrip()


def _order(item: Opportunity) -> tuple[bool, bool, float]:
    gap = item.market_gap if item.market_gap is not None else 1000
    return item.state not in OPEN, comes_later(item.language), gap


def _section(title: str, rows: Iterable[str]) -> list[str]:
    return [f"## {title}", *found, ""] if (found := [f"- {r}" for r in rows]) else []


def _change(change: Change) -> str:
    return f"{change.title.en}: {_what(change)} {change.url}"


def _what(change: Change) -> str:
    was = f"{change.before} -> " if change.before else ""
    return f"{change.field} {was}{change.after} ({change.method})"


def _doubt(problem: Problem) -> str:
    return f"{problem.record} {problem.url}"


def _news(item: Item) -> str:
    return f"{item.title.en} ({item.status}) {item.url}"


def _listing(
    item: Opportunity, changes: list[Change], shop: Supplier | None, ranked: Opportunities
) -> list[str]:
    price = _price(item)
    if item.price_kind == "deposit":
        price += " (a deposit, not the full price)"
    lines = [
        f"## {item.product} {item.unit or 'unit unknown'} at {item.supplier_name}",
        f"- id {item.id}",
        f"- {item.url}{' DO NOT OPEN' if why_closed(item.url) else ''}",
        *(f"- changed: {_what(c)}" for c in changes),
        f"- now: {item.state}, {price}, language {item.language}",
        f"- read {item.verified_at:%d %b %H:%M} UTC",
        f"- class {item.tier}; not hot because: {', '.join(item.gates) or 'nothing'}",
    ]
    if item.market_gap is not None:
        lines.append(f"- {item.market_gap:+.0f}% from the median that other shops ask")
    if item.prices.estimate_premium is not None:
        lines.append(f"- {item.prices.estimate_premium:+.0f}% from the estimated launch price")
    others = [
        o
        for o in sorted(ranked.items, key=_order)
        if o.id != item.id
        and (o.product, o.unit, o.language) == (item.product, item.unit, item.language)
        and o.price_minor
        and o.price_kind == "full"
    ]
    if others:
        cheapest = [f"{o.supplier_name} {_price(o)} {o.state}" for o in others[:CHEAPEST]]
        lines.append(f"- others, cheapest first: {'; '.join(cheapest)}")
    if item.identity and (item.identity.warnings or not item.identity.comparable):
        lines.append(f"- its title: {item.identity.model_dump_json(exclude_none=True)}")
    reviews = f"{item.reviews.rating} from {item.reviews.count} reviews" if item.reviews else "none"
    lines.append(f"- shop: credibility {item.credibility or 'not rated'}, reviews {reviews}")
    usa = "yes" if item.to_warehouse else "not known"
    lines.append(f"- ships to Israel: {item.ships_to_israel}; to the warehouse in the USA: {usa}")
    if shop:
        lines += [f"- risk: {r.text}" for r in shop.risks]
        lines += [f"- {t.topic}: {t.text}" for t in shop.terms if t.topic in TERMS]
    return [*lines, ""]


def _price(item: Opportunity) -> str:
    return money(item.price_minor, item.currency) or "no price"


def main() -> int:
    match sys.argv[1:]:
        case [folder, since]:
            there = Path(folder)

            def load(name: str, model):
                return model.model_validate_json((there / f"{name}.json").read_text("utf-8"))

            changes = load("changes", Changes).items
            ranked, live = load("opportunities", Opportunities), load("live", Live)
            at = datetime.fromisoformat(since)
            print(pulse(changes, ranked, live, read_dataset(), at))
            # The next pass goes on from here.
            print(f"NEXT {ranked.generated_at.isoformat()}")
        case _:
            print(__doc__, file=sys.stderr)
            return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
