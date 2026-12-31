"""Money, age and closed pages: one changed sign in any of these once went unnoticed."""

from datetime import timedelta
from types import SimpleNamespace

import pytest
from test_cloud import Site, shop_page
from test_daily import NOW, OFFER, Days, edit_offer
from test_grade import KNOWN, OTHERS, without_reference
from test_hot import data, edit, rank  # noqa: F401
from test_market import DAY, build, ranked, state  # noqa: F401
from test_market import record as market_record

from ntintel import freshness, history, intel
from ntintel.dataset import Money, find_problems
from ntintel.grade import dangers
from ntintel.hot import classify, too_low
from ntintel.items import Text
from ntintel.opportunities import Current, shekels
from ntintel.rules import rules


def test_money_is_changed_into_shekels():
    assert shekels(4550, "JPY", {"JPY": 45.5}) == pytest.approx(100)  # yen have no cents
    assert shekels(10_000, "EUR", {"EUR": 0.25}) == pytest.approx(400)
    assert shekels(10_000, "ILS", {}) == 100
    assert shekels(10_000, "EUR", {}) is None


def test_what_is_not_the_same_product_or_is_old_makes_no_market(data):  # noqa: F811
    full = without_reference(data, 100, 110, 120)

    def sellers(changed) -> int:
        return rank(changed, ratings=KNOWN)[0].prices.per_piece.sellers

    def altered(**fields):
        return edit(full, "offers", lambda o: o.supplier == OTHERS[0], **fields)

    assert sellers(full) == 3
    assert sellers(altered(checked_at=NOW - timedelta(days=60))) == 2
    assert sellers(altered(state="sold_out")) == 2
    assert sellers(altered(price_kind="deposit")) == 2


def test_a_deposit_for_a_case_is_not_the_price_of_its_boxes(data):  # noqa: F811
    full = without_reference(data, 100, 110, 120)
    box = next(o for o in full.offers if (o.supplier, o.product) == (OTHERS[0], "nt-01-en"))
    case = {"unit": "booster_case", "price_kind": "deposit"}
    case = box.model_copy(update=case | {"price": Money(amount=120, currency="EUR")})
    item, _ = rank(full.model_copy(update={"offers": [*full.offers, case]}), ratings=KNOWN)
    assert item.prices.per_piece.lowest_ils == 400


def test_the_later_of_two_readings_counts_whoever_made_it(data):  # noqa: F811
    key = ("nosolomerch", "nt-01-en", "booster_box")
    seen = []
    for hours in (1, 3):  # the research read it two hours ago
        read = Current("sold_out", None, None, NOW - timedelta(hours=hours))
        seen.append(rank(data, current={key: read})[0])
    written = next(o for o in data.offers if (o.supplier, o.product, o.unit) == key)
    assert [o.state for o in seen] == ["sold_out", written.state]
    assert [o.read_by for o in seen] == ["monitoring", "research"]


def test_two_currencies_are_no_rise_and_no_fall(data):  # noqa: F811
    was, _ = rank(edit_offer(data, price=Money(amount=70, currency="EUR")))
    now, _ = rank(edit_offer(data, price=Money(amount=80, currency="USD")))
    assert history._price_change(was, now) is None
    more, _ = rank(edit_offer(data, price=Money(amount=77, currency="EUR")))
    assert history._price_change(was, more).percent == 10


def test_the_words_of_a_page_win_over_its_data():
    site = Site()
    site.data = edit(
        site.data, "watch", lambda w: w.id == "shop-nosolomerch", sold_out_words=["Agotado"]
    )

    def read(text: str) -> str:
        page = shop_page("140", "InStock")
        site.check({"shop-nosolomerch": f"<main><p>{text}</p>{page}</main>"})
        return next(h.points[-1].state for h in site.live.history if h.supplier == "nosolomerch")

    assert [read(t) for t in ("Naruto", "Agotado", "Naruto")] == [
        "preorder",
        "sold_out",
        "preorder",
    ]


def test_a_fact_goes_stale_by_its_age(data, tmp_path):  # noqa: F811
    checks = freshness.note([], "contact", "nosolomerch", None, NOW)
    days = Days(data.model_copy(update={"checks": checks}), tmp_path)
    seen = []
    for after in (0, 60):
        days.now = NOW + timedelta(days=after)
        days.check()
        records = {(r.topic, r.ref): r for r in days.files.freshness.records}
        seen.append(records["contact", "nosolomerch"].status)
    assert seen == ["fresh", "stale"]


