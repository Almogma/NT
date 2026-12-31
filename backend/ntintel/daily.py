"""The daily and weekly reports, and the files each pass keeps.

Everything told here comes from the list of changes, so a report never says more than the history.
"""

import logging
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from statistics import mean
from typing import Literal, get_args

from pydantic import AwareDatetime, BaseModel, ConfigDict

from ntintel import runs as run_log
from ntintel.agent import ZONE, AgentSettings
from ntintel.cards import Cards
from ntintel.connectors import OPEN, is_opening, is_restock
from ntintel.dataset import Dataset, Topic
from ntintel.evidence import Vault
from ntintel.freshness import Count, Freshness
from ntintel.health import Health
from ntintel.history import (
    KEEP_CHANGES,
    POLICIES,
    SHIPPING,
    Change,
    Changes,
    Importance,
    PriceChange,
    label,
)
from ntintel.items import Item, Text, days_left, money
from ntintel.market import Market as MarketToday
from ntintel.opportunities import HOT, Current, Opportunities, Opportunity
from ntintel.outbox import Outbox
from ntintel.sites import Sites
from ntintel.trust import Trust

ARCHIVED_AT_ONCE = 500  # rows, so that the archive is not written in every pass
KEEP_REPORTS = 365
KEEP_WEEKS = 104
TOP = 10
DEADLINES_WITHIN = 14
WEEKLY_ON = 6  # Sunday, the first day of the week in Israel
LAUNCHES = 8

Section = Literal[
    "top",
    "new_suppliers",
    "verified_suppliers",
    "preorders",
    "cases",
    "products",
    "price_drops",
    "price_rises",
    "restocks",
    "expired",
    "updated",
    "recheck",
    "credibility",
    "israel",
    "policies",
    "official",
    "deadlines",
    "issues",
]
SECTIONS: tuple[Section, ...] = get_args(Section)

log = logging.getLogger(__name__)


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


class ReportChange(Model):
    """What changed, in ids and values for the site to put into words."""

    field: str
    before: str | None
    after: str | None
    before_he: str | None = None
    after_he: str | None = None
    price: PriceChange | None = None


class ReportItem(Model):
    title: Text
    url: str
    change: ReportChange | None = None
    importance: Importance | None = None
    supplier: str | None = None
    product: str | None = None
    opportunity: str | None = None


class ReportRuns(Model):
    monitor: int
    research: int
    failed: int


class Report(Model):
    version: Literal[1] = 1
    date: date
    since: AwareDatetime
    generated_at: AwareDatetime
    runs: ReportRuns
    sections: dict[Section, list[ReportItem]]
    coverage: dict[Topic, Count] = {}  # of the day before, which is over


class ReportLine(Model):
    date: date
    since: AwareDatetime
    generated_at: AwareDatetime
    counts: dict[Section, int]


class Market(Model):
    """One language's listings. Prices are what sellers ask, never what buyers paid."""

    listings: int
    orderable: int
    average_premium: float | None  # percent over the official price
    measured: int  # how many listings that average rests on


class Launch(Model):
    title: Text
    url: str
    date: date
    product: str


class Weekly(Model):
    version: Literal[1] = 1
    week: str  # 2026-W52
    since: AwareDatetime
    generated_at: AwareDatetime
    runs: ReportRuns
    markets: dict[Literal["en", "ja"], Market]
    countries: list[tuple[str, int]]  # those with the most listings open for orders
    opened: int
    restocked: int
    closed: int
    price_moves: list[ReportItem]  # the largest first
    new_suppliers: list[ReportItem]
    credibility: list[ReportItem]
    launches: list[Launch]
    days_measured: int
    coverage: dict[Topic, float | None]  # percent of due checks that succeeded


class WeekLine(Model):
    week: str
    since: AwareDatetime
    generated_at: AwareDatetime


class ReportIndex(Model):
    version: Literal[1] = 1
    reports: list[ReportLine] = []  # newest first
    weekly: list[WeekLine] = []


