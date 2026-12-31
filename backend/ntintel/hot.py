"""What makes an offer hot: the checks it must pass, what it is compared with, and why.

A score alone never makes an offer hot. Every check has to pass first, and each says plainly
whether it passed, failed, or could not be settled. Missing evidence is not held against anyone's
name, but it keeps an offer from being called hot. No network and no database here.
"""

from collections.abc import Iterable
from datetime import date, datetime, timedelta
from typing import TYPE_CHECKING, Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from ntintel.allocation import PROVEN, Reason
from ntintel.checkout import LISTING
from ntintel.connectors import OPEN
from ntintel.credibility import counted, order_reviews
from ntintel.dataset import Credibility, Supplier
from ntintel.msrp import AT
from ntintel.rules import rules

if TYPE_CHECKING:
    from ntintel.agent import Thresholds
    from ntintel.opportunities import Opportunity, Rating

CheckId = Literal[
    "supplier",  # who runs the shop
    "credibility",
    "reviews",
    "listing",
    "availability",
    "price",
    "msrp",
    "attractive",
    "israel",
    "risk",
    "recent",
]
Route = Literal["direct", "us_forwarding", "none", "unknown"]
SHIPPING_PROOF = timedelta(days=30)  # an older look at the shipping page proves nothing today
PRICE_NEWS = timedelta(days=7)
MANY = 6  # boxes; from here a quantity is worth a word
SEALED = ("booster_box", "booster_case")
CREDIBLE_SHOP = 70  # the least credibility for a message about a good price
FAR_BELOW = -20  # percent from the median that other sellers ask
JUST_READ = timedelta(hours=6)
AHEAD = timedelta(hours=1)  # a clock may be a little fast, but no reading comes from the future
BROKEN = -20  # several recent buyers whose pre-orders were cancelled or never came

BIG_DROP = -10  # percent
# These bar only the highest class: until Bandai publishes a price, for a single deck or pack,
# where nobody read what the shop does when an order is cancelled or has to be returned, and where
# nobody confirmed that the shop will get the goods.
SUPER_ONLY = {"msrp_estimated", "small_unit", "terms_unread", "allocation_unproven"}
UNITS = (*SEALED, "starter_display", "starter_case", "display", "double_case", "blister_case")

# Any of these sends an offer to "needs verification", whatever its price or score.
VERIFY_GATES = {
    "supplier_unknown",
    "supplier_unrated",
    "supplier_low",
    "supplier_high_risk",
    "stale",
    "state_unknown",
    "listing_unconfirmed",
    "price_too_low",
    "stock_before_release",
    "preorders_broken",
    "sign_waits_for_review",
}
# Why no message may recommend anything of a shop, and why none may recommend one offer.
SHOP_DANGERS = {"supplier_high_risk", "preorders_broken", "sign_waits_for_review"}
DANGERS = SHOP_DANGERS | {"payment_unprotected", "price_too_low", "stock_before_release"}


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Check(Model):
    id: CheckId
    passed: bool | None  # None: not known
    url: str | None = None
    at: AwareDatetime | None = None


class Said(Model):
    """A reason or a limitation, for the site to put into words."""

    id: str
    value: float | str | None = None
    url: str | None = None


class Official(Model):
    minor: int
    currency: str
    # calculated: from the official price of another unit. estimate: not Bandai's price at all, but
    # the reference the owner chose for as long as there is none.
    kind: Literal["official", "calculated", "estimate"]
    url: str | None


class Previous(Model):
    minor: int
    at: AwareDatetime  # when the change was noticed
    percent: float


class Comparable(Model):
    """Open offers of other sellers that are credible enough."""

    count: int
    lowest_ils: float
    median_ils: float
    gap: float  # percent from the median


class Stood(Model):
    """The last price of an offer that there was no reason to doubt, and when it was last seen."""

    minor: int
    currency: str
    at: AwareDatetime


class Fall(Model):
    """A price that fell so far that it may be of something else, or a mistake."""

    percent: float
    before: Stood
    minor: int  # what it fell to
    currency: str
    since: AwareDatetime
    # What ended the doubt: enough other shops, time, or a person who saw it in the cart.
    cleared: Literal["shops", "time", "person"] | None = None
    cleared_at: AwareDatetime | None = None


