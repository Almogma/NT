"""How the evidence about each supplier changes over time.

    python -m ntintel.trust due                  whose reviews or background to read again
    python -m ntintel.trust reading SUPPLIER URL --rating 4.5 --count 210 [--recent N]
                                    [--one-star PERCENT] [--as-of TIME]
                                                 file what a review page shows now, and keep what
                                                 it showed before

credibility.py says what the evidence is worth today. This module remembers what it was worth
before, says why that changed, and points at changes a person should look at. It never calls a
business fraudulent, and a page that could not be read changes nothing.
"""

import argparse
import hashlib
import json
from collections.abc import Container
from datetime import UTC, date, datetime, timedelta
from typing import Literal, NamedTuple

from pydantic import AwareDatetime, BaseModel, ConfigDict, HttpUrl

from ntintel.credibility import RULES, Assessment, assess, open_risks
from ntintel.dataset import (
    DATA_DIR,
    Credibility,
    Dataset,
    ReviewProfile,
    ReviewReading,
    Supplier,
    read_dataset,
)

KEEP_ENTRIES = 100  # of one supplier
METHOD = hashlib.sha256(
    json.dumps(
        {
            k: v
            for k, v in RULES.items()
            if k not in ("recheck_days", "watch", "listing", "allocation")
        },
        sort_keys=True,
    ).encode()
).hexdigest()[:12]
COMPLAINTS = ("refund", "cancellation", "allocation", "preorder", "undelivered")
WATCH = RULES["watch"]
# Which parts of the score a background finding can move.
MOVES = {
    "registration": {"identity"},
    "legal_notice": {"identity"},
    "premises": {"identity"},
    "address": {"identity"},
    "domain": {"history"},
    "trading": {"history"},
    "bandai_history": {"history"},
    "fulfilment": {"fulfilment"},
}


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Page(Model):
    """A review page as it counted in a score."""

    rating: float
    scale: int
    count: int
    themes: str  # a digest, only to see that the summary changed


class Evidence(Model):
    """What a score rested on, kept to tell later what changed."""

    method: str
    parts: dict[str, tuple[int | None, int]]  # value and confidence in percent
    pages: dict[str, Page]
    findings: dict[str, str]  # "topic direction url" to the url
    risks: dict[str, str]  # "rule url" to the url


class Reason(Model):
    kind: Literal[
        "first",  # the first score that was recorded
        "reviews",  # a review page shows something else than before
        "finding",  # new background evidence
        "finding_gone",
        "risk",  # a new risk indicator
        "risk_gone",
        "part",  # the supplier's own record changed, such as its payment methods
        "time",  # nothing new, but evidence became older
        "method",  # we changed how scores are worked out
    ]
    # The topic, rule or part of the score. For the site to put into words.
    name: str | None = None
    before: str | None = None
    after: str | None = None
    url: str | None = None


class Entry(Model):
    at: AwareDatetime
    score: int | None  # None: too little evidence. Never zero.
    coverage: int
    band: str
    reasons: list[Reason]


class Flag(Model):
    """Something a person should look at. It is not a verdict."""

    kind: Literal[
        "rating_drop",
        "one_star_rise",
        "reviews_removed",
        "review_burst",
        "complaints",
        "score_drop",
    ]
    name: str | None = None  # the topic of the complaints
    before: str | None = None
    after: str | None = None
    since: AwareDatetime | None = None
    url: str | None = None


class SupplierTrust(Model):
    entries: list[Entry]  # newest first
    flags: list[Flag] = []
    evidence: Evidence  # behind the newest entry


def record_of(supplier: Supplier, record: Credibility | None) -> str:
    """A digest of all that we wrote down about one supplier."""
    parts = [r.model_dump_json(exclude_defaults=True) for r in (supplier, record) if r]
    return hashlib.sha256("".join(parts).encode()).hexdigest()[:12]


class Trust(Model):
    """trust.json on the live-data branch."""

    version: Literal[1] = 1
    generated_at: AwareDatetime
    suppliers: dict[str, SupplierTrust]