@dataclass
class Files:
    """What a pass keeps beside live.json."""

    directory: Path
    opportunities: Opportunities | None = None
    changes: Changes = field(default_factory=Changes)
    runs: run_log.Runs = field(default_factory=run_log.Runs)
    index: ReportIndex = field(default_factory=ReportIndex)
    freshness: Freshness | None = None
    trust: Trust | None = None
    sites: Sites | None = None
    evidence: Vault | None = None
    outbox: Outbox | None = None
    health: Health | None = None
    cards: Cards | None = None
    market: MarketToday | None = None  # made anew by every pass
    intel: BaseModel | None = None  # intel.py, which builds on this module
    profiles: BaseModel | None = None  # the same
    report: Report | None = None  # only when this pass wrote one
    weekly: Weekly | None = None  # the same

    @classmethod
    def load(cls, directory: Path) -> "Files":
        """A damaged file raises: starting over would lose the history. Those that every pass makes
        again are only told in the log."""

        def read(name: str, model, again: bool = False):
            path = directory / name
            try:
                return model.model_validate_json(path.read_text("utf-8")) if path.exists() else None
            except ValueError:
                if not again:
                    raise
                log.warning("%s is damaged and is made again", path)
                return None

        return cls(
            directory,
            opportunities=read("opportunities.json", Opportunities),
            changes=read("changes.json", Changes) or Changes(),
            runs=run_log.load(directory),
            index=read("reports/index.json", ReportIndex) or ReportIndex(),
            freshness=read("freshness.json", Freshness, again=True),
            trust=read("trust.json", Trust),
            sites=read("sites.json", Sites),
            evidence=Vault(directory),
            outbox=read("outbox.json", Outbox),
            cards=read("cards.json", Cards, again=True),
            health=read("health.json", Health, again=True),
        )

    def store(self) -> None:
        reports = self.directory / "reports"
        run_log.store(self.directory, self.runs)
        if self.opportunities:
            run_log.write(self.directory / "opportunities.json", self.opportunities)
        if self.freshness:
            run_log.write(self.directory / "freshness.json", self.freshness)
        if self.trust:
            run_log.write(self.directory / "trust.json", self.trust)
        if self.sites:
            run_log.write(self.directory / "sites.json", self.sites)
        if self.outbox:
            run_log.write(self.directory / "outbox.json", self.outbox, indent=None)
        if self.health:
            run_log.write(self.directory / "health.json", self.health)
        if self.cards:
            run_log.write(self.directory / "cards.json", self.cards, indent=None)
        if self.market:
            run_log.write(self.directory / "market.json", self.market)
        if self.intel and self.profiles:
            for name, file in (("intel", self.intel), ("profiles", self.profiles)):
                text = file.model_dump_json(exclude_none=True)
                run_log.write_text(self.directory / f"{name}.json", text + "\n")
        if self.evidence:
            self.evidence.store(datetime.now(UTC))
        self._archive()
        run_log.write(self.directory / "changes.json", self.changes)
        if self.report:
            run_log.write(reports / f"{self.report.date.isoformat()}.json", self.report)
        if self.weekly:
            run_log.write(reports / f"weekly-{self.weekly.week}.json", self.weekly)
        run_log.write(reports / "index.json", self.index)
        kept = {f"{line.date.isoformat()}.json" for line in self.index.reports}
        kept |= {f"weekly-{line.week}.json" for line in self.index.weekly} | {"index.json"}
        for path in reports.glob("*.json"):
            if path.name not in kept:
                run_log.remove(path)

    def _archive(self) -> None:
        """The change log is for reading, so it has an end. What passes it goes to a file for each
        month, archive/changes-2026-12.json, many rows at a time."""
        rows = self.changes.items
        if len(rows) <= KEEP_CHANGES + ARCHIVED_AT_ONCE:
            return
        self.changes.items, old = rows[:KEEP_CHANGES], rows[KEEP_CHANGES:]
        months: dict[str, list[Change]] = {}
        for row in old:
            months.setdefault(f"{row.at.astimezone(UTC):%Y-%m}", []).append(row)
        for month, moved in months.items():
            path = self.directory / "archive" / f"changes-{month}.json"
            had = {c.id for c in moved}
            text = path.read_text("utf-8") if path.exists() else "{}"
            kept = [c for c in Changes.model_validate_json(text).items if c.id not in had]
            run_log.write(path, Changes(items=[*moved, *kept]), indent=None)
        self.changes.archived = sorted({*self.changes.archived, *months}, reverse=True)


