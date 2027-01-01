"""What the monitoring may still say of a page it can no longer read, and whose turn it is."""

import json
from collections import Counter
from datetime import timedelta
from types import SimpleNamespace

import pytest
from test_cloud import START, Site, shop_page
from test_daily import NOW, OFFER, Days, edit_offer
from test_evidence import data, keep  # noqa: F401
from test_guard import NOW as WATCHED_AT

from ntintel import cloud, daily, guard, health, history, runs
from ntintel.cards import Cards
from ntintel.cloud import Pass, State, on_time, take_turn, turn_at
from ntintel.evidence import RAW, READER, Amount, Seen, Vault, matched
from ntintel.fetch import FetchError
from ntintel.games import read_games
from ntintel.items import Text
from ntintel.opportunities import Opportunities
from ntintel.outbox import Event, Outbox, trusted

HOUR = timedelta(hours=1)


@pytest.fixture
def days(data, tmp_path):  # noqa: F811
    return Days(data, tmp_path)


def offer_of(opportunities: Opportunities):
    return next(o for o in opportunities.items if o.id == OFFER)


class Read(Days):
    """Days on which NoSoloMerch's page answers and no other."""

    page: str | None = None

    def check(self, **about):
        test = self

        class Pages:
            def get(self, url: str) -> str:
                if test.page and url.startswith("https://nosolomerch.com/"):
                    return test.page
                raise FetchError("the site answered 503", 503)

        unreachable, daily_test = Pages, __import__("test_daily")
        before, daily_test.Unreachable = daily_test.Unreachable, unreachable
        try:
            return super().check(**about)
        finally:
            daily_test.Unreachable = before


@pytest.fixture
def read(data, tmp_path):  # noqa: F811
    old = edit_offer(data, state="preorder", quantity=24, checked_at=NOW - timedelta(days=1))
    return Read(old, tmp_path)


def test_a_shop_that_is_no_longer_watched_does_not_open_by_that(read):
    read.page = shop_page("140", "OutOfStock")
    read.check(hours=1)
    assert offer_of(read.files.opportunities).state == "sold_out"
    read.data = read.data.model_copy(
        update={"watch": [w for w in read.data.watch if "nosolomerch" not in str(w.url)]}
    )
    before = len(read.files.outbox.events)
    run = read.check(hours=1)
    item = offer_of(read.files.opportunities)
    assert (item.state, item.monitored, item.read_by) == ("sold_out", False, "monitoring")
    assert [e for e in read.files.outbox.events[before:] if OFFER in (e.key, e.ref)] == []
    assert not [i for i in run.found if i.kind in ("preorder_open", "in_stock", "restock")]


def test_an_offer_is_watched_only_while_its_page_is_read(read):
    read.page = shop_page("140", "InStock")
    read.check(hours=1)
    assert offer_of(read.files.opportunities).monitored
    read.page = None
    read.check(hours=40)
    item = offer_of(read.files.opportunities)
    assert item.read_by == "monitoring"
    read.check(hours=1)
    item = offer_of(read.files.opportunities)
    assert not item.monitored and item.stage == "pending" and not trusted(item)


def test_what_the_program_read_is_not_filed_as_research_nor_a_count_it_never_saw(read):
    read.page = shop_page("140", "InStock")
    read.check(hours=1)
    read.check(hours=1)
    read.page = shop_page("120", "InStock")
    read.check(hours=1)
    changes = [c for c in read.files.changes.items if c.ref == OFFER]
    [price] = [c for c in changes if c.field == "price"][:1]
    assert price.method == "monitoring"
    assert not [c for c in changes if c.field == "quantity"]


def test_a_page_that_is_gone_sells_nothing_after_two_such_answers():
    site = Site()
    site.check({"shop-nosolomerch": shop_page("140", "InStock")}, hours=1)

    class Gone:
        def get(self, url: str) -> str:
            raise FetchError("the site answered 404", 404)

    def state() -> str:
        run = Pass(site.data, site.live, site.state, Gone(), site.now, lambda: {})
        run.run()
        site.live, site.state = run.live, run.state
        site.now += timedelta(hours=30)
        [found] = [
            o
            for o in run.live.offers
            if (o.supplier, o.product, o.unit) == ("nosolomerch", "nt-01-en", "booster_box")
        ]
        return found.state

    def points() -> int:
        return sum(len(h.points) for h in site.live.history if h.supplier == "nosolomerch")

    source = site.state.sources["shop-nosolomerch"]
    assert state() == "preorder" and source.gone_at is None
    before, first = points(), site.now
    assert state() == "unknown" and points() == before + 1
    source = site.state.sources["shop-nosolomerch"]
    [shown] = [o for o in site.live.offers if o.gone_at]
    assert source.gone_at == shown.gone_at == first
    # Each later answer says the same again, and is no new reading.
    assert state() == "unknown" and points() == before + 1
    assert site.state.sources["shop-nosolomerch"].gone_at == first