def update(before: Trust | None, data: Dataset, now: datetime, ours: Container[str] = ()) -> Trust:
    """Score everybody again. An entry is added only where the outcome changed. `ours` are the
    suppliers about whom nothing is new since the last time, although we judge by other rules."""
    records = {c.supplier: c for c in data.credibility}
    old = before.suppliers if before else {}
    today = now.astimezone(UTC).date()
    # A supplier that left the dataset keeps its history.
    result = dict(old)
    for supplier in data.suppliers:
        record = records.get(supplier.id)
        found = assess(supplier, record, today)
        evidence = _evidence(supplier, record, found)
        known = old.get(supplier.id)
        entries = known.entries if known else []
        if known is None or _outcome(entries[0]) != (found.score, found.coverage, found.band):
            reasons = explain(known.evidence, evidence) if known else [Reason(kind="first")]
            if known and supplier.id in ours and all(r.kind != "method" for r in reasons):
                reasons.insert(0, Reason(kind="method"))
            entry = Entry(
                at=now,
                score=found.score,
                coverage=found.coverage,
                band=found.band,
                reasons=reasons,
            )
            entries = [entry, *entries][:KEEP_ENTRIES]
        else:
            evidence = known.evidence  # so that small changes add up until the outcome moves
        flags = [*review_flags(record, today), *_score_flags(entries, now)]
        result[supplier.id] = SupplierTrust(entries=entries, flags=flags, evidence=evidence)
    return Trust(generated_at=now, suppliers=result)


def _outcome(entry: Entry) -> tuple[int | None, int, str]:
    return entry.score, entry.coverage, entry.band


def _evidence(supplier: Supplier, record: Credibility | None, found: Assessment) -> Evidence:
    def percent(x: float | None) -> int | None:
        return None if x is None else round(100 * x)

    pages = {
        str(r.url): Page(
            rating=r.rating, scale=r.scale, count=r.count, themes=_digest(r.model_dump()["themes"])
        )
        for r in (record.reviews if record else [])
    }
    return Evidence(
        method=METHOD,
        parts={
            name: (percent(c.value), percent(c.confidence) or 0)
            for name, c in found.categories.items()
        },
        pages=pages,
        findings={
            f"{f.topic} {f.direction} {f.url}": str(f.url)
            for f in (record.findings if record else [])
        },
        risks={f"{r.rule} {r.url}": str(r.url) for r in open_risks(supplier, record)},
    )


def _digest(value: object) -> str:
    return hashlib.sha256(json.dumps(value, sort_keys=True).encode()).hexdigest()[:12]


def explain(before: Evidence, now: Evidence) -> list[Reason]:
    """Why the outcome moved, from what the score rested on then and now."""
    reasons: list[Reason] = []
    explained: set[str] = set()
    if before.method != now.method:
        reasons.append(Reason(kind="method"))
    for url in [*now.pages, *(u for u in before.pages if u not in now.pages)]:
        old, new = before.pages.get(url), now.pages.get(url)
        if old != new:
            reasons.append(Reason(kind="reviews", before=_page(old), after=_page(new), url=url))
            explained |= {"reviews", "fulfilment"}
    for kind, had, has in (
        ("finding", before.findings, now.findings),
        ("finding_gone", now.findings, before.findings),
    ):
        for name in sorted(has.keys() - had.keys()):
            topic = name.split(" ")[0]
            reasons.append(Reason(kind=kind, name=topic, url=has[name]))
            explained |= MOVES.get(topic, set())
    for kind, had, has in (
        ("risk", before.risks, now.risks),
        ("risk_gone", now.risks, before.risks),
    ):
        for name in sorted(has.keys() - had.keys()):
            reasons.append(Reason(kind=kind, name=name.split(" ")[0], url=has[name]))
    if before.method == now.method:
        for name, new in now.parts.items():
            old = before.parts.get(name)
            if old == new or name in explained:
                continue
            aged = name in ("history", "fulfilment") and old and None not in (old[0], new[0])
            aged = aged or (name == "reviews" and old and old[0] is not None)
            # A gain in confidence needs new evidence. Age alone only moves the value, or lowers it.
            if aged and new[1] <= old[1]:
                reasons.append(Reason(kind="time", name=name))
            else:
                reasons.append(Reason(kind="part", name=name, before=_part(old), after=_part(new)))
    return reasons or [Reason(kind="time")]


