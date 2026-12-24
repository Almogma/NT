"""How far a purchase is known to be possible: from a listing that exists to a shipping step seen.

A reading counts only while it is young, because carts change faster than pages. What nobody
looked at stays unknown. No network and no database here. The twin of frontend/src/checkout.ts;
both must give the answers in frontend/src/samples/checkout_cases.json.
"""

from datetime import datetime, timedelta
from typing import Literal

from pydantic import AwareDatetime, BaseModel

from ntintel.connectors import OPEN
from ntintel.dataset import Checkout, CheckoutFact, Supplier

Stage = Literal["listed", "available", "checkout", "shipping"]  # each includes the ones before it
Mark = Literal["cost_unknown", "restricted", "manual"]
ShippingState = Literal["verified", "stated", "no", "unknown"]

LISTING = timedelta(days=7)  # an older look at the page does not show that it can be bought now
CART = timedelta(days=7)
POLICY = timedelta(days=30)
WAREHOUSE = "US"  # where the owner's forwarding warehouse is


class Purchase(BaseModel):
    stage: Stage
    marks: list[Mark]
    shipping: ShippingState
    read_at: AwareDatetime | None  # the newest reading of the cart, counted or not


def counts(fact: CheckoutFact, now: datetime) -> bool:
    limit = CART if fact.method in ("cart", "page") else POLICY
    return fact.answer is not None and now - fact.source.checked_at <= limit


def checkout_of(
    supplier: Supplier | None,
    record: Checkout | None,
    *,
    state: str,
    seen_at: datetime,
    limit: int | None,
    now: datetime,
) -> Purchase:
    """`state`, `seen_at` and `limit` are the listing's own, from the dataset or from monitoring."""
    known = {f.fact: f for f in record.facts if counts(f, now)} if record else {}
    carts = [f.source.checked_at for f in record.facts if f.method == "cart"] if record else []

    def answered(name: str, answer: str, method: str | None = None) -> bool:
        fact = known.get(name)
        return fact is not None and fact.answer == answer and method in (None, fact.method)

    # A newer look at the listing outweighs an older "no" from the cart, and the other way round.
    closed = any(
        answered(name, "no") and known[name].source.checked_at >= seen_at
        for name in ("add_to_cart", "preorder_open")
    )
    available = state in OPEN and now - seen_at <= LISTING and not closed
    checked = available and answered("add_to_cart", "yes", "cart")

    # A US shop may also send to the warehouse there.
    routes = ["ships_to_israel"]
    if supplier and supplier.country == WAREHOUSE:
        routes.append("ships_to_us")
    israel = (
        known["ships_to_israel"].answer if "ships_to_israel" in known else _policy(supplier, now)
    )
    shipping: ShippingState = "unknown"
    if seen := any(answered(r, "yes", "cart") for r in routes):
        shipping = "verified"
    elif israel == "yes" or any(answered(r, "yes") for r in routes):
        shipping = "stated"
    elif israel == "no":
        shipping = "no"

    cost = known.get("shipping_cost")
    rate = supplier.shipping.israel_rate if supplier else None
    marks: list[Mark] = []
    if shipping in ("verified", "stated") and not (cost and cost.price) and not rate:
        marks.append("cost_unknown")
    if limit or answered("max_quantity", "yes"):
        marks.append("restricted")
    if available and not (checked and seen):
        marks.append("manual")
    stage: Stage = "listed"
    if available:
        stage = "available" if not checked else "shipping" if seen else "checkout"
    return Purchase(
        stage=stage, marks=marks, shipping=shipping, read_at=max(carts) if carts else None
    )


def _policy(supplier: Supplier | None, now: datetime) -> Literal["yes", "no"] | None:
    """What the shop's own shipping pages said about Israel, if that was read recently."""
    shipping = supplier.shipping if supplier else None
    if shipping is None or not shipping.evidence:
        return None
    if now - max(c.checked_at for c in shipping.evidence) > POLICY:
        return None
    return {"confirmed": "yes", "no": "no"}.get(shipping.status)  # type: ignore[return-value]
