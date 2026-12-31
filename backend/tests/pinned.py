"""The real dataset with the few facts that tests count on held still.

Research changes the data several times a day and publishes only when every test passes. So a true
new fact, such as another price or Bandai's first official one, must never fail a test.
"""

import json
from pathlib import Path

from ntintel.dataset import Dataset, Money

SAMPLES = Path(__file__).parents[2] / "frontend/src/samples"
OFFER = ("nosolomerch", "nt-01-en", "booster_box")
SHARED = "brints"  # sells a box and a case on one page


def pinned(data: Dataset) -> Dataset:
    """The catalogue of the MSRP tests, where boosters have no official price, and a known offer
    whose cart and allocation nobody asked about, from a store with no risk on record. The two
    offers that share a page are open, because a page may not open what a reader saw closed."""
    catalogue = json.loads((SAMPLES / "msrp_catalogue.json").read_text("utf-8"))
    fixed = Dataset.model_validate({n: catalogue.get(n, []) for n in Dataset.model_fields})
    known = {p.id for p in fixed.products}
    offer = {"price": Money(amount=140, currency="EUR"), "state": "preorder"}
    offer |= {"title": None, "payments": None}

    def held(o):
        if (o.supplier, o.product, o.unit) == OFFER:
            return o.model_copy(update=offer)
        return o.model_copy(update={"state": "preorder"}) if o.supplier == SHARED else o

    return data.model_copy(
        update={
            "products": [*fixed.products, *(p for p in data.products if p.id not in known)],
            "msrp": [*fixed.msrp, *(r for r in data.msrp if r.product not in known)],
            "estimates": fixed.estimates,
            "offers": [held(o) for o in data.offers],
            "credibility": [
                c.model_copy(update={"risks": []}) if c.supplier == OFFER[0] else c
                for c in data.credibility
            ],
            "allocations": [r for r in data.allocations if r.supplier != OFFER[0]],
            "checkouts": [c for c in data.checkouts if (c.supplier, c.product, c.unit) != OFFER],
        }
    )