class PerPiece(Model):
    """The price of one box, blister or deck, beside what other shops ask for the same one, in any
    package. Only fresh prices of credible shops are in it."""

    piece: str
    count: int  # pieces in this package
    ils: float
    sellers: int
    lowest_ils: float | None = None
    median_ils: float | None = None
    # Percent from the median, once enough sellers are known. None as well where it would be good
    # news that rests on a number of pieces which only one source gives.
    gap: float | None = None


class Landed(Model):
    """What is known of the cost at the door in Israel."""

    goods_ils: float
    shipping_ils: float | None
    unknown: list[Literal["shipping", "payment_fee", "taxes"]]


class Prices(Model):
    msrp: Official | None = None
    estimate: Official | None = None  # only where there is no official price
    estimate_premium: float | None = None  # percent above the estimate
    multiplier: float | None = None
    previous: Previous | None = None
    stood: Stood | None = Field(default=None, exclude_if=lambda value: value is None)
    fall: Fall | None = Field(default=None, exclude_if=lambda value: value is None)
    # When a person saw this very price in the shop's cart, or the shop confirmed it.
    checked_at: AwareDatetime | None = Field(default=None, exclude_if=lambda value: value is None)
    lowest_minor: int | None = None  # that was seen so far, in the same currency
    comparable: Comparable | None = None
    per_piece: PerPiece | None = None
    landed: Landed | None = None


class Reviews(Model):
    rating: float  # out of 5
    count: int
    url: str  # the page with the most reviews
    at: AwareDatetime
    # Of these, how many can be of orders at the shop itself. None in an older file.
    orders: int | None = None


class Doubt(Model):
    """What the shop's title says against our record of the listing. Ids as in identity.py."""

    id: str
    value: str | None = None


class Listed(Model):
    """What the title says is sold, and whether its price is the price of that."""

    confidence: Literal["certain", "likely", "possible", "none"]
    comparable: bool
    warnings: list[Doubt]


class TierChange(Model):
    at: AwareDatetime
    before: str
    after: str
    because: list[str]  # gates, or "score"


def premium_of(item: "Opportunity") -> float | None:
    """Percent above the official price, or above the estimate where there is none."""
    return item.premium if item.prices.msrp else item.prices.estimate_premium


def value_of(item: "Opportunity") -> float | None:
    """Percent from the reference price, or else from what other credible shops ask."""
    if (above := premium_of(item)) is not None:
        return above
    piece = item.prices.per_piece
    return piece.gap if piece else None


def lowest_measure(item: "Opportunity") -> float | None:
    """Percent from what the price is furthest below: the reference, or what other shops ask. A
    price near the reference is explained by it, however much more the others ask."""
    above, piece = premium_of(item), item.prices.per_piece
    if above is not None and above >= BIG_DROP:
        return above
    known = [above, item.market_gap, piece.gap if piece else None]
    return min((percent for percent in known if percent is not None), default=None)


def too_low(percent: float | None) -> bool:
    """So far below that it is more likely one pack, a deposit or a mistake than a bargain. That
    holds at the best of shops, so a person looks first."""
    return percent is not None and percent <= rules().grades.far_below


def fell(item: "Opportunity") -> bool:
    """The offer itself cost far more until lately, and nothing has explained that yet."""
    return item.prices.fall is not None and item.prices.fall.cleared is None


def implausible(item: "Opportunity") -> bool:
    return not item.prices.checked_at and (fell(item) or too_low(lowest_measure(item)))


def read_reviews(record: Credibility | None, today: date) -> Reviews | None:
    """The review pages that count, as one, each weighing as much as it has reviews."""
    pages = counted(record, today)
    if not pages:
        return None
    count = sum(r.count for r in pages)
    rating = sum(r.rating / r.scale * 5 * r.count for r in pages) / count
    main = max(pages, key=lambda r: r.count)
    return Reviews(
        rating=round(rating, 2),
        count=count,
        url=str(main.url),
        at=main.checked_at,
        orders=order_reviews(record, today),
    )


def route(item: "Opportunity") -> Route:
    if item.ships_to_israel == "confirmed":
        return "direct"
    if item.to_warehouse:
        return "us_forwarding"
    return "none" if item.ships_to_israel == "no" else "unknown"


