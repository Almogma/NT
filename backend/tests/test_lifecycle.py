"""History, freshness and the life of an opportunity, on the real dataset."""

from datetime import timedelta

import httpx
import pytest
from pinned import pinned
from test_daily import NOW, OFFER, RATED, RATES, Days, edit_offer, make_settings, rank

from ntintel import daily, freshness, history
from ntintel.cloud import Pass, credibility_ratings
from ntintel.dataset import Check, find_problems, read_dataset
from ntintel.fetch import Fetcher, Unchanged
from ntintel.opportunities import ARCHIVE_AFTER, Ranking
from ntintel.review import FASTER, Review, change_title


@pytest.fixture(scope="module")
def data():
    return pinned(read_dataset())


@pytest.fixture
def days(data, tmp_path):
    return Days(data, tmp_path)


def edit_supplier(data, **fields):
    return data.model_copy(
        update={
            "suppliers": [
                s.model_copy(update=fields) if s.id == "nosolomerch" else s for s in data.suppliers
            ]
        }
    )


def logged(days, field: str) -> history.Change:
    [change] = [c for c in days.files.changes.items if c.field == field]
    return change


# ---------- History ----------


def test_a_price_change_keeps_both_prices_and_a_new_exchange_rate_is_none(days, data):
    days.check(hours=1)
    days.data = edit_offer(data, price=data.offers[0].price.model_copy(update={"amount": 112}))
    days.check(hours=1)
    change = logged(days, "price")
    assert (change.price.before_minor, change.price.after_minor) == (14000, 11200)
    assert (change.price.percent, change.importance) == (-20.0, "high")
    assert (change.method, change.url) == ("research", str(data.offers[0].url))
    before = len(days.files.changes.items)
    days.state.rates = {k: v * 1.1 for k, v in RATES.items()}
    days.check(hours=1)
    assert len(days.files.changes.items) == before


def test_a_new_policy_is_history_and_a_changed_one_is_news(days, data):
    days.data = edit_supplier(data, accepts_paypal=None)
    days.check(hours=1)
    days.data = edit_supplier(data, accepts_paypal=True)
    run = days.check(hours=1)
    assert logged(days, "paypal").importance == "low"
    assert not [i for i in run.found if i.kind == "record_changed"]
    days.data = edit_supplier(data, accepts_paypal=False)
    run = days.check(hours=1)
    [news] = [i for i in run.found if i.kind == "record_changed"]
    assert news.supplier == "nosolomerch"
    assert "PayPal" in news.title.he


def test_long_texts_are_not_sent_as_messages():
    change = history.Change(
        id="x",
        at=NOW,
        record="supplier",
        ref="s",
        field="refund",
        before="short",
        after="long " * 20,
        title={"en": "Shop", "he": "חנות"},
        url="https://shop.test",
    )
    assert change_title(change).en == "Shop: refund policy changed"
    assert "long" not in change_title(change).he


def test_a_new_flag_on_the_reviews_is_logged_once(days, data):
    days.check(hours=1)
    record = next(c for c in data.credibility if any(r.count > 20 for r in c.reviews))
    review = next(r for r in record.reviews if r.count > 20)
    first = review.model_copy(update={"rating": review.scale, "history": []})
    earlier = first.model_dump(include={"as_of", "checked_at", "rating", "count"})
    later = type(review).model_validate(
        review.model_dump()
        | {
            "rating": review.scale * 0.5,
            "as_of": review.as_of + timedelta(days=1),
            "checked_at": review.checked_at + timedelta(days=1),
            "history": [earlier],
        }
    )
    changed = record.model_copy(
        update={"reviews": [later if r is review else r for r in record.reviews]}
    )
    days.data = data.model_copy(
        update={"credibility": [changed if c is record else c for c in data.credibility]}
    )
    days.check(hours=1)
    days.check(hours=1)
    flags = [c for c in days.files.changes.items if c.after == "rating_drop"]
    assert [(c.ref, c.field, c.importance) for c in flags] == [(record.supplier, "flag", "high")]


# ---------- The life of an opportunity ----------


@pytest.mark.parametrize(("state", "again"), [("preorder", True), ("announced", False)])
def test_only_what_can_be_ordered_is_flagged_as_open_again(data, state, again):
    settings, before = make_settings(), None
    for listing in (edit_offer(data, state="sold_out"), edit_offer(data, state=state)):
        ranking = Ranking(listing, settings, NOW, rates=RATES, ratings=RATED, before=before)
        before = ranking.rank()
    assert ("restocked" in history.opportunities(before)[OFFER].flags) == again


def test_an_offer_closes_is_archived_and_comes_back(data):
    settings, before, seen = make_settings(), None, []
    sold = edit_offer(data, state="sold_out")
    month = NOW + ARCHIVE_AFTER + timedelta(days=1)
    for listing, now in ((data, NOW), (sold, NOW), (sold, month), (data, month)):
        read = edit_offer(listing, checked_at=now)
        before = Ranking(read, settings, now, rates=RATES, ratings=RATED, before=before).rank()
        item = history.opportunities(before)[OFFER]
        seen.append((item.stage, "restocked" in item.flags))
    assert seen == [
        ("active", False),
        ("unavailable", False),
        ("archived", False),
        ("active", True),
    ]


def test_a_page_that_does_not_answer_says_nothing_about_the_stock(data):
    failed = {OFFER: freshness.Attempt(None, 3)}
    item = rank(data, ratings=RATED, attempts=failed)[OFFER]
    assert item.state == rank(data, ratings=RATED)[OFFER].state
    assert "unreachable" in item.flags
    assert item.stage != "unavailable"


# ---------- Freshness ----------


def look(checks, reason, now):
    return freshness.note(checks, "shipping", "nosolomerch", reason, now)


