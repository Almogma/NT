"""What reaches the owner's bot: one event for one thing, kept until it is sent, never twice."""

import json
from datetime import timedelta

import httpx
import pytest
from pinned import pinned
from test_alerts import MESSAGE
from test_cloud import DISCORD
from test_daily import NOW, OFFER, Days, edit_offer, make_settings

from ntintel import alerts, health
from ntintel.alerts import AlertError
from ntintel.cards import Cards
from ntintel.dataset import Money, read_dataset
from ntintel.history import Change
from ntintel.items import Item, Text
from ntintel.opportunities import Rating
from ntintel.outbox import Event, Outbox, build
from ntintel.review import Review

HOUR = timedelta(hours=1)
WORDS = Text(en="Box is back", he="הבוקס חזר")


@pytest.fixture(scope="module")
def data():
    return pinned(read_dataset())


@pytest.fixture
def days(data, tmp_path):
    return Days(data, tmp_path)


def event(**about) -> Event:
    card = {"price": {"minor": about.pop("price", 10_000), "currency": "EUR"}}
    values = {"id": "a", "key": OFFER, "at": NOW, "category": "restock", "priority": 2}
    return Event(**values | {"title": WORDS, "url": "https://shop.test", "card": card} | about)


def item(**about) -> Item:
    values = {"id": "n", "kind": "new_listing", "title": WORDS, "url": "https://shop.test/x"}
    values |= {"source": "shop", "status": "unverified", "priority": 2, "found_at": NOW}
    return Item(**values | about)


def make(found, changes=(), ranked=(), earlier=None):
    return build(
        found,
        changes,
        ranked,
        earlier,
        card=lambda o: {"price": {"minor": o.price_minor, "currency": o.currency}},
        shops={"turol": {"id": "turol"}},
        label=lambda o: WORDS,
        page=lambda o: "https://site.test",
        now=NOW,
    )


def test_an_event_is_kept_a_week_and_never_added_twice():
    box = Outbox(generated_at=NOW)
    assert box.add([event()], 24 * HOUR, NOW) == 0
    assert box.add([event()], 24 * HOUR, NOW) == 1
    assert [e.id for e in box.events] == ["a"]
    box.add([], 24 * HOUR, NOW + timedelta(days=8))
    assert box.events == []


@pytest.mark.parametrize(
    ("later", "hours", "told"),
    [
        ({}, 1, False),  # stock that comes and goes
        ({}, 5, True),
        ({"price": 9_000}, 1, True),  # cheaper than what was told
        ({"key": "offer:other"}, 1, True),
        ({"category": "good_price"}, 1, True),
    ],
)
def test_the_same_news_is_not_repeated_until_something_differs(later, hours, told):
    box = Outbox(generated_at=NOW, events=[event()])
    at = NOW + hours * HOUR
    box.add([event(id="b", at=at, **later)], 24 * HOUR, at)
    assert (len(box.events) == 2) is told


def test_everything_about_one_offer_in_one_pass_is_one_event(days, data):
    days.check(hours=1)
    ranked = days.files.opportunities
    offer = next(o for o in ranked.items if o.id == OFFER)
    about = {"supplier": offer.supplier, "product": offer.product, "unit": offer.unit}
    moved = Change(
        id="c", at=NOW, record="opportunity", ref=OFFER, field="quantity", before="4", after="24",
        title=WORDS, url="https://shop.test",
    )  # fmt: skip
    found = [
        item(id="1", kind="price_down", **about),
        item(id="2", kind="good_price", ref=OFFER, priority=1, **about),
    ]
    [one] = make(found, [moved], ranked.items)
    assert (one.id, one.key, one.category, one.priority) == ("2", OFFER, "good_price", 1)
    assert [(c.field, c.before, c.after) for c in one.changes] == [("quantity", "4", "24")]
    # A change that was no news of its own still reaches whoever follows the offer.
    [quiet] = make([], [moved], ranked.items)
    assert (quiet.category, quiet.ref) == ("update", OFFER)


def test_a_sealed_case_is_told_as_one():
    [case] = make([item(unit="booster_case", supplier="turol", wholesale=True)])
    assert (case.category, case.tags) == ("sealed_case", ["sealed_case", "wholesale"])
    assert (case.supplier, case.card, case.critical) == ({"id": "turol"}, None, False)


CASE = "offer:brints/nt-01-en/booster_case"
GOOD = {"brints": Rating(89, "excellent", identity=1.0, researched=True)}


def edit_case(data, **fields):
    offers = [
        o.model_copy(update=fields) if (o.supplier, o.unit) == ("brints", "booster_case") else o
        for o in data.offers
    ]
    # No page is read here, so that only the change counts.
    return data.model_copy(update={"offers": offers, "watch": []})


def case_news(days, **about) -> list[str]:
    run = days.check(hours=1, **about)
    return [i.title.en.split(":")[0] for i in run.found if i.kind == "case_offer"]


def test_a_case_at_a_credible_shop_is_told_when_it_opens_or_gets_cheaper(days, data):
    dear, cheap = (Money(amount=a, currency="SGD") for a in (4000, 3900))
    days.data = edit_case(data, state="sold_out", price=dear)
    assert case_news(days, ratings=GOOD) == []
    days.data = edit_case(data, state="preorder", price=dear)
    assert case_news(days, ratings=GOOD) == ["Case open for orders"]
    assert case_news(days, ratings=GOOD) == []
    days.data = edit_case(data, state="preorder", price=cheap)
    assert case_news(days, ratings=GOOD) == ["Case got cheaper"]
    told = [e for e in days.files.outbox.events if e.key == CASE]
    assert {e.category for e in told if "trusted" in e.tags} == {"sealed_case"}
    days.data = edit_case(data, state="preorder", price=dear)
    assert case_news(days, ratings=GOOD) == []