def _with_price(text: Text, item: Opportunity) -> Text:
    price = money(item.price_minor, item.currency)
    return Text(en=f"{text.en}, {price}", he=f"{text.he}, {price}") if price else text


# ---------- The daily report ----------

OFFICIAL = ("official_update",)  # the rest is in the changes


def build_report(
    data: Dataset,
    ranked: Opportunities,
    changes: Iterable[Change],
    feed: Iterable[Item],
    runs: run_log.Runs,
    settings: AgentSettings,
    since: datetime,
    now: datetime,
    coverage: Freshness | None = None,
) -> Report:
    sections: dict[Section, list[ReportItem]] = {name: [] for name in SECTIONS}
    by_id = {o.id: o for o in ranked.items}

    def add(section: Section, change: Change) -> None:
        sections[section].append(_told(change, by_id.get(change.ref)))

    minimum = settings.thresholds.min_credibility
    for change in changes:
        if change.at <= since or change.field == "removed" or change.rules:
            continue
        item = by_id.get(change.ref)
        match change.record, change.field:
            case "supplier", "added":
                add("new_suppliers", change)
            case "supplier", "status":
                trusted = change.after in ("verified_supplier", "trusted_candidate")
                add("verified_suppliers" if trusted else "updated", change)
            case "supplier", "flag":
                add("credibility", change)
            case "supplier", "credibility":
                add("credibility", change)
                if change.after and int(change.after) >= minimum > int(change.before or 0):
                    add("verified_suppliers", change)
            case "supplier", "israel":
                add("israel", change)
            case "supplier", name if name in POLICIES or name in SHIPPING:
                add("policies", change)
            case "supplier", _:
                add("updated", change)
            case "product", "added":
                add("products", change)
            case (("product" | "msrp" | "event"), _):
                add("official", change)
            case "opportunity", "added":
                if item and item.unit == "booster_case":
                    add("cases", change)
                elif change.after in OPEN:
                    add("preorders", change)
            case "opportunity", "state" if is_opening(change.since, change.after):
                back = is_restock(change.since, change.after)
                add("restocks" if back else "preorders", change)
            case "opportunity", "tier":
                if change.after == "expired":
                    add("expired", change)
                elif change.after == "needs_verification":
                    add("recheck", change)
            case "opportunity", "price" if change.price:
                fell = change.price.percent < 0
                doubted = fell and item is not None and "price_too_low" in item.gates
                add("recheck" if doubted else "price_drops" if fell else "price_rises", change)
            case "opportunity", (
                "price" | "quantity" | "max_per_customer" | "deposit" | "deadline"
            ):
                add("updated", change)
            case "source", "health":
                add("issues", change)
            case _:
                pass

    for news in feed:
        if news.kind in OFFICIAL and news.found_at > since:
            sections["official"].append(
                ReportItem(title=news.title, url=news.url, product=news.product)
            )
    today = now.astimezone(ZONE).date()
    for item in sorted(ranked.items, key=lambda o: o.deadline or date.max):
        if item.deadline and 0 <= (left := (item.deadline - today).days) <= DEADLINES_WITHIN:
            when, name = days_left(left), _with_price(label(item, data), item)
            sections["deadlines"].append(
                _item(item, Text(en=f"{name.en}: {when.en}", he=f"{name.he}: {when.he}"))
            )
    best = [o for o in ranked.items if o.tier in (*HOT, "interesting")][:TOP]
    sections["top"] = [_item(o, _with_price(label(o, data), o)) for o in best]

    for run in runs.runs:
        if run.finished_at > since and run.status == "failed":
            sections["issues"].append(_failed(run))
    return Report(
        date=today,
        since=since,
        generated_at=now,
        runs=_count_runs(runs, since),
        sections=sections,
        coverage=coverage.days[0].topics if coverage and coverage.days else {},
    )


