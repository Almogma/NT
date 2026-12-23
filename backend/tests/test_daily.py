import json
import subprocess
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import pytest
from pydantic import ValidationError

from ntintel import daily, runs
from ntintel.agent import FACTORS, AgentSettings, next_daily
from ntintel.cloud import Pass, State, credibility_ratings
from ntintel.dataset import read_dataset
from ntintel.fetch import FetchError
from ntintel.freshness import Freshness
from ntintel.history import Changes
from ntintel.opportunities import Current, FactorScore, Opportunities, Ranking, Rating, total
from ntintel.review import review

ROOT = Path(__file__).parents[2]
SAMPLES = ROOT / "frontend/src/samples"
NOW = datetime(2026, 12, 24, 10, 0, tzinfo=UTC)
RATES = {"EUR": 0.25, "USD": 0.27, "SGD": 0.35, "CAD": 0.37, "SEK": 2.8, "CHF": 0.23, "JPY": 42.0}
OFFER = "offer:nosolomerch/nt-01-en/booster_box"
WEIGHTS = [25, 12, 20, 8, 8, 4, 4, 7, 2, 2, 4, 2, 2]
RATED = {"nosolomerch": Rating(90, "excellent")}


def make_settings() -> AgentSettings:
    """Fixed, because the owner may change data/agent.json at any time."""
    return AgentSettings(
        version=1,
        monitor={},
        research={},
        report={},
        weights=dict(zip(FACTORS, WEIGHTS, strict=True)),
        thresholds={},
        countries=["IL"],
        languages=["en"],
        keywords=["Naruto"],
        sources=["reddit"],
    )


@pytest.fixture(scope="module")
def data():
    return read_dataset()


def rank(data, now=NOW, **about) -> dict:
    ranked = Ranking(data, make_settings(), now, **{"rates": RATES, **about}).rank()
    return {o.id: o for o in ranked.items}


def edit_offer(data, **fields):
    """The dataset with NoSoloMerch's listing changed."""
    offers = [
        o.model_copy(update=fields) if o.supplier == "nosolomerch" else o for o in data.offers
    ]
    return data.model_copy(update={"offers": offers})


# ---------- The score ----------


def test_what_is_not_known_lowers_the_coverage_and_never_the_score():
    weights = dict.fromkeys(FACTORS, 0) | {"premium": 30, "market": 10, "israel": 10}
    factors = [
        FactorScore(id="premium", weight=30, earned=None),
        FactorScore(id="market", weight=10, earned=5),
        FactorScore(id="israel", weight=10, earned=10),
    ]
    assert total(factors, weights) == (75, 40)
    assert total(factors[:1], weights) == (0, 0)


def test_a_cheap_offer_from_an_unrated_seller_needs_verification(data):
    cheap = edit_offer(data, price=data.offers[0].price.model_copy(update={"amount": 40}))
    item = rank(cheap)[OFFER]
    assert item.market_gap < -60
    assert item.tier == "needs_verification"
    assert "supplier_unrated" in item.gates

    low = rank(cheap, ratings={"nosolomerch": Rating(59, "caution")})[OFFER]
    assert (low.tier, "supplier_low" in low.gates) == ("needs_verification", True)
    strong = rank(cheap, ratings=RATED)[OFFER]
    assert strong.tier in ("hot", "good")
    assert not set(strong.gates) & {"supplier_unrated", "supplier_low"}


def test_a_hot_offer_and_what_stops_it(data):
    supplier = next(s for s in data.suppliers if s.id == "nosolomerch")
    shipping = supplier.shipping.model_copy(update={"status": "confirmed"})
    sure = supplier.model_copy(update={"shipping": shipping, "accepts_paypal": True})
    others = [s for s in data.suppliers if s is not supplier]
    cheap = edit_offer(data, price=data.offers[0].price.model_copy(update={"amount": 90}))
    cheap = cheap.model_copy(update={"suppliers": [sure, *others]})
    assert rank(cheap, ratings=RATED)[OFFER].tier == "hot"

    later = rank(cheap, NOW + timedelta(days=9), ratings=RATED)[OFFER]
    assert (later.tier, "stale" in later.gates) == ("needs_verification", True)
    assert rank(edit_offer(cheap, price=None), ratings=RATED)[OFFER].tier != "hot"
    assert rank(edit_offer(cheap, state="announced"), ratings=RATED)[OFFER].tier != "hot"
    without_rates = rank(cheap, ratings=RATED, rates={})[OFFER]
    assert "price_unmeasured" in without_rates.gates
    assert without_rates.tier != "hot"
    risky = sure.model_copy(update={"status": "high_risk"})
    risky = cheap.model_copy(update={"suppliers": [risky, *others]})
    assert rank(risky, ratings=RATED)[OFFER].tier == "needs_verification"