def broken_promises(item: "Opportunity") -> Reason | None:
    """What buyers wrote of earlier pre-orders that were cut, cancelled or never came."""
    found = item.allocation.reasons if item.allocation else []
    return next((r for r in found if r.id == "past_broken"), None)


def refused(item: "Opportunity", now: datetime) -> bool:
    """The page says that orders are open, and a newer look at the cart says they are not."""
    return (
        item.purchase is not None
        and item.purchase.stage == "listed"
        and item.state in OPEN
        and now - item.verified_at <= LISTING
    )


def good_price(item: "Opportunity", limits: "Thresholds", now: datetime) -> bool:
    """Worth a message to the owner: a box or a case that can be ordered now, at a credible shop
    that reaches them, near the reference price or far below what the others ask. Unlike a hot offer
    it needs neither many reviews nor a high score, so it is never called hot."""
    above, gap = premium_of(item), item.market_gap
    cheap = above is not None and above <= limits.max_premium
    cheap = cheap or (gap is not None and gap <= FAR_BELOW)
    return (
        cheap
        and item.origin == "offer"
        and item.unit in SEALED
        and item.price_minor is not None
        and comparable(item)
        and item.state in OPEN
        and not refused(item, now)
        and now - item.verified_at <= JUST_READ
        and (item.credibility or 0) >= CREDIBLE_SHOP
        and not (DANGERS | {"payment_unknown"}) & {*item.gates}
        and (item.ships_to_israel == "confirmed" or item.to_warehouse)
    )


def comparable(item: "Opportunity") -> bool:
    """A deposit, or the price of what may be another package, is measured against nothing."""
    return item.price_kind == "full" and (item.identity is None or item.identity.comparable)


def run_checks(
    item: "Opportunity",
    supplier: Supplier | None,
    rating: "Rating | None",
    limits: "Thresholds",
    now: datetime,
) -> tuple[list[Check], list[str]]:
    """Every check, and the names of what stands in the way."""
    checks: list[Check] = []
    gates: list[str] = []

    def check(
        name: CheckId,
        passed: bool | None,
        gate: str,
        url: object = None,
        at: datetime | None = None,
    ) -> None:
        checks.append(Check(id=name, passed=passed, url=str(url) if url else None, at=at))
        if not passed:
            gates.append(gate)

    identity = rating.identity if rating else None
    if supplier is None:
        check("supplier", None, "supplier_unknown")
    else:
        # A little evidence is still too little, which is not the same as evidence against.
        known = None if identity is None or 0 < identity < 0.6 else identity >= 0.6
        check("supplier", known, "identity_unverified", supplier.website)
    score = item.credibility
    if supplier is None:
        checks.append(Check(id="credibility", passed=None))
    else:
        enough = None if score is None else score >= limits.min_credibility
        check("credibility", enough, "supplier_unrated" if score is None else "supplier_low")

    seen = item.reviews
    if seen is None:
        check("reviews", None, "no_reviews")
    elif (seen.count if seen.orders is None else seen.orders) < limits.min_reviews:
        check("reviews", None, "few_reviews", seen.url, seen.at)
    else:
        good = seen.rating >= limits.min_rating
        check("reviews", good, "weak_reviews", seen.url, seen.at)

    # A listing in the shop itself exists. A post is hearsay until something else confirms it.
    exists = True if item.origin == "offer" or item.status != "unverified" else None
    check("listing", exists, "listing_unconfirmed", item.url, item.verified_at)
    if item.state == "unknown":
        check("availability", None, "state_unknown", item.url, item.verified_at)
    else:
        ready = item.state in OPEN and not refused(item, now)
        check("availability", ready, "not_orderable", item.url, item.verified_at)
    alike = comparable(item)
    if item.price_minor and not alike:
        check("price", False, "not_comparable", item.url, item.verified_at)
    else:
        check("price", True if item.price_minor else None, "no_price", item.url, item.verified_at)

    measure = item.prices.msrp or item.prices.estimate
    if not alike:
        checks.append(Check(id="msrp", passed=None))
    elif measure is item.prices.msrp or limits.estimate_allows == "interesting":
        passed = True if item.prices.msrp else None
        check("msrp", passed, "no_msrp", measure.url if measure else None)
    else:
        checks.append(Check(id="msrp", passed=True, url=measure.url if measure else None))
        if limits.estimate_allows == "hot":
            gates.append("msrp_estimated")
    if measure is None or not item.price_minor:  # "no_msrp" or "no_price" says it already.
        checks.append(Check(id="attractive", passed=None))
    else:
        above = premium_of(item)
        near = None if above is None else above <= limits.max_premium
        gate = "price_unmeasured" if near is None else "not_attractive"
        check("attractive", near, gate, measure.url)

    if implausible(item):
        gates.append("price_too_low")

    _israel(check, item, supplier, now)
    bad = supplier is not None and supplier.status in ("high_risk", "blacklisted")
    if bad or (rating and rating.severe):
        check("risk", False, "supplier_high_risk", rating.severe if rating else None)
    elif supplier is not None and rating and rating.researched:
        check("risk", True, "")
    elif supplier is not None:
        check("risk", None, "risk_unchecked")
    else:
        checks.append(Check(id="risk", passed=None))

    age = now - item.verified_at
    recent = -AHEAD <= age <= timedelta(hours=limits.max_age_hours)
    gone_stale = age < -AHEAD or age > timedelta(days=limits.stale_days)
    check("recent", recent, "stale" if gone_stale else "not_recent", item.url, item.verified_at)
    past = broken_promises(item)
    if past and past.effect <= BROKEN:
        gates.append("preorders_broken")
    if rating and rating.sign:
        gates.append("sign_waits_for_review")
    if rating and rating.harsh:
        gates.append("risk_on_record")
    if rating and rating.unkept:
        gates.append("fulfilment_weak")
    if item.protected is not True:
        gates.append("payment_unprotected" if item.protected is False else "payment_unknown")
    if item.origin == "offer" and item.identity is None:
        gates.append("identity_unchecked")
    elif item.identity and item.identity.confidence == "none":
        gates.append("identity_unproven")
    gates += _allocation_gates(item)
    if item.unit not in UNITS:
        gates.append("small_unit")
    if supplier is not None and not {t.topic for t in supplier.terms} & {"refund", "cancellation"}:
        gates.append("terms_unread")
    if item.coverage < limits.min_coverage:
        gates.append("low_coverage")
    return checks, gates


