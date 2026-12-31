"""The price of one piece, the seven grades, and that a good price never hides a doubt."""

from datetime import timedelta

import pytest
from test_daily import NOW
from test_hot import SURE, data, edit, edit_offer, official, rank, ship, shop  # noqa: F401

from ntintel.dataset import Money, read_dataset
from ntintel.grade import GRADES
from ntintel.opportunities import Rating
from ntintel.rules import rules
from ntintel.value import Measure, measure

BOX = "nt-01-en"
OTHERS = ("universe-tcg", "brints", "gameology")


def product(name: str):
    return next(p for p in read_dataset().products if p.id == name)


@pytest.mark.parametrize(
    ("name", "unit", "expected"),
    [
        (BOX, "booster_box", Measure("booster_box", 1)),
        (BOX, "booster_case", Measure("booster_box", 12)),
        (BOX, "booster_pack", None),  # a pack is not a part of a sealed box
        ("st-01-en", "starter_case", Measure("starter_deck", 48, confirmed=False)),
        ("st-02-ja", "starter_display", None),  # no source says how many are in it
        ("pcc-00-en", "premium", Measure("premium", 1)),
        (BOX, None, None),
    ],
)
def test_a_package_is_counted_in_pieces(name, unit, expected):
    assert measure(product(name), unit) == expected


def without_reference(data, *prices: float, unit="booster_box"):  # noqa: F811
    """The perfect shop, no official price or estimate, and other credible shops at these prices."""
    data = official(data, None, estimates=[])
    model = next(o for o in data.offers if (o.supplier, o.product) == ("nosolomerch", BOX))
    others = [
        model.model_copy(
            update={
                "supplier": name,
                "unit": unit,
                "title": None,
                "price": Money(amount=price, currency="EUR"),
            }
        )
        for name, price in zip(OTHERS, prices, strict=False)
    ]
    kept = [o for o in data.offers if o.product != BOX or o is model]
    return data.model_copy(update={"offers": [*kept, *others], "posts": []})


KNOWN = SURE | {name: Rating(80, "good", identity=1.0, researched=True) for name in OTHERS}


def test_boxes_are_compared_with_cases_by_the_box(data):  # noqa: F811
    # Cases of twelve at EUR 150, 165 and 180 a box, beside a single box at EUR 105.
    item, _ = rank(without_reference(data, 1800, 1980, 2160, unit="booster_case"), ratings=KNOWN)
    piece = item.prices.per_piece
    assert (piece.piece, piece.count, piece.sellers) == ("booster_box", 1, 3)
    assert piece.gap == pytest.approx(-36.4, abs=0.1)
    # It says that the others are dearer, not that the price is good.
    assert next(f for f in item.factors if f.id == "price").earned == 0


def test_an_expensive_case_no_longer_passes_a_cheap_box(data):  # noqa: F811
    """The live fault of 31 December 2026: without a reference the price was left out of the score,
    so a case at a third more for each box stood far above the boxes."""
    dear = edit_offer(without_reference(data, 90, 93, 96), price=Money(amount=135, currency="EUR"))
    item, _ = rank(dear, ratings=KNOWN)
    assert next(f for f in item.factors if f.id == "price").earned == 0
    assert item.tier == "standard" and item.grade == "standard"
    assert "not_below_market" in item.grade_because


def test_two_other_shops_are_no_market(data):  # noqa: F811
    item, _ = rank(without_reference(data, 150, 165), ratings=KNOWN)
    assert item.prices.per_piece.sellers == 2 and item.prices.per_piece.gap is None
    assert (item.tier, item.grade) == ("standard", "insufficient_evidence")
    assert item.grade_because == ["price_unmeasured"]


def test_shops_without_a_good_score_do_not_make_a_market(data):  # noqa: F811
    item, _ = rank(without_reference(data, 150, 165, 180), ratings=SURE)
    assert item.prices.per_piece.sellers == 0


def test_grades(data):  # noqa: F811
    assert rank(data)[0].grade in ("critical", "strong")
    cheap = rank(without_reference(data, 150, 165, 180), ratings=KNOWN)[0]
    # Well below the market, but no reference says that the market is not too dear.
    assert (cheap.tier, cheap.grade) == ("standard", "standard")
    assert cheap.grade_because == ["no_msrp"]
    sold = rank(edit_offer(data, state="sold_out"))[0]
    assert (sold.grade, sold.grade_because) == (None, [])


NO_PAYPAL = {"accepts_paypal": False}
WORSE = {
    "supplier_high_risk": (lambda d: shop(d, status="high_risk"), {}, "high_risk"),
    "credibility_very_low": (lambda d: d, {"nosolomerch": Rating(30, "x")}, "high_risk"),
    "price_too_low": (lambda d: official(d, 300), {"nosolomerch": Rating(65, "x")}, "high_risk"),
    "supplier_unrated": (lambda d: d, {"nosolomerch": Rating(None, "x")}, "insufficient_evidence"),
    "no_price": (lambda d: edit_offer(d, price=None), {}, "insufficient_evidence"),
    "no_route": (lambda d: ship(d, "no"), {}, "standard"),
    "route_unknown": (lambda d: ship(d, "international_unconfirmed"), {}, "standard"),
    "payment_unknown": (
        lambda d: shop(d, payments=[], accepts_paypal=None),
        {},
        "interesting",
    ),
    "identity_unchecked": (
        lambda d: edit_offer(d, title=None, url="https://nosolomerch.com/5383"),
        {},
        "interesting",
    ),
}


@pytest.mark.parametrize("why", WORSE)
def test_one_doubt_lowers_the_grade_whatever_the_price(data, why):  # noqa: F811
    change, ratings, expected = WORSE[why]
    item, _ = rank(change(data), ratings=SURE | ratings)
    assert why in item.grade_because
    assert item.grade == expected


def test_only_a_fresh_reading_is_strong(data):  # noqa: F811
    late = NOW + timedelta(hours=rules().grades.fresh_hours + 1)
    item, _ = rank(data, now=late)
    assert item.grade == "interesting" and "not_recent" in item.grade_because


def test_the_grades_are_in_order():
    assert GRADES[0] == "critical" and GRADES[-1] == "high_risk" and len(GRADES) == 7