def test_every_supplier_is_rated_by_the_credibility_engine(data):
    ratings = credibility_ratings(data, NOW)
    assert ratings.keys() == {s.id for s in data.suppliers}
    items = [o for o in rank(data, ratings=ratings).values() if o.supplier]
    assert all(o.credibility == ratings[o.supplier].score for o in items)
    assert all("supplier_unrated" in o.gates or o.credibility is not None for o in items)


def test_sellers_without_a_record_are_never_presented_as_verified(data):
    unknown = [o for o in rank(data).values() if o.supplier is None and o.tier != "expired"]
    assert unknown
    assert {o.tier for o in unknown} == {"needs_verification"}


def test_monitoring_overrides_an_older_reading(data):
    key = ("nosolomerch", "nt-01-en", "booster_box")
    read = Current("sold_out", 15000, "EUR", NOW)
    item = rank(data, current={key: read})[OFFER]
    assert (item.state, item.price_minor, item.tier) == ("sold_out", 15000, "expired")
    assert item.quantity is None  # it was counted before the listing sold out
    old = Current("sold_out", 15000, "EUR", datetime(2026, 1, 1, tzinfo=UTC))
    assert rank(data, current={key: old})[OFFER].state == "preorder"


def test_deadlines_close_an_opportunity_and_the_day_it_closed_is_kept(data):
    case = "post:sg-case-1900"
    open_ = Ranking(data, make_settings(), NOW, rates=RATES).rank()
    after = datetime(2026, 12, 27, 10, tzinfo=UTC)
    closed = Ranking(data, make_settings(), after, rates=RATES, before=open_).rank()
    again = Ranking(
        data, make_settings(), after + timedelta(days=1), rates=RATES, before=closed
    ).rank()
    [first], [second] = ([o for o in r.items if o.id == case] for r in (closed, again))
    assert (first.tier, first.closed_at) == ("expired", after)
    assert second.closed_at == after


def test_a_shops_post_about_its_own_listing_is_one_opportunity(data):
    channel = data.channels[0].model_copy(update={"id": "shop-x", "supplier": "nosolomerch"})
    post = next(p for p in data.posts if p.id == "it-jumanji-box").model_copy(
        update={"id": "again", "channel": "shop-x", "deadline": date(2026, 12, 30)}
    )
    twice = data.model_copy(
        update={"channels": [*data.channels, channel], "posts": [*data.posts, post]}
    )
    ranking = Ranking(twice, make_settings(), NOW, rates=RATES)
    items = {o.id: o for o in ranking.rank().items}
    assert "post:again" not in items
    assert str(post.url) in items[OFFER].also_at
    assert items[OFFER].deadline == date(2026, 12, 30)


# ---------- Changes, reports and runs ----------


class Unreachable:
    def get(self, url: str) -> str:
        raise FetchError("the site answered 503", 503)


class Days:
    """Passes in a row, with the files they leave behind."""

    def __init__(self, data, directory: Path) -> None:
        self.data, self.live, self.state = data, None, State()
        self.files = daily.Files.load(directory)
        self.directory, self.now = directory, NOW

    def check(self, *, hours: float = 24, settings: AgentSettings | None = None, **about) -> Pass:
        run = Pass(self.data, self.live, self.state, Unreachable(), self.now, lambda: RATES)
        run.run()
        ratings = about.pop("ratings", {})
        self.record = review(run, self.files, settings or make_settings(), ratings, **about)
        self.files.runs.add(self.record.model_copy(update={"id": f"{self.now:%Y%m%dT%H%M}"}))
        self.files.store()
        self.files = daily.Files.load(self.directory)
        self.live, self.state = run.live, State.model_validate_json(run.state.model_dump_json())
        self.now += timedelta(hours=hours)
        return run


@pytest.fixture
def days(data, tmp_path):
    return Days(data, tmp_path)


