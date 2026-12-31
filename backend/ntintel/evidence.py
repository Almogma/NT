"""The evidence behind each fact: who read what, where, when, and how, with every earlier reading.

One small file for each record, evidence/<kind>/<name>.json on the live-data branch, so that the
site loads only the one it shows. A reading that finds the same again only moves its last date.
One that finds something else is added, and the earlier one stays.

Everything here comes from the public dataset and from the pages the monitoring may read. Private
orders, quotes and accounts never reach this module. No network and no database here.
"""

import hashlib
import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Literal, get_args
from urllib.parse import urlsplit

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from ntintel import history, runs
from ntintel.connectors import AVAILABILITY, ZERO_DECIMAL
from ntintel.dataset import (
    Checkout,
    CheckoutMethod,
    Claim,
    Dataset,
    MsrpRecord,
    Product,
    Source,
    Supplier,
)
from ntintel.items import UNITS, Text, money
from ntintel.opportunities import Opportunities, Opportunity, reader

FOLDER = "evidence"
# The marks that connectors.py reads, as they stand in a page.
PRICED = re.compile(
    r"""price(?:_amount|:amount)?(?:"|'|&quot;)?\s*(?::|content=)\s*(?:"|'|&quot;)?(\d[\d.,]{0,14})""",
    re.IGNORECASE,
)
STOCKED = re.compile(
    r"""(?:schema\.org\\?/|availability["']?\s*(?::|content=)\s*["'])([A-Za-z ]{5,24})"""
)
KEEP_READINGS = 40  # of one fact
EXCERPT = 200  # characters
RAW = 160  # characters
# Raise it whenever the program reads a price or a state in another way than before.
READER = 2
# Their terms do not let anyone show their wording, so only the fact and the link are kept.
NO_EXCERPT = ("naruto-cardgame.com", "bandai.com", "bandai.co.jp", "bandai-tcg-plus.com")

ALLOCATION = ("basis", "guaranteed", "reducible", "refund_if_cut", "cancellation", "deposit")
Kind = Literal["supplier", "opportunity", "product", "msrp", "event"]
Method = Literal["monitoring", "research"]  # a program read the page, or the research did
Place = CheckoutMethod  # "cart": a person looked at the cart or the shipping step in a browser
Confidence = Literal["high", "medium", "low"]
CONFIDENCE: dict[str, Confidence] = {
    "verified": "high",
    "corroborated": "medium",
    "unverified": "low",
}


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Amount(Model):
    minor: int
    currency: str


class Reading(Model):
    """What one page said, for as long as it said it."""

    value: str | None  # None: it was known, and is stated no longer
    he: str | None = None
    amount: Amount | None = None  # when the value is a price
    url: str | None
    excerpt: str | None = None  # the page's own words, short, where that is allowed
    first_at: AwareDatetime
    last_at: AwareDatetime  # the last time it was found the same
    times: int = 1
    method: Method
    seen_in: Place | None = None  # for what was learned on the way to paying
    connector: str | None = None  # the part of the monitoring that reads such pages
    # That part with its version, and the page's own price and stock marks that it read.
    reader: str | None = Field(default=None, exclude_if=lambda value: value is None)
    raw: str | None = Field(default=None, exclude_if=lambda value: value is None)
    run: str | None = None  # the run that found it, in runs.json. None: before runs were kept
    last_run: str | None = None
    confidence: Confidence
    fingerprint: str  # of the value and the wording it was taken from


class Record(Model):
    version: Literal[1] = 1
    record: Kind
    ref: str
    title: Text
    url: str
    supplier: str | None = None
    product: str | None = None
    unit: str | None = None
    updated_at: AwareDatetime
    facts: dict[str, list[Reading]] = {}  # newest first


class Line(Model):
    record: Kind
    ref: str
    title: Text
    facts: int
    readings: int
    changed: int  # facts with more than one value over time
    updated_at: AwareDatetime


class Index(Model):
    version: Literal[1] = 1
    generated_at: AwareDatetime
    records: list[Line]