def _count_runs(runs: run_log.Runs, since: datetime) -> ReportRuns:
    recent = [r for r in runs.runs if r.finished_at > since]
    return ReportRuns(
        monitor=sum(r.agent == "monitor" for r in recent),
        research=sum(r.agent == "research" for r in recent),
        failed=sum(r.status == "failed" for r in recent),
    )


def _failed(run: run_log.Run) -> ReportItem:
    name = {
        "monitor": Text(en="A monitoring run failed", he="הרצת ניטור נכשלה"),
        "research": Text(en="A research run failed", he="הרצת מחקר נכשלה"),
    }[run.agent]
    return ReportItem(title=name, url=run.url or "", importance="medium")


def _told(change: Change, item: Opportunity | None) -> ReportItem:
    detail = change.model_dump(
        include={"field", "before", "after", "before_he", "after_he", "price"}
    )
    return ReportItem(
        title=_with_price(change.title, item) if item else change.title,
        url=change.url,
        change=None if change.field == "added" else ReportChange(**detail),
        importance=change.importance,
        supplier=change.supplier,
        product=change.product,
        opportunity=change.ref if item else None,
    )


def _item(item: Opportunity, title: Text) -> ReportItem:
    return ReportItem(
        title=title,
        url=item.url,
        supplier=item.supplier,
        product=item.product,
        opportunity=item.id,
    )


def report_due(index: ReportIndex, clock: str, now: datetime) -> bool:
    local = now.astimezone(ZONE)
    done = index.reports[0].date if index.reports else None
    return done != local.date() and f"{local:%H:%M}" >= clock


def file_report(files: Files, report: Report) -> None:
    line = ReportLine(
        **report.model_dump(include={"date", "since", "generated_at"}),
        counts={name: len(items) for name, items in report.sections.items()},
    )
    others = [r for r in files.index.reports if r.date != report.date]
    files.index.reports = [line, *others][:KEEP_REPORTS]
    files.report = report


def report_since(index: ReportIndex, now: datetime) -> datetime:
    """Where the last report of an earlier day ended. A report made again covers its whole day."""
    today = now.astimezone(ZONE).date()
    if index.reports and index.reports[0].date == today:
        return index.reports[0].since
    return index.reports[0].generated_at if index.reports else now - timedelta(days=1)


def report_text(report: Report) -> Text:
    """The one line that goes to the owner's channels. The site holds the rest."""
    names = {
        "new_suppliers": ("new suppliers", "ספקים חדשים"),
        "preorders": ("pre-orders", "הזמנות מוקדמות"),
        "cases": ("sealed cases", "קייסים סגורים"),
        "price_drops": ("price drops", "ירידות מחיר"),
        "price_rises": ("price rises", "עליות מחיר"),
        "restocks": ("restocks", "חזרו למלאי"),
        "expired": ("expired", "הצעות שנסגרו"),
        "israel": ("changes in shipping to Israel", "שינויים במשלוח לישראל"),
        "policies": ("policy changes", "שינויי מדיניות"),
        "deadlines": ("deadlines ahead", "מועדים מתקרבים"),
    }
    counts = [(words, len(report.sections[key])) for key, words in names.items()]  # type: ignore[index]
    parts = [(words, n) for words, n in counts if n]
    if not parts:
        return Text(en="Daily report: nothing new", he="הדוח היומי: אין חדש")
    return Text(
        en="Daily report: " + ", ".join(f"{n} {w[0]}" for w, n in parts),
        he="הדוח היומי: " + ", ".join(f"{w[1]}: {n}" for w, n in parts),
    )


def current_offers(offers) -> dict[tuple[str, str, str], Current]:
    return {
        (o.supplier, o.product, o.unit): Current(
            o.state,
            o.price_minor,
            o.currency,
            o.checked_at,
            stated=o.stated,
            too_low=o.too_low,
            lately=o.lately,
            gone_at=o.gone_at,
        )
        for o in offers
    }


# ---------- The weekly report ----------


def week_of(now: datetime) -> str:
    year, week, _ = now.astimezone(ZONE).isocalendar()
    return f"{year}-W{week:02}"


