"""What follows the reading of the pages: rank, compare, tell what matters, measure, report."""

import time
from datetime import UTC, date, datetime, timedelta

from ntintel import alerts, daily, freshness, history, trust
from ntintel import runs as run_log
from ntintel.agent import ZONE, AgentSettings, Factor
from ntintel.cloud import BULK, FEED_SIZE, PROBLEM_AFTER, Pass, _hebrew
from ntintel.connectors import OPEN
from ntintel.items import Text, listing_title, money
from ntintel.msrp import merge_readings
from ntintel.opportunities import Opportunities, Opportunity, Ranking, Rating, reasons

WHY: dict[Factor, Text] = {
    "premium": Text(en="price near or below official", he="מחיר קרוב למחיר הרשמי או מתחתיו"),
    "market": Text(en="cheaper than other sellers", he="זול ממוכרים אחרים"),
    "credibility": Text(en="credible seller", he="מוכר אמין"),
    "evidence": Text(en="well evidenced", he="ראיות טובות"),
    "sealed_case": Text(en="sealed case", he="קרטון סגור"),
    "quantity": Text(en="large quantity", he="כמות גדולה"),
    "allocation": Text(en="in stock", he="במלאי"),
    "israel": Text(en="ships to Israel", he="משלוח לישראל"),
    "international": Text(en="ships abroad", he="משלוח בינלאומי"),
    "forwarder": Text(en="reachable by a forwarder", he="אפשר דרך חברת שילוח"),
    "paypal": Text(en="accepts PayPal", he="מקבל PayPal"),
    "deadline": Text(en="closes soon", he="נסגר בקרוב"),
    "landed": Text(en="low cost to Israel", he="עלות נמוכה עד ישראל"),
}
FIELDS = {
    "credibility": Text(en="credibility score", he="ציון האמינות"),
    "flag": Text(en="reviews that deserve a look", he="ביקורות שכדאי לבדוק"),
    "status": Text(en="supplier status", he="מעמד הספק"),
    "israel": Text(en="shipping to Israel", he="משלוח לישראל"),
    "payments": Text(en="payment methods", he="אמצעי התשלום"),
    "paypal": Text(en="PayPal", he="PayPal"),
    "refund": Text(en="refund policy", he="מדיניות ההחזרים"),
    "cancellation": Text(en="cancellation policy", he="מדיניות הביטולים"),
    "deposit": Text(en="deposit", he="המקדמה"),
    "deadline": Text(en="deadline", he="המועד האחרון"),
    "release_date": Text(en="release date", he="תאריך היציאה"),
    "start": Text(en="start date", he="תאריך ההתחלה"),
    "end": Text(en="end date", he="תאריך הסיום"),
}
SHORT = 40  # a longer value is a sentence, and the message then says only that it changed
SOON = timedelta(days=3)
QUIET = timedelta(days=14)
FASTER, SLOWER = 1 / 3, 2.0


def review(
    run: Pass,
    files: daily.Files,
    settings: AgentSettings,
    ratings: dict[str, Rating],
    *,
    report_now: bool = False,
) -> run_log.Run:
    return Review(run, files, settings, ratings).run(report_now)