@dataclass
class Seen:
    """One fact as it is known now, or was at an earlier time."""

    value: str | None
    url: object
    at: datetime
    confidence: Confidence = "high"
    he: str | None = None
    quote: str | None = None
    amount: Amount | None = None
    connector: str | None = None  # set when a program read it
    seen_in: Place | None = None
    raw: str | None = None


@dataclass
class Subject:
    record: Kind
    ref: str
    title: Text
    url: str
    supplier: str | None = None
    product: str | None = None
    unit: str | None = None
    facts: dict[str, list[Seen]] = field(default_factory=dict)  # oldest first, the last is now

    def add(self, name: str, *seen: Seen) -> None:
        self.facts.setdefault(name, []).extend(seen)


# ---------- What the data says now ----------


def _confidence(source: Source) -> Confidence:
    """A shop's own page is good evidence of its own rules. A third party's word is not."""
    return "low" if source.kind == "third_party_report" else "high"


def _money(minor: int | None, currency: str | None) -> Amount | None:
    return Amount(minor=minor, currency=currency) if minor and currency else None


class Gather:
    """Every fact that is worth evidence, with the page behind it."""

    def __init__(
        self,
        data: Dataset,
        ranked: Opportunities,
        hebrew: Mapping[str, str],
        points: Mapping[tuple[str, str, str], Iterable] | None = None,
        researched: Dataset | None = None,
    ) -> None:
        """`points` holds the earlier prices and states of the monitored offers. `researched` is
        the dataset before the monitoring's own readings of the official prices were put in."""
        self.data, self.ranked, self.hebrew, self.points = data, ranked, hebrew, points or {}
        self.checks = {(c.ref, c.topic): c.verified_at for c in data.checks if c.verified_at}
        self.connectors = {
            (w.offer.supplier, w.offer.product, w.offer.unit): w.connector
            for w in data.watch
            if w.offer and w.allowed
        }
        self.programs = {str(w.url): w.connector for w in data.watch if w.supplier and w.allowed}
        self.checkouts = {(c.supplier, c.product, c.unit): c for c in data.checkouts}
        self.offers = {(o.supplier, o.product, o.unit): o for o in data.offers}
        self.prices = {
            (r.product, r.region, r.unit): r.source.checked_at for r in (researched or data).msrp
        }

    def run(self) -> list[Subject]:
        records = {c.supplier: c for c in self.data.credibility}
        return [
            *(self._supplier(s, records.get(s.id)) for s in self.data.suppliers),
            *(self._opportunity(o) for o in self.ranked.items),
            *(self._product(p) for p in self.data.products),
            *(self._msrp(r) for r in self.data.msrp),
            *(self._event(e) for e in self.data.events),
        ]

    def _again(self, ref: str, topic: str, at: datetime) -> datetime:
        """A later look that found the record right is a reading too."""
        return max(at, self.checks.get((ref, topic), at))  # type: ignore[arg-type]

    def _claim(self, claim: Claim, value: str | None = None, at: datetime | None = None) -> Seen:
        return Seen(
            value=value or claim.text,
            he=None if value else claim.text_he or self.hebrew.get(claim.text),
            url=claim.url,
            at=at or claim.checked_at,
            confidence=_confidence(claim),
            quote=claim.quote,
        )

    def _supplier(self, supplier: Supplier, record) -> Subject:
        about = Subject(
            "supplier",
            supplier.id,
            Text(en=supplier.name, he=supplier.name),
            str(supplier.website or supplier.claims[0].url),
            supplier=supplier.id,
        )
        for topic in history.TERMS:
            if said := [t for t in supplier.terms if t.topic == topic]:
                about.add(topic, self._claim(said[-1]))
        for row in self.data.allocations:
            if row.supplier != supplier.id:
                continue
            for name in ALLOCATION:
                if answer := getattr(row, name):
                    read = self._claim(answer.source)
                    for product in row.products or [None]:
                        path = "/".join(filter(None, ("allocation_terms", name, product)))
                        about.facts[path] = [read]
        self._shipping(about, supplier)
        for payment in supplier.payments:
            proof = payment.evidence
            at = self._again(supplier.id, "payments", proof.checked_at)
            about.facts[f"payments/{payment.method}"] = [self._claim(proof, at=at)]
        for risk in supplier.risks:
            about.facts[f"risks/{risk.rule}"] = [self._claim(risk)]
        for profile in record.reviews if record else []:
            url = profile.url

            def read(seen, at: datetime, url=url, scale=profile.scale) -> Seen:
                return Seen(
                    value=f"{seen.rating:g} of {scale}, {seen.count:,} reviews",
                    he=f"{seen.rating:g} מתוך {scale}, {seen.count:,} ביקורות",
                    url=url,
                    at=at,
                )

            about.add(
                f"reviews/{profile.platform}",
                *(read(r, r.checked_at) for r in profile.history),
                read(profile, self._again(supplier.id, "reviews", profile.checked_at)),
            )
            if profile.themes:
                # In our words. Reviews are never copied.
                told = Seen(
                    value=" ".join(t.text for t in profile.themes),
                    he=" ".join(t.text_he for t in profile.themes),
                    url=url,
                    at=profile.checked_at,
                    confidence="medium",
                )
                about.add(f"review_summary/{profile.platform}", told)
        return about

    def _shipping(self, about: Subject, supplier: Supplier) -> None:
        shipping = supplier.shipping

        def later(at: datetime) -> datetime:
            return self._again(supplier.id, "shipping", at)

        if shipping.evidence:
            proof = shipping.evidence[-1]
            at = later(proof.checked_at)
            about.add("israel", self._claim(proof, shipping.status, at))
            about.facts["israel"][-1].connector = self.programs.get(str(proof.url))
            if shipping.carriers:
                about.add("carriers", self._claim(proof, ", ".join(sorted(shipping.carriers)), at))
        claims = {
            "shipping_cost": shipping.cost,
            "delivery_time": shipping.delivery_time,
            "minimum_order": shipping.minimum_order,
            "restrictions": shipping.restrictions,
            "insurance": shipping.insurance,
            "tracking": shipping.tracking,
        }
        for name, claim in claims.items():
            if claim:
                about.add(name, self._claim(claim, at=later(claim.checked_at)))
        places = {
            "usa": (shipping.usa, shipping.usa and shipping.usa.answer),
            "arizona": (shipping.arizona, shipping.arizona and shipping.arizona.status),
            "shipmycards": (
                shipping.shipmycards,
                shipping.shipmycards and shipping.shipmycards.status,
            ),
        }
        for name, (place, value) in places.items():
            if place:
                proof = place.evidence[-1]
                about.add(name, self._claim(proof, value))
                about.facts[name][-1].connector = self.programs.get(str(proof.url))
        if shipping.origins:
            about.add("origin", self._claim(shipping.origins[-1], history.origins(shipping)))
        if rate := shipping.israel_rate:
            amount = _money(rate.price.minor, rate.price.currency)
            about.add(
                "israel_rate",
                Seen(
                    money(rate.price.minor, rate.price.currency),
                    rate.source.url,
                    rate.source.checked_at,
                    _confidence(rate.source),
                    amount=amount,
                ),
            )

    def _opportunity(self, item: Opportunity) -> Subject:
        about = Subject(
            "opportunity",
            item.id,
            history.label(item, self.data),
            item.url,
            supplier=item.supplier,
            product=item.product,
            unit=item.unit,
        )
        key = (item.supplier or "", item.product, item.unit or "")
        # The reading outlives its watch, which may be gone.
        read_well = reader(item) == "monitoring"
        connector = self.connectors.get(key, "product_page") if read_well else None
        points = [*self.points.get(key, [])]
        sure = CONFIDENCE[item.status]

        def seen(value: object, amount: Amount | None = None, at=item.verified_at) -> Seen:
            text = None if value is None else str(value)
            return Seen(text, item.url, at, sure, amount=amount)

        def read(
            state: str, minor: int | None, currency: str | None, at, by=connector, raw=None
        ) -> None:
            for name, found in (
                ("state", seen(state, at=at)),
                ("price", seen(money(minor, currency), _money(minor, currency), at)),
            ):
                found.connector, found.raw = by, raw
                if by and sure == "low":  # The shop's own listing, but only the shop says so.
                    found.confidence = "medium"
                about.add(name, found)

        # The monitoring reads the state and the price. The rest is still the research's word.
        offer = self.offers[key] if read_well else None
        if offer and offer.checked_at < item.verified_at:
            cost = offer.price
            first = (cost.minor, cost.currency) if cost else (None, None)
            read(offer.state, *first, offer.checked_at, None)
        for point in points:
            if point.at < item.verified_at:
                by = connector or "product_page"
                read(point.state, point.price_minor, point.currency, point.at, by)
        raw = points[-1].raw if read_well and points else None
        read(item.state, item.price_minor, item.currency, item.verified_at, raw=raw)
        if offer:
            about.add("quantity", seen(offer.quantity, at=offer.checked_at))
            about.add("max_per_customer", seen(offer.max_per_customer, at=offer.checked_at))
        else:
            about.add("quantity", seen(item.quantity))
            about.add("max_per_customer", seen(item.max_per_customer))
        amount = _money(item.deposit_minor, item.deposit_currency)
        about.add("deposit", seen(money(item.deposit_minor, item.deposit_currency), amount))
        about.add("deadline", seen(item.deadline))
        if (listing := self.offers.get(key)) and item.origin == "offer":
            about.add("title", seen(listing.title, at=listing.checked_at))
            if listing.price_kind != "full":
                about.add("price_kind", seen(listing.price_kind, at=listing.checked_at))
        if item.origin == "offer" and key in self.checkouts:
            self._checkout(about, self.checkouts[key])
        return about

    def _checkout(self, about: Subject, record: Checkout) -> None:
        for fact in record.facts:
            if fact.answer is None:
                continue  # Not learned, which the checkout record itself explains.
            amount = _money(fact.price.minor, fact.price.currency) if fact.price else None
            number = f"{fact.quantity}" if fact.quantity else None
            shown = money(amount.minor, amount.currency) if amount else number
            read = self._claim(fact.source, shown or fact.answer)
            read.amount, read.seen_in = amount, fact.method
            about.facts[f"checkout/{fact.fact}"] = [read]

    def _product(self, product: Product) -> Subject:
        source = product.sources[0]
        url = product.official_url or source.url
        name = " ".join(filter(None, (product.code, product.name)))
        about = Subject("product", product.id, Text(en=name, he=name), str(url), None, product.id)
        at = self._again(product.id, "product", max(s.checked_at for s in product.sources))
        sure = CONFIDENCE[product.status]
        for field_, value in (
            ("code", product.code),
            ("name", product.name),
            ("release_date", product.release_date),
        ):
            about.add(field_, Seen(None if value is None else str(value), url, at, sure))
        for unit in product.units:
            proof = max(unit.sources, key=lambda s: s.checked_at)
            plain = unit.contains.replace("_", " ")
            inside = UNITS.get(unit.contains, Text(en=plain, he=plain))
            about.facts[f"packaging/{unit.kind}"] = [
                Seen(
                    f"{unit.quantity} × {inside.en}",
                    proof.url,
                    proof.checked_at,
                    CONFIDENCE[unit.status],
                    he=f"{unit.quantity} × {inside.he}",
                )
            ]
        for code in product.barcodes:
            proof = max(code.sources, key=lambda s: s.checked_at)
            read = Seen(code.value, proof.url, proof.checked_at, CONFIDENCE[code.status])
            about.facts[f"barcode/{code.unit}"] = [read]
        for market in product.sold_in:
            named = ", ".join(sorted(market.countries)) or market.region
            read = Seen(named, market.source.url, market.source.checked_at)
            about.facts[f"sold_in/{market.region}"] = [read]
        return about

    def _msrp(self, record: MsrpRecord) -> Subject:
        key = (record.product, record.region, record.unit)
        entity = history.official(record, self.data)
        about = Subject(
            "msrp",
            "/".join(key),
            entity.title,
            entity.url,
            product=record.product,
            unit=record.unit,
        )
        at = self._again(about.ref, "msrp", record.source.checked_at)
        read_by = "official_page" if record.source.checked_at > self.prices[key] else None
        about.add("state", Seen(record.state, record.source.url, at, connector=read_by))
        for past in record.history:
            cost = past.price
            about.add(
                "price",
                Seen(
                    money(cost.minor, cost.currency),
                    past.url,
                    past.seen_at,
                    amount=_money(cost.minor, cost.currency),
                ),
            )
        if cost := record.price:
            about.add(
                "price",
                Seen(
                    money(cost.minor, cost.currency),
                    record.source.url,
                    at,
                    amount=_money(cost.minor, cost.currency),
                    connector=read_by,
                ),
            )
        return about

    def _event(self, event) -> Subject:
        title = Text(en=event.title, he=self.hebrew.get(event.title, event.title))
        about = Subject("event", event.id, title, str(event.source.url))
        at = self._again(event.id, "event", event.source.checked_at)
        for name, value in (("start", event.start), ("end", event.end)):
            text = None if value is None else value.isoformat()
            about.add(name, Seen(text, event.source.url, at, CONFIDENCE[event.status]))
        return about


