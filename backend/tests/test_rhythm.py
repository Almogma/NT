"""A shop's hours are learned only from enough days, and change only the order of the checks."""

from datetime import UTC, datetime, timedelta

import pytest

from ntintel import rhythm, social
from ntintel.cloud import Pass, SourceState, State
from ntintel.dataset import read_dataset
from ntintel.rhythm import HEAD_START, Opening, Rhythm, Shop, Window, find_window, published
from tests.test_cloud import shop_page, site  # noqa: F401
from tests.test_radar_priority import MINUTE, NOW, listing

HOUR = timedelta(hours=1)


def seen(at, after=None, source="page"):
    return Opening(product="nt-01-en", unit="booster_box", at=at, after=after, source=source)


@pytest.mark.parametrize(
    "hours, start, length",
    [
        ([15] * 4, None, None),  # too few days, however alike
        ([15, 15, 16, 16, 15], 14, 4),
        ([23, 0, 0, 1, 23], 22, 4),  # over midnight
        ([11, 13, 15, 15, 19, 21], None, None),  # The One Piece Vault on 30 December 2026
        ([9, 10, 11, 12, 13, 14, 15, 16], 9, 8),  # only a long window holds them
        (list(range(24)), None, None),
    ],
)
def test_hours_stand_out_or_are_not_told(hours, start, length):
    window = find_window(hours)
    assert (window and (window.start, window.hours)) == (start and (start, length))


def test_many_products_of_one_day_are_one_habit():
    file = Rhythm()
    for minute in range(20):
        file.note("shop", seen(NOW - minute * MINUTE))
    file.learn({"shop": "US"}, NOW)
    assert (file.shops["shop"].days, file.shops["shop"].window) == (1, None)


def test_the_hour_is_the_shops_own_and_a_long_gap_does_not_tell_it():
    file = Rhythm()
    for day in range(1, 7):  # 12:00 UTC is 21:00 in Tokyo
        file.note("shop", seen(NOW - timedelta(days=day)))
    file.note("shop", seen(NOW, after=NOW - 5 * HOUR, source="reading"))
    file.note("shop", seen(NOW - timedelta(days=400)))
    file.note("gone", seen(NOW))
    file.learn({"shop": "JP"}, NOW)
    [shop] = file.shops.values()
    assert (shop.days, shop.opened, len(shop.openings), shop.zone) == (6, 0, 7, "Asia/Tokyo")
    assert shop.window.holds(21) and not shop.window.holds(12)


def test_the_head_start_adds_up_to_nothing_over_a_day():
    shop = Shop(zone="UTC", window=Window(start=22, hours=8, inside=9))
    leads = [shop.lead(NOW + n * HOUR) for n in range(24)]
    assert max(leads) == HEAD_START and min(leads) == -HEAD_START / 2
    assert sum(leads, timedelta()) == timedelta()


def test_a_page_says_when_it_went_up():
    at = datetime(2026, 12, 9, 6, 4, 30, tzinfo=UTC)
    plain, escaped = '"published_at":"%s"', '\\"published_at\\":\\"%s\\"'
    for form in (plain, escaped):
        assert published(form % "2026-12-09T00:04:30-06:00", NOW) == at
    two = plain % "2026-12-09T00:04:30-06:00" + plain % "2026-12-08T00:04:30-06:00"
    for page in ("", two, plain % "2027-01-09T00:04:30-06:00", '"published_at":null'):
        assert published(page, NOW) is None


def test_discord_tells_when_a_message_was_written():
    assert social.posted_at("175928847299117063") == datetime(
        2016, 4, 30, 11, 18, 25, 796000, tzinfo=UTC
    )


def test_an_opening_is_noted_with_the_last_reading_that_found_it_closed(site):  # noqa: F811
    def check(price, stock):
        page = shop_page(price, stock) + '{"published_at":"2026-12-09T00:04:30Z"}'
        return site.check({"shop-nosolomerch": page}, hours=1).habits.shops["nosolomerch"].openings

    [page] = check("140", "OutOfStock")
    assert (page.source, page.after, page.at.day) == ("page", None, 9)
    [_, opened] = check("140", "PreOrder")
    assert (opened.source, opened.at - opened.after) == ("reading", HOUR)
    assert len(check("140", "PreOrder")) == 1  # nothing opened, and each pass here starts anew


@pytest.mark.parametrize("time", ["0000-00-00T00:00:00Z", "2026-13-01T00:00:00Z"])
def test_a_time_that_does_not_exist_leaves_the_offer_readable(site, time):  # noqa: F811
    page = shop_page("150", "PreOrder") + f'{{"published_at":"{time}"}}'
    run = site.check({"shop-nosolomerch": page})
    assert run.state.sources["shop-nosolomerch"].failures == 0
    assert [o.price_minor for o in run.live.offers] == [15000]
    assert not run.habits.shops


def test_a_damaged_file_does_not_stop_a_pass_and_is_not_written_over(tmp_path):
    assert rhythm.load(tmp_path) == Rhythm()
    (tmp_path / rhythm.FILE).write_text("{")
    assert rhythm.load(tmp_path) is None


def queue(pages, habits=None, shop_pages=None, **sources):
    data = read_dataset().model_copy(update={"watch": pages})
    state = State(
        quick=[p.id for p in pages],
        sources={
            p.id: SourceState(last_attempt_at=NOW - (9 - n) * MINUTE, **sources.get(p.name, {}))
            for n, p in enumerate(pages)
        },
    )
    run = Pass(
        data,
        None,
        state,
        None,
        NOW,
        quick=True,
        radar_priority="auto",
        shop_pages=shop_pages,
        habits=habits,
    )
    return [w.name for w in run._due_quickly()], [w.name for w in run._due()]


def learned(name, start):
    return Rhythm(shops={name: Shop(zone="UTC", window=Window(start=start, hours=4, inside=6))})


@pytest.mark.parametrize("folder", ["shop", "products"])  # with a server of its own, on Shopify
def test_only_learned_hours_change_the_order_and_never_the_pages(folder):
    pages = [listing(name, folder=folder) for name in ("a", "b", "c")]
    now = queue(pages)
    assert now == (["a", "b", "c"], ["a", "b", "c"])
    unknown = Rhythm(shops={"c": Shop(zone="UTC", days=4)})
    assert queue(pages, unknown) == now
    assert queue(pages, learned("c", 11)) == (["c", "a", "b"], ["a", "b", "c"])
    assert queue(pages, learned("a", 0)) == (["b", "c", "a"], ["a", "b", "c"])


def test_what_is_urgent_or_failing_stays_where_it_was():
    pages = [listing(name) for name in ("a", "b", "c")]
    assert queue(pages, learned("c", 11), b={"hinted": True})[0] == ["b", "c", "a"]
    assert queue(pages, learned("c", 11), c={"failures": 1})[0] == ["a", "b", "c"]


def test_a_whole_pass_takes_the_shop_in_its_hours_first():
    pages = [listing(name) for name in ("a", "b", "c")]
    due = {name: {"next_run_at": NOW - (9 - n) * MINUTE} for n, name in enumerate("abc")}
    assert queue(pages, shop_pages=1, **due)[1] == ["a"]
    assert queue(pages, learned("c", 11), shop_pages=1, **due)[1] == ["c"]
    due["c"] |= {"failures": 1}
    assert queue(pages, learned("c", 11), shop_pages=1, **due)[1] == ["a"]
