"""Audit direct stock checks configured for the public scheduled job, without fetching pages."""

import json
from collections import Counter, defaultdict

from ntintel.dataset import Dataset, Watch, read_dataset
from ntintel.games import GAME


def _coverage(watches: list[Watch]) -> str:
    if not watches:
        return "unmapped"
    allowed = [w for w in watches if w.allowed]
    if not allowed:
        return "blocked"
    public = [w for w in allowed if w.publish]
    if not public:
        return "private_only"
    return "stock" if any(w.status_reliable for w in public) else "price_only"


def report(data: Dataset) -> dict:
    # A single URL can sell several units. Match the same four fields as dataset validation.
    pages: dict[tuple[str, str, str, str], list[Watch]] = defaultdict(list)
    for watch in data.watch:
        ref = watch.offer
        if ref and watch.connector == "product_page":
            pages[ref.supplier, ref.product, ref.unit, str(watch.url)].append(watch)

    counts: dict[str, Counter[str]] = defaultdict(Counter)
    gaps = []
    for offer in data.offers:
        key = (offer.supplier, offer.product, offer.unit, str(offer.url))
        coverage = _coverage(pages[key])
        counts[offer.supplier][coverage] += 1
        if coverage != "stock":
            gaps.append(
                {
                    "supplier": offer.supplier,
                    "product": offer.product,
                    "unit": offer.unit,
                    "url": str(offer.url),
                    "state": offer.state,
                    "checked_at": offer.checked_at.isoformat(),
                    "coverage": coverage,
                }
            )

    suppliers = []
    totals: Counter[str] = Counter()
    for shop in data.suppliers:
        by_kind = counts[shop.id]
        totals.update(by_kind)
        suppliers.append(
            {
                "supplier": shop.id,
                "kind": shop.kind,
                "offers": by_kind.total(),
                "stock": by_kind["stock"],
                "coverage": dict(by_kind),
            }
        )
    return {
        "offers": len(data.offers),
        "coverage": dict(totals),
        "suppliers_with_offers": sum(bool(row["offers"]) for row in suppliers),
        "suppliers_with_stock_checks": sum(bool(row["stock"]) for row in suppliers),
        "suppliers": suppliers,
        "gaps": gaps,
    }


if __name__ == "__main__":
    print(json.dumps({"game": GAME.id, **report(read_dataset())}, indent=2, ensure_ascii=False))
