"""How far the evidence supports a supplier, from 0 to 100. It is never a guarantee.

The twin of frontend/src/credibility.ts. Both are tested against
frontend/src/samples/credibility_cases.json, and both read data/scoring.json, so the daily agent and
the report on the site cannot disagree. No network and no database here.

Every category has a value (how good the evidence looks) and a confidence (how much evidence there
is), both from 0 to 1. A category with no evidence has no value, and is left out of the score
instead of counting as zero. Coverage says how much of the picture is known.
"""

import json
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import UTC, date, datetime
from math import floor
from typing import Literal

from ntintel.dataset import (
    DATA_DIR,
    INDEPENDENT,
    Credibility,
    Dataset,
    ReviewTheme,
    Risk,
    Supplier,
)

RULES = json.loads((DATA_DIR / "scoring.json").read_text(encoding="utf-8"))
Band = Literal["high", "credible", "promising", "caution", "risk", "unrated"]

PROTECTION = {
    "paypal": 1.0,
    "card": 0.8,
    "klarna": 0.8,
    "apple_pay": 0.8,
    "google_pay": 0.8,
    "cash_on_delivery": 0.6,
    "wise": 0.0,
    "bank_transfer": 0.0,
    "crypto": 0.0,
}
DELIVERS = {
    "delivery",
    "international",
    "packaging",
    "sealed",
    "preorder",
    "allocation",
    "refund",
    "cancellation",
    "authenticity",
}

PROMISED = {"preorder", "allocation"}  # closest to what is bought here, so they count double


@dataclass(frozen=True)
class Category:
    value: float | None
    confidence: float


@dataclass(frozen=True)
class Assessment:
    score: int | None  # None when there is too little evidence. Never read it as zero.
    coverage: int
    band: Band
    penalty: int
    categories: dict[str, Category]
    checked: bool  # False when nobody has researched this supplier yet


UNKNOWN = Category(None, 0.0)


def credibility(
    data: Dataset, supplier_id: str, now: datetime | None = None, weights: Mapping | None = None
) -> Assessment:
    supplier = next(s for s in data.suppliers if s.id == supplier_id)
    record = next((c for c in data.credibility if c.supplier == supplier_id), None)
    return assess(supplier, record, (now or datetime.now(UTC)).astimezone(UTC).date(), weights)


def assess(
    supplier: Supplier, record: Credibility | None, today: date, weights: Mapping | None = None
) -> Assessment:
    weights = weights or RULES["weights"]
    categories = {
        "identity": _identity(supplier, record),
        "reviews": _reviews(record),
        "history": _history(supplier, record, today),
        "fulfilment": _fulfilment(record, today),
        "payment": _payment(supplier),
        "policies": _policies(supplier),
        "contact": _contact(supplier),
    }
    total = known = earned = 0.0
    for name, category in categories.items():
        total += weights[name]
        if category.value is not None:
            known += weights[name] * category.confidence
            earned += weights[name] * category.confidence * category.value
    coverage = _round(100 * known / total) if total else 0
    risks = open_risks(supplier, record)
    penalty = min(sum(RULES["penalty"][str(r.severity)] for r in risks), RULES["max_penalty"])

    if not known or coverage < RULES["min_coverage"] or not _independent(supplier, record):
        return Assessment(None, coverage, "unrated", penalty, categories, record is not None)
    score = max(0, _round(100 * earned / known) - penalty)
    if any(r.severity >= RULES["severe_from"] for r in risks):
        score = min(score, RULES["severe_cap"])
    if coverage < RULES["high_min_coverage"]:  # the top class needs most of the picture
        score = min(score, RULES["bands"]["high"] - 1)
    if few_reviews(record):  # papers in order do not show that buyers were served
        score = min(score, RULES["bands"]["credible"] - 1)
    if many_unhappy(record):  # a store is not reliable when so many buyers gave it one star
        score = min(score, RULES["unhappy_cap"])
    band = next(name for name, floor_ in RULES["bands"].items() if score >= floor_)
    return Assessment(score, coverage, band, penalty, categories, record is not None)


def few_reviews(record: Credibility | None) -> bool:
    count = sum(r.count for r in record.reviews) if record else 0
    return count < RULES["credible_min_reviews"]


def many_unhappy(record: Credibility | None) -> bool:
    """One star reviews out of all reviews. A page that does not show its share counts as none.

    Google ratings are mostly about the physical store, so they may not hide the other pages, once
    those hold enough reviews to go by.
    """
    reviews = record.reviews if record else []
    elsewhere = [r for r in reviews if r.platform != "google"]
    if sum(r.count for r in elsewhere) >= RULES["unhappy_least"]:
        reviews = elsewhere
    count = sum(r.count for r in reviews)
    unhappy = sum(r.count * (r.one_star_percent or 0) for r in reviews)
    return count > 0 and unhappy >= RULES["unhappy_percent"] * count