def weekly_due(index: ReportIndex, clock: str, now: datetime) -> bool:
    """On Sunday at the report's hour, or on the first pass after a Sunday that was missed."""
    if not index.reports:
        return False  # Nothing was recorded yet, so there is no week to sum up.
    local = now.astimezone(ZONE)
    back = (local.weekday() - WEEKLY_ON) % 7
    if back == 0 and f"{local:%H:%M}" < clock:
        back = 7
    sunday = local.date() - timedelta(days=back)
    last = index.weekly[0].generated_at.astimezone(ZONE).date() if index.weekly else None
    first = index.reports[-1].date
    return sunday > first and (last is None or last < sunday)


def build_weekly(
    data: Dataset,
    ranked: Opportunities,
    changes: Iterable[Change],
    runs: run_log.Runs,
    freshness: Freshness | None,
    since: datetime,
    now: datetime,
) -> Weekly:
    by_id = {o.id: o for o in ranked.items}
    recent = [c for c in changes if c.at > since and not c.rules]

    def told(record: str, name: str) -> list[ReportItem]:
        return [_told(c, by_id.get(c.ref)) for c in recent if (c.record, c.field) == (record, name)]

    states = [c for c in recent if (c.record, c.field) == ("opportunity", "state")]
    moves = sorted(
        (c for c in recent if c.price), key=lambda c: -abs(c.price.percent if c.price else 0)
    )
    countries: dict[str, int] = {}
    for item in ranked.items:
        if item.state in OPEN and item.tier != "expired" and item.country:
            countries[item.country] = countries.get(item.country, 0) + 1
    today = now.astimezone(ZONE).date()
    ahead = sorted(
        (p for p in data.products if p.release_date and p.release_date >= today),
        key=lambda p: p.release_date or date.max,
    )
    days = (
        [d for d in freshness.days if d.date >= since.astimezone(ZONE).date()] if freshness else []
    )
    return Weekly(
        week=week_of(now),
        since=since,
        generated_at=now,
        runs=_count_runs(runs, since),
        markets={language: _market(ranked, language) for language in ("en", "ja")},
        countries=sorted(countries.items(), key=lambda pair: (-pair[1], pair[0]))[:TOP],
        opened=sum(
            is_opening(c.since, c.after) and not is_restock(c.since, c.after) for c in states
        ),
        restocked=sum(is_restock(c.since, c.after) for c in states),
        closed=sum(c.after == "sold_out" for c in states),
        price_moves=[_told(c, by_id.get(c.ref)) for c in moves[:TOP]],
        new_suppliers=told("supplier", "added"),
        credibility=told("supplier", "credibility"),
        launches=[
            Launch(
                title=Text(
                    en=" ".join(filter(None, (p.code, p.name))),
                    he=" ".join(filter(None, (p.code, p.name))),
                ),
                url=str(p.official_url or p.sources[0].url),
                date=p.release_date,
                product=p.id,
            )
            for p in ahead[:LAUNCHES]
            if p.release_date
        ],
        days_measured=len(days),
        coverage=_coverage([d.topics for d in days]),
    )


def _market(ranked: Opportunities, language: str) -> Market:
    items = [o for o in ranked.items if o.language == language and o.stage != "archived"]
    premiums = [o.premium for o in items if o.premium is not None]
    return Market(
        listings=len(items),
        orderable=sum(o.state in OPEN and o.tier != "expired" for o in items),
        average_premium=round(mean(premiums), 1) if premiums else None,
        measured=len(premiums),
    )


def _coverage(days: list[Mapping[Topic, Count]]) -> dict[Topic, float | None]:
    """Of the checks that were due, how many succeeded. None when nothing was due."""
    found: dict[Topic, float | None] = {}
    for topic in get_args(Topic):
        counts = [d[topic] for d in days if topic in d]
        due = sum(c.checked + c.pending for c in counts)
        found[topic] = round(100 * sum(c.verified for c in counts) / due, 1) if due else None
    return found


def file_weekly(files: Files, weekly: Weekly) -> None:
    line = WeekLine(**weekly.model_dump(include={"week", "since", "generated_at"}))
    others = [w for w in files.index.weekly if w.week != weekly.week]
    files.index.weekly = [line, *others][:KEEP_WEEKS]
    files.weekly = weekly
