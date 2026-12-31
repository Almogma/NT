"""What no offer may reach, whatever is good about it, and that nothing gains from being unknown."""

import itertools
import re
from datetime import timedelta
from pathlib import Path
from typing import get_args

import pytest
from test_daily import NOW, RATES, edit_offer, make_settings
from test_hot import MSRP, SURE, TITLE, allocated, data, edit, official, rank, reviewed, ship, shop  # noqa: F401

from ntintel import hot, opportunities
from ntintel.agent import Thresholds
from ntintel.dataset import Money, Payment, Risk, read_dataset
from ntintel.grade import GRADES, grade
from ntintel.hot import DANGERS, good_price
from ntintel.opportunities import TIERS, Ranking, Rating
from ntintel.rules import rules

KEY = ("nosolomerch", "nt-01-en", "booster_box")
CHECK_IDS, FACTORS = get_args(hot.CheckId), opportunities.FACTORS
BEST = ("critical", "exceptional", "strong")
WEB = Path(__file__).parents[2] / "frontend/src"


@pytest.fixture(scope="module")
def alone(data):  # noqa: F811
    """The perfect offer without the others, which makes a pass fast."""
    own = [o for o in data.offers if (o.supplier, o.product, o.unit) == KEY]
    return data.model_copy(update={"offers": own, "posts": []})


def rated(score=92, **about) -> dict:
    fields = {"identity": 1.0, "researched": True, **about}
    return {"ratings": {"nosolomerch": Rating(score, "x", **fields)}}


NUMBERED = "https://nosolomerch.com/5383"  # an address that does not name the product


def cheap(item) -> bool:
    return good_price(item, Thresholds(), NOW)


def priced(data, amount):  # noqa: F811
    return edit_offer(data, price=Money(amount=amount, currency="EUR"))


# ---------- A price that is too low ----------


@pytest.mark.parametrize("score", [70, 92, 99])
@pytest.mark.parametrize("below", [40, 41, 60, 90])
def test_a_price_nobody_should_believe_is_held_at_every_shop(alone, score, below):
    item, _ = rank(priced(alone, MSRP * (100 - below) / 100), **rated(score))
    assert item.tier == "needs_verification" and "price_too_low" in item.gates
    assert item.grade == "insufficient_evidence" and "price_too_low" in item.grade_because
    assert next(f for f in item.factors if f.id == "price").earned is None
    assert not item.promising and not cheap(item)
    assert "price_too_low" in {s.id for s in item.limits}
    assert "lowest_credible" not in {s.id for s in item.reasons}


def test_a_low_price_that_can_be_true_passes(alone):
    item, _ = rank(priced(alone, MSRP * 0.61))
    assert item.tier == "super_hot" and cheap(item)


def test_a_price_that_is_too_low_makes_no_market(data):  # noqa: F811
    """One pack listed as a box must not make every honest box look dear."""
    others = [o for o in data.offers if (o.product, o.unit) == KEY[1:] and o.price]
    odd = next(o for o in others if o.supplier not in ("nosolomerch",))
    cheap = {"price": Money(amount=4, currency="EUR")}
    ratings = {"ratings": SURE | {odd.supplier: Rating(90, "x", identity=1.0, researched=True)}}
    before, _ = rank(edit(data, "offers", lambda o: o is odd, price=None), **ratings)
    after, _ = rank(edit(data, "offers", lambda o: o is odd, **cheap), **ratings)
    assert after.market_gap == before.market_gap
    assert after.prices.per_piece == before.prices.per_piece


# ---------- Payment ----------


def paid(method: str, **about) -> Payment:
    page = {"url": "https://nosolomerch.com/pay", "checked_at": NOW, "kind": "retailer_page"}
    evidence = {**page, "text": "Said.", "text_he": "נאמר."}
    return Payment.model_validate({"method": method, "evidence": evidence, **about})


UNPROTECTED = {
    "only a transfer": lambda d: shop(d, payments=[paid("bank_transfer")], accepts_paypal=False),
    "PayPal only for other items": lambda d: edit_offer(d, payments=["bank_transfer", "crypto"]),
    "PayPal only for goods in hand": lambda d: shop(
        d,
        payments=[paid("paypal", preorders=False), paid("bank_transfer")],
        accepts_paypal=True,
    ),
    "a page says so": lambda d: edit(
        d,
        "credibility",
        lambda c: c.supplier == "nosolomerch",
        risks=[signed("irreversible_payment_only", 3, "retailer_page")],
    ),
}


def signed(rule: str, severity: int, kind="third_party_report", **about) -> Risk:
    page = {"url": "https://page.test/", "checked_at": NOW, "text": "Said.", "text_he": "נאמר."}
    return Risk(rule=rule, severity=severity, kind=kind, **page, **about)


