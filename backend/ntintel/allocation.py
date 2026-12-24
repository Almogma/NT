"""How sure it is that a store will really get, and hand over, what it sells ahead of release.

This is not the credibility of the store. An honest store can lose its allocation, so the two are
never mixed. The twin of frontend/src/allocation.ts, which adds the owner's own orders: those are
private and never reach this side. Both are tested against
frontend/src/samples/allocation_cases.json and read data/scoring.json.

A stock number on a page is not evidence of an allocation, so it is never read here.
"""

from collections.abc import Iterable
from datetime import date
from typing import Literal

from pydantic import AwareDatetime, BaseModel

from ntintel.credibility import RULES, is_recent
from ntintel.dataset import (
    AllocationTerms,
    Credibility,
    Dataset,
    ReviewProfile,
    Source,
    Supplier,
)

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


class Reason(BaseModel):
    id: str
    effect: int
    url: str | None = None
    checked_at: AwareDatetime | None = None


class Allocation(BaseModel):
    kind: AllocationClass
    confidence: int | None  # None: nothing is known. Never read it as zero.
    level: Level
    reasons: list[Reason]


def allocation_of(
    data: Dataset, supplier: str, product: str, state: str, today: date
) -> Allocation:
    return allocation(
        state,
        next((p.release_date for p in data.products if p.id == product), None),
        terms_of(data.allocations, supplier, product),
        next((s for s in data.suppliers if s.id == supplier), None),
        next((c for c in data.credibility if c.supplier == supplier), None),
        today,
    )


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
        kind, basis = "in_hand", None
    elif state == "interest_list":
        kind, basis = "interest_list", None
    else:
        kind = basis.value if basis else "unconfirmed"
    known = kind == "interest_list" or kind == "in_hand" or basis is not None
    first = kind if known else "not_stated"
    reasons.append(_reason(first, LIMITS["base"][kind], basis.source if basis else None))
    if early:
        reasons.append(_reason("stock_before_release", 0))

    if kind != "in_hand":
        if terms and terms.reducible and terms.reducible.value == "yes":
            reasons.append(_reason("reducible", LIMITS["reducible"], terms.reducible.source))
            known = True
        past = _past(supplier, record, today)
        reasons += past
        known = known or bool(past)
    if not known:
        return Allocation(kind=kind, confidence=None, level="unknown", reasons=reasons)

    value = sum(r.effect for r in reasons)
    if kind not in PROVEN:
        value = min(value, LIMITS["unproven_cap"])
    if supplier and supplier.status in ("high_risk", "blacklisted"):
        if value > LIMITS["high_risk_cap"]:
            reasons.append(_reason("high_risk", LIMITS["high_risk_cap"] - value))
            value = LIMITS["high_risk_cap"]
    value = max(0, min(value, LIMITS["max"]))
    level = next(name for name, floor in LIMITS["levels"].items() if value >= floor)
    return Allocation(kind=kind, confidence=value, level=level, reasons=reasons)


def _reason(name: str, effect: int, source: Source | ReviewProfile | None = None) -> Reason:
    if source is None:
        return Reason(id=name, effect=effect)
    return Reason(id=name, effect=effect, url=str(source.url), checked_at=source.checked_at)


def _past(supplier: Supplier | None, record: Credibility | None, today: date) -> list[Reason]:
    """What buyers say of earlier pre-orders. Reports of other goods do not count, and old ones
    count half."""
    found: dict[str, Reason] = {}

    def keep(name: str, reports: str, recent: bool, source: Source | ReviewProfile) -> None:
        full = LIMITS[name][reports]
        effect = full if recent else int(full / 2)
        if name not in found or abs(effect) > abs(found[name].effect):
            found[name] = _reason(f"past_{name}", effect, source)

    for page in record.reviews if record else []:
        for theme in page.themes:
            if theme.topic in ("preorder", "allocation") and theme.cards is not False:
                name = "kept" if theme.direction == "positive" else "broken"
                keep(name, theme.reports, is_recent(theme, today), page)
    for risk in [*(supplier.risks if supplier else []), *(record.risks if record else [])]:
        if risk.rule in LIMITS["broken_risks"]:
            keep("broken", "several", True, risk)
    return [found[name] for name in ("kept", "broken") if name in found]