class Review:
    def __init__(
        self, run: Pass, files: daily.Files, settings: AgentSettings, ratings: dict[str, Rating]
    ) -> None:
        self.pass_, self.files, self.settings, self.ratings = run, files, settings, ratings
        self.now, self.state, self.live = run.now, run.state, run.live
        self.data = run.data.model_copy(
            update={"msrp": merge_readings(run.data.msrp, run.live.msrp)}
        )
        self.changes: list[history.Change] = []
        self.workers: list[run_log.Worker] = []

    def run(self, report_now: bool) -> run_log.Run:
        told = len(self.pass_.found)
        self.state.rates = dict(self.pass_.rates()) or self.state.rates
        started = time.monotonic()
        earlier = self.files.opportunities
        ranked = self._rank(earlier)
        followed = self._compare(earlier, ranked)
        self._follow_trust()
        self.files.opportunities = ranked
        ranking = time.monotonic() - started
        if followed:
            self._tell(earlier, ranked)
        self._miss_research()
        self._measure(ranked)
        self._set_pace(ranked)
        started = time.monotonic()
        written = self._report(ranked, report_now) if followed else 0
        self.live.feed = [*reversed(self.pass_.found[told:]), *self.live.feed][:FEED_SIZE]
        self._count(earlier, ranked, ranking, written, time.monotonic() - started)
        return self._record(earlier, ranked)

    # ---------- Ranking and comparing ----------

    def _rank(self, earlier: Opportunities | None) -> Opportunities:
        names = [
            *(f"offer:{o.supplier}/{o.product}/{o.unit}" for o in self.data.offers),
            *(f"post:{p.id}" for p in self.data.posts),
            *(f"post:{p.id}/{product}" for p in self.data.posts for product in p.products),
        ]
        attempts = freshness.attempts(self.data.checks, names)
        for watch in self.pass_.watched:
            source = self.state.sources[watch.id]
            if watch.offer and source.failures:
                name = f"offer:{watch.offer.supplier}/{watch.offer.product}/{watch.offer.unit}"
                attempts[name] = freshness.Attempt(source.last_checked_at, source.failures)
        return Ranking(
            self.data,
            self.settings,
            self.now,
            current=daily.current_offers(self.live.offers),
            ratings=self.ratings,
            rates=self.state.rates,
            before=earlier,
            attempts=attempts,
        ).rank()

    def _compare(self, earlier: Opportunities | None, ranked: Opportunities) -> bool:
        """Log what changed. False on the first pass, which has nothing to compare with."""
        health = {
            w.id: "failing" if self.state.sources[w.id].failures >= PROBLEM_AFTER else "ok"
            for w in self.pass_.watched
        }
        before = self.state.facts
        now = history.gather(self.data, ranked, self.ratings, health, _hebrew())
        self.state.facts = now
        if before is None:
            return False
        self.changes = history.compare(
            before,
            now,
            self.now,
            history.opportunities(earlier),
            history.opportunities(ranked),
        )
        self._log(self.changes)
        log = self.files.changes
        changed = history.last_changes(log.items)
        for item in ranked.items:
            item.changed_at = changed.get(("opportunity", item.id))
            if item.changed_at and self.now - item.changed_at <= timedelta(days=2):
                if item.discovered_at < item.changed_at:
                    item.flags.append("updated")
        return True

    def _log(self, changes: list[history.Change]) -> None:
        log = self.files.changes
        log.items = [*changes, *log.items][: history.KEEP_CHANGES]

    def _follow_trust(self) -> None:
        """Keep the history of every credibility score, and log what a person should look at."""
        before, now = self.files.trust, trust.update(self.files.trust, self.data, self.now)
        self.files.trust = now
        ours = {  # Moved only because we changed the method, which says nothing about the seller.
            name
            for name, record in now.suppliers.items()
            if record.entries[0].at == self.now
            and all(r.kind == "method" for r in record.entries[0].reasons)
        }
        for change in self.changes:
            if change.field == "credibility" and change.ref in ours:
                change.importance = "low"
        if before is None or self.state.facts is None:
            return
        found = []
        for name, record in now.suppliers.items():
            entity = self.state.facts["supplier"].get(name)
            if entity is None or name not in before.suppliers:
                continue
            had = {(f.kind, f.name, f.url) for f in before.suppliers[name].flags}
            for flag in record.flags:
                key = (flag.kind, flag.name, flag.url)
                if key not in had:
                    page = f"{name}|{'|'.join(map(str, key))}"
                    change = history.Change(
                        id=history.digest("flag", page, self.now),
                        at=self.now,
                        record="supplier",
                        ref=name,
                        field="flag",
                        before=None,
                        after=flag.kind,
                        title=entity.title,
                        url=flag.url or entity.url,
                        supplier=name,
                        method="calculation",
                    )
                    change.importance = history.importance(change, None)
                    found.append(change)
        self.changes += found
        self._log(found)

    # ---------- News ----------

    def _tell(self, earlier: Opportunities | None, ranked: Opportunities) -> None:
        was, items = history.opportunities(earlier), history.opportunities(ranked)
        for item in ranked.items:
            old = was.get(item.id)
            if item.tier == "hot" and (old is None or old.tier != "hot"):
                self._add_opportunity(item)
        # What the monitoring read itself is already news, and so are new records.
        news = [
            c
            for c in self.changes
            if c.importance in ("critical", "high")
            and c.method != "monitoring"
            and c.field not in ("added", "removed", "tier")
            and not (c.field == "israel" and c.after == "confirmed")
        ]
        if len(news) > BULK * 2:
            urgent = [c for c in news if c.importance == "critical"]
            left = len(news) - len(urgent)
            news = urgent
            if left:
                self._add_summary(left)
        for change in news:
            self._add_change(change, items.get(change.ref))

    def _add_summary(self, count: int) -> None:
        self.pass_._add(
            "changes",
            kind="record_changed",
            title=Text(
                en=f"{count} important details changed in the records",
                he=f"{count} פרטים חשובים השתנו ברשומות",
            ),
            url=f"{alerts.SITE}#/changes",
            source="dataset",
            status="unverified",
            priority=2,
        )

    def _add_change(self, change: history.Change, item: Opportunity | None) -> None:
        about = {
            "url": change.url,
            "source": "dataset",
            "status": change.evidence or "unverified",
            "priority": 1 if change.importance == "critical" else 2,
            "product": change.product,
            "supplier": change.supplier,
        }
        if item:
            about |= {
                "unit": item.unit,
                "language": item.language,
                "country": item.country,
                "state": item.state,
                "price_minor": item.price_minor,
                "currency": item.currency,
                "premium": item.premium,
                "due": item.deadline,
            }
        key = f"change:{change.id}"
        if item and change.field in ("state", "price") and (kind := _listing_kind(change)):
            product = next(p for p in self.data.products if p.id == item.product)
            before = change.price.before_minor if change.price else None
            title = listing_title(
                kind,
                product.code or product.name,
                item.unit or "",
                item.supplier_name,
                money(item.price_minor, item.currency),
                money(before, item.currency),
            )
            if change.price:
                about |= {
                    "previous_price_minor": before,
                    "previous_premium": change.price.premium_before,
                }
            self.pass_._add(key, kind=kind, title=title, **about)
            return
        self.pass_._add(key, kind="record_changed", title=change_title(change), **about)

    def _add_opportunity(self, item: Opportunity) -> None:
        name = history.label(item, self.data)
        strong = [WHY[factor] for factor in reasons(item)[:4]]
        supplier = self.pass_.suppliers.get(item.supplier or "")
        self.pass_._add(
            f"opportunity:{item.id}",
            kind="opportunity",
            title=Text(
                en=f"Strong opportunity, {item.score} of 100: {name.en}"
                f" ({', '.join(w.en for w in strong)})",
                he=f"הזדמנות חזקה, {item.score} מתוך 100: {name.he}"
                f" ({', '.join(w.he for w in strong)})",
            ),
            url=item.url,
            source="dataset",
            status=item.status,
            priority=1,
            product=item.product,
            supplier=item.supplier,
            unit=item.unit,
            language=item.language,
            country=item.country,
            state=item.state,
            price_minor=item.price_minor,
            currency=item.currency,
            premium=item.premium,
            due=item.deadline,
            wholesale=bool(supplier and supplier.wholesale),
        )

    def _miss_research(self) -> None:
        """Say once a day that the daily research did not run. It cannot say so itself."""
        last, today = self.files.runs.latest("research"), self.now.astimezone(ZONE).date()
        if self.settings.research.paused or last is None or self.state.research_missed == today:
            return
        if self.now - last.started_at > run_log.RESEARCH_LATE:
            self.state.research_missed = today
            self.pass_._add(
                f"research:{today}",
                kind="source_problem",
                title=Text(
                    en="The daily research did not run on time",
                    he="המחקר היומי לא רץ בזמן",
                ),
                url=f"{alerts.SITE}#/agents",
                source="research",
                status="verified",
                priority=2,
            )

    # ---------- Freshness and pace ----------

    def _measure(self, ranked: Opportunities) -> None:
        pages = {
            w.id: freshness.Reading(
                verified_at=source.last_checked_at,
                attempted_at=source.last_attempt_at or source.last_checked_at,
                failures=source.failures,
                next_check_at=source.next_run_at,
                error=source.last_error,
            )
            for w in self.pass_.watched
            for source in [self.state.sources[w.id]]
        }
        changed = history.last_changes(self.files.changes.items)
        records = freshness.Survey(
            self.data,
            ranked,
            self.state.facts or {},
            self.settings,
            self.now,
            pages=pages,
            changed=changed,
        ).run()
        self.files.freshness = freshness.survey(self.files.freshness, records, self.now)

    def _set_pace(self, ranked: Opportunities) -> None:
        """Look more often at what is worth it now, and less often at what stands still."""
        items = history.opportunities(ranked)
        points = {(h.supplier, h.product, h.unit): h.points[-1].at for h in self.live.history}
        today = self.now.astimezone(ZONE).date()
        pace = {}
        for watch in self.pass_.watched:
            if not watch.offer:
                continue
            key = (watch.offer.supplier, watch.offer.product, watch.offer.unit)
            item = items[f"offer:{'/'.join(key)}"]
            left = (item.deadline or date.max) - today
            if item.tier in ("hot", "good") or timedelta() <= left <= SOON:
                pace[watch.id] = FASTER
            elif key in points and self.now - points[key] > QUIET:
                pace[watch.id] = SLOWER
        self.state.pace = pace

    # ---------- Reports ----------

    def _report(self, ranked: Opportunities, now: bool) -> int:
        files, clock, written = self.files, self.settings.report.daily_at, 0
        changes = files.changes.items
        if now or daily.report_due(files.index, clock, self.now):
            report = daily.build_report(
                self.data,
                ranked,
                changes,
                [*self.pass_.found, *self.live.feed],
                files.runs,
                self.settings,
                daily.report_since(files.index, self.now),
                self.now,
                files.freshness,
            )
            daily.file_report(files, report)
            written += 1
            if self.settings.report.send:
                self._add_report(f"report:{report.date}", daily.report_text(report))
        if daily.weekly_due(files.index, clock, self.now):
            last = files.index.weekly[0].generated_at if files.index.weekly else None
            since = max(filter(None, (last, self.now - timedelta(days=7))))
            weekly = daily.build_weekly(
                self.data, ranked, changes, files.runs, files.freshness, since, self.now
            )
            daily.file_weekly(files, weekly)
            written += 1
            if self.settings.report.send:
                title = Text(en="The weekly report is ready", he="הדוח השבועי מוכן")
                self._add_report(f"weekly:{weekly.week}", title)
        return written

    def _add_report(self, key: str, title: Text) -> None:
        self.pass_._add(
            key,
            kind="daily_report",
            title=title,
            url=f"{alerts.SITE}#/reports",
            source="dataset",
            status="verified",
            priority=2,
        )

    # ---------- The run's own record ----------

    def _count(
        self,
        earlier: Opportunities | None,
        ranked: Opportunities,
        ranking: float,
        written: int,
        reporting: float,
    ) -> None:
        """What each specialised part did in this pass, from what really happened."""
        listings = [w for w in self.pass_.watched if w.offer]
        self._pages("official", [w for w in self.pass_.watched if w.kind == "official_site"])
        self._pages("price", listings, "price")
        self._pages("availability", listings, "state")
        self._pages(
            "discovery", [w for w in self.pass_.watched if w.connector == "collection_page"]
        )
        moved = {c.ref for c in self.changes if c.field == "credibility"}
        self._worker("trust", len(self.data.suppliers), updated=len(moved))
        old = history.opportunities(earlier)
        rescored = sum(o.id in old and old[o.id].score != o.score for o in ranked.items)
        fresh = sum(o.id not in old for o in ranked.items) if earlier else 0
        self._worker(
            "ranking", len(ranked.items), new=fresh, updated=rescored, seconds=round(ranking, 2)
        )
        records = self.files.freshness.records if self.files.freshness else []
        self._worker("quality", len(records), updated=len(self.changes))
        if written:
            self._worker("reporting", written, new=written, seconds=round(reporting, 2))
        failing = sum(self.state.sources[w.id].failures > 0 for w in self.pass_.watched)
        self._worker("health", len(self.pass_.watched), failed=failing)

    def _worker(self, name: run_log.WorkerId, checked: int, *, failed: int = 0, **counts) -> None:
        touched = counts.get("new", 0) + counts.get("updated", 0)
        self.workers.append(
            run_log.Worker(
                id=name,
                checked=checked,
                verified=checked - failed,
                failed=failed,
                unchanged=max(0, checked - failed - touched),
                **counts,
            )
        )

    def _pages(self, name: run_log.WorkerId, watches: list, field: str | None = None) -> None:
        tried = [w for w in watches if w in self.pass_.read]
        failed = sum(self.state.sources[w.id].last_error is not None for w in tried)
        ids = {w.id for w in tried}
        if field:
            refs = {f"offer:{w.offer.supplier}/{w.offer.product}/{w.offer.unit}" for w in tried}
            updated = sum(c.ref in refs and c.field == field for c in self.changes)
            new = 0
        else:
            news = [i for i in self.pass_.found if i.source in ids and i.kind != "source_problem"]
            new = sum(i.kind in ("new_listing", "new_product", "msrp_published") for i in news)
            updated = len({i.source for i in news}) if not new else 0
        self._worker(
            name,
            len(tried),
            failed=failed,
            new=new,
            updated=updated,
            skipped=len(watches) - len(tried),
            seconds=round(sum(self.pass_.seconds[w.id] for w in tried), 2),
        )

    def _record(self, earlier: Opportunities | None, ranked: Opportunities) -> run_log.Run:
        failed = [w for w in self.pass_.read if self.state.sources[w.id].last_error]
        fresh = [c for c in self.changes if c.field == "added"]
        old = history.opportunities(earlier)
        return run_log.Run(
            id="pending",
            agent="monitor",
            started_at=self.now,
            finished_at=max(self.now, datetime.now(UTC)),
            status="partial" if failed else "ok",
            trigger="manual",
            sources_checked=len(self.pass_.read),
            sources_failed=len(failed),
            new_suppliers=sum(c.record == "supplier" for c in fresh),
            new_opportunities=sum(c.record == "opportunity" for c in fresh),
            records_updated=len({(c.record, c.ref) for c in self.changes if c.field != "added"}),
            duplicates_prevented=sum(
                max(0, len(o.also_at) - len(old[o.id].also_at)) for o in ranked.items if o.id in old
            ),
            workers=self.workers,
            errors=[
                run_log.Failure(
                    source=w.name,
                    message=(self.state.sources[w.id].last_error or "")[:300],
                    url=str(w.url),
                )
                for w in failed
            ],
        )


def _listing_kind(change: history.Change) -> str | None:
    if change.field == "price":
        if change.price is None:
            return None
        return "price_down" if change.price.percent < 0 else "price_up"
    if change.after in OPEN:
        return "restock" if change.before in ("sold_out", *OPEN) else "preorder_open"
    return "sold_out" if change.after == "sold_out" else None


def change_title(change: history.Change) -> Text:
    """In words, because it goes to the owner's channels as it stands."""
    plain = change.field.replace("_", " ")
    name = FIELDS.get(change.field, Text(en=plain, he=plain))
    before, after = change.before, change.after
    codes = change.field in ("flag", "status", "israel", "payments", "paypal")
    if codes or not after or max(len(before or ""), len(after)) > SHORT:
        return Text(
            en=f"{change.title.en}: {name.en} changed", he=f"{change.title.he}: עודכן: {name.he}"
        )
    if before is None:
        return Text(
            en=f"{change.title.en}: {name.en} is {after}",
            he=f"{change.title.he}: {name.he}: {after}",
        )
    return Text(
        en=f"{change.title.en}: {name.en} changed from {before} to {after}",
        he=f"{change.title.he}: {name.he}: היה {before}, עכשיו {after}",
    )
