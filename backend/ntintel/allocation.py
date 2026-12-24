"""How sure it is that a store will really get, and hand over, what it sells ahead of release.

This is not the credibility of the store. An honest store can lose its allocation, so the two are
never mixed. The twin of frontend/src/allocation.ts, which adds the owner's own orders: those are
private and never reach this side. Both are tested against
frontend/src/samples/allocation_cases.json and read data/scoring.json.

A stock number on a page is not evidence of an allocation, so it is never read here.
"""

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date
from typing import Literal

from ntintel.credibility import RULES, is_recent
from ntintel.dataset import AllocationTerms, Credibility, Supplier

LIMITS = RULES["allocation"]
AllocationClass = Literal[
    "in_hand",
    "distributor_confirmed",
    "retailer_confirmed",
    "expected",
    "depends_on_distributor",
    "unconfirmed",
    "interest_list",
]
Level = Literal["high", "medium", "low", "unknown"]
PROVEN = {"in_hand", "distributor_confirmed", "retailer_confirmed"}


@dataclass(frozen=True)
class Reason:
    id: str
    effect: int
    url: str | None = None


@dataclass(frozen=True)
class Allocation:
    kind: AllocationClass
    confidence: int | None  # None: nothing is known. Never read it as zero.
    level: Level
    reasons: list[Reason]


def terms_of(
    rows: Iterable[AllocationTerms], supplier: str, product: str
) -> AllocationTerms | None:
    """What the store says of this product, or else of everything it sells ahead of release."""
    own = [r for r in rows if r.supplier == supplier]
    exact = next((r for r in own if r.products and product in r.products), None)
    return exact or next((r for r in own if r.products is None), None)


def allocation(
    state: str,
    released_on: date | None,
    terms: AllocationTerms | None,
    supplier: Supplier | None,
    record: Credibility | None,
    today: date,
) -> Allocation:
    reasons: list[Reason] = []
    early = state == "in_stock" and (released_on is None or released_on > today)
    basis = terms.basis if terms else None
    kind: AllocationClass
    if state == "in_stock" and not early:
        kind, source = "in_hand", None
    elif state == "interest_list":
        kind, source = "interest_list", None
    else:
        kind = basis.value if basis else "unconfirmed"
        source = str(basis.source.url) if basis else None
    known = kind == "interest_list" or kind == "in_hand" or basis is not None
    reasons.append(Reason(kind if known else "not_stated", LIMITS["base"][kind], source))
    if early:
        reasons.append(Reason("stock_before_release", 0))

    if kind != "in_hand":
        if terms and terms.reducible and terms.reducible.value == "yes":
            url = str(terms.reducible.source.url)
            reasons.append(Reason("reducible", LIMITS["reducible"], url))
            known = True
        past = _past(supplier, record, today)
        reasons += past
        known = known or bool(past)
    if not known:
        return Allocation(kind, None, "unknown", reasons)

    value = sum(r.effect for r in reasons)
    if kind not in PROVEN:
        value = min(value, LIMITS["unproven_cap"])
    if supplier and supplier.status in ("high_risk", "blacklisted"):
        if value > LIMITS["high_risk_cap"]:
            reasons.append(Reason("high_risk", LIMITS["high_risk_cap"] - value))
            value = LIMITS["high_risk_cap"]
    value = max(0, min(value, LIMITS["max"]))
    level = next(name for name, floor in LIMITS["levels"].items() if value >= floor)
    return Allocation(kind, value, level, reasons)


def _past(supplier: Supplier | None, record: Credibility | None, today: date) -> list[Reason]:
    """What buyers say of earlier pre-orders. Reports of other goods do not count, and old ones
    count half."""
    found: dict[str, Reason] = {}

    def keep(name: str, reports: str, recent: bool, url: str) -> None:
        full = LIMITS[name][reports]
        effect = full if recent else int(full / 2)
        if name not in found or abs(effect) > abs(found[name].effect):
            found[name] = Reason(f"past_{name}", effect, url)

    for page in record.reviews if record else []:
        for theme in page.themes:
            if theme.topic in ("preorder", "allocation") and theme.cards is not False:
                name = "kept" if theme.direction == "positive" else "broken"
                keep(name, theme.reports, is_recent(theme, today), str(page.url))
    for risk in [*(supplier.risks if supplier else []), *(record.risks if record else [])]:
        if risk.rule in LIMITS["broken_risks"]:
            keep("broken", "several", True, str(risk.url))
    return [found[name] for name in ("kept", "broken") if name in found]
