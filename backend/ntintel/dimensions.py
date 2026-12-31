"""Seven separate scores for each supplier, from 0 to 100, each with the pages it rests on.

One number hides why a shop is good or bad: an honest shop can be expensive, and a cheap one can be
slow. A dimension with no evidence has no score. That is not zero, and it is never guessed. The
credibility score of credibility.py stays the one that alerts and gates go by; these explain it and
add what it leaves out on purpose, such as prices. The weights are in data/intelligence.json.
"""

from collections.abc import Iterable, Mapping
from datetime import datetime
from statistics import median
from typing import Literal, get_args

from pydantic import AwareDatetime, BaseModel, ConfigDict

from ntintel.connectors import OPEN
from ntintel.credibility import PROTECTION, Category, assess, is_recent, ways_to_pay
from ntintel.dataset import Credibility, ReviewProfile, Source, Supplier
from ntintel.hot import value_of
from ntintel.opportunities import Opportunity, between
from ntintel.risks import Signal
from ntintel.rules import rules
from ntintel.shipping import reaches_warehouse

DimensionId = Literal[
    "business_trust",
    "payment_safety",
    "fulfillment_reliability",
    "allocation_confidence",
    "pricing_competitiveness",
    "shipping_suitability",
    "evidence_completeness",
]
DIMENSIONS: tuple[DimensionId, ...] = get_args(DimensionId)
MOST_PROOF = 4  # pages for one dimension

# Which warning signs lower which dimension. A sign that a person has not looked at counts half.
LOWERS: dict[DimensionId, set[str]] = {
    "business_trust": {
        "accounts_overdue",
        "earlier_insolvency",
        "fraud_report_unconfirmed",
        "identity_not_confirmed",
        "new_domain",
        "no_legal_identity",
        "recent_decline",
        "site_https_certificate",
        "site_lookalike",
        "site_phishing_lists",
        "site_scam_reports",
        "young_domain",
    },
    "payment_safety": {
        "irreversible_payment_only",
        "payment_switch",
        "refund_not_paid",
        "safe_payment_gone",
        "one_sided_cancellation",
        "cancellation_fee",
        "long_lockup",
        "unfinished_policy",
    },
    "fulfillment_reliability": {
        "allocations_cut",
        "cancels_paid_orders",
        "cancelled_preorder",
        "complaints_unanswered",
        "delivery_before_release",
        "preorders_cancelled",
        "recent_delivery_complaints",
        "undelivered_orders",
    },
}


class Proof(BaseModel):
    model_config = ConfigDict(extra="ignore")

    url: str
    at: AwareDatetime | None = None


