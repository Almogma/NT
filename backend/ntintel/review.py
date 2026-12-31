"""What follows the reading of the pages: rank, compare, tell what matters, measure, report."""

import time
from datetime import UTC, date, datetime, timedelta
from urllib.parse import quote

from ntintel import (
    alerts,
    cards,
    daily,
    evidence,
    freshness,
    history,
    market,
    outbox,
    rules,
    shipnews,
    trust,
)
from ntintel import health as system
from ntintel import runs as run_log
from ntintel.agent import ZONE, AgentSettings
from ntintel.allocation import broke_promises
from ntintel.cloud import (
    BULK,
    FEED_SIZE,
    PROBLEM_AFTER,
    GoodPrice,
    Pass,
    Shown,
    Told,
    _hebrew,
    _shares_a_limit,
)
from ntintel.connectors import OPEN, is_opening, is_reopening, is_restock, last_stated
from ntintel.credibility import takes_paypal
from ntintel.dataset import Dataset, Watch, comes_later
from ntintel.games import GAME
from ntintel.hot import CREDIBLE_SHOP, UNITS, Reviews, good_price, premium_of, read_reviews, refused
from ntintel.items import Text, listing_title, money
from ntintel.msrp import merge_readings, of_another_edition
from ntintel.opportunities import HOT, Opportunities, Opportunity, Ranking, Rating

