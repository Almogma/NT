"""Priority changes the order of scheduled quick pages, never the approved set or budget."""

from collections import Counter
from datetime import UTC, datetime, timedelta

import pytest

from ntintel import cloud
from ntintel.cloud import History, Pass, Point, SourceState, State
from ntintel.dataset import Watch, read_dataset

NOW = datetime(2026, 12, 28, 12, tzinfo=UTC)
MINUTE = timedelta(minutes=1)


def listing(shop, path="box", folder="shop", **options):
    return Watch(
        id=f"{shop}-{path}",
        name=shop,
        kind="retailer",
        connector="product_page",
        url=f"https://{shop}.example/{folder}/{path}",
        every_minutes=30,
        offer={"supplier": shop, "product": "nt-01-en", "unit": "booster_box"},
        terms_url=f"https://{shop}.example/terms",
        terms_checked_at=NOW,
        terms_note="For tests",
        allowed=options.get("allowed", True),
        publish=options.get("publish", True),
        status_reliable=options.get("reliable", True),
    )


@pytest.fixture(scope="module")
def dataset():
    return read_dataset()


def check(dataset, pages, priority="auto"):
    data = dataset.model_copy(update={"watch": pages})
    state = State(
        quick=[p.id for p in pages],
        sources={p.id: SourceState(last_attempt_at=NOW - 6 * MINUTE) for p in pages},
    )
    return Pass(data, None, state, None, NOW, quick=True, radar_priority=priority)


def readings(shop, *states):
    return History(
        supplier=shop,
        product="nt-01-en",
        unit="booster_box",
        points=[
            Point(at=NOW - (len(states) - i) * MINUTE, state=s, price_minor=None, currency=None)
            for i, s in enumerate(states)
        ],
    )


def test_priority_is_optional_and_bounded(dataset):
    first, vip = listing("first"), listing("vip")
    run = check(dataset, [first, vip], "")
    run.live.history = [readings("vip", "sold_out", "in_stock", "sold_out")]
    assert run._due_quickly() == [first, vip]
    run.radar_priority = "off"
    assert run._due_quickly() == [first, vip]
    run.radar_priority = "other, vip"
    assert run._due_quickly() == [vip, first]
    run.state.sources[first.id].last_attempt_at = NOW - 20 * MINUTE
    assert run._due_quickly() == [first, vip]


def test_decks_take_no_turn_from_the_boxes_of_their_shop(dataset, monkeypatch):
    monkeypatch.setattr(cloud, "QUICK_PAGES", 2)
    awaited = [listing("popular", "box"), listing("popular", "case")]
    decks = [listing("popular", f"deck{i}") for i in range(4)]
    run = check(dataset, awaited + decks)
    for deck in decks:
        run.state.sources[deck.id].last_attempt_at = NOW - 60 * MINUTE
    assert run._due_quickly() == awaited


def test_a_shopify_shop_that_was_refused_is_asked_again_as_before(dataset):
    """The refusal is of the machine. Its shops must not wait longer than without a priority."""
    refused, open_ = (listing(shop, folder="products") for shop in ("refused", "open"))
    run = check(dataset, [refused, open_], "")
    source = run.state.sources[refused.id]
    source.failures, source.last_status, source.next_run_at = 4, 429, NOW + 30 * MINUTE
    source.last_error = "the site answered 429"
    assert {w.id for w in run._due_quickly()} == {refused.id, open_.id}
    run.radar_priority = "auto"
    assert {w.id for w in run._due_quickly()} == {refused.id, open_.id}


def test_auto_looks_at_recent_reopenings_and_reliable_stock(dataset):
    pages = [
        listing("price", reliable=False),
        listing("open"),
        listing("sold"),
        listing("active"),
    ]
    run = check(dataset, pages)
    run.live.history = [
        readings("sold", "sold_out"),
        readings("price", "sold_out", "in_stock", "sold_out"),
        readings("active", "sold_out", "preorder", "sold_out"),
    ]
    assert run._due_quickly() == [pages[3], pages[2], pages[1], pages[0]]


def test_priority_never_promotes_an_ineligible_watch(dataset):
    ok, later, outside = listing("ok"), listing("later"), listing("outside")
    pages = [
        listing("blocked", allowed=False),
        listing("private", publish=False),
        later,
        outside,
        ok,
    ]
    run = check(dataset, pages)
    run.state.quick.remove(outside.id)
    run.state.sources[later.id].next_run_at = NOW + 15 * MINUTE
    assert run._due_quickly() == [ok]


def test_failed_page_and_rate_limited_host_keep_their_cooldown(dataset):
    first, second = listing("limited", "a"), listing("limited", "b")
    failed = listing("failed")
    sibling = failed.model_copy(update={"id": "sibling"})
    ok = listing("ok")
    run = check(dataset, [first, second, failed, sibling, ok])
    for page, status in [(first, 429), (failed, 503)]:
        source = run.state.sources[page.id]
        source.failures, source.last_status = 1, status
        source.next_run_at = NOW + MINUTE
    assert run._due_quickly() == [ok]
    run.now += MINUTE
    assert {w.id for w in run._due_quickly()} == {first.id, second.id, failed.id, sibling.id, ok.id}


def test_per_shop_limit_still_applies(dataset):
    run = check(dataset, [listing("popular", f"page{i}") for i in range(10)] + [listing("other")])
    assert Counter(w.url.host for w in run._due_quickly()) == {
        "popular.example": cloud.QUICK_OF_A_SHOP,
        "other.example": 1,
    }
