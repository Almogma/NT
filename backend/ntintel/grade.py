"""One of seven classes for each open offer, and the reasons for it. Explained in INTELLIGENCE.md.

The tier says what an alert may be sent about. The grade says how far a buyer can rely on an offer.
A low price never makes up for a doubt: what is known against the seller or missing about the offer
decides first, and the price only after it. The limits are in data/intelligence.json.
"""

import json
from datetime import datetime, timedelta
from functools import cache
from typing import TYPE_CHECKING, Literal, get_args

from pydantic import BaseModel, ConfigDict

from ntintel.connectors import OPEN
from ntintel.credibility import PROTECTION
from ntintel.dataset import DATA_DIR, Supplier
from ntintel.hot import measured, premium_of, refused

if TYPE_CHECKING:
    from ntintel.opportunities import Opportunity

Grade = Literal[
    "critical",
    "exceptional",
    "strong",
    "interesting",
    "standard",
    "insufficient_evidence",
    "high_risk",
]
GRADES: tuple[Grade, ...] = get_args(Grade)

# What is missing or uncertain, so nothing can be said about how good the offer is.
UNPROVEN = (
    "supplier_unknown",
    "supplier_unrated",
    "stale",
    "state_unknown",
    "listing_unconfirmed",
    "not_comparable",
    "no_price",
    "low_coverage",
)
DANGER = ("supplier_high_risk", "preorders_broken")


class Limits(BaseModel):
    model_config = ConfigDict(extra="forbid")

    min_credibility: int  # of a strong offer
    max_premium: int  # percent above the reference price
    max_market_gap: int  # percent from the median of other shops, where there is no reference
    far_below: int  # percent: so low that it is a warning at a shop that is not credible
    low_credibility: int  # below it a shop is a risk, whatever it asks
    fresh_hours: int


@cache
def grade_limits() -> Limits:
    rules = json.loads((DATA_DIR / "intelligence.json").read_text("utf-8"))
    return Limits.model_validate(rules["grades"])


def protected(supplier: Supplier | None) -> bool | None:
    """Whether a buyer can get money back through the way of paying. None when it is not known."""
    if supplier is None:
        return None
    methods = {p.method for p in supplier.payments}
    if supplier.accepts_paypal or any(PROTECTION.get(m, 0) > 0 for m in methods):
        return True
    return False if any(m in PROTECTION for m in methods) else None


def value_of(item: "Opportunity") -> float | None:
    """Percent from the reference price, or else from what other credible shops ask."""
    if (above := premium_of(item)) is not None:
        return above
    piece = item.prices.per_piece
    return piece.gap if piece else None


def dangers(item: "Opportunity", supplier: Supplier | None, limits: Limits) -> list[str]:
    found = [g for g in DANGER if g in item.gates]
    score = item.credibility
    trusted = score is not None and score >= limits.min_credibility
    if score is not None and score < limits.low_credibility:
        found.append("credibility_very_low")
    if supplier is not None and not trusted and protected(supplier) is False:
        found.append("payment_unprotected")
    worth = value_of(item)
    if worth is not None and worth <= limits.far_below and not trusted:
        found.append("price_too_low")
    return found


def doubts(
    item: "Opportunity", supplier: Supplier | None, limits: Limits, now: datetime
) -> list[str]:
    """What keeps an offer of a decent shop below "strong"."""
    found = []
    if item.state not in OPEN or refused(item, now):
        found.append("not_orderable")
    if now - item.verified_at > timedelta(hours=limits.fresh_hours):
        found.append("not_recent")
    if item.origin == "offer" and item.identity is None:
        found.append("identity_unchecked")
    if (item.credibility or 0) < limits.min_credibility:
        found.append("credibility_below_strong")
    safe = protected(supplier)
    if safe is not True:
        found.append("payment_unprotected" if safe is False else "payment_unknown")
    if item.route in ("none", "unknown"):
        found.append("no_route" if item.route == "none" else "route_unknown")
    above, piece = premium_of(item), item.prices.per_piece
    if above is not None:
        if above > limits.max_premium:
            found.append("not_attractive")
    elif piece is not None and piece.gap is not None and piece.gap > limits.max_market_gap:
        found.append("not_below_market")
    return found


def grade(
    item: "Opportunity", supplier: Supplier | None, now: datetime, limits: Limits | None = None
) -> tuple[Grade | None, list[str]]:
    """The class, and what decided it. None once the offer is over."""
    limits = limits or grade_limits()
    if item.tier == "expired":
        return None, []
    if danger := dangers(item, supplier, limits):
        return "high_risk", danger
    missing = [g for g in UNPROVEN if g in item.gates]
    if not measured(item) and "no_price" not in missing and "not_comparable" not in missing:
        missing.append("price_unmeasured")
    if item.identity is not None and item.identity.confidence == "none":
        missing.append("identity_unproven")
    if missing:
        return "insufficient_evidence", missing
    against = doubts(item, supplier, limits, now)
    if not against:
        if item.tier == "super_hot":
            return "critical", []
        return ("exceptional" if item.tier == "hot" else "strong"), []
    dull = {"not_orderable", "no_route", "not_attractive"} & {*against}
    if item.tier in ("super_hot", "hot", "hot_forwarding", "interesting") and not dull:
        return "interesting", against
    return "standard", against