def kinds(run: Pass) -> list[str]:
    return [i.kind for i in run.live.feed if i.kind in ("opportunity", "daily_report")]


def read_report(days: Days, day: str) -> daily.Report:
    path = days.directory / "reports" / f"{day}.json"
    return daily.Report.model_validate_json(path.read_text())


def test_the_first_pass_is_a_starting_point_not_news(days):
    run = days.check()
    assert kinds(run) == []
    assert days.files.changes.items == []
    assert days.files.index.reports == []
    assert (days.record.new_suppliers, days.record.records_updated) == (0, 0)
    assert days.record.status == "partial"  # no page answered
    assert days.record.sources_failed == days.record.sources_checked == len(days.record.errors)


def test_changes_are_logged_counted_and_reported_once(days, data):
    days.data = data.model_copy(update={"suppliers": data.suppliers[:-1]})
    gone = data.suppliers[-1].id
    days.data = days.data.model_copy(
        update={
            "offers": [o for o in data.offers if o.supplier != gone],
            "channels": [
                c.model_copy(update={"supplier": None}) if c.supplier == gone else c
                for c in data.channels
            ],
        }
    )
    days.check(hours=20)
    lower = data.offers[0].price.model_copy(update={"amount": 100})
    days.data = edit_offer(data, price=lower, checked_at=days.now)
    run = days.check(ratings=RATED)
    fields = {(c.ref, c.field): (c.before, c.after) for c in days.files.changes.items}
    assert (gone, "added") in fields
    assert fields[OFFER, "price"] == ("EUR 140.00", "EUR 100.00")
    assert fields["nosolomerch", "credibility"] == (None, "90")
    assert days.record.new_suppliers == 1

    report = read_report(days, "2026-12-25")
    assert [i.supplier for i in report.sections["new_suppliers"]] == [gone]
    assert [i.opportunity for i in report.sections["price_drops"]] == [OFFER]
    assert [i.supplier for i in report.sections["verified_suppliers"]] == ["nosolomerch"]
    assert report.runs.monitor == 1
    assert kinds(run).count("daily_report") == 1

    days.check(ratings=RATED)
    after = read_report(days, "2026-12-26")
    assert after.since == report.generated_at
    assert not after.sections["new_suppliers"] and not after.sections["price_drops"]
    assert [r.date.isoformat() for r in days.files.index.reports] == ["2026-12-26", "2026-12-25"]


def test_the_report_waits_for_its_hour_and_comes_once_a_day(days):
    days.now = datetime(2026, 12, 24, 5, 30, tzinfo=UTC)  # 07:30 in Israel
    days.check(hours=0.25)
    days.check(hours=0.5)
    assert days.files.index.reports == []
    assert "daily_report" in kinds(days.check(hours=1))  # 08:15
    generated = days.files.index.reports[0].generated_at
    days.check()
    assert days.files.index.reports[0].generated_at == generated


def test_a_report_made_again_keeps_the_whole_day(days):
    days.check()
    days.check(hours=3)
    first = days.files.index.reports[0]
    days.check(report_now=True)
    [again] = [r for r in days.files.index.reports if r.date == first.date]
    assert again.since == first.since
    assert again.generated_at > first.generated_at


def test_a_missing_daily_research_is_reported_once_a_day(days):
    def told(run):
        return [i for i in run.found if i.source == "research"]

    assert told(days.check()) == []  # it never ran, so nothing is late yet
    days.files.runs.add(
        days.record.model_copy(
            update={"id": "r1", "agent": "research", "started_at": NOW, "finished_at": NOW}
        )
    )
    days.now = NOW + timedelta(hours=20)
    assert told(days.check(hours=8)) == []
    assert len(told(days.check(hours=1))) == 1
    assert told(days.check(hours=24)) == []
    paused = make_settings()
    paused.research.paused = True
    assert told(days.check(settings=paused)) == []


def test_the_log_keeps_the_newest_runs_of_each_agent():
    log = runs.Runs()
    for number in range(400):
        moment = NOW + timedelta(minutes=30 * number)
        log.add(
            runs.Run(
                id=str(number),
                agent="monitor" if number % 100 else "research",
                started_at=moment,
                finished_at=moment,
                status="ok",
                trigger="schedule",
            )
        )
    assert [r.id for r in log.runs][:2] == ["399", "398"]
    assert sum(r.agent == "monitor" for r in log.runs) == runs.KEEP["monitor"]
    assert sum(r.agent == "research" for r in log.runs) == 4