def _allocation_gates(item: "Opportunity") -> list[str]:
    """What is not known of goods that nobody has in hand yet."""
    found = item.allocation
    if found and any(r.id == "stock_before_release" for r in found.reasons):
        return ["stock_before_release"]
    if found is None:
        return [] if item.state == "in_stock" else ["allocation_low"]
    if found.kind in PROVEN and found.level != "low":
        return []
    # Medium is where the store at least expects the goods, or kept its word before.
    return ["allocation_unproven" if found.level in ("high", "medium") else "allocation_low"]


def _israel(check, item: "Opportunity", supplier: Supplier | None, now: datetime) -> None:
    proof = supplier.shipping.evidence[-1] if supplier and supplier.shipping.evidence else None
    about = (proof.url, proof.checked_at) if proof else (None, None)
    if item.ships_to_israel == "confirmed":
        recent = proof is not None and now - proof.checked_at <= SHIPPING_PROOF
        proven = recent and supplier is not None and not supplier.shipping.reverify
        check("israel", proven or None, "israel_old_proof", *about)
    elif item.ships_to_israel in ("no", "forwarder"):
        check("israel", False, "israel_no", *about)
    else:
        check("israel", None, "israel_unconfirmed", *about)


def classify(item: "Opportunity", limits: "Thresholds") -> str:
    """The tier of an offer that is still open."""
    gates = set(item.gates)
    if VERIFY_GATES & gates:
        return "needs_verification"
    if "low_coverage" in gates:
        return "standard"
    if not gates and item.score >= limits.super_hot:
        return "super_hot"
    gates -= SUPER_ONLY
    if not gates and item.score >= limits.hot:
        return "hot"
    abroad = {"israel_no", "israel_unconfirmed", "israel_old_proof"}
    if gates and gates <= abroad and item.route == "us_forwarding" and item.score >= limits.hot:
        return "hot_forwarding"
    if "not_orderable" in gates or premium_of(item) is None:
        # Where no reference is known, nobody knows that the price is good. Other shops may all
        # ask too much.
        return "standard"
    return "interesting" if item.score >= limits.interesting else "standard"