def test_the_real_pace_stands_beside_the_target():
    site = Site()
    page = {"shop-nosolomerch": shop_page("140", "InStock")}
    for _ in range(4):
        site.check(page, hours=5)
    [source] = [s for s in site.live.sources if s.watch == "shop-nosolomerch"]
    assert source.measured_minutes == 300 and source.every_minutes < 300
    never = [s for s in site.live.sources if s.last_checked_at is None]
    assert never and all(s.measured_minutes is None for s in never)


# ---------- Turns ----------


def test_each_game_comes_first_in_its_turn(tmp_path, monkeypatch):
    games = [SimpleNamespace(id=i, live=v) for i, v in (("naruto", ""), ("one-piece", "o/"))]
    monkeypatch.setattr(cloud, "read_games", lambda: games)
    state = State(quick_at=START)
    assert [take_turn(state, True, START) for _ in range(12)].count("one-piece") == 2
    assert [take_turn(state, False, START) for _ in range(8)].count("one-piece") == 2
    (tmp_path / "state.json").write_text(state.model_dump_json())
    assert turn_at(tmp_path) == state.turn
    monkeypatch.setattr(cloud, "read_games", lambda: games[:1])
    assert {take_turn(state, True, START) for _ in range(6)} == {"naruto"}


def test_in_another_games_turn_shopify_is_not_asked(data):  # noqa: F811
    asked = []

    class Pages:
        def get(self, url: str) -> str:
            asked.append(url)
            raise FetchError("the site answered 503", 503)

    Pass(data, None, State(), Pages(), START, patience=0).run()
    shared = {str(w.url) for w in data.watch if cloud._shares_a_limit(w)}
    assert asked and not shared & {*asked}


def test_a_shop_whose_pages_all_waited_does_not_get_them_all_at_once(data):  # noqa: F811
    due = Pass(data, None, State(), None, START, of_a_shop=2)._due()
    pages = {str(w.url) for w in due if cloud._shares_a_limit(w)}
    per_shop = Counter(url.split("/")[2] for url in pages)
    assert max(per_shop.values()) == 2
    every = Pass(data, None, State(), None, START)._due()
    assert {w.url.host for w in due} == {w.url.host for w in every}


def test_a_clock_that_is_behind_does_not_put_readings_before_the_last():
    live = cloud.Live(ran_at=START)
    assert on_time(live, State(), START - timedelta(seconds=20)) == START
    with pytest.raises(SystemExit, match="clock"):
        on_time(live, State(), START - timedelta(minutes=10))


# ---------- What is told ----------


def test_old_pages_open_an_incident_and_near_the_limit_it_does_not_flicker():
    def old(share: float, already: bool, offers=()) -> bool:
        late = round(share * 100)
        pages = [(NOW - 30 * HOUR, HOUR)] * late + [(NOW, HOUR)] * (100 - late)
        return health.mostly_old(pages, offers, NOW, already)

    assert [old(s, False) for s in (0.35, 0.45)] == [False, True]
    assert [old(s, True) for s in (0.35, 0.25)] == [True, False]
    assert old(0, False, [NOW - 30 * HOUR] * 2 + [NOW])
    slow = [(NOW - 40 * HOUR, timedelta(days=2))] * 10
    assert not health.mostly_old(slow, [], NOW, False)


def test_an_age_that_goes_up_and_down_around_the_limit_is_told_once():
    record, told = health.begin(None, NOW), []
    for n, hours in enumerate((23.5, 24.2, 23.8, 24.1, 23.7, 24.3, 21, 19)):
        now = NOW + n * HOUR
        bad = health.mostly_old([], [now - hours * HOUR], now, health.running(record, "old"))
        told += [(n, over) for _, over in health.follow(record, {"old": bad}, now)]
    assert told == [(1, False), (7, True)] and len(record.incidents) == 1