def test_a_failed_pass_is_recorded_beside_the_last_good_files(tmp_path, monkeypatch):
    monkeypatch.setenv("GITHUB_RUN_ID", "77")
    monkeypatch.setenv("GITHUB_SERVER_URL", "https://github.com")
    monkeypatch.setenv("GITHUB_REPOSITORY", "Almogma/NT")
    monkeypatch.setenv("GITHUB_EVENT_NAME", "schedule")
    monkeypatch.setattr("sys.argv", ["runs", str(tmp_path)])
    assert runs.main() == 0
    [run] = runs.load(tmp_path).runs
    assert (run.status, run.trigger, run.id) == ("failed", "schedule", "github:77.1")
    assert run.url == "https://github.com/Almogma/NT/actions/runs/77"
    assert [p.name for p in tmp_path.iterdir()] == ["runs.json"]


@pytest.mark.parametrize(
    "bad",
    [
        {"url": "javascript:alert(1)"},
        {"finished_at": NOW - timedelta(hours=1)},
        {"new_suppliers": -1},
        {"errors": [{"source": "x", "message": "y" * 301}]},
    ],
)
def test_a_run_record_from_outside_is_checked(bad):
    good = {
        "id": "r",
        "agent": "research",
        "started_at": NOW,
        "finished_at": NOW,
        "status": "ok",
        "trigger": "schedule",
    }
    runs.Run.model_validate(good)
    with pytest.raises(ValidationError):
        runs.Run.model_validate(good | bad)


def test_the_next_runs_are_the_ones_in_the_schedule():
    workflow = (ROOT / ".github/workflows/monitor.yml").read_text()
    assert f'cron: "{",".join(map(str, runs.MINUTES))} * * * *"' in workflow
    late = datetime(2026, 12, 24, 23, 50, tzinfo=UTC)
    assert runs.next_pass(late) == datetime(2026, 12, 25, 0, 11, tzinfo=UTC)
    # Israel moves its clocks on 26 March 2027, and the hour stays the same for the owner.
    before = datetime(2027, 3, 25, 12, tzinfo=UTC)
    assert next_daily("06:30", before).astimezone(UTC).hour == 3
    assert next_daily("06:30", before - timedelta(days=1)).astimezone(UTC).hour == 4


def test_settings_must_be_complete():
    raw = json.loads((ROOT / "data/agent.json").read_text())
    AgentSettings.model_validate(raw)
    for change in (
        {"weights": {k: v for k, v in raw["weights"].items() if k != "market"}},
        {"thresholds": raw["thresholds"] | {"good": 100, "hot": 1}},
        {"research": {"paused": False, "daily_at": "25:00"}},
        {"extra": 1},
    ):
        with pytest.raises(ValidationError):
            AgentSettings.model_validate(raw | change)


def test_the_samples_the_website_is_tested_with_are_valid():
    for name, model in {
        "opportunities": Opportunities,
        "changes": Changes,
        "runs": runs.Runs,
        "report": daily.Report,
        "report_index": daily.ReportIndex,
        "freshness": Freshness,
        "weekly": daily.Weekly,
    }.items():
        text = (SAMPLES / f"{name}.json").read_text()
        assert json.loads(model.model_validate_json(text).model_dump_json()) == json.loads(text)


def test_every_file_survives_the_live_data_branch(tmp_path):
    script = ROOT / ".github/scripts/live-data.sh"
    remote = tmp_path / "remote.git"
    subprocess.run(["git", "init", "-q", "--bare", remote], check=True)
    first, second = tmp_path / "first", tmp_path / "second"
    (first / "reports").mkdir(parents=True)
    for name in ("live.json", "state.json", "runs.json", "reports/2026-12-24.json"):
        (first / name).write_text("{}")
    env = {"LIVE_DATA_REMOTE": str(remote), "PATH": "/usr/bin:/bin"}
    for action, directory in (("save", first), ("load", second), ("save", second)):
        subprocess.run([script, action, directory], check=True, env=env)
    left = {str(p.relative_to(second)) for p in second.rglob("*.json")}
    assert left == {"live.json", "state.json", "runs.json", "reports/2026-12-24.json"}
