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

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from ntintel.credibility import PROTECTION, RULES, is_protected, is_recent, ways_to_pay
from ntintel.dataset import INDEPENDENT, Credibility, ReviewTheme, Risk, Supplier
from ntintel.games import GAME
from ntintel.history import Change
from ntintel.hot import lowest_measure
from ntintel.opportunities import Opportunity
from ntintel.rules import rules
from ntintel.sites import Sites
from ntintel.trust import Flag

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
    "recent_delivery_complaints": {"delivery", "undelivered", "international"},
    "refund_not_paid": {"refund"},
    "undelivered_orders": {"delivery", "undelivered", "international", "preorder"},
}
FAILED_CHECKS = {"phishing_lists": 5, "https_certificate": 4, "scam_reports": 4, "lookalike": 3}
# What the numbers of a review page did, from trust.py. A shop can have a good reason for each.
FLAGS = ("review_burst", "reviews_removed", "one_star_rise")
OF_PAYMENT = {"irreversible_payment_only", "unprotected_payment"}  # ways_to_pay has these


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
    # What buyers wrote of other goods says little of cards.
    other_goods: bool = Field(default=False, exclude_if=lambda value: not value)
    review: bool = False  # serious, and not proven: a person should look


def signals(
    supplier: Supplier,
    record: Credibility | None,
    offers: Iterable[Opportunity],
    changes: Iterable[Change],
    sites: Sites | None,
    now: datetime,
    flags: Iterable[Flag] = (),
) -> list[Signal]:
    """The most serious first. `changes` and `flags` are those of this supplier."""
    found = [*_recorded(supplier, record), *_worked_out(supplier, record, offers, changes, now)]
    found += _site(supplier, sites)
    for flag in flags:
        if flag.kind in FLAGS:
            value = f"{flag.before} → {flag.after}"
            about = {"value": value, "url": flag.url, "at": now}
            found.append(Signal(id=flag.kind, category="automated_indicator", severity=3, **about))
    if lost := _never_came(record, now.date()):
        found.append(lost)
    known = {s.id for s in found if s.category != "automated_indicator"}
    # A person already wrote down what the program would only suspect.
    same = {"young_domain": "new_domain", "unprotected_payment": "irreversible_payment_only"}
    same["orders_never_came"] = "undelivered_orders"
    found = [s for s in found if s.category != "automated_indicator" or same.get(s.id) not in known]
    least = rules().risks.review_from_severity
    for signal in found:
        open_ = signal.category in ("allegation", "automated_indicator")
        signal.review = open_ and signal.severity >= least and not signal.other_goods
    return sorted(found, key=lambda s: (-s.severity, CATEGORIES.index(s.category), s.id))


def serious(
    supplier: Supplier,
    record: Credibility | None,
    sites: Sites | None,
    now: datetime,
    flags: Iterable[Flag] = (),
) -> tuple[str | None, str | None]:
    """The pages of the worst sign that is not cleared up, and of the worst that is certain. The
    first stops every recommendation of the shop, and the second only the highest classes."""
    least = rules().risks.review_from_severity
    open_: str | None = None
    certain: str | None = None
    for signal in signals(supplier, record, (), (), sites, now, flags):
        if signal.severity < least or signal.id in OF_PAYMENT or signal.other_goods:
            continue
        page = signal.url or str(supplier.website or supplier.claims[0].url)
        if signal.category == "confirmed_fact":
            certain = certain or page
        else:
            open_ = open_ or page
    return open_, certain


def _recorded(supplier: Supplier, record: Credibility | None) -> Iterable[Signal]:
    for risk in [*supplier.risks, *(record.risks if record else [])]:
        if risk.rule in RULES["price_rules"]:
            continue  # An expensive shop is not a dangerous one.
        if risk.game not in (None, GAME.id):
            continue
        yield Signal(
            id=risk.rule,
            category=_category(risk, record),
            severity=risk.severity,
            text=risk.text,
            text_he=risk.text_he,
            url=str(risk.url),
            at=risk.checked_at,
            other_goods=_of_other_goods(risk, record),
        )


def _never_came(record: Credibility | None, today: date) -> Signal | None:
    """Several buyers wrote lately that what they paid for never came, and nobody weighed it yet."""
    for page in record.reviews if record else []:
        for theme in page.themes:
            told = (theme.topic, theme.direction, theme.reports)
            if told != ("undelivered", "negative", "several") or theme.cards is False:
                continue
            if is_recent(theme, today):
                about = {"value": theme.latest, "url": str(page.url), "at": page.checked_at}
                about |= {"text": theme.text, "text_he": theme.text_he}
                name = "orders_never_came"
                return Signal(id=name, category="automated_indicator", severity=3, **about)
    return None


def _behind(risk: Risk, record: Credibility | None) -> list[ReviewTheme]:
    """The complaints in the reviews that speak of the same thing as a risk."""
    about = TOPICS.get(risk.rule)
    return [
        theme
        for page in (record.reviews if record else [])
        for theme in page.themes
        if theme.direction == "negative" and (about is None or theme.topic in about)
    ]


def _of_other_goods(risk: Risk, record: Credibility | None) -> bool:
    """Whether every complaint behind it is of other goods than cards."""
    if risk.kind != "third_party_report" or risk.rule not in COMPLAINTS or risk.rule not in TOPICS:
        return False
    themes = _behind(risk, record)
    return bool(themes) and all(theme.cards is False for theme in themes)


def _category(risk: Risk, record: Credibility | None) -> Category:
    if risk.kind != "third_party_report":
        return "confirmed_fact"
    if risk.rule == "new_domain":  # from a public register of addresses
        return "confirmed_fact"
    if risk.rule not in COMPLAINTS:
        return "allegation"
    several = any(theme.reports == "several" for theme in _behind(risk, record))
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
        said = [f for f in record.findings if f.topic == "trading" and f.since] if record else []
        # Whoever takes over a known name, or makes one up, has an old story and a new address.
        if said and not any(f.kind in INDEPENDENT for f in said):
            first = min(said, key=lambda f: f.since or day)
            if first.since and (day - first.since).days > 365 * limits.age_gap_years:
                about = {"value": first.since.isoformat(), "url": str(first.url)}
                yield sign("age_not_shown", 3, at=first.checked_at, **about)
        if (today - day).days < limits.young_domain_days:
            yield sign("young_domain", 2, value=day.isoformat(), url=url, at=at)
    safe = is_protected(ways_to_pay(supplier, record))
    if safe is False:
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
        if item.tier != "expired" and "price_too_low" in item.gates:
            fall = item.prices.fall
            low = [lowest_measure(item), fall.percent if fall and not fall.cleared else None]
            value = f"{min(p for p in low if p is not None):g}"
            yield sign("price_far_below", 3, value=value, url=item.url, at=item.verified_at)
            break
    # Research adds methods as it finds them, which is no change at the shop. A lost one may be.
    lately = timedelta(days=limits.term_change_days)
    for change in changes:
        if change.field != "payments" or now - change.at > lately:
            continue
        lost = _safe_ways(change.before) - _safe_ways(change.after)
        if lost and safe is not True:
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
    checks = {c.id: c for c in seen.checks} if seen else {}
    named = checks.get("official_address")
    for check in checks.values():
        if check.id == "lookalike" and named and named.result == "passed":
            continue  # Two real shops with names alike: this address was proven to be its own.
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
