"""One of seven classes for each open offer, and the reasons for it. Explained in INTELLIGENCE.md.

The tier says what an alert may be sent about. The grade says how far a buyer can rely on an offer.
A low price never makes up for a doubt: what is known against the seller or missing about the offer
decides first, and the price only after it. The limits are in data/intelligence.json.
"""

from datetime import datetime, timedelta
from typing import TYPE_CHECKING, Literal, get_args

from ntintel.connectors import OPEN
from ntintel.hot import measured, premium_of, refused
from ntintel.rules import Grades, rules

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
    "identity_unproven",
    "price_too_low",
    "stock_before_release",
)
DANGER = ("supplier_high_risk", "preorders_broken")
# Gates that keep an offer below "strong", whatever its price.
DOUBTFUL = (
    "sign_waits_for_review",
    "risk_on_record",
    "fulfilment_weak",
    "identity_unchecked",
    "identity_unverified",
    "risk_unchecked",
    "no_reviews",
    "few_reviews",
    "weak_reviews",
    "payment_unprotected",
    "payment_unknown",
)


def dangers(item: "Opportunity", limits: Grades) -> list[str]:
    found = [g for g in DANGER if g in item.gates]
    score = item.credibility
    trusted = score is not None and score >= limits.min_credibility
    if score is not None and score < limits.low_credibility:
        found.append("credibility_very_low")
    # At a shop that is not proven either, these are more than a question.
    if not trusted and item.supplier:
        found += [g for g in ("payment_unprotected", "price_too_low") if g in item.gates]
    return found


def doubts(item: "Opportunity", limits: Grades, now: datetime) -> list[str]:
    """What keeps an offer of a decent shop below "strong"."""
    found = []
    if item.state not in OPEN or refused(item, now):
        found.append("not_orderable")
    if now - item.verified_at > timedelta(hours=limits.fresh_hours):
        found.append("not_recent")
    found += [g for g in DOUBTFUL if g in item.gates]
    if (item.credibility or 0) < limits.min_credibility:
        found.append("credibility_below_strong")
    if item.route in ("none", "unknown"):
        found.append("no_route" if item.route == "none" else "route_unknown")
    above, piece = premium_of(item), item.prices.per_piece
    if above is not None:
        if above > limits.max_premium:
            found.append("not_attractive")
    elif piece is not None and piece.gap is not None and piece.gap > limits.max_market_gap:
        found.append("not_below_market")
    else:  # The others may all ask too much.
        found.append("no_msrp")
    return found


def grade(
    item: "Opportunity", now: datetime, limits: Grades | None = None
) -> tuple[Grade | None, list[str]]:
    """The class, and what decided it. None once the offer is over."""
    limits = limits or rules().grades
    if item.tier == "expired":
        return None, []
    if danger := dangers(item, limits):
        return "high_risk", danger
    missing = [g for g in UNPROVEN if g in item.gates]
    if not measured(item) and "no_price" not in missing and "not_comparable" not in missing:
        missing.append("price_unmeasured")
    if (item.credibility or 0) < limits.min_credibility and "payment_unknown" in item.gates:
        missing.append("payment_unknown")  # No better than knowing that it is not protected.
    if missing:
        return "insufficient_evidence", missing
    against = doubts(item, limits, now)
    if not against:
        if item.tier == "super_hot":
            return "critical", []
        return ("exceptional" if item.tier == "hot" else "strong"), []
    # That nobody knows a way to the owner is no better than that there is none.
    dull = {"not_orderable", "no_route", "route_unknown", "not_attractive"} & {*against}
    if item.tier in ("super_hot", "hot", "hot_forwarding", "interesting") and not dull:
        return "interesting", against
    return "standard", against