def test_a_case_at_an_unrated_shop_is_no_message_until_the_shop_is_credible(days, data):
    price = Money(amount=2160, currency="SGD")
    days.data = edit_case(data, state="sold_out", price=price)
    days.check(hours=1)
    days.data = edit_case(data, state="preorder", price=price)
    assert case_news(days) == []
    assert all("trusted" not in e.tags for e in days.files.outbox.events)
    assert case_news(days, ratings=GOOD) == ["Case at a shop now found credible"]


def test_a_pass_writes_the_events_the_cards_and_its_health(days, data):
    days.check(hours=1)
    days.data = edit_offer(data, price=data.offers[0].price.model_copy(update={"amount": 60}))
    days.check(hours=1)
    files = days.files
    [drop] = [e for e in files.outbox.events if e.key == OFFER and e.category == "price_drop"]
    assert drop.card["id"] == OFFER and drop.card["price"]["minor"] == 6000
    cards = Cards.model_validate_json((days.directory / "cards.json").read_text())
    active = [o for o in files.opportunities.items if o.stage in ("pending", "active")]
    assert [c["id"] for c in cards.cards] == [o.id for o in active]
    assert all(c["verification"]["found_at"].endswith("Z") for c in cards.cards)
    assert drop.id in {e["id"] for e in cards.recent}
    assert len(cards.model_dump_json()) < 260_000  # the Worker reads it in 10 milliseconds
    known = {c["id"]: c for c in cards.suppliers}
    assert known["nosolomerch"]["israel"]
    assert "null" in json.dumps(cards.cards)  # what is not known stays unknown
    assert days.live.health.worker.last_ok_at < days.live.health.worker.next_at


# ---------- Health ----------


def test_a_gap_between_passes_is_told_by_the_first_one_after_it(days):
    days.check(hours=5)
    run = days.check()
    [back] = [i for i in run.found if i.source == "health:monitoring"]
    assert "works again" in back.title.en and back.priority == 1
    [gap] = [i for i in days.live.health.incidents if i.part == "monitoring"]
    assert gap.at < gap.ended_at
    [told] = [e for e in days.files.outbox.events if e.key == "health:monitoring"]
    assert (told.category, told.critical) == ("health", True)


def test_a_part_that_fails_is_told_once_and_so_is_its_return():
    record = health.begin(None, NOW)
    assert health.follow(record, {"official": False}, NOW) == []
    [(incident, over)] = health.follow(record, {"official": True}, NOW)
    assert not over and incident.ended_at is None
    later = health.begin(record, NOW + HOUR)
    assert health.follow(later, {"official": True}, NOW + HOUR) == []
    [(incident, over)] = health.follow(later, {"official": False}, NOW + 2 * HOUR)
    assert over and incident.ended_at == NOW + 2 * HOUR
    assert len(later.incidents) == 1


def test_only_an_urgent_page_that_can_be_read_asks_for_an_early_pass(days, data):
    run = days.check(hours=1)
    watch = next(w for w in data.watch if w.offer and w.offer.supplier == "nosolomerch")
    ranked = days.files.opportunities
    next(o for o in ranked.items if o.id == OFFER).tier = "hot"
    review = Review(run, days.files, make_settings(), {})
    source, due = run.state.sources[watch.id], NOW + timedelta(minutes=5)
    others = [s for name, s in run.state.sources.items() if name != watch.id]
    for other in others:
        other.failures = 1
    source.failures, source.next_run_at = 0, due
    review._set_pace(ranked)
    assert run.live.health.due_at == due
    source.failures = 1
    review._set_pace(ranked)
    assert run.live.health.due_at is None


def test_nothing_is_said_of_what_was_not_measured():
    assert health.latency([None, NOW], NOW) is None
    ages = [NOW - timedelta(minutes=m) for m in (10, 20, 30)]
    assert health.latency(ages, NOW).median == 20


# ---------- Sending ----------


def service(*answers):
    left = list(answers)

    def answer(_request):
        status, body = left.pop(0)
        return httpx.Response(status, json=body)

    return httpx.Client(transport=httpx.MockTransport(answer)), left


def test_a_busy_service_is_asked_again_after_the_time_it_names(no_waiting):
    client, left = service((429, {"parameters": {"retry_after": 11}}), (502, {}), (200, {}))
    alerts.configured(DISCORD, client)["discord"](MESSAGE)
    assert (left, no_waiting) == ([], [11.0, alerts.WAITS[1]])


@pytest.mark.parametrize(
    ("answers", "asked"),
    [([(400, {})], 1), ([(429, {"retry_after": 600})], 1), ([(503, {})] * 3, 3)],
)
def test_a_refusal_or_a_long_wait_is_left_for_the_next_pass(no_waiting, answers, asked):
    client, left = service(*answers)
    with pytest.raises(AlertError):
        alerts.configured(DISCORD, client)["discord"](MESSAGE)
    assert not left and len(no_waiting) == asked - 1
