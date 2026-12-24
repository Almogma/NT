"""How current each published record is, and what was checked today.

An attempt is not a verification. A page that did not answer moves only the attempt; the record
stays as old as its last good reading, and what is known about it does not change.
"""

from collections.abc import Iterable, Mapping
from datetime import UTC, date, datetime, timedelta
from typing import Literal, get_args

from pydantic import AwareDatetime, BaseModel, ConfigDict

from ntintel.agent import ZONE, AgentSettings
from ntintel.closed import why_closed
from ntintel.dataset import Check, Dataset, Supplier, Topic
from ntintel.history import Facts
from ntintel.items import Text
from ntintel.opportunities import Attempt, Opportunities

KEEP_DAYS = 180
EXPIRING = 0.75  # of the time a record stays fresh
RETRY = timedelta(hours=6)  # after a first failure, twice as long after each next one
CLOSED_EVERY, ARCHIVED_EVERY = timedelta(days=7), timedelta(days=60)
TOPICS: tuple[Topic, ...] = get_args(Topic)

Status = Literal["fresh", "expiring", "stale", "unreachable", "manual", "archived"]
By = Literal["monitor", "research", "manual"]
# The product list of Bandai's site for each region, which the scheduled job reads.
LISTS = {"global": "bandai-products", "japan": "bandai-jp-products", "asia": "bandai-asia-products"}


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Reading(Model):
    """What the scheduled job knows about one of its pages."""

    verified_at: AwareDatetime | None
    attempted_at: AwareDatetime | None
    failures: int
    next_check_at: AwareDatetime | None
    error: str | None


class Record(Model):
    record: Literal["opportunity", "supplier", "product", "msrp", "event", "channel"]
    ref: str
    topic: Topic
    title: Text
    url: str
    discovered_at: AwareDatetime | None
    attempted_at: AwareDatetime | None
    verified_at: AwareDatetime | None  # None: never investigated
    changed_at: AwareDatetime | None
    next_check_at: AwareDatetime
    failures: int
    status: Status
    reason: str | None
    by: By


class Count(Model):
    total: int = 0
    checked: int = 0  # attempts today
    verified: int = 0  # attempts today that succeeded
    failed: int = 0
    pending: int = 0  # due, and not yet tried today
    manual: int = 0
    unauthorized: int = 0  # the site bars programs, or asks to sign in: only a person may look


class Day(Model):
    date: date
    topics: dict[Topic, Count]


class Freshness(Model):
    version: Literal[1] = 1
    generated_at: AwareDatetime
    records: list[Record]
    today: Day
    days: list[Day] = []  # earlier days, newest first


def attempts(checks: Iterable[Check], ranked_ids: Iterable[str]) -> dict[str, Attempt]:
    """Research's looks at listings. A post about three products is one page and three items."""
    found = {}
    by_ref = {c.ref: c for c in checks if c.topic == "listing"}
    for name in ranked_ids:
        check = by_ref.get(name) or by_ref.get(name.split("/")[0])
        if check:
            found[name] = Attempt(check.verified_at, check.failures)
    return found


