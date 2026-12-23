"""After each pass: rank the opportunities, log what changed, and once a day write the report.

Everything told here comes from comparing what was known before with what is known now.
"""

import hashlib
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Literal, get_args

from pydantic import AwareDatetime, BaseModel, ConfigDict

from ntintel import runs as run_log
from ntintel.agent import ZONE, AgentSettings
from ntintel.connectors import OPEN
from ntintel.dataset import Dataset
from ntintel.items import UNITS, Item, Text, days_left, money
from ntintel.opportunities import Current, Opportunities, Opportunity, Rating

KEEP_CHANGES = 2000
KEEP_REPORTS = 365
TOP = 10
DEADLINES_WITHIN = 14

Section = Literal[
    "top",
    "new_suppliers",
    "verified_suppliers",
    "preorders",
    "cases",
    "products",
    "price_drops",
    "restocks",
    "expired",
    "credibility",
    "israel",
    "policies",
    "official",
    "deadlines",
]
SECTIONS: tuple[Section, ...] = get_args(Section)


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


class SupplierState(Model):
    status: str
    israel: str
    paypal: bool | None
    credibility: int | None
    methods: list[str]


class OpportunityState(Model):
    state: str
    price_minor: int | None
    currency: str | None
    tier: str
    also_at: int = 0


class Snapshot(Model):
    suppliers: dict[str, SupplierState]
    opportunities: dict[str, OpportunityState]
    products: list[str]


class Change(Model):
    """One field of one record, before and after. This is the public history of the data."""

    id: str
    at: AwareDatetime
    record: Literal["supplier", "opportunity", "product"]
    ref: str
    field: str  # "added", "removed", or the name of what changed
    before: str | None
    after: str | None
    title: Text
    url: str
    supplier: str | None = None
    product: str | None = None


class Changes(Model):
    version: Literal[1] = 1
    items: list[Change] = []  # newest first


class ReportChange(Model):
    field: str
    before: str | None
    after: str | None


class ReportItem(Model):
    title: Text
    url: str
    change: ReportChange | None = None  # what changed, in ids for the site to put into words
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


class ReportLine(Model):
    date: date
    since: AwareDatetime
    generated_at: AwareDatetime
    counts: dict[Section, int]


class ReportIndex(Model):
    version: Literal[1] = 1
    reports: list[ReportLine] = []  # newest first


@dataclass
class Files:
    """What this module keeps beside live.json."""

    directory: Path
    opportunities: Opportunities | None = None
    changes: Changes = field(default_factory=Changes)
    runs: run_log.Runs = field(default_factory=run_log.Runs)
    index: ReportIndex = field(default_factory=ReportIndex)
    report: Report | None = None  # only when this pass wrote one

    @classmethod
    def load(cls, directory: Path) -> "Files":
        """A damaged file raises: starting over would lose the history."""
        files = cls(directory, runs=run_log.load(directory))
        if (path := directory / "opportunities.json").exists():
            files.opportunities = Opportunities.model_validate_json(path.read_text("utf-8"))
        if (path := directory / "changes.json").exists():
            files.changes = Changes.model_validate_json(path.read_text("utf-8"))
        if (path := directory / "reports" / "index.json").exists():
            files.index = ReportIndex.model_validate_json(path.read_text("utf-8"))
        return files

    def store(self) -> None:
        run_log.store(self.directory, self.runs)
        if self.opportunities:
            run_log.write(self.directory / "opportunities.json", self.opportunities)
        run_log.write(self.directory / "changes.json", self.changes)
        run_log.write(self.directory / "reports" / "index.json", self.index)
        if self.report:
            name = f"{self.report.date.isoformat()}.json"
            run_log.write(self.directory / "reports" / name, self.report)
        kept = {f"{line.date.isoformat()}.json" for line in self.index.reports}
        for path in (self.directory / "reports").glob("????-??-??.json"):
            if path.name not in kept:
                path.unlink()


# ---------- What changed ----------