def open_risks(supplier: Supplier, record: Credibility | None) -> list[Risk]:
    """A high price is not a sign of dishonesty, so price rules never lower credibility."""
    risks = [*supplier.risks, *(record.risks if record else [])]
    return [r for r in risks if r.rule not in RULES["price_rules"]]


def _round(value: float) -> int:
    return floor(value + 0.5)  # halves go up, as in the browser


def _independent(supplier: Supplier, record: Credibility | None) -> bool:
    """A domain date alone says nothing about who runs the store."""
    if _named_by_bandai(supplier) or (record and record.reviews):
        return True
    findings = record.findings if record else []
    return any(f.kind in INDEPENDENT and f.topic != "domain" for f in findings)


def _named_by_bandai(supplier: Supplier) -> bool:
    return supplier.status == "verified_supplier"


def _identity(supplier: Supplier, record: Credibility | None) -> Category:
    findings = record.findings if record else []
    supported = {f.topic for f in findings if f.direction == "supports"}
    if _named_by_bandai(supplier) or "registration" in supported:
        return Category(1.0, 1.0)
    points = {"legal_notice": 0.6, "premises": 0.4, "address": 0.2}
    value = min(1.0, sum(points[t] for t in points if t in supported))
    doubt = any(r.rule == "no_legal_identity" for r in open_risks(supplier, record)) or any(
        f.topic in {"registration", "legal_notice"} and f.direction == "against" for f in findings
    )
    if value:
        return Category(value, 0.6)
    return Category(0.0, 0.6) if doubt else UNKNOWN


def _reviews(record: Credibility | None) -> Category:
    count = total = 0.0
    for review in record.reviews if record else []:
        # Invited customers are more often happy ones, so their reviews carry half the weight.
        weight = min(review.count, 500) * (0.5 if review.invited else 1.0)
        lowest = 1 if review.scale == 5 else 0
        total += weight * max(0.0, (review.rating - lowest) / (review.scale - lowest))
        count += weight
    return Category(total / count, count / (count + 20)) if count else UNKNOWN


def _history(supplier: Supplier, record: Credibility | None, today: date) -> Category:
    findings = record.findings if record else []
    dated = [f for f in findings if f.since]
    trading = [f.since for f in dated if f.topic == "trading"]
    domain = [f.since for f in dated if f.topic == "domain"]
    value = confidence = 0.0
    if trading or domain:
        years = (today - min(trading + domain)).days / 365.25
        confidence = 0.7 if trading else 0.5
        value = confidence * min(1.0, max(0.0, years) / RULES["full_history_years"])
    if supplier.bandai_games or any(
        f.topic == "bandai_history" and f.direction == "supports" for f in findings
    ):
        value += 0.3
        confidence += 0.3
    return Category(value / confidence, confidence) if confidence else UNKNOWN


def _fulfilment(record: Credibility | None, today: date) -> Category:
    good = bad = 0.0
    if record:
        for review in record.reviews:
            for theme in review.themes:
                if theme.topic not in DELIVERS:
                    continue
                weight = 3.0 if theme.reports == "several" else 1.0
                weight *= 2.0 if theme.topic in PROMISED else 1.0
                weight *= 1.0 if is_recent(theme, today) else 0.5
                if theme.direction == "positive":
                    good += weight
                else:
                    bad += weight
        for finding in record.findings:
            if finding.topic == "fulfilment" and finding.kind in INDEPENDENT:
                good += 2.0 if finding.direction == "supports" else 0.0
                bad += 2.0 if finding.direction == "against" else 0.0
    total = good + bad
    return Category(good / total, total / (total + 6)) if total else UNKNOWN


def is_recent(theme: ReviewTheme, today: date) -> bool:
    if theme.latest is None:
        return False
    year, month = map(int, theme.latest.split("-"))
    return (today.year - year) * 12 + today.month - month <= RULES["recent_months"]


def _payment(supplier: Supplier) -> Category:
    methods = {p.method for p in supplier.payments} | (
        {"paypal"} if supplier.accepts_paypal else set()
    )
    known = [PROTECTION[m] for m in methods if m in PROTECTION]
    return Category(max(known), 1.0) if known else UNKNOWN


def _policies(supplier: Supplier) -> Category:
    """Whether the rules are published. Harsh rules are counted as risks instead."""
    topics = {t.topic for t in supplier.terms} | (
        {"refund"} if any(link.kind == "refund_policy" for link in supplier.links) else set()
    )
    found = len(topics & {"refund", "cancellation"})
    return Category(1.0, found / 2) if found else UNKNOWN


def _contact(supplier: Supplier) -> Category:
    channels = {c.channel for c in supplier.contacts}
    direct = channels - {"form"}
    if not channels:
        return UNKNOWN
    return Category(1.0 if len(direct) >= 2 else 0.7 if direct else 0.4, 1.0)


def domain_since(rdap: Mapping) -> date | None:
    """The registration date in a registry's RDAP answer, such as rdap.verisign.com's."""
    for event in rdap.get("events", []):
        if event.get("eventAction") == "registration":
            return datetime.fromisoformat(event["eventDate"]).date()
    return None