def _page(page: Page | None) -> str | None:
    return f"{page.rating:g}/{page.scale} ({page.count})" if page else None


def _part(part: tuple[int | None, int] | None) -> str | None:
    return None if part is None or part[0] is None else str(part[0])


# ---------- What a person should look at ----------


def readings(review: ReviewProfile) -> list[ReviewReading]:
    """Everything the page has shown, oldest first."""
    now = ReviewReading(**review.model_dump(include=set(ReviewReading.model_fields)))
    return [*review.history, now]


def review_flags(record: Credibility | None, today: date) -> list[Flag]:
    flags: list[Flag] = []
    for review in record.reviews if record else []:
        url = str(review.url)
        *earlier, now = readings(review)
        window = [r for r in earlier if (now.as_of - r.as_of).days <= WATCH["days"]]

        def flag(kind: str, since: ReviewReading, before: object, after: object, url=url) -> None:
            flags.append(
                Flag(kind=kind, before=str(before), after=str(after), since=since.as_of, url=url)
            )

        if window:
            best = max(window, key=lambda r: r.rating)
            if (best.rating - now.rating) * 5 / review.scale >= WATCH["rating_drop"] - 1e-9:
                flag("rating_drop", best, f"{best.rating:g}", f"{now.rating:g}")
            shares = [r for r in window if r.one_star_percent is not None]
            if shares and now.one_star_percent is not None:
                low = min(shares, key=lambda r: r.one_star_percent)
                if now.one_star_percent - low.one_star_percent >= WATCH["one_star_rise"]:
                    flag("one_star_rise", low, low.one_star_percent, now.one_star_percent)
            most = max(window, key=lambda r: r.count)
            if (most.count - now.count) * 100 >= WATCH["count_loss_percent"] * most.count:
                flag("reviews_removed", most, most.count, now.count)
            lately = [r for r in window if (now.as_of - r.as_of).days <= WATCH["burst_days"]]
            if lately:
                grown = now.count - lately[0].count
                enough = max(WATCH["burst_least"], WATCH["burst_percent"] * lately[0].count / 100)
                if grown >= enough:
                    flag("review_burst", lately[0], lately[0].count, now.count)
        for theme in review.themes:
            if (
                theme.direction == "negative"
                and theme.reports == "several"
                and theme.topic in COMPLAINTS
                and _months_ago(theme.latest, today) <= WATCH["complaint_months"]
            ):
                flags.append(Flag(kind="complaints", name=theme.topic, after=theme.latest, url=url))
    return flags


def _months_ago(month: str | None, today: date) -> float:
    if month is None:
        return float("inf")
    year, number = map(int, month.split("-"))
    return (today.year - year) * 12 + today.month - number


def _score_flags(entries: list[Entry], now: datetime) -> list[Flag]:
    """A fall because we changed the method, or a first score, is no news about the supplier."""
    latest, *earlier = entries
    since = now - timedelta(days=WATCH["burst_days"])
    known = [e for e in earlier if e.score is not None]
    if latest.score is None or latest.at < since or not known:
        return []
    if any(r.kind == "method" for r in latest.reasons):
        return []
    if known[0].score - latest.score < WATCH["score_drop"]:
        return []
    return [
        Flag(
            kind="score_drop",
            before=str(known[0].score),
            after=str(latest.score),
            since=known[0].at,
        )
    ]


# ---------- What to read again ----------


class Due(NamedTuple):
    supplier: str
    reason: str
    url: str | None