# ---------- Keeping it ----------


def fingerprint(value: str | None, quote: str | None) -> str:
    """Of the value and the page's wording, so that a reworded policy shows as a new reading."""
    text = "\n".join(" ".join((part or "").split()) for part in (value, quote))
    return hashlib.sha256(text.encode()).hexdigest()[:16]


def may_quote(url: object, barred: Iterable[str]) -> bool:
    host = urlsplit(str(url)).hostname or ""
    return not any(host == name or host.endswith(f".{name}") for name in (*NO_EXCERPT, *barred))


def file_name(ref: str) -> str:
    """The name of a record's file. Keep it in step with frontend/src/evidence.ts."""
    return ref.replace(":", "=").replace("/", "~") + ".json"


class Vault:
    """The files of all records. Only those that changed are written again."""

    def __init__(self, directory: Path) -> None:
        self.directory = directory / FOLDER
        self.records: dict[tuple[str, str], Record] = {}
        self.touched: set[tuple[str, str]] = set()
        for kind in get_args(Kind):
            for path in sorted((self.directory / kind).glob("*.json")):
                record = Record.model_validate_json(path.read_text("utf-8"))
                self.records[record.record, record.ref] = record

    def update(
        self,
        subjects: Iterable[Subject],
        log: runs.Runs,
        run: str | None,
        now: datetime,
        barred: Iterable[str] = (),
    ) -> None:
        barred = tuple(barred)
        for about in subjects:
            key = (about.record, about.ref)
            record = self.records.get(key)
            facts = {n: list(r) for n, r in record.facts.items()} if record else {}
            changed = False
            for name, seen in about.facts.items():
                readings = facts.get(name, [])
                # What was known before the vault began is taken in once, with its true dates.
                for each in seen if not readings else seen[-1:]:
                    at = each.at
                    known = _run_at(log, at, each.connector is not None)
                    by = run if each.connector and at == now else known
                    changed |= _observe(readings, each, by, may_quote(each.url, barred))
                if readings:
                    facts[name] = readings[:KEEP_READINGS]
            for name in facts.keys() - about.facts.keys():
                last = facts[name][0]
                if last.value is not None:  # The record stopped stating it.
                    gone = Seen(None, last.url, now, last.confidence)
                    changed |= _observe(facts[name], gone, None, False)
            if not facts or not (changed or record is None):
                continue
            self.touched.add(key)
            self.records[key] = Record(
                record=about.record,
                ref=about.ref,
                title=about.title,
                url=about.url,
                supplier=about.supplier,
                product=about.product,
                unit=about.unit,
                updated_at=max(r.last_at for each in facts.values() for r in each),
                facts=facts,
            )

    def index(self, now: datetime) -> Index:
        return Index(
            generated_at=now,
            records=[
                Line(
                    record=r.record,
                    ref=r.ref,
                    title=r.title,
                    facts=len(r.facts),
                    readings=sum(map(len, r.facts.values())),
                    changed=sum(len({x.value for x in f}) > 1 for f in r.facts.values()),
                    updated_at=r.updated_at,
                )
                for _, r in sorted(self.records.items())
            ],
        )

    def store(self, now: datetime) -> None:
        for kind, ref in sorted(self.touched):
            runs.write(self.directory / kind / file_name(ref), self.records[kind, ref])
        if self.touched:
            runs.write(self.directory / "index.json", self.index(now))
        self.touched.clear()


