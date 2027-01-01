"""The real dataset with the few facts that tests count on held still.

Research changes the data several times a day and publishes only when every test passes. So a true
new fact, such as another price or Bandai's first official one, must never fail a test.
"""

import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from pydantic import BaseModel

from ntintel.dataset import Dataset, Money

SAMPLES = Path(__file__).parents[2] / "frontend/src/samples"
OFFER = ("nosolomerch", "nt-01-en", "booster_box")
SHARED = "brints"  # sells a box and a case on one page

# The clocks of the tests start on 24 December 2026, or later, and stand still, while the real
# readings get newer every day. None of them may come from the future of a test, or from its day.
READ_BY = datetime(2026, 12, 23, 20, 0, tzinfo=UTC)
READINGS = {"checked_at", "as_of", "attempted_at", "verified_at", "discovered_at", "found_at"}


def read_in_time(value: Any, name: str = "") -> Any:
    """The same records, where whatever was read after READ_BY was read at that moment."""
    if isinstance(value, datetime):
        return min(value, READ_BY) if name in READINGS else value
    if isinstance(value, list):
        return [read_in_time(v, name) for v in value]
    if not isinstance(value, BaseModel):
        return value
    fields = {n: read_in_time(getattr(value, n), n) for n in type(value).model_fields}
    if "history" in fields and "as_of" in fields:  # earlier readings stay earlier
        fields["history"] = [r for r in fields["history"] if r.as_of < fields["as_of"]]
    return value.model_copy(update=fields)


def pinned(data: Dataset) -> Dataset:
    """The catalogue of the MSRP tests, where boosters have no official price, and a known offer
    whose cart and allocation nobody asked about, from a store with no risk on record. The two
    offers that share a page are open, because a page may not open what a reader saw closed.
    Nothing was read later than the tests begin."""
    catalogue = json.loads((SAMPLES / "msrp_catalogue.json").read_text("utf-8"))
    fixed = Dataset.model_validate({n: catalogue.get(n, []) for n in Dataset.model_fields})
    known = {p.id for p in fixed.products}
    offer = {"price": Money(amount=140, currency="EUR"), "state": "preorder"}
    offer |= {"title": None, "payments": None}

    def held(o):
        if (o.supplier, o.product, o.unit) == OFFER:
            return o.model_copy(update=offer)
        return o.model_copy(update={"state": "preorder"}) if o.supplier == SHARED else o

    data = read_in_time(data)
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