def test_a_reading_from_the_future_is_named(data):  # noqa: F811
    later = max(o.checked_at for o in data.offers) + timedelta(days=30)
    worse = edit_offer(data, checked_at=later)
    found = find_problems(worse, later - timedelta(days=15))
    url = next(o.url for o in worse.offers if o.supplier == "nosolomerch")
    assert f"checked in the future: {url}" in found


def test_a_price_far_below_is_a_danger_only_at_a_shop_that_is_not_trusted():
    """At every shop it is held for a person (see test_hot); elsewhere it is also a risk."""
    limits = rules().grades
    assert too_low(limits.far_below) and not too_low(limits.far_below + 0.1)

    def said(score: int) -> list[str]:
        return dangers(
            SimpleNamespace(gates=["price_too_low"], credibility=score, supplier="x"), limits
        )

    assert "price_too_low" in said(limits.min_credibility - 1)
    assert "price_too_low" not in said(limits.min_credibility)


def test_beside_other_shops_alone_no_price_is_called_interesting():
    """They may all ask too much, and knowing no reference is no better than being far above it."""
    limits = SimpleNamespace(super_hot=90, hot=80, interesting=65, max_premium=10)

    def tier(gap, estimate) -> str:
        prices = SimpleNamespace(
            per_piece=SimpleNamespace(gap=gap), msrp=None, estimate_premium=estimate
        )
        item = SimpleNamespace(
            prices=prices, premium=None, gates=["no_msrp"], score=79, route="direct"
        )
        return classify(item, limits)

    assert [tier(g, None) for g in (None, -30, 20)] == ["standard"] * 3
    assert tier(-30, 40) == "interesting"


def priced(before: int, after: int) -> history.Change:
    percent = round((after / before - 1) * 100, 1)
    price = history.PriceChange(
        before_minor=before,
        after_minor=after,
        currency="EUR",
        percent=percent,
        premium_before=None,
        premium_after=None,
    )
    return history.Change(
        id="x", at=NOW, record="opportunity", ref=OFFER, field="price", before="a", after="b",
        title=Text(en="", he=""), url="https://shop.test/", price=price,
    )  # fmt: skip


def test_a_rounded_price_is_no_news():
    pairs = ((10_000, 9_950), (10_000, 9_900), (10_000, 10_100))
    assert [intel._kind(priced(*p)) for p in pairs] == [None, "price_drop", "price_rise"]


def test_nobody_is_told_to_order_what_is_closed():
    asked = SimpleNamespace(scores={})

    def step(**about) -> str:
        item = SimpleNamespace(**{"grade": "strong", "tier": "hot", "state": "in_stock"} | about)
        return intel.Builder._next(asked, "restock", item, None)

    assert step() == "check_and_order"
    assert step(state="sold_out") == step(tier="expired") == "follow"


def test_how_long_orders_stayed_open(ranked, data):  # noqa: F811
    def open_hours(states) -> float | None:
        found = build(ranked, data, market_record("brints", states=states))
        [group] = [g for g in found.groups if (g.product, g.unit) == ("nt-01-en", "booster_box")]
        return group.activity.open_hours

    states = [state("sold_out", NOW - DAY, NOW), state("preorder", NOW - 3 * DAY, NOW - 2 * DAY)]
    assert open_hours(states) == 48
    # Announced and then sold out: it was never seen open.
    states[1] = state("announced", NOW - 3 * DAY, NOW - 2 * DAY)
    assert open_hours(states) is None


def test_goods_that_are_out_are_no_allocation(data):  # noqa: F811
    _, every = rank(data)
    release = next(p.release_date for p in data.products if p.id == "nt-01-en")

    def listed(day, state: str) -> bool:
        items = [o.model_copy(update={"state": state}) if o.id == OFFER else o for o in every.items]
        found = every.model_copy(update={"items": items})
        builder = intel.Builder(data, found, [], None, NOW.replace(year=day.year) + day_after(day))
        return OFFER in {r.offer for r in builder._allocations()}

    def day_after(day) -> timedelta:
        return timedelta(days=(day - NOW.replace(year=day.year).date()).days + 1)

    assert not listed(release, "in_stock")
    assert listed(release, "preorder")
    assert listed(release - timedelta(days=5), "in_stock")