T = Text
TIERS = {
    "super_hot": T(en="Super hot", he="חמה במיוחד"),
    "hot": T(en="Hot", he="חמה"),
    "hot_forwarding": T(en="Good through ShipMyCards", he="משתלמת דרך ShipMyCards"),
}
WHY = {
    "below_msrp": T(en="{n}% below the official price", he="{n}% מתחת למחיר הרשמי"),
    "at_msrp": T(en="at the official price", he="במחיר הרשמי"),
    "near_msrp": T(en="only {n}% above the official price", he="רק {n}% מעל המחיר הרשמי"),
    "below_estimate": T(en="{n}% below our estimated price", he="{n}% מתחת למחיר המשוער"),
    "at_estimate": T(en="at our estimated price", he="במחיר המשוער"),
    "near_estimate": T(en="{n}% above our estimated price", he="{n}% מעל המחיר המשוער"),
    "price_drop": T(en="the price fell by {n}%", he="המחיר ירד ב-{n}%"),
    "good_reviews": T(en="rated {n} of 5 by buyers", he="דירוג {n} מתוך 5 אצל קונים"),
    "sealed_case": T(en="sealed case", he="קייס סגור"),
    "allocation_confirmed": T(en="allocation confirmed", he="ההקצאה מאושרת"),
    "in_stock": T(en="in stock", he="במלאי"),
    "shipping_verified": T(en="tried up to the shipping step", he="נבדקה עד לשלב המשלוח"),
    "checkout_verified": T(en="tried up to the cart", he="נבדקה עד לעגלה"),
    "paypal": T(en="accepts PayPal", he="מקבל PayPal"),
}
EDITIONS = {
    "en": T(en="English edition", he="מהדורה אנגלית"),
    "ja": T(en="Japanese edition", he="מהדורה יפנית"),
    "fr": T(en="French edition", he="מהדורה צרפתית"),
}
LISTS = ("collection_page", "product_sitemap", "shop_page", "news_feed")  # where new things appear
LOST = {
    "not_orderable": T(en="orders are closed", he="ההזמנות נסגרו"),
    "deadline": T(en="the deadline passed", he="המועד האחרון עבר"),
    "not_attractive": T(en="the price rose", he="המחיר עלה"),
    "no_price": T(en="the price is no longer shown", he="המחיר כבר לא מוצג"),
    "price_too_low": T(en="the price is too low to be believed", he="המחיר נמוך מכדי להאמין לו"),
    "no_msrp": T(en="there is no reference price", he="אין מחיר ייחוס"),
    "not_comparable": T(
        en="the price may be for something else", he="ייתכן שהמחיר הוא של משהו אחר"
    ),
    "preorders_broken": T(
        en="buyers report pre-orders that never came",
        he="קונים מדווחים על הזמנות מוקדמות שלא הגיעו",
    ),
    "stale": T(en="it was not verified lately", he="לא אומתה לאחרונה"),
    "not_recent": T(en="it was not verified lately", he="לא אומתה לאחרונה"),
    "state_unknown": T(en="the stock is unclear", he="המלאי לא ברור"),
    "israel_no": T(en="no shipping to Israel", he="אין משלוח לישראל"),
    "israel_unconfirmed": T(
        en="shipping to Israel is no longer confirmed", he="המשלוח לישראל כבר לא מאושר"
    ),
    "supplier_low": T(en="the seller's credibility fell", he="אמינות המוכר ירדה"),
    "supplier_high_risk": T(en="a serious risk was found", he="נמצא סיכון חמור"),
    "weak_reviews": T(en="the buyers' rating fell", he="דירוג הקונים ירד"),
    "score": T(en="its score fell", he="הציון ירד"),
}
FIELDS = {
    "credibility": Text(en="credibility score", he="ציון האמינות"),
    "flag": Text(en="reviews that deserve a look", he="ביקורות שכדאי לבדוק"),
    "status": Text(en="supplier status", he="מעמד הספק"),
    "israel": Text(en="shipping to Israel", he="משלוח לישראל"),
    "usa": Text(en="shipping to the USA", he="משלוח לארה״ב"),
    "arizona": Text(en="shipping to Arizona", he="משלוח לאריזונה"),
    "shipmycards": Text(en="shipping to ShipMyCards", he="משלוח ל-ShipMyCards"),
    "origin": Text(en="where it ships from", he="מאיפה שולחים"),
    "israel_rate": Text(en="shipping price to Israel", he="מחיר המשלוח לישראל"),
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
SHIPPING_BATCH = {
    "ships_israel_new": T(
        en="{n} more shops are confirmed to ship to Israel",
        he="אושר משלוח לישראל בעוד {n} חנויות",
    ),
    "shipmycards_confirmed": T(
        en="{n} more shops confirm shipping to ShipMyCards",
        he="אושר משלוח ל-ShipMyCards בעוד {n} חנויות",
    ),
    "shipping_cheaper": T(
        en="{n} shops lowered their shipping price", he="{n} חנויות הוזילו את המשלוח"
    ),
    "route_new": T(en="{n} shops opened a new route", he="{n} חנויות פתחו מסלול משלוח חדש"),
    "origin_changed": T(
        en="{n} shops ship from another place", he="{n} חנויות שינו את המקום שממנו שולחים"
    ),
    "shipping_lost": T(en="{n} shops stopped a shipping route", he="{n} חנויות הפסיקו מסלול משלוח"),
}
SHORT = 40  # a longer value is a sentence, and the message then says only that it changed
SOON = timedelta(days=3)
OPENING = timedelta(days=2)  # before and after an official date
QUIET = timedelta(days=14)
HOTTEST, FASTER, SLOWER = 0.0, 1 / 3, 2.0  # 0: as often as is polite
BOXES = ("booster_box", "booster_case")
PARTIAL_FROM = 0.25  # of the pages that a pass asked for
EVERY_PASS = 0.75  # like FASTER, but no reason to start a pass early
AWAITED = 75  # the owner waits for what is sold out at shops with this score


def review(
    run: Pass,
    files: daily.Files,
    settings: AgentSettings,
    ratings: dict[str, Rating],
    *,
    report_now: bool = False,
    run_id: str | None = None,
) -> run_log.Run:
    return Review(run, files, settings, ratings, run_id).run(report_now)


class Review:
    def __init__(
        self,
        run: Pass,
        files: daily.Files,
        settings: AgentSettings,
        ratings: dict[str, Rating],
        run_id: str | None = None,
    ) -> None:
        self.run_id = run_id
        self.pass_, self.files, self.settings, self.ratings = run, files, settings, ratings
        self.now, self.state, self.live = run.now, run.state, run.live
        self.data = run.data.model_copy(
            update={"msrp": merge_readings(run.data.msrp, run.live.msrp)}
        )
        self.changes: list[history.Change] = []
        self.said = {  # what shops say about ShipMyCards or forwarding companies themselves
            s.id: s.shipping.shipmycards.status
            for s in run.data.suppliers
            if s.shipping.shipmycards
        }
        self.workers: list[run_log.Worker] = []
        self.repeated = 0  # events that would have told the same thing again
        self.ours = False  # we judge by other rules than the last pass did
        self.moved: set[str] = set()  # then: the offers about which something else is new
        self.rewritten: set[str] = set()  # and the suppliers whose records changed

    def run(self, report_now: bool) -> run_log.Run:
        told = len(self.pass_.found)
        self.state.rates = dict(self.pass_.rates()) or self.state.rates
        started = time.monotonic()
        earlier = self.files.opportunities
        ranked = self._rank(earlier)
        followed = self._compare(earlier, ranked)
        self._keep_evidence(ranked)
        self._take_back_prices(ranked)
        self._take_back_pages()
        self.files.market = market.build(
            ranked, self.files.evidence.records, self.data, self.state.rates, self.now
        )
        self.files.market.rates_on = self.state.rates_on
        self.files.market.rates_from = self.state.rates_from
        self._follow_trust()
        self.files.opportunities = ranked
        ranking = time.monotonic() - started
        if followed:
            self._tell(earlier, ranked)
        self._miss_research()
        self._follow_health()
        self._measure(ranked)
        self._set_pace(ranked)
        started = time.monotonic()
        written = self._report(ranked, report_now) if followed else 0
        self._fill_outbox(earlier, ranked)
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
        self._compare_rules()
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
        self._take_back_editions()
        self.changes = [c for c in self.changes if not self._same_price(c)]
        if self.ours:
            self.moved = history.by_our_rules(self.changes, self.rewritten)
            self.moved |= {o.id for o in ranked.items if o.supplier in self.rewritten}
            self._judged_by_rules(ranked)
        self._log(self.changes)
        log = self.files.changes
        moved = shipnews.recent(log.items, self.now, self.said)
        for item in ranked.items:
            for warning, said in moved.get(item.supplier or "", []):
                (item.limits if warning else item.reasons).insert(0, said)
        changed = history.last_changes(log.items)
        for item in ranked.items:
            item.changed_at = changed.get(("opportunity", item.id))
            if item.changed_at and self.now - item.changed_at <= timedelta(days=2):
                if item.discovered_at < item.changed_at:
                    item.flags.append("updated")
        return True

    def _compare_rules(self) -> None:
        """Without a memory of the last rules they count as others: then nobody can say that a
        score moved by itself."""
        known = {c.supplier: c for c in self.data.credibility}
        now = {s.id: trust.record_of(s, known.get(s.id)) for s in self.data.suppliers}
        before, self.state.records = self.state.records, now
        self.ours, self.state.rules = self.state.rules != rules.marks(), rules.marks()
        self.rewritten = {name for name in now if before.get(name, now[name]) != now[name]}

    def _judged_by_rules(self, ranked: Opportunities) -> None:
        for item in ranked.items:
            if self._only_rules(item) and item.tier_changed and item.tier_changed.at == self.now:
                item.tier_changed = None  # The page would tell it as something that happened.
        self.state.raised += [
            c.ref
            for c in self.changes
            if c.rules and c.field == "credibility"
            if int(c.before or 0) < CREDIBLE_SHOP <= int(c.after or 0)
        ]

    def _only_rules(self, item: Opportunity) -> bool:
        return self.ours and item.id not in self.moved

    def _keep_evidence(self, ranked: Opportunities) -> None:
        points = {(h.supplier, h.product, h.unit): h.points for h in self.live.history}
        found = evidence.Gather(self.data, ranked, _hebrew(), points, self.pass_.data).run()
        self.files.evidence = self.files.evidence or evidence.Vault(self.files.directory)
        self.files.evidence.update(
            found, self.files.runs, self.run_id, self.now, evidence.barred_hosts(self.data)
        )

    def _take_back_editions(self) -> None:
        """An official price of one edition does not move to another currency. On 24 December 2026
        an English price was logged as the Japanese edition's, and then its own came back."""

        def moved(c: history.Change) -> bool:
            prices = c.record == "msrp" and c.field == "price" and c.before and c.after
            return bool(prices) and c.before.split()[0] != c.after.split()[0]

        log = self.files.changes
        wrong = {(c.ref, c.at) for c in (*self.changes, *log.items) if moved(c)}
        self.changes, log.items = (
            [c for c in found if c.record != "msrp" or (c.ref, c.at) not in wrong]
            for found in (self.changes, log.items)
        )

    def _same_price(self, change: history.Change) -> bool:
        """Some shops show one visitor dollars and the next one euros. A price that comes back in a
        currency as it last was there did not change."""
        if (change.record, change.field) != ("opportunity", "price"):
            return False
        if not change.before or not change.after:
            return False
        currency = change.after.split()[0]
        if change.before.split()[0] == currency:
            return False
        for old in self.files.changes.items:  # the newest first
            if (old.ref, old.field) == (change.ref, "price"):
                for value in (old.after, old.before):
                    if value and value.split()[0] == currency:
                        return value == change.after
        return False

    def _take_back_pages(self) -> None:
        """Take readings of another edition's page out of the evidence of an official price."""
        vault = self.files.evidence
        assert vault
        for key, record in vault.records.items():
            if record.record != "msrp" or not record.product:
                continue
            for name, readings in list(record.facts.items()):
                kept = [
                    r
                    for r in readings
                    if not of_another_edition(self.pass_.data.msrp, record.product, r.url)
                ]
                if kept and len(kept) < len(readings):
                    record.facts[name] = kept
                    vault.touched.add(key)

    def _take_back_prices(self, ranked: Opportunities) -> None:
        """Until 24 December 2026 a person's reading followed by the program's counted as a price
        change. The two readings stay in the history, but not as a rise or a fall."""
        assert self.files.evidence
        items = history.opportunities(ranked)
        for change in self.files.changes.items:
            record = self.files.evidence.records.get(("opportunity", change.ref))
            if not change.price or not record or change.record != "opportunity":
                continue
            prices = record.facts.get("price", [])
            read = next((i for i, r in enumerate(prices) if r.first_at == change.at), None)
            if read is None or len({r.method for r in prices[read : read + 2]}) < 2:
                continue
            change.price, change.importance = None, "low"
            self.live.feed = [
                i
                for i in self.live.feed
                if not (
                    i.kind in ("price_down", "price_up")
                    and i.found_at == change.at
                    and f"offer:{i.supplier}/{i.product}/{i.unit}" == change.ref
                )
            ]
            item = items.get(change.ref)
            if item and item.prices.previous and item.prices.previous.at == change.at:
                item.prices.previous, item.prices.lowest_minor = None, item.price_minor

    def _log(self, changes: list[history.Change]) -> None:
        log = self.files.changes
        log.items = [*changes, *log.items]  # daily.py moves the oldest to the archive

    def _follow_trust(self) -> None:
        """Keep the history of every credibility score, and log what a person should look at."""
        judged = {s.id for s in self.data.suppliers} - self.rewritten if self.ours else ()
        before = self.files.trust
        now = trust.update(before, self.data, self.now, judged)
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
        if self.ours:
            history.by_our_rules(found, self.rewritten)
        self.changes += found
        self._log(found)

    # ---------- News ----------

    def _tell(self, earlier: Opportunities | None, ranked: Opportunities) -> None:
        was, items = history.opportunities(earlier), history.opportunities(ranked)
        shops = []
        for item in ranked.items:
            if self._only_rules(item):
                self._tell_good_price(item, quietly=True)
                continue
            old = was.get(item.id)
            before = old.tier if old else None
            if item.tier in HOT:
                better = before not in HOT or HOT.index(item.tier) < HOT.index(before)
                if better and self._may_tell(item):
                    self._add_opportunity(item)
            elif before in HOT:
                self._add_lost(item)
            told = self._tell_good_price(item)
            if earlier and not told and (what := self._shop_news(old, item)):
                shops.append((old, item, what))
        self._tell_shops(shops)
        self._describe_news(ranked)
        self._tell_shipping(ranked)
        # What the monitoring read itself is already news, and so are new records.
        news = [
            c
            for c in self.changes
            if c.importance in ("critical", "high")
            and c.method != "monitoring"
            and c.field not in ("added", "removed", "tier")
            and shipnews.kind_of(c, self.said) is None
        ]
        if len(news) > BULK * 2:
            urgent = [c for c in news if c.importance == "critical"]
            left = len(news) - len(urgent)
            news = urgent
            if left:
                self._add_summary(left)
        for change in news:
            self._add_change(change, items.get(change.ref))

    def _tell_shipping(self, ranked: Opportunities) -> None:
        """Shops that buyers rated well come first, and among them those with open offers."""
        found = [(kind, c) for c in self.changes if (kind := shipnews.kind_of(c, self.said))]
        records = {c.supplier: c for c in self.data.credibility}
        limits = self.settings.thresholds
        ready = []
        for kind, change in found:
            rating = self.ratings.get(change.ref)
            seen = read_reviews(records.get(change.ref), self.now.date())
            score = rating.score if rating else None
            offers = [o for o in ranked.items if o.supplier == change.ref and o.state in OPEN]
            trusted = (score or 0) >= history.CREDIBLE and seen is not None
            trusted = trusted and seen.count >= limits.min_reviews
            trusted = trusted and seen.rating >= limits.min_rating
            best = min(filter(None, (premium_of(o) for o in offers)), default=None)
            order = (not trusted, not offers, best is None, best or 0, -(score or 0))
            ready.append((order, kind, change, trusted, score, seen, offers))
        ready.sort(key=lambda row: row[0], reverse=True)  # the last one added stands first
        for kind in shipnews.KINDS:
            rows = [r for r in ready if r[1] == kind]
            plain = [r for r in rows if not r[3]]
            if len(plain) > BULK:  # a batch of research about shops that are not well known
                rows = [r for r in rows if r[3]]
                n, words = len(plain), SHIPPING_BATCH[kind]
                self.pass_._add(
                    f"batch:{kind}",
                    kind=kind,
                    title=Text(en=words.en.format(n=n), he=words.he.format(n=n)),
                    url=f"{alerts.SITE}#/changes",
                    source="dataset",
                    status="unverified",
                    priority=2,
                )
            for _, _, change, trusted, score, seen, offers in rows:
                supplier = self.pass_.suppliers[change.ref]
                self.pass_._add(
                    f"shipping:{change.id}",
                    kind=kind,
                    title=shipnews.title(change, kind, self.said),
                    details=_about_shop(score, seen, len(offers)),
                    url=change.url,
                    source="dataset",
                    status=change.evidence or "unverified",
                    priority=1 if trusted else 2,
                    supplier=supplier.id,
                    country=supplier.country,
                    wholesale=bool(supplier.wholesale),
                    credibility=score,
                    reviews=seen.count if seen else None,
                    rating=seen.rating if seen else None,
                    ships_to_israel=supplier.shipping.status,
                    paypal=takes_paypal(supplier, records.get(supplier.id)),
                )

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
                **_ranked(item),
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

    def _may_tell(self, item: Opportunity) -> bool:
        """Not twice within the cooldown, unless the offer became better than what was told."""
        last = self.state.told.get(item.id)
        wait = timedelta(hours=self.settings.alerts.cooldown_hours)
        if last and self.now - last.at < wait and HOT.index(item.tier) >= HOT.index(last.tier):
            return False
        self.state.told[item.id] = Told(tier=item.tier, at=self.now)
        return True

    def _add_opportunity(self, item: Opportunity) -> None:
        name, tier = history.label(item, self.data), TIERS[item.tier]
        self._add_about(
            item,
            kind="opportunity",
            priority=1,
            title=Text(
                en=f"{tier.en}, {item.score} of 100: {name.en}",
                he=f"{tier.he}, {item.score} מתוך 100: {name.he}",
            ),
            details=Text(
                en="\n".join(self._lines(item, "en")), he="\n".join(self._lines(item, "he"))
            ),
        )

    def _tell_good_price(self, item: Opportunity, quietly: bool = False) -> bool:
        """Again only once it became cheaper, or closed and opened again. True when it was told."""
        if item.state not in OPEN:
            self.state.good.pop(item.id, None)
            return False
        if not good_price(item, self.settings.thresholds, self.now):
            return False
        told = self.state.good.get(item.id)
        if told and told.currency == item.currency and item.price_minor >= told.price_minor:
            return False
        self.state.good[item.id] = GoodPrice(price_minor=item.price_minor, currency=item.currency)
        if item.tier in HOT or quietly:  # A message of its own says it.
            return True
        name = history.label(item, self.data)
        self._add_about(
            item,
            kind="good_price",
            priority=1,
            title=Text(en=f"Good price: {name.en}", he=f"מחיר טוב: {name.he}"),
            details=Text(
                en="\n".join(self._good_lines(item, "en")),
                he="\n".join(self._good_lines(item, "he")),
            ),
        )
        return True

    def _shop_news(self, old: Opportunity | None, item: Opportunity) -> Text | None:
        """What is new about a sealed box or case at a credible shop, bargain or not, as the owner
        asked on 24 December. A box that is known not to reach them is left out."""
        if item.unit not in UNITS or item.state not in OPEN or item.tier in HOT:
            return None
        if not outbox.trusted(item) or refused(item, self.now):
            return None
        if not item.unit.endswith("_case") and item.route == "none":
            return None
        before = last_stated([old.state, item.stated, old.stated]) if old else None
        if old is None or before not in OPEN:
            last = self.state.shown.get(item.id)
            if last and self.now - last.at < outbox.FLAPS and not _cheaper(last, item):
                return None  # Stock that comes and goes.
            if is_restock(before, item.state):
                return Text(en="Back in stock", he="חזר למלאי")
            if is_reopening(before, item.state):
                return Text(en="Pre-order open again", he="שוב פתוח להזמנה מוקדמת")
            return Text(en="Open for orders", he="נפתח להזמנה")
        if _cheaper(old, item):
            return Text(en="Got cheaper", he="המחיר ירד")
        if (old.credibility or 0) < CREDIBLE_SHOP:
            return Text(en="At a shop now found credible", he="בחנות שנמצאה אמינה")
        return None

    def _tell_shops(self, found: list[tuple[Opportunity | None, Opportunity, Text]]) -> None:
        for old, item, what in found:
            self.state.shown[item.id] = Shown(
                price_minor=item.price_minor, currency=item.currency, at=self.now
            )
            name, case = history.label(item, self.data), item.unit.endswith("_case")
            cheaper = old and old.state in OPEN and _cheaper(old, item)
            self._add_about(
                item,
                kind="case_offer" if case else "box_offer",
                priority=1,
                previous_price_minor=old.price_minor if cheaper else None,
                title=Text(en=f"{what.en}: {name.en}", he=f"{what.he}: {name.he}"),
                details=Text(
                    en="\n".join(self._good_lines(item, "en")),
                    he="\n".join(self._good_lines(item, "he")),
                ),
            )

    def _good_lines(self, item: Opportunity, language: str) -> list[str]:
        def words(en: str, he: str) -> str:
            return en if language == "en" else he

        lines = []
        if (gap := item.market_gap) is not None and gap < 0:
            lines.append(
                words(
                    f"{-gap:.0f}% below the median of other shops",
                    f"{-gap:.0f}% מתחת למחיר החציוני בחנויות האחרות",
                )
            )
        if (above := premium_of(item)) is not None:
            side = words("above", "מעל") if above >= 0 else words("below", "מתחת ל")
            estimated = words(" (an estimate)", " (הערכה)") if not item.prices.msrp else ""
            lines.append(
                words(
                    f"{abs(above):.0f}% {side} the reference price{estimated}",
                    f"{abs(above):.0f}% {side}{' ' if above >= 0 else ''}מחיר הייחוס{estimated}",
                )
            )
        read = f"{item.verified_at.astimezone(ZONE):%d.%m %H:%M}"
        lines.append(words(f"Last read: {read} (Israel)", f"נבדק לאחרונה: {read}"))
        return [*self._lines(item, language), *lines, item.url]

    def _add_lost(self, item: Opportunity) -> None:
        """Only for an offer the owner was told about, and why it is hot no longer."""
        last = self.state.told.get(item.id)
        if last is None or last.lost:
            return
        last.lost = True
        name = history.label(item, self.data)
        because = item.tier_changed.because if item.tier_changed else []
        words = [LOST[b] for b in because if b in LOST] or [LOST["score"]]
        self._add_about(
            item,
            kind="opportunity_lost",
            priority=2,
            title=Text(
                en=f"No longer hot: {name.en}: {', '.join(w.en for w in words)}",
                he=f"כבר לא חמה: {name.he}: {', '.join(w.he for w in words)}",
            ),
        )

    def _add_about(self, item: Opportunity, **fields) -> None:
        supplier = self.pass_.suppliers.get(item.supplier or "")
        self.pass_._add(
            f"{fields['kind']}:{item.id}",
            **fields,
            url=_page(item),
            ref=item.id,
            source="dataset",
            status=item.status,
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
            **_ranked(item),
        )

    def _lines(self, item: Opportunity, language: str) -> list[str]:
        """What a message about a hot offer says below its title."""

        def words(en: str, he: str) -> str:
            return en if language == "en" else he

        edition = EDITIONS.get(item.language)
        lines = [getattr(edition, language)] if edition else []
        if price := money(item.price_minor, item.currency):
            lines.append(words(f"Price: {price}", f"מחיר: {price}"))
        why = [
            getattr(WHY[r.id], language).format(n=f"{r.value:g}" if r.value is not None else "")
            for r in item.reasons
            if r.id in WHY and not isinstance(r.value, str)
        ]
        if why:
            lines.append(words("Why: ", "למה: ") + ", ".join(why))
        if item.credibility is not None:
            lines.append(
                words(
                    f"Seller credibility: {item.credibility} of 100",
                    f"אמינות המוכר: {item.credibility} מתוך 100",
                )
            )
        lines.append(
            words("Ships to Israel: confirmed", "משלוח לישראל: מאושר")
            if item.route == "direct"
            else words("Only through a US warehouse", "רק דרך מחסן בארה״ב")
            if item.route == "us_forwarding"
            else words("Does not ship to Israel or the USA", "לא שולחת לישראל או לארה״ב")
            if item.route == "none"
            else words("Shipping to Israel: not confirmed", "משלוח לישראל: לא מאושר")
        )
        if any(w.id == "shipping_cost_unknown" for w in item.limits):
            lines.append(words("Shipping cost: not known", "עלות המשלוח: לא ידועה"))
        if item.deadline:
            day = f"{item.deadline:%d.%m.%Y}"
            lines.append(words(f"Order by {day}", f"להזמין עד {day}"))
        return lines

    def _describe_news(self, ranked: Opportunities) -> None:
        """Add what the ranking knows to news the pages themselves gave, so that rules about the
        seller hold for them too."""
        known = {(o.supplier, o.product, o.unit): o for o in ranked.items if o.supplier}
        for news in self.pass_.found:
            item = known.get((news.supplier, news.product, news.unit))
            if item and news.tier is None:
                for name, value in _ranked(item).items():
                    setattr(news, name, value)

    def _miss_research(self) -> None:
        """Say once a day that a planned research did not run. It cannot say so itself."""
        last, today = self.files.runs.latest("research"), self.now.astimezone(ZONE).date()
        if self.settings.research.paused or last is None or self.state.research_missed == today:
            return
        wait = timedelta(hours=self.settings.research.every_hours) + run_log.RESEARCH_GRACE
        if self.now - last.started_at > wait:
            self.state.research_missed = today
            self.pass_._add(
                f"research:{today}",
                kind="source_problem",
                title=Text(
                    en="The web research did not run on time",
                    he="החיפוש ברשת לא רץ בזמן",
                ),
                url=f"{alerts.SITE}#/agents",
                source="research",
                status="verified",
                priority=2,
            )

    def _follow_health(self) -> None:
        """Say once when a part of the system fails, and once when it works again."""
        before = self.files.health
        record = system.begin(before, self.now)
        if self.pass_.quick and before:  # it can't hide that the whole passes stopped
            record.worker = before.worker
        if self.pass_.quick:
            record.quick_ok_at = self.now
        self.live.health = self.files.health = record
        gap = None if self.pass_.quick else system.note_gap(record, before, self.now)
        if gap and GAME.id == "naruto":  # Of another game guard.py tells, while it lasts.
            hours = f"{(self.now - gap.at).total_seconds() / 3600:.1f}"
            words = system.WORDS["monitoring"][1]
            title = Text(en=f"{words.en}, after {hours} hours", he=f"{words.he}, אחרי {hours} שעות")
            self._add_health("monitoring", title)
        for incident, over in system.follow(record, self._down(record), self.now):
            self._add_health(incident.part, system.WORDS[incident.part][over])
        self._follow_shops(record)

        sources = [(w, self.state.sources[w.id]) for w in self.pass_.watched]
        news = [s.last_checked_at for w, s in sources if w.offer or w.kind == "official_site"]
        record.latency_minutes = system.latency(news, self.now)
        failing = sum(s.failures > 0 for _, s in sources)
        waiting = sum(not s.failures and s.last_checked_at is None for _, s in sources)
        ranked = self.files.opportunities
        record.counts = system.Counts(
            stores=len({w.url.host for w, _ in sources if w.kind == "retailer"}),
            products=len({w.offer.product for w, _ in sources if w.offer}),
            sources_ok=len(sources) - failing - waiting,
            sources_failing=failing,
            sources_waiting=waiting,
            pending_verification=ranked.counts.get("needs_verification", 0) if ranked else 0,
        )

    def _follow_shops(self, record: system.Health) -> None:
        """The reliable shops that the owner counts on. Of a shop one page is enough."""
        read: dict[str, datetime | None] = {}
        for watch in self.pass_.watched:
            source = self.state.sources[watch.id]
            if not (watch.offer and watch.status_reliable and watch.id in self.state.quick):
                continue
            at, shop = source.last_checked_at, watch.offer.supplier
            if at is None and source.failures < system.OFFICIAL_FAILURES:
                continue  # A new page, which has not had its chances yet.
            read[shop] = max(filter(None, (at, read.get(shop))), default=None)
        new, back = system.follow_shops(record, read, self.now, system.running(record, "old"))

        def names(shops: list[str], more: str) -> str:
            known = [self.pass_.suppliers[s].name for s in shops]
            rest = len(known) - system.NAMED
            return ", ".join(known[: system.NAMED]) + (more.format(n=rest) if rest > 0 else "")

        if new:
            shops = [u.shop for u in new]
            hours = int(system.UNREAD_AFTER.total_seconds() // 3600)
            self._add_health(
                "unread",
                Text(
                    en=f"Not read for over {hours} hours: {names(shops, ' and {n} more')}. "
                    "Their stock is not known now. The checks go on.",
                    he=f"לא נקראו כבר יותר מ-{hours} שעות: {names(shops, ' ועוד {n}')}. "
                    "המלאי שם לא ידוע כרגע. הבדיקות ממשיכות.",
                ),
            )
        if back:
            self._add_health(
                "read_again",
                Text(
                    en=f"Read again: {names(back, ' and {n} more')}",
                    he=f"נקראות שוב: {names(back, ' ועוד {n}')}",
                ),
            )

    def _down(self, record: system.Health) -> dict[system.Part, bool]:
        """Every part whose state this pass can tell."""
        down: dict[system.Part, bool] = {}
        sources = self.state.sources
        official = [sources[w.id] for w in self.pass_.watched if w.kind == "official_site"]
        if official:
            down["official"] = all(s.failures >= system.OFFICIAL_FAILURES for s in official)
        shops = [sources[w.id] for w in self.pass_.watched if w.offer]
        tried = [s for s in shops if s.last_attempt_at]
        if len(tried) >= 5:
            down["shops"] = sum(s.failures > 0 for s in tried) > system.MOST_SHOPS * len(tried)
            down["old"] = system.mostly_old(
                [self._due_within(w) for w in self.pass_.watched if self._had_chances(w)],
                self._open_since(),
                self.now,
                system.running(record, "old"),
            )
        last = self.files.runs.latest("research")
        if last and not self.settings.research.paused:
            wait = timedelta(hours=self.settings.research.every_hours) + run_log.RESEARCH_GRACE
            down["research"] = self.now - last.started_at > wait
            latest = [r for r in self.files.runs.runs if r.agent == "research"]
            refused = [
                any(e.source == "publishing" for e in r.errors)
                for r in latest[: system.REFUSED_RUNS]
            ]
            down["refused"] = len(refused) == system.REFUSED_RUNS and all(refused)
            if system.running(record, "refused"):
                down["refused"] = refused[0]  # The first one that is not refused ends it.
        if on := self.state.rates_on:
            down["rates"] = self.now.date() - on > system.RATES_OLD
        telegram = next((c for c in self.live.channels if c.channel == "telegram"), None)
        if telegram and telegram.configured:  # as the pass before this one left it
            down["telegram"] = telegram.last_error is not None
        return down

    def _open_since(self) -> list[datetime]:
        """When the open offers on the watched pages were last read."""
        states = {(o.supplier, o.product, o.unit): o.state for o in self.live.offers}
        return [
            at
            for w in self.pass_.watched
            if w.offer and states.get((w.offer.supplier, w.offer.product, w.offer.unit)) in OPEN
            if (at := self.state.sources[w.id].last_checked_at)
        ]

    def _had_chances(self, watch: Watch) -> bool:
        """A page that was just added is not old."""
        source = self.state.sources[watch.id]
        return source.last_checked_at is not None or source.failures >= system.OFFICIAL_FAILURES

    def _due_within(self, watch: Watch) -> tuple[datetime | None, timedelta]:
        every = timedelta(minutes=self.pass_.minutes(watch))
        return self.state.sources[watch.id].last_checked_at, 2 * every

    def _add_health(self, part: str, title: Text) -> None:
        if GAME.id != "naruto":
            title = Text(en=f"{GAME.name_en}: {title.en}", he=f"{GAME.name_he}: {title.he}")
        self.pass_._add(
            f"health:{part}",
            kind="health",
            title=title,
            url=f"{alerts.SITE}#/agents?tab=health",
            source=f"health:{part}",
            status="verified",
            priority=1 if part in ("monitoring", "telegram") else 2,
        )

    def _fill_outbox(self, earlier: Opportunities | None, ranked: Opportunities) -> None:
        """Before anything is sent, so that a sender that was down finds what it missed."""
        files, rates = self.files, self.state.rates
        deck = cards.Deck(self.data, self.ratings, rates, self.now, _hebrew())
        files.outbox = files.outbox or outbox.Outbox(generated_at=self.now)
        events = outbox.build(
            self.pass_.found,
            self.changes,
            ranked.items,
            history.opportunities(earlier) if earlier else None,
            card=deck.card,
            shops=deck.known,
            label=lambda item: history.label(item, self.data),
            page=_page,
            now=self.now,
            counts={k: len(v) for k, v in files.report.sections.items()} if files.report else None,
            queue=files.outbox.events,
            silent={o.id for o in ranked.items if self._only_rules(o)} | {*self.state.raised},
            held=self._held_shops(),
        )
        waiting = outbox.never_told(files.outbox.events)
        self.state.raised = sorted({*self.state.raised} & waiting)
        cooldown = timedelta(hours=self.settings.alerts.cooldown_hours)
        self.repeated = files.outbox.add(events, cooldown, self.now)
        files.cards = deck.deal(ranked.items)
        files.cards.rates_on, files.cards.rates_from = self.state.rates_on, self.state.rates_from

    def _held_shops(self) -> set[str]:
        """The gates of offers say it only of shops that sell something of this game already."""
        records, today = {c.supplier: c for c in self.data.credibility}, self.now.date()
        held = set()
        for shop in self.data.suppliers:
            rating = self.ratings.get(shop.id)
            if (
                shop.status in ("high_risk", "blacklisted")
                or (rating and (rating.severe or rating.sign))
                or broke_promises(shop, records.get(shop.id), today)
            ):
                held.add(shop.id)
        return held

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
        pace: dict[str, float] = {}
        quick: dict[str, tuple] = {}
        openings = _openings(self.data, today)
        for watch in self.pass_.watched:
            if watch.supplier:
                continue  # Once a day is enough for a page about shipping.
            if openings and (watch.kind == "official_site" or self._language(watch) in openings):
                pace[watch.id] = FASTER
                if watch.kind == "official_site":
                    quick[watch.id] = (False, False, False, False, 0)
            if watch.connector == "shop_page":  # a shop where the game may appear at any moment
                quick[watch.id] = (False, True, False, False, 0)
            if not watch.offer:
                continue
            key = (watch.offer.supplier, watch.offer.product, watch.offer.unit)
            item = items[f"offer:{'/'.join(key)}"]
            left = (item.deadline or date.max) - today
            # What can't reach the owner is told only of a case of boxes. The rest would cost the
            # others their turn at Shopify, and is still read by every whole pass.
            reaches = item.route != "none" or item.unit == "booster_case"
            # The radar tells of every game's boxes and cases. A shop on Shopify would pay for them
            # with the turns of what is told anyway, so only shops with a server of their own.
            sealed = item.unit in BOXES and not _shares_a_limit(watch)
            # A new shop's page only gives a price until its answer was compared with the page.
            tested = watch.status_reliable or not _shares_a_limit(watch)
            if (item.unit in outbox.TOLD or sealed) and outbox.trusted(item) and reaches and tested:
                awaited = item.state == "sold_out" and (item.credibility or 0) >= AWAITED
                single = item.unit not in outbox.WANTED
                quick[watch.id] = (
                    single,
                    not awaited,
                    item.route == "none",
                    comes_later(item.language),
                    -(item.credibility or 0),
                )
            if item.tier in HOT:
                pace[watch.id] = HOTTEST
            elif (
                item.tier == "interesting"
                or ((item.unit or "").endswith("_case") and outbox.trusted(item))
                or timedelta() <= left <= SOON
            ):
                pace[watch.id] = FASTER
            elif (
                item.state == "sold_out"
                and item.unit in outbox.TOLD
                and outbox.trusted(item)
                and (item.credibility or 0) >= AWAITED
            ):
                pace.setdefault(watch.id, EVERY_PASS)
            elif key in points and self.now - points[key] > QUIET:
                pace.setdefault(watch.id, SLOWER)
        self.state.pace = pace
        self.state.quick = sorted(quick, key=lambda name: quick[name])
        if self.live.health:
            urgent = [
                source.next_run_at
                for name, wait in pace.items()
                if wait < EVERY_PASS and not (source := self.state.sources[name]).failures
            ]  # A page that can't be read is no reason to start a pass early.
            self.live.health.due_at = min(filter(None, urgent), default=None)

    def _language(self, watch: Watch) -> str:
        """Of what a shop's page sells. Its list of products is followed for the English edition."""
        product = watch.offer.product if watch.offer else None
        return next((p.language for p in self.data.products if p.id == product), "en")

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
            "discovery",
            [w for w in self.pass_.watched if w.connector in LISTS],
        )
        self._shipping_pages([w for w in self.pass_.watched if w.supplier])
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

    def _shipping_pages(self, watches: list[Watch]) -> None:
        tried = [w for w in watches if w in self.pass_.read]
        sources = [self.state.sources[w.id] for w in tried]
        self._worker(
            "shipping",
            len(tried),
            failed=sum(s.last_error is not None for s in sources),
            updated=sum(s.changed_at == self.now for s in sources),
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
            # Some page always fails, and a word that is always there says nothing.
            status="partial" if len(failed) > PARTIAL_FROM * len(self.pass_.read) else "ok",
            trigger="manual",
            sources_checked=len(self.pass_.read),
            sources_failed=len(failed),
            new_suppliers=sum(c.record == "supplier" for c in fresh),
            new_opportunities=sum(c.record == "opportunity" for c in fresh),
            records_updated=len({(c.record, c.ref) for c in self.changes if c.field != "added"}),
            duplicates_prevented=sum(
                max(0, len(o.also_at) - len(old[o.id].also_at)) for o in ranked.items if o.id in old
            )
            + self.repeated,
            workers=self.workers,
            errors=[
                run_log.Failure(
                    source=w.name,
                    message=(self.state.sources[w.id].last_error or "")[:300],
                    url=str(w.url),
                )
                for w in failed[: run_log.ERRORS]
            ],
        )


def _page(item: Opportunity) -> str:
    return f"{alerts.SITE}#/opportunities?id={quote(item.id, safe='')}"


def _openings(data: Dataset, today: date) -> set[str]:
    """The languages with an official opening or release about now. Rumours do not count."""
    days = [
        (day, event.language)
        for event in data.events
        if event.kind in ("release", "sale") and event.status == "verified"
        for day in (event.start, event.end)
    ]
    days += [(p.release_date, p.language) for p in data.products if p.status == "verified"]
    return {language for day, language in days if day and abs(day - today) <= OPENING}


def _about_shop(score: int | None, seen: Reviews | None, offers: int) -> Text | None:
    en, he = [], []
    if score is not None:
        en.append(f"Seller credibility: {score} of 100")
        he.append(f"אמינות המוכר: {score} מתוך 100")
    if seen:
        en.append(f"Buyers' rating: {seen.rating:g} of 5, {seen.count:,} reviews")
        he.append(f"דירוג הקונים: {seen.rating:g} מתוך 5, {seen.count:,} ביקורות")
    if offers:
        en.append(f"Open {GAME.name_en} offers: {offers}")
        he.append(f"הצעות פתוחות ל{GAME.name_he}: {offers}")
    return Text(en="\n".join(en), he="\n".join(he)) if en else None


def _ranked(item: Opportunity) -> dict:
    return {
        "tier": item.tier,
        "score": item.score,
        "credibility": item.credibility,
        "reviews": item.reviews.count if item.reviews else None,
        "rating": item.reviews.rating if item.reviews else None,
        "ships_to_israel": item.ships_to_israel,
        "paypal": item.paypal,
        "quantity": item.quantity,
    }


def _listing_kind(change: history.Change) -> str | None:
    if change.field == "price":
        if change.price is None:
            return None
        return "price_down" if change.price.percent < 0 else "price_up"
    if is_opening(change.since, change.after):
        return "restock" if is_restock(change.since, change.after) else "preorder_open"
    return "sold_out" if change.after == "sold_out" else None


def change_title(change: history.Change) -> Text:
    """In words, because it goes to the owner's channels as it stands."""
    plain = change.field.replace("_", " ")
    name = FIELDS.get(change.field, Text(en=plain, he=plain))
    before, after = change.before, change.after
    codes = change.field in ("flag", "status", "israel", "payments", "paypal", *shipnews.PLACES)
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


def _cheaper(before: Opportunity | Shown, now: Opportunity) -> bool:
    """By a percent at least. Less is a shop rounding its price."""
    if before.currency != now.currency or not before.price_minor or not now.price_minor:
        return False
    return now.price_minor <= before.price_minor * 0.99
