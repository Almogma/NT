"""What the market looks like, on listings made up for the test."""

from datetime import timedelta

import pytest
from pinned import pinned
from test_daily import NOW, OFFER, SAMPLES, Days, edit_offer

from ntintel import market
from ntintel.dataset import Money, read_dataset
from ntintel.evidence import Amount, Reading, Record
from ntintel.items import Text

SHOPS = ("nosolomerch", "universe-tcg", "brints")
DAY = timedelta(days=1)


@pytest.fixture(scope="module")
def data():
    return pinned(read_dataset())


@pytest.fixture
def ranked(data, tmp_path):
    days = Days(data, tmp_path)
    days.check(hours=1)
    return days.files.opportunities


def offer(shop: str) -> str:
    return f"offer:{shop}/nt-01-en/booster_box"


def price(minor: int, first, last, method="research", currency="EUR") -> Reading:
    return Reading(
        value=f"{currency} {minor}",
        amount=Amount(minor=minor, currency=currency),
        url="https://shop.test/box",
        first_at=first,
        last_at=last,
        method=method,
        confidence="medium",
        fingerprint=str(minor),
    )


def state(value: str, first, last) -> Reading:
    reading = price(1, first, last)
    return reading.model_copy(update={"value": value, "amount": None})


def record(shop: str, prices=(), states=()) -> Record:
    return Record(
        record="opportunity",
        ref=offer(shop),
        title=Text(en=shop, he=shop),
        url="https://shop.test/box",
        updated_at=NOW,
        facts={"price": [*prices], "state": [*states]},
    )


def build(ranked, data, *records: Record) -> market.Market:
    kept = {("opportunity", r.ref): r for r in records}
    return market.build(ranked, kept, data, {"USD": 0.3, "EUR": 0.25}, NOW)


def test_a_trend_compares_the_same_listings_with_themselves(ranked, data):
    def moved(shop: str, minor: int) -> Record:
        old = price(10_000, NOW - 9 * DAY, NOW - 3 * DAY)
        opened = state("preorder", NOW - 9 * DAY, NOW)
        return record(shop, [price(minor, NOW - DAY / 2, NOW), old], [opened])

    records = [moved(s, minor) for s, minor in zip(SHOPS, (9_000, 9_500, 10_400), strict=True)]
    found = build(ranked, data, *records)
    week = found.units["booster_box"].trends.week
    assert (week.status, week.compared, week.percent) == ("ready", 3, -5.0)
    assert (week.up, week.down, week.same) == (1, 2, 0)
    month = found.all.trends.month
    assert (month.status, month.percent) == ("collecting", None)
    assert month.ready_on == (NOW - 9 * DAY + 30 * DAY).date()
    assert {m.percent for m in found.moves} == {-10.0, -5.0, 4.0}
    # What a reader took from an old post does not say when the monitoring began.
    assert found.since is None
    seen = record(
        SHOPS[0], [price(9_000, NOW - DAY, NOW, "monitoring"), *records[0].facts["price"]]
    )
    assert build(ranked, data, seen).since == NOW - DAY


def test_what_was_not_read_again_did_not_stay_the_same(ranked, data):
    old = [record(s, [price(10_000, NOW - 9 * DAY, NOW - 8 * DAY)]) for s in SHOPS]
    week = build(ranked, data, *old).all.trends.week
    assert (week.status, week.compared, week.percent) == ("too_few", 0, None)


def week_of(shop: str, before=10_000, after=10_000, now="preorder", method="research") -> Record:
    prices = [
        price(after, NOW - 2 * DAY, NOW, method),
        price(before, NOW - 9 * DAY, NOW - 3 * DAY, method),
    ]
    states = [state(now, NOW - DAY, NOW), state("preorder", NOW - 9 * DAY, NOW - 2 * DAY)]
    return record(shop, prices, states)


def test_a_trend_is_of_what_can_be_ordered_at_both_ends(ranked, data):
    shops = [week_of(s, after=9_000) for s in SHOPS]
    assert build(ranked, data, *shops).all.trends.week.percent == -10.0
    # One that opened inside the week had no price to compare with.
    shops[0].facts["state"][1] = state("sold_out", NOW - 9 * DAY, NOW - 2 * DAY)
    assert build(ranked, data, *shops).all.trends.week.status == "too_few"
    items = [
        i.model_copy(update={"state": "sold_out"}) if i.id == offer(SHOPS[0]) else i
        for i in ranked.items
    ]
    closed = ranked.model_copy(update={"items": items})
    shops = [week_of(s, after=9_000) for s in SHOPS]
    assert build(closed, data, *shops).all.trends.week.status == "too_few"