class Dimension(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: DimensionId
    score: int | None = None  # None: not enough is known
    confidence: int  # percent: how much evidence there is
    because: list[str] = []  # what raised or lowered it, in ids
    proof: list[Proof] = []


def dimensions(
    supplier: Supplier,
    record: Credibility | None,
    offers: list[Opportunity],
    found: list[Signal],
    now: datetime,
) -> list[Dimension]:
    today = now.date()
    known = assess(supplier, record, today)
    parts, limits = known.categories, rules().dimensions
    findings = record.findings if record else []
    reviews = record.reviews if record else []

    trust, sure = _mix(parts, limits.business_trust)
    good = {"registration", "legal_notice", "premises", "trading", "bandai_history"}
    who = [f for f in findings if f.direction == "supports" and f.topic in good]
    first = [
        Dimension(
            id="business_trust",
            score=trust,
            confidence=sure,
            because=[*dict.fromkeys(f.topic for f in who)],
            proof=_proof(who),
        )
    ]

    known_ways = ways_to_pay(supplier, record) & PROTECTION.keys()
    safest = max((PROTECTION[way] for way in known_ways), default=None)
    ways = sorted(way for way in known_ways if PROTECTION[way] > 0)
    first.append(
        Dimension(
            id="payment_safety",
            score=None if safest is None else round(100 * safest),
            confidence=100 if supplier.payments else 50 if safest is not None else 0,
            because=ways or (["no_protected_payment"] if safest == 0 else []),
            proof=_proof(p.evidence for p in supplier.payments),
        )
    )

    arrived, sure = _mix(parts, limits.fulfillment_reliability)
    said = {
        f"{t.topic}_{'good' if t.direction == 'positive' else 'bad'}"
        for page in reviews
        for t in page.themes
        if is_recent(t, today)
        and t.topic in ("delivery", "undelivered", "preorder", "international", "refund")
    }
    first.append(
        Dimension(
            id="fulfillment_reliability",
            score=arrived,
            confidence=sure,
            because=sorted(said),
            proof=_proof(sorted(reviews, key=lambda r: -r.count)),
        )
    )
    first += [_allocation(offers), _pricing(offers), _shipping(supplier, now)]
    first.append(
        Dimension(
            id="evidence_completeness",
            score=known.coverage,
            confidence=100,
            because=[f"no_{name}" for name, part in parts.items() if part.value is None],
            proof=[],
        )
    )
    for each in first:
        _lower(each, found)
        if each.confidence < limits.min_confidence:
            each.score = None
    return first


def _mix(parts: Mapping[str, Category], weights: Mapping[str, float]) -> tuple[int | None, int]:
    known = sum(weights[n] * parts[n].confidence for n in weights if parts[n].value is not None)
    if not known:
        return None, 0
    earned = sum(weights[n] * parts[n].confidence * (parts[n].value or 0) for n in weights)
    return round(100 * earned / known), round(100 * known)


def _proof(sources: Iterable[Source | ReviewProfile]) -> list[Proof]:
    pages = {str(s.url): s.checked_at for s in sources}
    return [Proof(url=url, at=at) for url, at in [*pages.items()][:MOST_PROOF]]


def _lower(dimension: Dimension, found: list[Signal]) -> None:
    names = LOWERS.get(dimension.id, set())
    cost, off = rules().dimensions.risk_cost, 0.0
    for signal in found:
        if signal.id not in names:
            continue
        off += cost[str(signal.severity)] * (0.5 if signal.review else 1)
        dimension.because.append(signal.id)
        if signal.url and signal.url not in {p.url for p in dimension.proof}:
            dimension.proof.insert(0, Proof(url=signal.url, at=signal.at))
    del dimension.proof[MOST_PROOF:]
    if dimension.score is not None:
        dimension.score = max(0, round(dimension.score - off))


def _allocation(offers: list[Opportunity]) -> Dimension:
    """Of what it sells ahead of release. A stock number is no evidence, see allocation.py."""
    early = [
        o.allocation
        for o in offers
        if o.allocation and o.allocation.kind != "in_hand" and o.tier != "expired"
    ]
    known = [a for a in early if a.confidence is not None]
    reasons = {r.id: r for a in known for r in a.reasons}
    return Dimension(
        id="allocation_confidence",
        score=round(median(a.confidence or 0 for a in known)) if known else None,
        confidence=round(100 * len(known) / len(early)) if early else 0,
        because=[*reasons] if known else (["not_stated"] if early else []),
        proof=[Proof(url=r.url, at=r.checked_at) for r in reasons.values() if r.url][:MOST_PROOF],
    )


def _pricing(offers: list[Opportunity]) -> Dimension:
    """Against the reference or the market, of what can be ordered now. The offers are the proof."""
    ready = [o for o in offers if o.state in OPEN and o.tier != "expired"]
    now = [(value_of(o), o) for o in ready if "price_too_low" not in o.gates]
    known = [(gap, o) for gap, o in now if gap is not None]
    if not known:
        return Dimension(id="pricing_competitiveness", score=None, confidence=0)
    middle = median(gap for gap, _ in known)
    word = "below_reference" if middle < 0 else "above_reference" if middle > 0 else "at_reference"
    return Dimension(
        id="pricing_competitiveness",
        score=round(100 * between(middle, *rules().dimensions.gap_span)),
        confidence=round(100 * min(1, len(known) / 3)),
        because=[word],
        proof=[Proof(url=o.url, at=o.verified_at) for _, o in known[:MOST_PROOF]],
    )


def _shipping(supplier: Supplier, now: datetime) -> Dimension:
    """How well goods reach the owner: to the door in Israel, or through the US warehouse."""
    shipping, because = supplier.shipping, []
    status = shipping.status
    worth = {"confirmed": 80, "international_unconfirmed": 40, "inquiry": 35, "forwarder": 35}
    score = worth.get(status, 0 if status == "no" else None)
    if status != "not_investigated":
        because.append(f"israel_{status}")
    if reaches_warehouse(supplier):
        score = max(score or 0, 60)
        because.append("us_warehouse")
    if score and (shipping.israel_rate or shipping.rates or shipping.cost):
        score = min(100, score + 10)
        because.append("cost_known")
    if score and (shipping.tracking or shipping.insurance):
        score = min(100, score + 10)
        because.append("tracked_or_insured")
    pages = [*shipping.evidence, *(shipping.usa.evidence if shipping.usa else [])]
    newest = max((p.checked_at for p in pages), default=None)
    fresh = newest is not None and (now - newest).days <= 30
    return Dimension(
        id="shipping_suitability",
        score=score,
        confidence=0 if score is None else 100 if fresh else 60,
        because=because,
        proof=_proof(pages[::-1]),
    )