class Survey:
    def __init__(
        self,
        data: Dataset,
        ranked: Opportunities,
        facts: Facts,
        settings: AgentSettings,
        now: datetime,
        *,
        pages: Mapping[str, Reading],  # by watch id
        changed: Mapping[tuple[str, str], datetime],
    ) -> None:
        self.data, self.ranked, self.facts, self.settings = data, ranked, facts, settings
        self.now, self.pages, self.changed = now, pages, changed
        self.checks = {(c.topic, c.ref): c for c in data.checks}
        self.records: list[Record] = []

    def run(self) -> list[Record]:
        self._listings()
        for supplier in self.data.suppliers:
            self._supplier(supplier)
        self._official()
        self._events_and_channels()
        return self.records

    def _add(
        self,
        kind,
        ref: str,
        topic: Topic,
        title: Text,
        url: str,
        verified: datetime | None,
        *,
        page: Reading | None = None,
        check_ref: str | None = None,
        discovered: datetime | None = None,
        closed: bool = False,
        archived: bool = False,
        by: By = "research",
    ) -> None:
        check = self.checks.get((topic, check_ref or ref))
        attempted, failures, reason = verified, 0, None
        if check:
            verified = max(filter(None, (verified, check.verified_at)), default=None)
            if attempted is None or check.attempted_at >= attempted:
                attempted, failures, reason = check.attempted_at, check.failures, check.reason
        if page and page.attempted_at:
            verified = max(filter(None, (verified, page.verified_at)), default=None)
            if attempted is None or page.attempted_at >= attempted:
                attempted, failures, reason = page.attempted_at, page.failures, page.error
        if page:
            by = "monitor"
        if reason == "barred" or (by == "research" and why_closed(url)):
            by = "manual"
        lasts = timedelta(hours=self.settings.freshness[topic])
        if archived:
            lasts = max(lasts, ARCHIVED_EVERY)
        elif closed:  # It may open again, so it is still looked at.
            lasts = max(lasts, CLOSED_EVERY)

        if failures and attempted:
            next_check = attempted + min(RETRY * 2 ** min(failures - 1, 6), max(lasts, RETRY))
        else:
            next_check = verified + lasts if verified else self.now
        if page and page.next_check_at:
            next_check = page.next_check_at

        age = self.now - verified if verified else None
        status: Status
        if archived:
            status = "archived"
        elif by == "manual":
            status = "manual"
        elif failures:
            status = "unreachable"
        elif age is None or age > lasts:
            status = "stale"
        else:
            status = "expiring" if age > lasts * EXPIRING else "fresh"
        self.records.append(
            Record(
                record=kind,
                ref=ref,
                topic=topic,
                title=title,
                url=url,
                discovered_at=discovered,
                attempted_at=attempted,
                verified_at=verified,
                changed_at=self.changed.get((kind, ref)),
                next_check_at=next_check,
                failures=failures,
                status=status,
                reason=reason,
                by=by,
            )
        )

    def _listings(self) -> None:
        pages = {
            f"offer:{w.offer.supplier}/{w.offer.product}/{w.offer.unit}": self.pages[w.id]
            for w in self.data.watch
            if w.offer and w.id in self.pages
        }
        for item in self.ranked.items:
            self._add(
                "opportunity",
                item.id,
                "listing",
                self.facts["opportunity"][item.id].title,
                item.url,
                item.verified_at,
                page=pages.get(item.id),
                check_ref=item.id.split("/")[0] if item.origin == "post" else item.id,
                discovered=item.discovered_at,
                closed=item.stage in ("expired", "unavailable"),
                archived=item.stage == "archived",
            )

    def _supplier(self, supplier: Supplier) -> None:
        title = Text(en=supplier.name, he=supplier.name)
        site = str(supplier.website or supplier.claims[0].url)
        reviewed = next((c for c in self.data.credibility if c.supplier == supplier.id), None)
        shipping = max((c.checked_at for c in supplier.shipping.evidence), default=None)
        payments = max((p.evidence.checked_at for p in supplier.payments), default=None)
        contact = max((c.source.checked_at for c in supplier.contacts), default=None)
        rows: list[tuple[Topic, datetime | None]] = [
            ("shipping", shipping),
            ("payments", payments),
            ("reviews", reviewed.checked_at if reviewed else None),
            ("contact", contact),
        ]
        for topic, verified in rows:
            self._add(
                "supplier",
                supplier.id,
                topic,
                title,
                site,
                verified,
                discovered=supplier.discovered_at,
                archived=supplier.status == "blacklisted",
            )

    def _official(self) -> None:
        """Bandai's lists are read whole, so each reading covers every product on them."""
        regions = {}
        for record in self.data.msrp:
            ref = f"{record.product}/{record.region}/{record.unit}"
            regions.setdefault(record.product, record.region)
            on_list = "/products/" in str(record.source.url)
            self._add(
                "msrp",
                ref,
                "msrp",
                self.facts["msrp"][ref].title,
                str(record.source.url),
                record.source.checked_at,
                page=self.pages.get(LISTS[record.region]) if on_list else None,
            )
        for product in self.data.products:
            entity = self.facts["product"][product.id]
            region = regions.get(product.id)
            self._add(
                "product",
                product.id,
                "product",
                entity.title,
                entity.url,
                max(s.checked_at for s in product.sources),
                page=self.pages.get(LISTS[region]) if region else None,
            )

    def _events_and_channels(self) -> None:
        today = self.now.astimezone(ZONE).date()
        for event in self.data.events:
            self._add(
                "event",
                event.id,
                "event",
                self.facts["event"][event.id].title,
                str(event.source.url),
                event.source.checked_at,
                archived=(event.end or event.start) < today,
            )
        for channel in self.data.channels:
            closed = channel.monitoring != "automatic" and channel.access != "public"
            self._add(
                "channel",
                channel.id,
                "channel",
                Text(en=channel.name, he=channel.name),
                str(channel.url),
                max(e.checked_at for e in channel.evidence),
                discovered=channel.discovered_at,
                by="manual" if closed else "research",
            )


def survey(before: Freshness | None, records: list[Record], now: datetime) -> Freshness:
    today = now.astimezone(ZONE).date()
    days = [*before.days] if before else []
    if before and before.today.date != today:
        days = [before.today, *days][:KEEP_DAYS]
    topics = {topic: Count() for topic in TOPICS}
    for record in records:
        if record.status == "archived":
            continue
        count = topics[record.topic]
        count.total += 1
        tried = _on(record.attempted_at, today)
        count.checked += tried
        count.verified += _on(record.verified_at, today)
        count.failed += tried and record.failures > 0
        count.manual += record.status == "manual"
        count.unauthorized += record.reason == "barred" or bool(why_closed(record.url))
        count.pending += not tried and record.status in ("stale", "expiring", "unreachable")
    return Freshness(
        generated_at=now, records=records, today=Day(date=today, topics=topics), days=days
    )


def _on(moment: datetime | None, day: date) -> bool:
    return moment is not None and moment.astimezone(ZONE).date() == day


def overdue(records: Iterable[Record], now: datetime) -> list[Record]:
    """What research should look at: never looked at last, because a known fact going stale
    misleads more than a gap that is shown as one."""
    waiting = [
        r for r in records if r.by == "research" and r.next_check_at <= now and r.status != "fresh"
    ]
    never = datetime.max.replace(tzinfo=UTC)
    return sorted(waiting, key=lambda r: (r.verified_at or never, r.ref))


def note(
    checks: list[Check], topic: Topic, ref: str, reason: str | None, now: datetime
) -> list[Check]:
    """The checks after one more look. Without a reason, the record was read and found right."""
    old = next((c for c in checks if (c.topic, c.ref) == (topic, ref)), None)
    fresh = Check(
        ref=ref,
        topic=topic,
        attempted_at=now,
        verified_at=(old.verified_at if old else None) if reason else now,
        failures=(old.failures if old else 0) + 1 if reason else 0,
        reason=reason,
    )
    kept = [c for c in checks if (c.topic, c.ref) != (topic, ref)]
    return sorted([*kept, fresh], key=lambda c: (c.topic, c.ref))