def _run_at(log: runs.Runs, at: datetime, monitored: bool) -> str | None:
    """The run that was working at that moment, if it was logged."""
    agent = "monitor" if monitored else "research"
    for run in log.runs:
        if run.agent == agent and run.started_at <= at <= run.finished_at:
            return run.id
    return None


def _observe(readings: list[Reading], seen: Seen, run: str | None, quote: bool) -> bool:
    """Put one reading in. False when it says nothing new, not even that it was seen again."""
    excerpt = seen.quote[:EXCERPT] if seen.quote and quote else None
    mark, method = (
        fingerprint(seen.value, seen.quote),
        "monitoring" if seen.connector else "research",
    )
    read_by = f"{seen.connector}/{READER}" if seen.connector else None
    last = readings[0] if readings else None
    if last is None and seen.value is None:
        return False  # Never known, which is a gap and not a reading.
    url = str(seen.url) if seen.url else None
    again = _found_again(readings, seen, (mark, url, method))
    if again is not None:
        last = readings[again]
        found = {"he": seen.he, "confidence": seen.confidence, "excerpt": excerpt}
        if read_by and (last.reader != read_by or (seen.raw and not last.raw)):
            found |= {"reader": read_by, "raw": seen.raw or last.raw}
        better = any(getattr(last, name) != value for name, value in found.items())
        if seen.at > last.last_at:
            found |= {"last_at": seen.at, "times": last.times + 1, "last_run": run}
            better = True
        readings[again] = last.model_copy(update=found)
        return better
    place = 0
    if last and seen.at < last.last_at:
        if seen.value == last.value:
            return False  # An older page that agrees with a newer reading.
        # An older page that says otherwise is history. What is known now stays first.
        place = next((n for n, r in enumerate(readings) if r.first_at <= seen.at), len(readings))
        beside = readings[max(place - 1, 0) : place + 1]
        if any((r.fingerprint, r.url, r.method) == (mark, url, method) for r in beside):
            return False
        place = max(place, 1)
    readings.insert(
        place,
        Reading(
            value=seen.value,
            he=seen.he,
            amount=seen.amount,
            url=url,
            excerpt=excerpt,
            first_at=seen.at,
            last_at=seen.at,
            method=method,  # type: ignore[arg-type]
            seen_in=seen.seen_in,
            connector=seen.connector,
            reader=read_by,
            raw=seen.raw,
            run=run,
            last_run=run,
            confidence=seen.confidence,
            fingerprint=mark,
        ),
    )
    return True