@pytest.mark.parametrize("how", UNPROTECTED)
def test_money_that_cannot_come_back_is_never_hot_and_never_a_deal(alone, how):
    item, _ = rank(UNPROTECTED[how](alone))
    assert (item.protected, item.paypal) == (False, False)
    assert "payment_unprotected" in item.gates
    assert item.tier not in opportunities.HOT and item.grade not in BEST
    assert not cheap(item)
    assert "paypal" not in {s.id for s in item.reasons}
    assert item.limits[0].id == "no_protected_payment"
    # The owner still sees it at a reliable shop, and at any other it is a risk.
    assert item.grade == "interesting"
    assert rank(UNPROTECTED[how](alone), **rated(65))[0].grade == "high_risk"


def test_what_is_known_of_other_shops_payment_stays_with_them(alone):
    item, _ = rank(edit_offer(alone, payments=["paypal"]))
    assert (item.protected, item.paypal, item.tier) == (True, True, "super_hot")
    unknown, _ = rank(shop(alone, payments=[], accepts_paypal=None))
    assert (unknown.protected, unknown.paypal) == (None, None)
    assert unknown.tier not in opportunities.HOT and unknown.grade not in BEST


def test_an_item_that_its_page_sells_without_paypal_never_says_paypal():
    """On file since December 2026, of shops that take it for everything else."""
    known = read_dataset()
    limited = {f"offer:{o.supplier}/{o.product}/{o.unit}" for o in known.offers if o.payments}
    ratings = {s.id: Rating(90, "x", identity=1.0, researched=True) for s in known.suppliers}
    found = Ranking(known, make_settings(), NOW, rates=RATES, ratings=ratings).rank().items
    bare = [o for o in found if o.id in limited and not o.paypal]
    assert bare
    for item in bare:
        assert "paypal" not in {s.id for s in item.reasons}, item.id
        assert item.tier not in opportunities.HOT and item.grade not in BEST, item.id


# ---------- What stands against a shop ----------


@pytest.mark.parametrize("gate", ["severe", "sign"])
def test_a_serious_sign_stops_every_recommendation(alone, gate):
    item, _ = rank(alone, **rated(**{gate: "https://page.test/"}))
    assert item.tier == "needs_verification" and item.grade not in BEST
    assert not cheap(item) and not item.promising


def test_a_harsh_rule_that_is_certain_bars_only_the_best_classes(alone):
    item, _ = rank(alone, **rated(harsh="https://page.test/"))
    assert "risk_on_record" in item.gates and "sign_waits_for_review" not in item.gates
    assert item.tier == "interesting" and item.grade == "interesting"
    assert cheap(item)


@pytest.mark.parametrize(
    ("gate", "change", "about"),
    [
        ("no_reviews", lambda d: edit(d, "credibility", lambda c: True, reviews=[]), {}),
        ("few_reviews", lambda d: reviewed(d, count=4), {}),
        ("weak_reviews", lambda d: reviewed(d, rating=3.1), {}),
        ("identity_unverified", lambda d: d, rated(identity=None)),
        ("identity_unverified", lambda d: d, rated(identity=0.2)),
        ("risk_unchecked", lambda d: d, rated(researched=False)),
        ("identity_unchecked", lambda d: edit_offer(d, title=None, url=NUMBERED), {}),
        ("stock_before_release", lambda d: edit_offer(d, state="in_stock"), {}),
        ("payment_unknown", lambda d: shop(d, payments=[], accepts_paypal=None), {}),
        ("allocation_low", lambda d: d.model_copy(update={"allocations": []}), {}),
    ],
)
def test_what_nobody_checked_is_not_strong(alone, gate, change, about):
    item, _ = rank(change(alone), **about)
    assert gate in item.gates
    assert item.tier not in opportunities.HOT
    if gate != "allocation_low":  # It has a line and a score of its own beside the grade.
        assert item.grade not in BEST


# Each has a line of its own on the card, and bars only the classes above "strong".
HARMLESS = {"allocation_low", "allocation_unproven", "msrp_estimated", "no_msrp"}
HARMLESS |= {"israel_no", "israel_unconfirmed", "israel_old_proof"}  # the route decides
HARMLESS |= {"small_unit", "terms_unread"}
# The grade asks for these itself, with limits of its own.
MEASURED = {"not_orderable", "not_recent", "not_attractive", "price_unmeasured", "supplier_low"}


def test_every_gate_bars_strong_or_is_named_as_harmless(alone):
    item, _ = rank(alone)
    known = (WEB / "agent.ts").read_text().split("export const TIERS")[0]
    gates = {g for g in re.findall(r'^  "(\w+)",$', known, re.M)} - {*CHECK_IDS, *FACTORS}
    assert len(gates) > 30
    for gate in gates - HARMLESS - MEASURED:
        found, because = grade(item.model_copy(update={"gates": [gate]}), NOW)
        assert found not in BEST and gate in because, gate