def snapshot(data: Dataset, ranked: Opportunities, ratings: Mapping[str, Rating]) -> Snapshot:
    return Snapshot(
        suppliers={
            s.id: SupplierState(
                status=s.status,
                israel=s.shipping.status,
                paypal=s.accepts_paypal,
                credibility=ratings[s.id].score if s.id in ratings else None,
                methods=sorted({p.method for p in s.payments}),
            )
            for s in data.suppliers
        },
        opportunities={
            o.id: OpportunityState(
                state=o.state,
                price_minor=o.price_minor,
                currency=o.currency,
                tier=o.tier,
                also_at=len(o.also_at),
            )
            for o in ranked.items
        },
        products=sorted(p.id for p in data.products),
    )


def label(item: Opportunity, data: Dataset) -> Text:
    product = next(p for p in data.products if p.id == item.product)
    plain = (item.unit or "").replace("_", " ")
    unit = UNITS.get(item.unit or "", Text(en=plain, he=plain))
    name = product.code or product.name
    return Text(
        en=" ".join(filter(None, (name, unit.en, f"at {item.supplier_name}"))),
        he=" ".join(filter(None, (name, unit.he, f"ב-{item.supplier_name}"))),
    )


def _with_price(text: Text, item: Opportunity) -> Text:
    price = money(item.price_minor, item.currency)
    return Text(en=f"{text.en}, {price}", he=f"{text.he}, {price}") if price else text


def _say(value: object) -> str | None:
    return None if value is None else str(value).lower() if isinstance(value, bool) else str(value)


def compare(
    before: Snapshot, now: Snapshot, data: Dataset, ranked: Opportunities, at: datetime
) -> list[Change]:
    found: list[Change] = []

    def add(record, ref: str, name: str, old: object, new: object, **about) -> None:
        digest = hashlib.sha256(f"{record}|{ref}|{name}|{at.isoformat()}".encode()).hexdigest()
        found.append(
            Change(
                id=digest[:16],
                at=at,
                record=record,
                ref=ref,
                field=name,
                before=_say(old),
                after=_say(new),
                **about,
            )
        )

    for supplier in data.suppliers:
        about = {
            "title": Text(en=supplier.name, he=supplier.name),
            "url": str(supplier.website or supplier.claims[0].url),
            "supplier": supplier.id,
        }
        new, old = now.suppliers[supplier.id], before.suppliers.get(supplier.id)
        if old is None:
            add("supplier", supplier.id, "added", None, new.status, **about)
            continue
        for name in ("status", "israel", "paypal", "credibility"):
            if getattr(old, name) != getattr(new, name):
                add("supplier", supplier.id, name, getattr(old, name), getattr(new, name), **about)
        if old.methods != new.methods:
            join = ", ".join
            add("supplier", supplier.id, "payments", join(old.methods), join(new.methods), **about)

    for item in ranked.items:
        about = {
            "title": label(item, data),
            "url": item.url,
            "supplier": item.supplier,
            "product": item.product,
        }
        new, old = now.opportunities[item.id], before.opportunities.get(item.id)
        if old is None:
            add("opportunity", item.id, "added", None, new.state, **about)
            continue
        if old.state != new.state:
            add("opportunity", item.id, "state", old.state, new.state, **about)
        prices = (old.price_minor, old.currency), (new.price_minor, new.currency)
        if prices[0] != prices[1]:
            add("opportunity", item.id, "price", money(*prices[0]), money(*prices[1]), **about)
        if old.tier != new.tier:
            add("opportunity", item.id, "tier", old.tier, new.tier, **about)

    for product in data.products:
        if product.id not in before.products:
            title = " ".join(filter(None, (product.code, product.name)))
            url = str(product.official_url or product.sources[0].url)
            text = Text(en=title, he=title)
            add("product", product.id, "added", None, None, title=text, url=url, product=product.id)

    # Records are meant to stay, so a removal is worth a line of its own.
    for record, had, has in (
        ("supplier", before.suppliers, now.suppliers),
        ("opportunity", before.opportunities, now.opportunities),
    ):
        for ref in sorted(set(had) - set(has)):
            title = Text(en=ref, he=ref)
            add(record, ref, "removed", None, None, title=title, url="")
    return found