def due(data: Dataset, now: datetime) -> list[Due]:
    """The most overdue first. Suppliers with something on offer come round daily."""
    days = RULES["recheck_days"]
    records = {c.supplier: c for c in data.credibility}
    active = {o.supplier for o in data.offers if o.state != "sold_out"}
    found: list[tuple[float, Due]] = []
    for supplier in data.suppliers:
        site = str(supplier.website) if supplier.website else None
        record = records.get(supplier.id)
        busy = supplier.id in active
        if record is None:
            # Nobody looked yet, which matters most where something can be bought today.
            item = Due(supplier.id, "background never checked", site)
            found.append((1000.0 if busy else 5.0, item))
            continue
        limit = days["active"] if busy else days["reviews"]
        for what, url, checked, every in [
            *(("reviews", str(r.url), r.checked_at, limit) for r in record.reviews),
            ("background", site, record.checked_at, days["background"]),
        ]:
            late = (now - checked) / timedelta(days=every)
            if late >= 1:
                item = Due(supplier.id, f"{what} last read {checked:%Y-%m-%d}", url)
                found.append((late, item))
    return [item for _, item in sorted(found, key=lambda pair: (-pair[0], pair[1].supplier))]


def lost_readings(before: Dataset, now: Dataset) -> list[str]:
    """Review readings that were published once and are gone now."""
    kept = {(c.supplier, str(r.url)): readings(r) for c in now.credibility for r in c.reviews}
    lost = []
    for record in before.credibility:
        for review in record.reviews:
            has = kept.get((record.supplier, str(review.url)), [])
            for old in readings(review):
                same = any(r.as_of == old.as_of or _shows(r) == _shows(old) for r in has)
                if not same:
                    day = old.as_of.date()
                    lost.append(
                        f"credibility {record.supplier}: the review reading of {day} was lost"
                    )
    return lost


def _shows(reading: ReviewReading) -> tuple:
    return reading.rating, reading.count, reading.recent_count, reading.one_star_percent


# ---------- Filing a new reading ----------


def file_reading(review: ReviewProfile, new: ReviewReading) -> ReviewProfile:
    if new.as_of < review.as_of:
        raise ValueError(f"this copy of the page is older than the one of {review.as_of:%Y-%m-%d}")
    if new.rating > review.scale:
        raise ValueError(f"the rating is above its scale of {review.scale}")
    *earlier, last = readings(review)
    if new.as_of > last.as_of and _shows(new) != _shows(last):
        earlier.append(last)
    return review.model_copy(update={**dict(new), "history": earlier})


def _file(options: argparse.Namespace) -> None:
    path = DATA_DIR / "credibility.json"
    raw = json.loads(path.read_text(encoding="utf-8"))
    wanted = str(HttpUrl(options.url))
    try:
        record = next(r for r in raw if r["supplier"] == options.supplier)
        review = next(r for r in record["reviews"] if str(HttpUrl(r["url"])) == wanted)
    except StopIteration:
        raise SystemExit("No such review page. Add it to data/credibility.json first.") from None
    now = datetime.now(UTC).replace(microsecond=0)
    new = ReviewReading(
        as_of=options.as_of or now,
        checked_at=now,
        rating=options.rating,
        count=options.count,
        recent_count=options.recent,
        one_star_percent=options.one_star,
    )
    try:
        filed = file_reading(ReviewProfile.model_validate(review), new)
    except ValueError as error:
        raise SystemExit(f"Not filed: {error}") from None
    done = filed.model_dump(mode="json", exclude_none=True)
    for name in ReviewReading.model_fields:
        review.pop(name, None)
        if name in done:
            review[name] = done[name]
    if done["history"]:
        review["history"] = done["history"]
    text = json.dumps(raw, ensure_ascii=False, indent=1) + "\n"
    path.write_text(text, encoding="utf-8")
    print(f"{options.supplier}: {options.rating:g} from {options.count} reviews")


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m ntintel.trust")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("due")
    reading = commands.add_parser("reading")
    reading.add_argument("supplier")
    reading.add_argument("url")
    reading.add_argument("--rating", type=float, required=True)
    reading.add_argument("--count", type=int, required=True)
    reading.add_argument("--recent", type=int)
    reading.add_argument("--one-star", type=int)
    reading.add_argument("--as-of", type=datetime.fromisoformat)
    options = parser.parse_args()
    if options.command == "reading":
        _file(options)
        return
    for supplier, reason, url in due(read_dataset(), datetime.now(UTC)):
        print(f"{supplier}: {reason} {url or ''}")


if __name__ == "__main__":
    main()