def test_a_part_that_fails_again_soon_is_told_only_when_it_lasts():
    record = health.begin(None, NOW)

    def at(minutes: int, bad: bool) -> list[bool]:
        nonlocal record
        now = NOW + timedelta(minutes=minutes)
        record = health.Health.model_validate_json(record.model_dump_json())
        return [over for _, over in health.follow(record, {"shops": bad}, now)]

    assert at(0, True) == [False] and at(30, False) == [True]
    assert at(60, True) == [] and at(90, False) == []  # neither its start nor its end
    assert at(120, True) == [] and at(200, True) == []
    assert at(215, True) == [False] and at(220, True) == []  # it lasted
    assert at(230, False) == [True]
    assert at(600, True) == [False]


def test_two_refused_runs_of_the_research_are_told_and_the_next_good_one_ends_it(days):
    def ran(number: int, refused: bool) -> None:
        errors = [runs.Failure(source="publishing", message="x")] if refused else []
        days.files.runs.add(
            runs.Run(
                id=f"r{number}",
                agent="research",
                started_at=days.now - timedelta(minutes=5),
                finished_at=days.now,
                status="failed" if refused else "ok",
                trigger="schedule",
                errors=errors,
            )
        )

    def incident() -> bool:
        days.files.store()
        days.files = daily.Files.load(days.directory)
        days.check(hours=1)
        return health.running(days.live.health, "refused")

    seen = []
    for number, refused in enumerate((True, True, False)):
        ran(number, refused)
        seen.append(incident())
    assert seen == [False, True, False]


def test_a_game_that_stopped_is_told_and_its_return_too(tmp_path):
    place = tmp_path / "one-piece"
    place.mkdir()
    assert guard.games_stopped(tmp_path, WATCHED_AT) == {"game:one-piece": None}
    late = cloud.Live(ran_at=WATCHED_AT - timedelta(minutes=80))
    (place / "live.json").write_text(late.model_dump_json())
    assert guard.games_stopped(tmp_path, WATCHED_AT) == {"game:one-piece": late.ran_at}
    (place / "live.json").write_text(cloud.Live(ran_at=WATCHED_AT).model_dump_json())
    assert guard.games_stopped(tmp_path, WATCHED_AT) == {}
    assert "וואן פיס" in guard.said("game:one-piece", False)


def test_a_damaged_memory_of_the_guard_does_not_silence_it(tmp_path):
    (tmp_path / guard.FILE).write_text("{")
    assert guard.remembered(tmp_path / guard.FILE).faults == []


@pytest.mark.parametrize(
    ("language", "word"), [("fr", "French"), ("ja", "Japanese"), ("en", "English"), ("de", None)]
)
def test_an_edition_is_named_as_what_it_is(language, word):
    from ntintel.review import EDITIONS

    assert (EDITIONS[language].en.split()[0] if language in EDITIONS else None) == word


# ---------- What is kept ----------


def row(n: int, at) -> history.Change:
    return history.Change(
        id=str(n), at=at, record="opportunity", ref=OFFER, field="state", before="a", after="b",
        title=Text(en="", he=""), url="https://shop.test/",
    )  # fmt: skip


def test_old_changes_go_to_a_file_for_their_month(tmp_path, monkeypatch):
    monkeypatch.setattr(daily, "KEEP_CHANGES", 10)
    monkeypatch.setattr(daily, "ARCHIVED_AT_ONCE", 5)
    files = daily.Files.load(tmp_path)
    total = 0
    for _ in range(4):  # the newest first, one every three days
        new = [row(total + n, NOW + timedelta(days=3 * (total + n))) for n in range(8)]
        total += 8
        files.changes.items = [*reversed(new), *files.changes.items]
        files.store()
        files = daily.Files.load(tmp_path)
    kept = [c.id for c in files.changes.items]
    stored = [
        c.id
        for month in files.changes.archived
        for c in history.Changes.model_validate_json(
            (tmp_path / f"archive/changes-{month}.json").read_text()
        ).items
    ]
    assert [*kept, *stored] == [str(n) for n in reversed(range(total))]
    assert len(kept) <= 15 and len(files.changes.archived) > 1


def test_files_of_one_moment_are_saved_all_or_none(tmp_path):
    old = {"a.json": "1", "b/c.json": "1"}
    for name, text in old.items():
        runs.write_text(tmp_path / name, text)

    def now() -> dict[str, str]:
        return {n: (tmp_path / n).read_text() for n in old}

    with pytest.raises(RuntimeError), runs.Together(tmp_path):
        runs.write_text(tmp_path / "a.json", "2")
        raise RuntimeError
    assert now() == old
    with runs.Together(tmp_path):
        for name in old:
            runs.write_text(tmp_path / name, "2")
        assert now() == old
    assert set(now().values()) == {"2"}
    assert not (tmp_path / runs.Together.PLACE).exists()