def measured(item: "Opportunity") -> bool:
    """Its price was set against a reference, or against what enough other shops ask."""
    piece = item.prices.per_piece
    return premium_of(item) is not None or (piece is not None and piece.gap is not None)


def boosts(item: "Opportunity", supplier: Supplier | None) -> list[str]:
    """What puts an offer before others of its class."""
    drop = item.prices.previous.percent if item.prices.previous else 0
    found = {
        "sealed_case": (item.unit or "").endswith("_case"),
        "several_cases": (item.unit or "").endswith("_case") and (item.quantity or 0) > 1,
        "wholesale": supplier is not None
        and (bool(supplier.wholesale) or supplier.kind in ("distributor", "wholesaler")),
        "paypal": bool(item.paypal),
        "bandai_shop": supplier is not None and len(supplier.bandai_games) > 0,
        "price_drop": drop <= BIG_DROP and "price_too_low" not in item.gates,
    }
    return [name for name, true in found.items() if true]


def is_promising(item: "Opportunity", limits: "Thresholds") -> bool:
    """Worth the work of verifying. Cheap means near Bandai's price: being below sellers who all
    ask far more proves nothing, so without a reference price nothing is called promising."""
    return (
        item.tier == "needs_verification"
        and item.state in (*OPEN, "unknown")
        and (above := premium_of(item)) is not None
        and above <= limits.max_premium
        and not (SHOP_DANGERS | {"price_too_low", "stock_before_release"}) & {*item.gates}
    )


def promised(item: "Opportunity") -> bool:
    """The store or its distributor says that these goods were allocated."""
    found = item.allocation
    return found is not None and found.kind in PROVEN and found.kind != "in_hand"


def holds(item: "Opportunity") -> bool:
    """The number on the page is of goods that exist or were allocated, and not only advertised."""
    return item.allocation is not None and item.allocation.kind in PROVEN


def _doubts(item: "Opportunity") -> list[Said]:
    """Why the goods may not come, or not all of them."""
    found = item.allocation
    if found is None:
        early = item.state in ("preorder", "interest_list", "announced")
        return [Said(id="allocation_unknown")] if early else []
    said = {r.id: r for r in found.reasons}
    doubts: list[Said] = []
    if found.confidence is None:
        doubts.append(Said(id="allocation_unknown"))
    elif found.kind not in PROVEN:
        basis = found.reasons[0].url
        doubts.append(Said(id="allocation_unconfirmed", value=found.confidence, url=basis))
    names = {
        "reducible": "allocation_terms",
        "stock_before_release": "stock_before_release",
        "past_broken": "preorders_broken",
    }
    doubts += [Said(id=name, url=said[r].url) for r, name in names.items() if r in said]
    return doubts