def _found_again(readings: list[Reading], seen: Seen, same: tuple) -> int | None:
    """Which reading says exactly this. Usually the newest. A shop that shows one visitor dollars
    and the next one euros did not change its price, so the last one in each currency counts too."""
    for place, reading in enumerate(readings):
        if (reading.fingerprint, reading.url, reading.method) == same:
            return place
        if not seen.amount or not reading.amount:
            return None
        if reading.amount.currency == seen.amount.currency:
            return None
    return None


def matched(
    page: str, state: str, minor: int | None, currency: str | None, words: Iterable[str] = ()
) -> str | None:
    """The page's own words behind a reading: its price and its mark for the stock."""
    scale = 1 if currency in ZERO_DECIMAL else 100
    found = []
    for text in PRICED.findall(page) if minor else []:
        plain = text.rstrip(".,").replace(",", "")
        if plain.count(".") < 2 and round(float(plain) * scale) == minor:
            found.append(f"price {text.rstrip('.,')}")
            break
    alike = {state, "in_stock"} if state == "preorder" else {state}  # see connectors.read_listing
    for word in STOCKED.findall(page):
        if AVAILABILITY.get(word.lower().replace(" ", "")) in alike:
            found.append(f"availability {word}")
            break
    else:
        found += [f"words {word}" for word in words if word.lower() in page.lower()][:1]
    return ", ".join(found)[:RAW] or None


def barred_hosts(data: Dataset) -> list[str]:
    """Shops whose terms do not let anyone publish their content."""
    return [w.url.host.removeprefix("www.") for w in data.watch if not w.publish and w.url.host]