def test_three_listings_of_one_shop_are_no_trend(ranked, data):
    one = {offer(s) for s in SHOPS}
    items = [
        i.model_copy(update={"supplier": SHOPS[0]}) if i.id in one else i for i in ranked.items
    ]
    same = ranked.model_copy(update={"items": items})
    week = build(same, data, *(week_of(s, after=9_000) for s in SHOPS)).all.trends.week
    assert (week.status, week.compared, week.percent) == ("too_few", 3, None)


def test_a_rounding_is_no_move(ranked, data):
    found = build(ranked, data, *(week_of(s, after=10_050) for s in SHOPS))
    week = found.all.trends.week
    assert (found.moves, week.same, week.percent) == ([], 3, 0.0)
    # Small steps in one direction are a move once together they are more.
    slow = week_of(SHOPS[0], after=10_050)
    slow.facts["price"].insert(0, price(10_110, NOW - DAY, NOW))
    assert [m.percent for m in build(ranked, data, slow).moves] == [1.1]


def test_the_median_says_how_many_offers_it_covers(ranked, data):
    every = build(ranked, data).all
    assert 0 < every.measured <= every.open


def test_a_person_and_the_program_are_two_series(ranked, data):
    readings = [
        price(23_000, NOW, NOW, "monitoring"),
        price(23_400, NOW - 9 * DAY, NOW - DAY),
    ]
    found = build(ranked, data, *(record(s, readings) for s in SHOPS))
    assert found.moves == []
    assert found.all.trends.day.status == "collecting"
    points = next(s for s in found.series if s.offer == offer("brints")).points
    assert [(p.price_minor, p.method) for p in points] == [
        (23_400, "research"),
        (23_000, "monitoring"),
    ]


def test_orders_that_opened_and_closed(ranked, data):
    states = [
        state("sold_out", NOW - DAY, NOW),
        state("unknown", NOW - 2 * DAY, NOW - 2 * DAY),
        state("preorder", NOW - 3 * DAY, NOW - 3 * DAY),
        state("announced", NOW - 40 * DAY, NOW - 5 * DAY),
    ]
    found = build(ranked, data, record("brints", states=states)).openings
    assert [(o.before, o.after) for o in found] == [
        ("preorder", "sold_out"),
        ("announced", "preorder"),
    ]


def test_todays_numbers(ranked, data):
    found = build(ranked, data)
    assert found.since is None and found.series == []
    every = found.all
    assert every.offers == every.open + every.upcoming + every.sold_out + every.unknown
    assert every.offers == sum(g.offers for g in found.groups)
    assert {d.unit for d in found.deals} <= {"booster_box", "booster_case"}
    assert [d.percent for d in found.deals] == sorted(d.percent for d in found.deals)
    items = {i.id: i for i in ranked.items}
    assert all(items[d.offer].state in ("preorder", "in_stock") for d in found.deals)


def test_the_first_reading_by_the_program_is_no_price_change(data, tmp_path):
    days = Days(data, tmp_path)
    days.check(hours=1)
    # An earlier version told it as one. The record stays, without a rise or a fall.
    later = NOW + timedelta(hours=2)
    days.data = edit_offer(data, price=Money(amount=120, currency="EUR"), checked_at=later)
    days.check(hours=1)
    change = next(c for c in days.files.changes.items if c.field == "price")
    assert change.price and change.price.percent < 0
    readings = days.files.evidence.records["opportunity", OFFER].facts["price"]
    change.at = readings[0].first_at
    readings[0] = readings[0].model_copy(update={"method": "monitoring"})
    days.check(hours=1)
    kept = next(c for c in days.files.changes.items if c.id == change.id)
    assert (kept.price, kept.before, kept.after) == (None, "EUR 140.00", "EUR 120.00")


def test_the_frontends_sample_has_this_format():
    sample = market.Market.model_validate_json((SAMPLES / "market.json").read_text("utf-8"))
    assert sample.groups and sample.series
