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
    ReviewProfile,
    Risk,
    Source,
    Supplier,
)
from ntintel.games import GAME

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
UNPROVEN_TO = 4  # the severity that needs more than one unproven report, see CREDIBILITY.md
ORDERED_AHEAD = ("preorder", "allocation")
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
            if theme.topic in ORDERED_AHEAD and theme.cards is not False:
                name = "kept" if theme.direction == "positive" else "broken"
                keep(name, theme.reports, is_recent(theme, today), page)
    for risk in [*(supplier.risks if supplier else []), *(record.risks if record else [])]:
        if risk.rule in LIMITS["broken_risks"] and risk.game in (None, GAME.id):
            if (said := _reported(risk, record, today)) is not None:
                keep("broken", *said, risk)
    return [found[name] for name in ("kept", "broken") if name in found]


def broke_promises(supplier: Supplier, record: Credibility | None, today: date) -> bool:
    """Several buyers wrote lately that their pre-orders of cards were cancelled or never came."""
    full = LIMITS["broken"]["several"]
    return any(r.id == "past_broken" and r.effect <= full for r in _past(supplier, record, today))


def _reported(risk: Risk, record: Credibility | None, today: date) -> tuple[str, bool] | None:
    """By how many buyers, and whether lately, as the reviews behind the risk tell it. None when
    they are all of other goods."""
    about = {"refund"} if risk.rule == "refund_not_paid" else {*ORDERED_AHEAD, "cancellation"}
    themes = [
        t
        for page in (record.reviews if record else [])
        for t in page.themes
        if t.direction == "negative" and t.topic in about
    ]
    mine = [t for t in themes if t.cards is not False]
    if themes and not mine:
        return None
    # Where nobody filed what the buyers wrote, a mild risk may be of one of them.
    several = any(t.reports == "several" for t in mine) if mine else risk.severity >= UNPROVEN_TO
    recent = any(is_recent(t, today) for t in mine) if mine else True
    return "several" if several and risk.severity >= LIMITS["several_from"] else "one", recent