def test_ratings_of_the_place_are_no_ratings_of_orders(alone):
    page = next(c for c in alone.credibility if c.supplier == "nosolomerch").reviews[0]
    place = page.model_copy(update={"platform": "google", "basis": None})
    shown = edit(alone, "credibility", lambda c: c.supplier == "nosolomerch", reviews=[place])
    item, _ = rank(shown)
    assert (item.reviews.count, item.reviews.orders) == (300, 0)
    assert "few_reviews" in item.gates and "no_order_reviews" in {s.id for s in item.limits}
    assert item.grade not in BEST


def test_one_limit_of_credibility():
    assert Thresholds().min_credibility == rules().grades.min_credibility == hot.CREDIBLE_SHOP
    assert make_settings().thresholds.min_credibility == hot.CREDIBLE_SHOP


# ---------- Time ----------


def test_a_reading_from_the_future_is_not_fresh(alone):
    soon, _ = rank(edit_offer(alone, checked_at=NOW + timedelta(minutes=30)))
    assert soon.tier == "super_hot"  # two clocks are never quite the same
    late, _ = rank(edit_offer(alone, checked_at=NOW + timedelta(days=30)))
    assert "stale" in late.gates and late.tier == "needs_verification"


# ---------- Tier and grade together ----------

CHANGES = {
    "price 20": lambda d: priced(d, 20),
    "price 195": lambda d: priced(d, 195),
    "no price": lambda d: edit_offer(d, price=None),
    "in stock": lambda d: edit_offer(d, state="in_stock"),
    "announced": lambda d: edit_offer(d, state="announced"),
    "transfer": UNPROTECTED["only a transfer"],
    "high risk": lambda d: shop(d, status="high_risk"),
    "no reviews": lambda d: edit(d, "credibility", lambda c: True, reviews=[]),
    "no way": lambda d: ship(d, "no"),
    "no reference": lambda d: official(d, None, estimates=[]),
    "no allocation": lambda d: d.model_copy(update={"allocations": []}),
    "no title": lambda d: edit_offer(d, title=None, url=NUMBERED),
    "other title": lambda d: edit_offer(d, title=TITLE.replace("Box", "Case")),
    "old": lambda d: edit_offer(d, checked_at=NOW - timedelta(days=8)),
}


def test_a_hot_offer_is_never_one_of_the_worst_grades(alone):
    ratings = [rated(), rated(69), rated(None), rated(sign="https://x.test/"), rated(severe="x")]
    seen = set()
    for pair in [(), *itertools.combinations(CHANGES, 1), *itertools.combinations(CHANGES, 2)]:
        changed = alone
        for name in pair:
            changed = CHANGES[name](changed)
        for about in ratings if len(pair) < 2 else ratings[:1]:
            item, _ = rank(changed, **about)
            seen.add(item.tier)
            if item.tier in opportunities.HOT:
                assert item.grade not in ("high_risk", "insufficient_evidence", "standard"), pair
                assert not DANGERS & {*item.gates}, pair
            if item.grade in BEST:
                assert item.tier in (*opportunities.HOT, "interesting"), pair
    assert {"super_hot", "interesting", "needs_verification"} <= seen


# ---------- Unknown is never good ----------

FORGET = {
    "payment": lambda d: shop(d, payments=[], accepts_paypal=None),
    "terms": lambda d: shop(d, terms=[], links=[]),
    "shipping": lambda d: shop(
        d,
        shipping=ship(d, "not_investigated")
        .suppliers[0]
        .shipping.model_copy(
            update={
                "status": "not_investigated",
                "evidence": [],
                "usa": None,
                "shipmycards": None,
            }
        ),
    ),
    "reviews": lambda d: edit(d, "credibility", lambda c: True, reviews=[]),
    "record": lambda d: d.model_copy(update={"credibility": []}),
    "allocation": lambda d: d.model_copy(update={"allocations": []}),
    "title": lambda d: edit_offer(d, title=None, url=NUMBERED),
    "quantity": lambda d: edit_offer(d, quantity=None),
    "price": lambda d: edit_offer(d, price=None),
    "state": lambda d: edit_offer(d, state="unknown"),
    "reference": lambda d: official(d, None, estimates=[]),
    "score": lambda d: d,
}


