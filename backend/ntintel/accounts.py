"""What the private accounts page needs to know about each store, from the public dataset.

    python -m ntintel.accounts > stores.json

The page itself, with the owner's accounts and addresses, lives outside this repository. This
only reads public files, so nothing private can pass through it. See ACCOUNTS.md.
"""

import json
import sys
from datetime import UTC, date, datetime
from typing import Literal

from ntintel.credibility import assess
from ntintel.dataset import AccountAccess, Claim, Dataset, Supplier, read_dataset

Advice = Literal["register", "optional", "business", "unreachable", "guest"]
Route = Literal["israel", "either", "forwarder", "other_forwarder", "ask"]

# Benefits that change what can be bought or for how much. Points and coupons only sweeten it.
BUYING = {"buying", "prices", "early_access", "invitations", "wholesale", "cases"}
FORWARDER_COUNTRY = "US"  # stores there can send to a forwarding warehouse as a domestic parcel


def route(supplier: Supplier) -> Route:
    """Where a parcel should go: Israel first, then a warehouse in the US."""
    american = supplier.country == FORWARDER_COUNTRY
    match supplier.shipping.status:
        case "confirmed":
            return "either" if american else "israel"
        case "no":
            return "forwarder" if american else "other_forwarder"
        case _:
            return "forwarder" if american else "ask"


def advise(supplier: Supplier, access: AccountAccess) -> Advice:
    if access.audience == "business" or supplier.kind == "distributor":
        return "business"
    if route(supplier) == "other_forwarder":
        return "unreachable"
    gains = {b.kind for b in access.benefits if b.free is not False}
    if access.to_buy == "required" or gains & BUYING:
        return "register"
    return "optional" if gains else "guest"


def store(data: Dataset, supplier: Supplier, access: AccountAccess, today: date) -> dict:
    record = next((c for c in data.credibility if c.supplier == supplier.id), None)
    trust = assess(supplier, record, today)
    return {
        "id": supplier.id,
        "name": supplier.name,
        "country": supplier.country,
        "website": str(supplier.website) if supplier.website else None,
        "lists_naruto": supplier.naruto_listed,
        "score": trust.score,
        "advice": advise(supplier, access),
        "route": route(supplier),
        "to_buy": access.to_buy,
        "audience": access.audience,
        "sign_in": access.sign_in,
        "register_url": str(access.register_url) if access.register_url else None,
        "automation": access.automation,
        "evidence": [_claim(c) for c in access.evidence],
        "benefits": [
            {"kind": b.kind, "free": b.free, **_claim(b.evidence)} for b in access.benefits
        ],
        "paid": _claim(access.paid_membership) if access.paid_membership else None,
        "limits": [_claim(c) for c in access.limits],
        "offers": [
            {
                "product": o.product,
                "unit": o.unit,
                "price": o.price.model_dump() if o.price else None,
                "state": o.state,
                "url": str(o.url),
                "checked_at": o.checked_at.isoformat(),
            }
            for o in data.offers
            if o.supplier == supplier.id
        ],
    }


def _claim(claim: Claim) -> dict:
    return {"en": claim.text, "he": claim.text_he, "url": str(claim.url)}


def stores(data: Dataset, today: date) -> list[dict]:
    suppliers = {s.id: s for s in data.suppliers}
    return [store(data, suppliers[a.supplier], a, today) for a in data.accounts]


if __name__ == "__main__":
    json.dump(stores(read_dataset(), datetime.now(UTC).date()), sys.stdout, ensure_ascii=False)