def test_failures_move_the_attempt_and_not_the_verification(data):
    good = look([], None, NOW)
    bad = look(look(good, "unreachable", NOW + timedelta(days=1)), "unclear", NOW)
    [check] = bad
    assert (check.verified_at, check.failures, check.reason) == (NOW, 2, "unclear")
    assert look(bad, None, NOW)[0].failures == 0
    data = data.model_copy(update={"checks": [Check(**dict(check) | {"ref": "nobody"})]})
    assert any("no such record" in p for p in find_problems(data, NOW + timedelta(days=9)))


def test_every_record_is_followed_and_the_day_is_counted_honestly(days, data):
    days.data = data.model_copy(
        update={
            "checks": [
                *look([], "barred", NOW),
                *freshness.note([], "contact", "nosolomerch", "unreachable", NOW),
            ]
        }
    )
    days.check(hours=1)
    fresh = days.files.freshness
    assert {r.ref for r in fresh.records if r.topic == "contact"} == {s.id for s in data.suppliers}
    by = {(r.topic, r.ref): r for r in fresh.records}
    assert by["shipping", "nosolomerch"].status == "manual"
    lost = by["contact", "nosolomerch"]
    assert (lost.status, lost.failures) == ("unreachable", 1)
    assert lost.next_check_at == NOW + freshness.RETRY
    count = fresh.today.topics["contact"]
    assert count.failed == 1
    assert count.verified <= count.checked - count.failed
    # The pages the scheduled job could not read today are counted as failures too.
    assert fresh.today.topics["listing"].failed > 0

    waiting = freshness.overdue(fresh.records, NOW + timedelta(days=60))
    assert "shipping" not in {r.topic for r in waiting if r.ref == "nosolomerch"}
    dates = [r.verified_at for r in waiting if r.verified_at]
    assert dates == sorted(dates)

    days.now = NOW + timedelta(days=1)
    days.check()
    assert [d.date for d in days.files.freshness.days] == [NOW.date()]


# ---------- Pace and unchanged pages ----------


def test_what_matters_now_is_read_more_often(days, data):
    data = days.data = data.model_copy(update={"events": []})
    days.check(hours=1)
    watch = next(w for w in data.watch if w.offer and w.offer.supplier == "nosolomerch")
    run = Pass(data, days.live, days.state, None, NOW, lambda: RATES)
    usual = run.minutes(watch)
    assert usual == run.intervals.standard or usual == run.intervals.preorder
    ratings = credibility_ratings(data, NOW)
    review = Review(run, days.files, make_settings(), ratings)
    ranked = days.files.opportunities
    item = history.opportunities(ranked)[OFFER]
    item.deadline = NOW.date() + timedelta(days=1)
    review._set_pace(ranked)
    assert run.minutes(watch) == run.intervals.high < usual
    item.deadline, item.tier = None, "standard"
    run._history(watch).points[-1].at = NOW - timedelta(days=30)
    review._set_pace(ranked)
    assert run.minutes(watch) > usual


@pytest.mark.parametrize(
    ("change", "faster"),
    [
        ({}, {"official", "shops"}),
        ({"start": NOW.date() + timedelta(days=9)}, set()),
        ({"status": "corroborated"}, set()),  # a rumour does not raise the pace
        ({"kind": "event"}, set()),
        ({"language": "ja"}, {"official", "japanese"}),  # the shops that sell the Japanese edition
    ],
)
def test_pages_are_read_more_often_around_a_verified_opening(days, data, change, faster):
    event = next(e for e in data.events if e.kind == "release").model_copy(
        update={"start": NOW.date(), "end": None, "language": "en", "status": "verified"} | change
    )
    days.data = data.model_copy(update={"events": [event]})
    days.check(hours=1)
    names = {
        "official" if w.kind == "official_site" else w.offer.supplier if w.offer else "lists"
        for w in data.watch
        if days.state.pace.get(w.id) == FASTER
    }
    if "shops" in faster:
        assert {"nosolomerch", "universe-tcg"} <= names and "shumiya" not in names
        names = {"official", "shops"}
    if "japanese" in faster:
        sellers = {w.offer.supplier for w in data.watch if w.offer and "-ja" in w.offer.product}
        assert "shumiya" in names and names - {"official"} <= sellers
        names = {"official", "japanese"}
    assert names == faster


def test_an_unchanged_page_is_not_sent_again():
    asked = []

    def answer(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/robots.txt":
            return httpx.Response(404)
        asked.append(request.headers.get("if-none-match"))
        if asked[-1] == '"1"':
            return httpx.Response(304)
        return httpx.Response(200, text="page", headers={"etag": '"1"'})

    client = httpx.Client(transport=httpx.MockTransport(answer))
    etags: dict[str, str] = {}
    fetcher = Fetcher(client, {"shop.test"}, sleep=lambda _: None, etags=etags)
    assert fetcher.get("https://shop.test/a") == "page"
    with pytest.raises(Unchanged):
        fetcher.get("https://shop.test/a")
    assert asked == [None, '"1"']


# ---------- The weekly report ----------


def test_the_weekly_report_comes_once_each_sunday(days):
    sent = []
    for _ in range(12):  # from Thursday
        run = days.check()
        sent += [i for i in run.found if "weekly" in i.title.en]
    assert [w.week for w in days.files.index.weekly] == ["2026-W53", "2026-W52"]
    assert len(sent) == 2
    path = days.directory / "reports/weekly-2026-W53.json"
    weekly = daily.Weekly.model_validate_json(path.read_text())
    assert weekly.days_measured == 7
    assert weekly.price_moves == []
    assert weekly.markets["en"].measured <= weekly.markets["en"].listings