def explain(
    item: "Opportunity", supplier: Supplier | None, limits: "Thresholds", now: datetime
) -> tuple[list[Said], list[Said]]:
    """What speaks for an offer, and what a buyer must know before paying."""
    why: list[Said] = []
    but: list[Said] = []
    prices, seen = item.prices, item.reviews
    above, measure = premium_of(item), prices.msrp or prices.estimate
    if "price_too_low" in item.gates:
        low = prices.fall if fell(item) else None
        but.append(
            Said(id="price_fell_far", value=abs(low.percent), url=item.url)
            if low
            else Said(id="price_too_low", url=item.url)
        )
    elif above is not None and measure:
        # Never the same words for Bandai's price and for our estimate of it.
        name, url = "msrp" if prices.msrp else "estimate", measure.url
        if above < -AT:
            why.append(Said(id=f"below_{name}", value=abs(above), url=url))
        elif above <= AT:
            why.append(Said(id=f"at_{name}", url=url))
        elif above <= limits.max_premium:
            why.append(Said(id=f"near_{name}", value=above, url=url))
        else:
            but.append(Said(id=f"above_{name}", value=above, url=url))
    if item.price_kind == "deposit":
        but.append(Said(id="price_is_deposit", url=item.url))
    if item.identity and not item.identity.comparable:
        but.append(Said(id="listing_mismatch", url=item.url))
    elif item.identity and item.identity.warnings:
        but.append(Said(id="listing_unclear", url=item.url))
    if item.price_minor and comparable(item) and not prices.msrp:
        but.append(Said(id="msrp_estimated" if prices.estimate else "msrp_unknown"))
    if prices.previous and now - prices.previous.at <= PRICE_NEWS:
        moved = Said(id="price_drop", value=abs(prices.previous.percent), url=item.url)
        if prices.previous.percent < 0:
            if "price_too_low" not in item.gates:
                why.append(moved)
        else:
            but.append(moved.model_copy(update={"id": "price_rise"}))
    if prices.fall and prices.fall.cleared:
        about = abs(prices.fall.percent)
        but.append(Said(id=f"fall_cleared_{prices.fall.cleared}", value=about, url=item.url))
    if prices.comparable and prices.landed and "price_too_low" not in item.gates:
        if prices.landed.goods_ils < prices.comparable.lowest_ils:
            why.append(Said(id="lowest_credible", value=prices.comparable.count))
    if item.credibility is not None and item.credibility >= limits.min_credibility:
        why.append(Said(id="credible", value=item.credibility))
    if seen and seen.count >= limits.min_reviews and seen.rating >= limits.min_rating:
        why.append(Said(id="good_reviews", value=seen.rating, url=seen.url))
    if item.route == "direct":
        proof = next((c for c in item.checks if c.id == "israel"), None)
        why.append(Said(id="ships_to_israel", url=proof.url if proof else None))
    bought = item.purchase
    if bought and bought.stage in ("checkout", "shipping"):
        # How far a person got in the shop, up to payment. "shipping" includes the cart.
        why.append(Said(id=f"{bought.stage}_verified", url=item.url))
    if item.state == "in_stock":
        why.append(Said(id="in_stock", url=item.url))
    if item.unit == "booster_case":
        why.append(Said(id="sealed_case"))
    if promised(item) and item.allocation:
        why.append(Said(id="allocation_confirmed", url=item.allocation.reasons[0].url))
    if item.quantity and item.quantity >= MANY and holds(item):
        why.append(Said(id="quantity", value=item.quantity, url=item.url))
    if item.paypal:
        why.append(Said(id="paypal"))

    if refused(item, now):
        but.append(Said(id="cart_refused", url=item.url))
    elif bought and bought.stage == "available":
        but.append(Said(id="checkout_unverified", url=item.url))
    if item.route == "us_forwarding":
        but.append(Said(id="forwarding_only"))
    if prices.landed is None or prices.landed.shipping_ils is None:
        but.append(Said(id="shipping_cost_unknown"))
    said = {t.topic: t for t in supplier.terms} if supplier else {}
    if seen is None or seen.orders == 0:
        # Ratings of a place that people visit say nothing about what it sends.
        but.append(Said(id="no_reviews" if seen is None else "no_order_reviews"))
    but += _doubts(item)
    if item.deposit_minor:
        but.append(Said(id="deposit", value=item.deposit_minor, url=item.url))
    elif "deposit" in said:
        but.append(Said(id="deposit_terms", url=str(said["deposit"].url)))
    if "cancellation" in said:
        but.append(Said(id="cancellation_terms", url=str(said["cancellation"].url)))
    if supplier and "refund" not in said:
        but.append(Said(id="refund_unknown"))
    if item.protected is False:  # It comes first, because a card shows only a few.
        but.insert(0, Said(id="no_protected_payment", url=item.url))
    elif item.paypal is False:
        but.append(Said(id="no_paypal"))
    elif item.paypal is None:
        but.append(Said(id="paypal_unknown"))
    if item.max_per_customer:
        but.append(Said(id="limit_per_customer", value=item.max_per_customer, url=item.url))
    if item.deadline:
        but.append(Said(id="deadline", value=item.deadline.isoformat(), url=item.url))
    if item.conflicts:
        but.append(Said(id="sources_disagree"))
    but += [Said(id=f, url=item.url) for f in item.flags if f == "unreachable"]
    return why, but


def tier_change(
    before: str, was: Iterable[str], item: "Opportunity", now: datetime
) -> TierChange | None:
    if before == item.tier:
        return None
    was, gates = set(was), set(item.gates)
    # Whatever now stands in the way, or no longer does. Otherwise only the score moved.
    because = [g for g in item.gates if g not in was] or sorted(was - gates)
    if item.tier == "expired":
        because = ["not_orderable" if item.state == "sold_out" else "deadline"]
    return TierChange(at=now, before=before, after=item.tier, because=because or ["score"])
