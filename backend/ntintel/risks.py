"""Warning signs about a supplier, sorted by how much each one proves.

    confirmed_fact       a register, Bandai, or the shop's own page says it
    verified_complaint   several buyers report it on an independent page
    allegation           somebody reports it and nothing confirms it
    automated_indicator  a program worked it out, and a person has not looked at it

Nothing here calls anybody a fraud. A sign that is serious and not proven waits for a person: that
is what `review` says. What people decided about signs stays in their own browser or private page.
"""

from collections.abc import Iterable
from datetime import date, datetime, timedelta
from typing import Literal, get_args

from pydantic import AwareDatetime, BaseModel, ConfigDict

from ntintel.credibility import PROTECTION, RULES
from ntintel.dataset import Credibility, Risk, Supplier
from ntintel.grade import protected, value_of
from ntintel.history import Change
from ntintel.opportunities import Opportunity
from ntintel.rules import rules
from ntintel.sites import Sites

Category = Literal["confirmed_fact", "verified_complaint", "allegation", "automated_indicator"]
CATEGORIES: tuple[Category, ...] = get_args(Category)
# What buyers say of one another's orders, and never a register or the shop itself.
COMPLAINTS = {
    "allocations_cut",
    "cancels_paid_orders",
    "cancelled_preorder",
    "complaints_unanswered",
    "preorders_cancelled",
    "recent_delivery_complaints",
    "recent_decline",
    "refund_not_paid",
    "undelivered_orders",
    "payment_switch",
}
TOPICS = {  # themes of reviews that speak of the same thing as a complaint
    "allocations_cut": {"allocation", "preorder"},
    "cancels_paid_orders": {"cancellation", "preorder"},
    "cancelled_preorder": {"preorder", "cancellation", "allocation"},
    "preorders_cancelled": {"preorder", "cancellation", "allocation"},
    "recent_delivery_complaints": {"delivery", "international"},
    "refund_not_paid": {"refund"},
    "undelivered_orders": {"delivery", "international", "preorder"},
}
FAILED_CHECKS = {"phishing_lists": 5, "https_certificate": 4, "scam_reports": 4, "lookalike": 3}


class Signal(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str
    category: Category
    severity: int  # 1 to 5
    text: str | None = None
    text_he: str | None = None
    value: str | None = None
    url: str | None = None
    at: AwareDatetime | None = None
    review: bool = False  # serious, and not proven: a person should look


def signals(
    supplier: Supplier,
    record: Credibility | None,
    offers: Iterable[Opportunity],
    changes: Iterable[Change],
    sites: Sites | None,
    now: datetime,
) -> list[Signal]:
    """The most serious first. `changes` are those of this supplier."""
    found = [*_recorded(supplier, record), *_worked_out(supplier, record, offers, changes, now)]
    found += _site(supplier, sites)
    known = {s.id for s in found if s.category != "automated_indicator"}
    # A person already wrote down what the program would only suspect.
    same = {"young_domain": "new_domain", "unprotected_payment": "irreversible_payment_only"}
    found = [s for s in found if s.category != "automated_indicator" or same.get(s.id) not in known]
    least = rules().risks.review_from_severity
    for signal in found:
        open_ = signal.category in ("allegation", "automated_indicator")
        signal.review = open_ and signal.severity >= least
    return sorted(found, key=lambda s: (-s.severity, CATEGORIES.index(s.category), s.id))


def _recorded(supplier: Supplier, record: Credibility | None) -> Iterable[Signal]:
    for risk in [*supplier.risks, *(record.risks if record else [])]:
        if risk.rule in RULES["price_rules"]:
            continue  # An expensive shop is not a dangerous one.
        yield Signal(
            id=risk.rule,
            category=_category(risk, record),
            severity=risk.severity,
            text=risk.text,
            text_he=risk.text_he,
            url=str(risk.url),
            at=risk.checked_at,
        )


def _category(risk: Risk, record: Credibility | None) -> Category:
    if risk.kind != "third_party_report":
        return "confirmed_fact"
    if risk.rule == "new_domain":  # from a public register of addresses
        return "confirmed_fact"
    if risk.rule not in COMPLAINTS:
        return "allegation"
    about = TOPICS.get(risk.rule)
    several = any(
        theme.reports == "several"
        and theme.direction == "negative"
        and (about is None or theme.topic in about)
        for page in (record.reviews if record else [])
        for theme in page.themes
    )
    return "verified_complaint" if several else "allegation"


def _worked_out(
    supplier: Supplier,
    record: Credibility | None,
    offers: Iterable[Opportunity],
    changes: Iterable[Change],
    now: datetime,
) -> Iterable[Signal]:
    limits, today = rules().risks, now.date()

    def sign(name: str, severity: int, **about) -> Signal:
        return Signal(id=name, category="automated_indicator", severity=severity, **about)

    if since := _domain(record):
        day, url, at = since
        if (today - day).days < limits.young_domain_days:
            yield sign("young_domain", 2, value=day.isoformat(), url=url, at=at)
    if protected(supplier) is False:
        proof = supplier.payments[0].evidence if supplier.payments else None
        url, at = (str(proof.url), proof.checked_at) if proof else (None, None)
        yield sign("unprotected_payment", 3, url=url, at=at)
    policies = {t.topic for t in supplier.terms} | {link.kind for link in supplier.links}
    if record and not policies & {"refund", "refund_policy", "cancellation"}:
        yield sign("refund_terms_unread", 1, at=record.checked_at)  # by us: the shop may have some
    for page in record.reviews if record else []:
        share = page.one_star_percent or 0
        if page.count >= limits.one_star_least and share >= limits.one_star_percent:
            yield sign("many_one_star", 3, value=str(share), url=str(page.url), at=page.checked_at)
            break
    for item in offers:
        worth = value_of(item)
        if item.tier != "expired" and worth is not None and worth <= limits.price_too_low:
            yield sign("price_far_below", 3, value=f"{worth:g}", url=item.url, at=item.verified_at)
            break
    # Research adds methods as it finds them, which is no change at the shop. A lost one may be.
    lately = timedelta(days=limits.term_change_days)
    for change in changes:
        if change.field != "payments" or now - change.at > lately:
            continue
        lost = _safe_ways(change.before) - _safe_ways(change.after)
        if lost and protected(supplier) is not True:
            value = ", ".join(sorted(lost))
            yield sign("safe_payment_gone", 3, value=value, url=change.url, at=change.at)
            break


def _safe_ways(listed: str | None) -> set[str]:
    names = {name.strip() for name in (listed or "").split(",")}
    return {name for name in names if PROTECTION.get(name, 0) > 0}


def _domain(record: Credibility | None) -> tuple[date, str, datetime] | None:
    known = [f for f in (record.findings if record else []) if f.topic == "domain" and f.since]
    if not known:
        return None
    first = min(known, key=lambda f: f.since or date.max)
    assert first.since
    return first.since, str(first.url), first.checked_at


def _site(supplier: Supplier, sites: Sites | None) -> Iterable[Signal]:
    seen = sites.suppliers.get(supplier.id) if sites else None
    for check in seen.checks if seen else []:
        if check.id in FAILED_CHECKS and check.result == "failed":
            yield Signal(
                id=f"site_{check.id}",
                category="automated_indicator",
                severity=FAILED_CHECKS[check.id],
                text=check.text,
                text_he=check.text_he,
                url=check.url,
                at=check.checked_at,
            )