# ---------- The daily report ----------

OFFICIAL = ("official_update", "msrp_published", "msrp_changed")


def build_report(
    data: Dataset,
    ranked: Opportunities,
    changes: Iterable[Change],
    feed: Iterable[Item],
    runs: run_log.Runs,
    settings: AgentSettings,
    since: datetime,
    now: datetime,
) -> Report:
    sections: dict[Section, list[ReportItem]] = {name: [] for name in SECTIONS}
    by_id = {o.id: o for o in ranked.items}

    def add(section: Section, change: Change) -> None:
        item = by_id.get(change.ref)
        sections[section].append(
            ReportItem(
                title=_with_price(change.title, item) if item else change.title,
                url=change.url,
                change=None
                if change.field == "added"
                else ReportChange(field=change.field, before=change.before, after=change.after),
                supplier=change.supplier,
                product=change.product,
                opportunity=change.ref if item else None,
            )
        )

    minimum = settings.thresholds.min_credibility
    for change in changes:
        if change.at <= since or change.field == "removed":
            continue
        item = by_id.get(change.ref)
        match change.record, change.field:
            case "supplier", "added":
                add("new_suppliers", change)
            case "supplier", "status":
                if change.after in ("verified_supplier", "trusted_candidate"):
                    add("verified_suppliers", change)
                else:
                    add("policies", change)
            case "supplier", "credibility":
                add("credibility", change)
                if change.after and int(change.after) >= minimum > int(change.before or 0):
                    add("verified_suppliers", change)
            case "supplier", "israel":
                add("israel" if change.after == "confirmed" else "policies", change)
            case "supplier", ("paypal" | "payments"):
                add("policies", change)
            case "product", "added":
                add("products", change)
            case "opportunity", "added":
                if item and item.unit == "booster_case":
                    add("cases", change)
                elif change.after == "preorder":
                    add("preorders", change)
            case "opportunity", "state" if change.after in OPEN:
                back = change.before == "sold_out" or change.after == "in_stock"
                add("restocks" if back else "preorders", change)
            case "opportunity", "tier" if change.after == "expired":
                add("expired", change)
            case "opportunity", "price" if item and _fell(change):
                add("price_drops", change)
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
    best = [o for o in ranked.items if o.tier in ("hot", "good")][:TOP]
    sections["top"] = [_item(o, _with_price(label(o, data), o)) for o in best]

    recent = [r for r in runs.runs if r.finished_at > since]
    return Report(
        date=today,
        since=since,
        generated_at=now,
        runs=ReportRuns(
            monitor=sum(r.agent == "monitor" for r in recent),
            research=sum(r.agent == "research" for r in recent),
            failed=sum(r.status == "failed" for r in recent),
        ),
        sections=sections,
    )


def _item(item: Opportunity, title: Text) -> ReportItem:
    return ReportItem(
        title=title,
        url=item.url,
        supplier=item.supplier,
        product=item.product,
        opportunity=item.id,
    )


def _fell(change: Change) -> bool:
    """Whether a price went down. Prices in two currencies are not compared."""

    def parse(text: str | None) -> tuple[str, float] | None:
        if not text:
            return None
        currency, amount = text.split(" ", 1)
        return currency, float(amount.replace(",", ""))

    old, new = parse(change.before), parse(change.after)
    return bool(old and new and old[0] == new[0] and new[1] < old[1])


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
        "cases": ("sealed cases", "קרטונים סגורים"),
        "price_drops": ("price drops", "ירידות מחיר"),
        "restocks": ("restocks", "חזרו למלאי"),
        "expired": ("expired", "הצעות שנסגרו"),
        "israel": ("newly ship to Israel", "התחילו לשלוח לישראל"),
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
        (o.supplier, o.product, o.unit): Current(o.state, o.price_minor, o.currency, o.checked_at)
        for o in offers
    }