def test_a_save_that_was_cut_while_moving_is_finished_later(tmp_path, monkeypatch):
    for name in ("a.json", "b.json"):
        runs.write_text(tmp_path / name, "1")
    settle, calls = runs.settle, []

    def cut(root) -> None:
        calls.append(root)
        if len(calls) == 1:  # the one before the save
            return settle(root)
        (root / runs.Together.PLACE / "files/a.json").replace(root / "a.json")

    monkeypatch.setattr(runs, "settle", cut)
    with runs.Together(tmp_path):
        for name in ("a.json", "b.json"):
            runs.write_text(tmp_path / name, "2")
    assert [(tmp_path / n).read_text() for n in ("a.json", "b.json")] == ["2", "1"]
    settle(tmp_path)
    assert [(tmp_path / n).read_text() for n in ("a.json", "b.json")] == ["2", "2"]


# ---------- Evidence ----------


def seen(value: str, minor: int, currency: str, at, **about) -> Seen:
    amount = Amount(minor=minor, currency=currency)
    return Seen(value, "https://a.test", at, amount=amount, **about)


def test_two_visitors_currencies_are_not_two_prices(tmp_path):
    vault = Vault(tmp_path)
    for n in range(6):
        pair = (("USD 20", 2000, "USD"), ("CAD 28", 2800, "CAD"))[n % 2]
        readings = keep(vault, seen(*pair, NOW + n * HOUR))
    assert [r.value for r in readings] == ["CAD 28", "USD 20"]
    assert [r.times for r in readings] == [3, 3]


def test_an_older_page_that_says_otherwise_does_not_become_the_newest(tmp_path):
    vault = Vault(tmp_path)
    keep(vault, Seen("now", "https://a.test", NOW))
    readings = keep(vault, Seen("before", "https://b.test", NOW - timedelta(days=2)))
    assert [r.value for r in readings] == ["now", "before"]
    readings = keep(vault, Seen("now", "https://b.test", NOW - timedelta(days=1)))
    assert [r.value for r in readings] == ["now", "before"]


def test_a_reading_names_its_reader_and_the_pages_own_words(tmp_path):
    [reading] = keep(
        Vault(tmp_path), Seen("in_stock", "https://a.test", NOW, connector="product_page", raw="x")
    )
    assert (reading.reader, reading.raw) == (f"product_page/{READER}", "x")
    [person] = keep(Vault(tmp_path / "b"), Seen("in_stock", "https://a.test", NOW))
    assert not {"reader", "raw"} & set(json.loads(person.model_dump_json()))


def test_the_words_behind_a_reading_are_found_and_short():
    page = shop_page("1,140.50", "OutOfStock")
    assert matched(page, "sold_out", 114050, "EUR") == "price 1,140.50, availability OutOfStock"
    assert matched(page, "in_stock", 9900, "EUR") is None
    assert matched("<p>Sold Out</p>", "sold_out", None, None, ["sold out"]) == "words sold out"
    assert len(matched("<p>x</p>", "sold_out", None, None, ["x" * 1]) or "") <= RAW


def test_another_games_trouble_reaches_the_owner_through_the_same_queue(tmp_path, monkeypatch):
    game = next(g for g in read_games() if g.id == "one-piece")
    monkeypatch.setattr(cloud, "GAME", game)
    files = daily.Files.load(tmp_path / "one-piece")
    trouble = Event(
        id="a", key="health:old", at=NOW, category="health", priority=1,
        title=Text(en="x", he="x"), url="https://site.test", tags=["push"],
    )  # fmt: skip
    files.outbox = Outbox(generated_at=NOW, events=[trouble])
    none = Cards(generated_at=NOW, rates={}, cards=[], suppliers=[], products=[], releases=[])
    files.cards = none
    main = daily.Files.load(tmp_path)
    main.outbox, main.cards = Outbox(generated_at=NOW), none.model_copy(deep=True)
    main.store()
    cloud.share_with_bot(files, tmp_path, NOW)
    [event] = daily.Files.load(tmp_path).outbox.events
    # The bot sends of One Piece only blisters, unless its radar is on. This is not of that kind.
    assert (event.game, event.key) == ("naruto", "health:old:one-piece")
    assert "push" in event.tags and "one_piece" not in event.tags