def worse(first, second) -> bool:
    """Whether the second is nowhere ahead of the first."""
    order = make_settings()
    place = Ranking(read_dataset(), order, NOW)._place
    return (
        second.score <= first.score
        and second.coverage <= first.coverage
        and TIERS.index(second.tier) >= TIERS.index(first.tier)
        and GRADES.index(second.grade) >= GRADES.index(first.grade)
        and place(second)[:-1] >= place(first)[:-1]
    )


STARTS = {
    "perfect": lambda d: d,
    "dear": lambda d: priced(d, 177),
    "poorly rated": lambda d: reviewed(d, 4.1, 25),
    "through the USA": lambda d: ship(d, "no"),
    "no protection": UNPROTECTED["only a transfer"],
}


@pytest.mark.parametrize("start", STARTS)
def test_an_offer_gains_nothing_from_what_is_not_known(alone, start):
    whole = STARTS[start](alone)
    for score in (92, 75, 62):
        first, _ = rank(whole, **rated(score))
        for name, forget in FORGET.items():
            about = rated(score) if name != "score" else rated(None, identity=None)
            second, _ = rank(forget(whole), **about)
            known_against = "payment_unprotected" in first.gates and name in ("payment", "record")
            if known_against or (start == "through the USA" and name == "shipping"):
                assert second.score <= first.score  # forgetting bad news is told as unknown
                assert second.tier not in opportunities.HOT and second.grade not in BEST
                continue
            assert worse(first, second), (start, score, name)


def test_the_scale_can_be_filled_without_a_number_of_boxes(alone):
    item, _ = rank(edit_offer(alone, quantity=None))
    assert item.score >= 90 and item.tier == "super_hot"


# ---------- The one order ----------


def test_the_order_is_the_one_a_careful_buyer_would_choose(data):  # noqa: F811
    """Ordered by hand on 31 December 2026, the best first. A change of it needs a reason."""
    model = next(o for o in data.offers if (o.supplier, o.product, o.unit) == KEY)
    seller = next(s for s in data.suppliers if s.id == KEY[0])
    record = next(c for c in data.credibility if c.supplier == KEY[0])
    said = data.allocations
    offers, sellers, records, terms, ratings = [], [], [], [], {}
    euro = lambda amount: Money(amount=amount, currency="EUR")  # noqa: E731
    by_hand = [
        ("cheap-and-proven", {"price": euro(112)}, {}, 92),
        ("fair-and-proven", {"price": euro(150)}, {}, 92),
        ("cheap-without-allocation", {"price": euro(112)}, {"terms": False}, 92),
        ("cheap-by-transfer", {"price": euro(112), "payments": ["bank_transfer"]}, {}, 92),
        ("dear", {"price": euro(210)}, {}, 92),
        ("closed", {"price": euro(112), "state": "announced"}, {}, 92),
        ("unrated", {"price": euro(112)}, {}, None),
        ("not-to-be-believed", {"price": euro(30)}, {}, 92),
        ("poor-by-transfer", {"price": euro(112), "payments": ["bank_transfer"]}, {}, 45),
        ("sold-out", {"price": euro(90), "state": "sold_out"}, {}, 92),
    ]
    for name, fields, more, score in by_hand:
        offers.append(model.model_copy(update={"supplier": name, **fields}))
        sellers.append(seller.model_copy(update={"id": name}))
        records.append(record.model_copy(update={"supplier": name}))
        if more.get("terms", True):
            terms += [t.model_copy(update={"supplier": name}) for t in said]
        ratings[name] = Rating(score, "x", identity=1.0, researched=True)
    small = data.model_copy(
        update={
            "offers": offers[::-1],
            "suppliers": sellers,
            "credibility": records,
            "allocations": terms,
            "posts": [],
        }
    )
    found = Ranking(small, make_settings(), NOW, rates=RATES, ratings=ratings).rank().items
    assert [o.supplier for o in found] == [name for name, *_ in by_hand]
    assert [o.rank for o in found] == [*range(1, len(by_hand) + 1)]


# ---------- The site ----------


def test_the_site_knows_every_gate_and_limit():
    code = Path(hot.__file__).read_text()
    known = (WEB / "agent.ts").read_text()
    words = (WEB / "messages/agent.ts").read_text()
    said = re.findall(r'Said\(\s*id="(\w+)"', code)
    gates = {*hot.VERIFY_GATES, *hot.SUPER_ONLY, *DANGERS}
    gates |= {*re.findall(r'gates\.append\("(\w+)"\)', code)}
    gates |= {"allocation_low", "allocation_unproven", "payment_unprotected", "payment_unknown"}
    assert len(gates) > 15 and len(said) > 20
    for name in gates:
        assert f'"{name}"' in known and f'"opp.gate.{name}"' in words, name
    for name in said:
        if f'"opp.reason.{name}"' not in words:
            assert f'"{name}"' in known and f'"opp.limit.{name}"' in words, name
