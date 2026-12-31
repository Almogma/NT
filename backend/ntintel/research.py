"""Tools of the research, whose steps are in research/AGENT.md.

    python -m ntintel.research due [LIVE_DATA_DIR]   what to look at now
    python -m ntintel.research note TOPIC ID RESULT  one look at a record: ok, or why it failed
    python -m ntintel.research known URL...          which addresses are already recorded
    python -m ntintel.research check BASE            what changed since a git revision, and
                                                     whether it may be published
    python -m ntintel.research files BASE BRANCH     whether a branch touches only what it may
    python -m ntintel.research merge BRANCH          join its records with those of the working tree
    python -m ntintel.research review BASE           for the checks of any other branch: report what
                                                     the rules say, and stop only on what is
                                                     dangerous
    python -m ntintel.research record BASE RUN.json  fill in a run's counts from the real changes
    python -m ntintel.research outcome RUN.json published|unchanged|refused [REASON]

The research reads pages written by strangers. So what it may change is decided here, by code
taken from the default branch, and never by the research itself.
"""

import json
import os
import re
import subprocess
import sys
import tempfile
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path

from pydantic import HttpUrl, TypeAdapter

from ntintel import asked, trust
from ntintel import merge as records_merge
from ntintel.agent import AgentSettings, read_settings, turn_number
from ntintel.closed import why_closed
from ntintel.cloud import Live, State
from ntintel.connectors import product_slug, read_codes
from ntintel.credibility import credibility
from ntintel.dataset import (
    DATA_DIR,
    Dataset,
    Topic,
    comes_later,
    find_problems,
    read_dataset,
)
from ntintel.freshness import Freshness, Record, note, overdue
from ntintel.games import GAME, data_file, data_path
from ntintel.identity import check_offer, identify
from ntintel.opportunities import HOT, Opportunities, Opportunity
from ntintel.outbox import trusted
from ntintel.runs import Failure, Run, identity, write
from ntintel.safeguards import dangers

ROOT = DATA_DIR.parent
RECORD = "research/run.json"
PLACES_FILE = ROOT / "research/places.json"
MAY_CHANGE = {
    data_path(name)
    for name in (
        "suppliers",
        "offers",
        "posts",
        "channels",
        "events",
        "products",
        "msrp",
        "forwarders",
        "research_backlog",
        "credibility",
        "allocations",
        "checks",
        "accounts",
        "checkouts",
        "he",
        "listings",
    )
}
# Records are updated, never deleted: a closed offer is history. The backlog is only a to-do list.
KEPT = (
    "suppliers",
    "offers",
    "posts",
    "channels",
    "events",
    "products",
    "forwarders",
    "msrp",
    "credibility",
    "allocations",
    "checks",
    "accounts",
    "checkouts",
)
MOST_ADDED = 60  # of one kind in one run; more than this means something went wrong
MOST_CHANGED = 150

ASKED = 5  # shops the bot was asked about, the newest question first
UNRATED = 8  # stores without a score, a few in each run
UNRECORDED = 8  # products that only a shop's list showed
PRODUCT_LISTS = ("collection_page", "product_sitemap", "shop_page")
PLACES, SEARCHES, LISTINGS, SUPPLIERS, REVIEWS, OFFICIAL, CHANNELS, BACKLOG = (
    4,
    8,
    20,
    8,
    6,
    6,
    4,
    6,
)
SUPPLIER_TOPICS = ("shipping", "payments", "contact")


# ---------- What to look at ----------


def key(name: str, record) -> str:
    if name in ("offers", "checkouts"):
        return f"{record.supplier}/{record.product}/{record.unit}"
    if name == "msrp":
        return f"{record.product}/{record.region}/{record.unit}"
    if name in ("credibility", "accounts", "listings"):
        return record.supplier
    if name == "allocations":
        return "/".join([record.supplier, *(record.products or [])])
    if name == "checks":
        return f"{record.topic}:{record.ref}"
    if name == "sets":
        return record.products[0]
    return record.id


def due(
    data: Dataset,
    settings: AgentSettings,
    live: Live | None,
    records: Iterable[Record],
    now: datetime,
    ranked: Opportunities | None = None,
    state: State | None = None,
    asked_about: asked.AskedFile | None = None,
) -> str:
    """The work of one run. Every record and every place gets its turn."""
    number = turn_number(settings.research, now)
    lines: list[str] = []

    def section(title: str, rows: Iterable[str]) -> None:
        rows = [*rows]
        lines.extend([f"## {title}", *(f"- {r}" for r in rows or ["nothing"]), ""])

    def turn(rows: list, size: int) -> list:
        """A few of them, the next few in the next run: some lead nowhere and must not block."""
        start = number * size
        return [rows[(start + i) % len(rows)] for i in range(min(size, len(rows)))]

    section("Search for", turn(settings.keywords, SEARCHES))
    places = json.loads(PLACES_FILE.read_text("utf-8"))
    always = [p for p in places if p.get("every_run")]
    others = [p for p in places if not p.get("every_run")]
    section("Search in these places this time", map(_place, always + turn(others, PLACES)))
    lines += [
        f"Countries: {', '.join(settings.countries)}. Languages: {', '.join(settings.languages)}.",
        f"Kinds of source: {', '.join(settings.sources)}.",
        "",
    ]

    records = [*records]
    waiting = overdue(records, now)
    # Hot offers are read again every day, whatever else waits, and then those that may become hot.
    items = ranked.items if ranked else []
    hot = {o.id for o in items if o.tier in HOT}
    first = {
        o.id: i
        for i, o in enumerate(o for o in items if o.id in hot or o.promising or _good_case(o))
    }
    sellers = {o.supplier for o in items if o.id in first}
    open_ = [r for r in records if r.record == "opportunity" and r.ref in hot and r not in waiting]
    open_ += [r for r in waiting if r.record == "opportunity"]
    foreign = {o.id for o in items if comes_later(o.language)}
    open_.sort(key=lambda r: (r.ref in foreign, first.get(r.ref, len(first))))

    rows = asked.waiting(asked_about, data)
    section(f"Shops the owner asked the bot about ({len(rows)} in all)", rows[:ASKED])
    section(
        "Problems the monitoring found",
        [f"{p.kind}: {p.record} {p.url}" for p in live.problems] if live else [],
    )
    section(
        "Hot offers, to verify in full: price, stock, deadline, shipping to Israel, reviews",
        [f"{o.id} (score {o.score}) {o.url}" for o in items if o.id in hot],
    )
    section(
        "Listings whose title does not fit their record",
        [
            f"{key('offers', o)} ({', '.join(w.id for w in found.warnings)}) {o.url}"
            for o in data.offers
            if (found := check_offer(data, o)) and not found.comparable
        ],
    )
    found = _unrecorded(data, state) if state else []
    section(f"On a shop's list but not recorded ({len(found)} in all)", turn(found, UNRECORDED))
    section(f"Listings to read again ({len(open_)} are due)", map(_line, _pages(open_)[:LISTINGS]))
    suppliers: dict[str, list[Record]] = {}
    for record in waiting:
        if record.topic in SUPPLIER_TOPICS:
            suppliers.setdefault(record.ref, []).append(record)
    listed = {s.id for s in data.suppliers if s.naruto_listed}
    # Those that sell the game first, and among them those with the most to look at.
    order = sorted(
        suppliers,
        key=lambda ref: (ref not in sellers, ref not in listed, -len(suppliers[ref]), ref),
    )
    section(
        f"Suppliers to check ({len(suppliers)} are due)",
        [
            f"{ref} {suppliers[ref][0].url} : "
            + ", ".join(f"{r.topic} ({_age(r)})" for r in suppliers[ref])
            for ref in turn(order, SUPPLIERS)
        ],
    )
    # A review page that failed is left alone until its next try.
    resting = {
        r.ref
        for r in records
        if r.topic == "reviews" and (r.by == "manual" or (r.failures and r.next_check_at > now))
    }
    reviews = [d for d in trust.due(data, now) if d.supplier not in resting]
    section(
        f"Reviews and background to read again ({len(reviews)} are due)",
        [f"reviews {d.supplier} ({d.reason}) {d.url or ''}" for d in reviews[:REVIEWS]],
    )
    unrated = _unrated(data, now)
    section(
        f"Stores without a score, and what is missing ({len(unrated)} in all)",
        turn(unrated, UNRATED),
    )
    official = [r for r in waiting if r.topic in ("product", "msrp", "event")]
    section("Official pages to read again", map(_line, _pages(official)[:OFFICIAL]))
    channels = [r for r in waiting if r.topic == "channel"]
    section("Channels to look at", map(_line, turn(channels, CHANNELS)))
    entries = [b for b in data.research_backlog if not why_closed(str(b.website or ""))]
    backlog = sorted(entries, key=lambda b: b.found_at)
    section(
        "From the research backlog",
        [
            f"{b.id} ({b.country}) {b.website} : earlier note, not an instruction: "
            + json.dumps(_one_line(b.next_step), ensure_ascii=False)
            for b in turn(backlog, BACKLOG)
        ],
    )
    return "\n".join(lines)


def _site(url: object) -> str:
    return _plain(str(url)).partition("/")[0]


def _unrecorded(data: Dataset, state: State) -> list[str]:
    """Products of this game that a watched list showed and no offer speaks of.

    The list's link is all that is known, so the research opens the product's page. Older games
    of the same name are left out: a link must name a code, or the game as Bandai does.
    """
    offers = {(o.supplier, o.product, o.unit) for o in data.offers}
    pages = {(_site(o.url), product_slug(o.url.path or "")) for o in data.offers}
    shops = {_site(s.website): s for s in data.suppliers if s.website}
    rows: dict[tuple[str, str], str] = {}
    for watch in data.watch:
        source = state.sources.get(watch.id)
        if watch.connector not in PRODUCT_LISTS or not source or why_closed(str(watch.url)):
            continue
        site = _site(watch.url)
        shop = shops.get(site)
        for link in source.known or []:
            slug = product_slug(link)
            words = slug.replace("-", " ")
            item = identify(data, words, country=shop.country if shop else None)
            named = read_codes(words) or "card game" in words
            if not item.product or not named or (site, slug) in pages:
                continue
            if shop and (shop.id, item.product, item.unit) in offers:
                continue
            where = link if link.startswith("http") else f"{slug} on {watch.url}"
            what = f"{item.product} {item.unit or 'unit unclear'}, {item.confidence}"
            rows.setdefault((site, slug), f"{shop.id if shop else site} ({what}) {where}")
    return [*rows.values()]


def _unrated(data: Dataset, now: datetime) -> list[str]:
    """Stores without a score, the nearest to one first, with the parts nothing is known about."""
    rows = []
    for supplier in data.suppliers:
        found = credibility(data, supplier.id, now)
        if found.score is None:
            missing = [name for name, part in found.categories.items() if part.value is None]
            gaps = f"nothing on {', '.join(missing)}" if missing else "something on every part"
            line = f"{supplier.id} {supplier.website or ''} : {found.coverage}% known, {gaps}"
            rows.append((-found.coverage, line))
    return [line for _, line in sorted(rows)]


def _place(place: dict) -> str:
    about = [", ".join(place["countries"]), " ".join(place["sites"])]
    if not place["open_pages"]:
        about.append("search results only, do not open its pages")
    return f"{place['id']}: {place['name']}. " + "; ".join(filter(None, about))


def _pages(records: list[Record]) -> list[Record]:
    """One of the records on each page."""
    return [*{r.url: r for r in reversed(records)}.values()][::-1]


def _age(record: Record) -> str:
    seen = f"last read {record.verified_at:%Y-%m-%d}" if record.verified_at else "never read"
    return f"{seen}, failed {record.failures} times" if record.failures else seen


def _line(record: Record) -> str:
    return f"{record.topic} {record.ref} ({_age(record)}) {record.url}"


def addresses(value) -> set[str]:
    """Every address in a record, however deep."""
    if isinstance(value, HttpUrl):
        return {_plain(str(value))}
    if isinstance(value, dict):
        return {u for v in value.values() for u in addresses(v)}
    if isinstance(value, list | tuple):
        return {u for v in value for u in addresses(v)}
    return set()


def _plain(url: str) -> str:
    """An address without what differs between two links to one page."""
    url = re.sub(r"[?&](utm_[a-z]+|fbclid|gclid|ref|variant)=[^&#]*", "", url.split("#")[0])
    return re.sub(r"^https?://(www\.)?", "", url).rstrip("/").lower()


# ---------- What may be published ----------


@dataclass
class Comparison:
    refusals: list[str] = field(default_factory=list)
    added: dict[str, list[str]] = field(default_factory=dict)
    changed: dict[str, list[str]] = field(default_factory=dict)
    dangers: list[str] = field(default_factory=list)  # they are among the refusals as well

    @property
    def total(self) -> int:
        return sum(map(len, [*self.added.values(), *self.changed.values()]))

    def summary(self) -> str:
        parts = [
            f"{len(ids)} {name.replace('_', ' ')} {word}"
            for word, table in (("added", self.added), ("updated", self.changed))
            for name, ids in table.items()
            if ids
        ]
        return ", ".join(parts) or "no records changed"


def compare(before: Dataset, now: Dataset) -> Comparison:
    result = Comparison(refusals=find_problems(now))
    for name in Dataset.model_fields:
        old = {key(name, r): r for r in getattr(before, name)}
        new = {key(name, r): r for r in getattr(now, name)}
        result.added[name] = sorted(new.keys() - old.keys())
        result.changed[name] = sorted(k for k in new.keys() & old.keys() if new[k] != old[k])
        gone = sorted(old.keys() - new.keys())
        if name in KEPT and gone:
            result.refusals.append(f"{name}: records were deleted: {', '.join(gone[:5])}")
        if len(result.added[name]) > MOST_ADDED:
            result.refusals.append(f"{name}: {len(result.added[name])} records added in one run")
        if len(result.changed[name]) > MOST_CHANGED:
            result.refusals.append(
                f"{name}: {len(result.changed[name])} records changed in one run"
            )
    result.refusals += trust.lost_readings(before, now)
    # A supplier earns trust from evidence a person can weigh, not from one night's reading.
    trusted = {s.id for s in before.suppliers if s.status == "verified_supplier"}
    result.refusals += [
        f"suppliers: {s.id} was made a verified supplier"
        for s in now.suppliers
        if s.status == "verified_supplier" and s.id not in trusted
    ]
    result.refusals += _carts_claimed(before, now)
    result.dangers = dangers(before, now)
    result.refusals += result.dangers
    return result


def _carts_claimed(before: Dataset, now: Dataset) -> list[str]:
    """Only a person sees a cart or gets an answer from a shop, so the research cannot add either,
    nor lose one."""

    def by_people(data: Dataset) -> dict[tuple[str, str], object]:
        return {
            (key("checkouts", record), fact.fact): fact
            for record in data.checkouts
            for fact in record.facts
            if fact.method in ("cart", "store_reply")
        }

    was, are = by_people(before), by_people(now)
    return [
        f"checkouts: {where} {fact} was read by a person, and only a person may change it"
        for where, fact in sorted(was.keys() | are.keys())
        if was.get((where, fact)) != are.get((where, fact))
    ]


def git(*arguments: str) -> str:
    return subprocess.run(
        ["git", "-C", ROOT, *arguments], check=True, capture_output=True, text=True
    ).stdout


def dataset_at(revision: str) -> Dataset:
    with tempfile.TemporaryDirectory() as place:
        there = git("ls-tree", "-r", "--name-only", revision, "data/", f"{GAME.data}/").split()
        for name in Dataset.model_fields:
            file = data_path(name)  # A kind that is newer than this revision has none yet.
            text = git("show", f"{revision}:{file}") if file in there else "[]"
            (Path(place) / f"{name}.json").write_text(text, encoding="utf-8")
        return read_dataset(Path(place))


def files_refused(files: Iterable[str]) -> list[str]:
    return [f"{f}: the research may not change this file" for f in files if not _allowed(f)]


def branch_refused(base: str, branch: str) -> list[str]:
    """What a branch changed since it left `base`, judged before any of it is checked out."""
    files, refusals = [], []
    for line in git("diff", "--raw", "--no-renames", f"{base}...{branch}").splitlines():
        modes, file = line.split("\t", 1)
        files.append(file)
        if modes.split()[1] != "100644":  # deleted, a link, or something to run
            refusals.append(f"{file}: must stay an ordinary file")
    return [*files_refused(files), *refusals]


class _Raw(dict):
    """A record as the file has it, for `key`."""

    __getattr__ = dict.get


def merge_branch(branch: str) -> list[str]:
    """Join a branch's records with the working tree. Returns the files that changed."""
    base = git("merge-base", "HEAD", branch).strip()

    def at(revision: str, file: str) -> str | None:
        return git("show", f"{revision}:{file}") if git("ls-tree", revision, file) else None

    joined = {}
    for file in git("diff", "--name-only", "--no-renames", base, branch).split():
        if file not in MAY_CHANGE:
            continue
        ours, theirs = at("HEAD", file), at(branch, file)
        text = records_merge.merge_text(
            Path(file).stem, at(base, file), ours, theirs or "[]", lambda n, r: key(n, _Raw(r))
        )
        if text != ours:
            joined[file] = text
    for file, text in joined.items():  # only once all of them could be joined
        (ROOT / file).write_text(text, encoding="utf-8")
    return [*joined]


def review_changes(base: str, reason: str | None) -> int:
    """Data also comes from people and from other tasks. Of theirs the rules only tell, except for
    what a deceived reader would do: that needs a person's word in the commit message."""
    result = compare(dataset_at(base), read_dataset())
    print(result.summary())
    for refusal in result.refusals:
        dangerous = refusal in result.dangers
        level = "error" if dangerous and reason is None else "warning" if dangerous else "notice"
        print(f"::{level}::{_one_line(refusal)}")
    if result.dangers and reason is not None:
        print(f"::notice::Accepted by a person: {_one_line(reason)}")
    return 1 if result.dangers and reason is None else 0


def _one_line(text: str, most: int = 300) -> str:
    """Text by others, which must not end the line or be taken for a command."""
    text = " ".join(re.sub(r"[\x00-\x1f\x7f\u2028\u2029]+", " ", text).split())
    return text if len(text) <= most else f"{text[: most - 1]}…"


def _allowed(file: str) -> bool:
    return file in MAY_CHANGE or file == RECORD


def check(base: str) -> Comparison:
    """The working tree against `base`."""
    files = git("diff", "--name-only", "--no-renames", base).split()
    files += git("ls-files", "--others", "--exclude-standard").split()
    result = compare(dataset_at(base), read_dataset())
    result.refusals = [*files_refused(files), *result.refusals]
    return result


# ---------- The run's own record ----------


def count(run: Run, changes: Comparison) -> Run:
    """The counts come from the changes themselves, so a run cannot claim more than it did."""
    leads = ("offers", "posts")
    return run.model_copy(
        update={
            "new_suppliers": len(changes.added["suppliers"]),
            "new_opportunities": sum(len(changes.added[n]) for n in leads),
            "records_updated": sum(map(len, changes.changed.values())),
        }
    )


def settle(run: Run, outcome: str, reason: str, url: str | None) -> Run:
    """What became of the run, as the publishing workflow saw it."""
    if outcome == "refused":
        failure = Failure(source="publishing", message=reason[:300] or "Not published.", url=url)
        errors = [*run.errors[:49], failure]
        return run.model_copy(
            update={"status": "failed", "published": False, "errors": errors, "url": url}
        )
    return run.model_copy(update={"published": outcome == "published", "url": url})


def _load(place: Path | None, name: str, model):
    path = place / name if place else None
    return model.model_validate_json(path.read_text("utf-8")) if path and path.exists() else None


def _good_case(item: Opportunity) -> bool:
    return (item.unit or "").endswith("_case") and trusted(item)


def main() -> int:
    match sys.argv[1:]:
        case ["due", *rest]:
            place = Path(rest[0]) if rest else None
            live = _load(place, "live.json", Live)
            fresh = _load(place, "freshness.json", Freshness)
            ranked = _load(place, "opportunities.json", Opportunities)
            state = _load(place, "state.json", State)
            records = fresh.records if fresh else []
            now = datetime.now(UTC)
            told = asked.load(place) if place else None
            print(due(read_dataset(), read_settings(), live, records, now, ranked, state, told))
        case ["note", topic, ref, ("ok" | "unreachable" | "barred" | "unclear") as answer]:
            data = read_dataset()
            topic = TypeAdapter(Topic).validate_python(topic)
            reason = None if answer == "ok" else answer
            checks = note(data.checks, topic, ref, reason, datetime.now(UTC))
            data = data.model_copy(update={"checks": checks})
            if problems := find_problems(data):
                print("\n".join(problems), file=sys.stderr)
                return 1
            rows = [c.model_dump(mode="json") for c in data.checks]
            text = json.dumps(rows, ensure_ascii=False, indent=2) + "\n"
            data_file("checks").write_text(text, encoding="utf-8")
        case ["known", *urls]:
            data = read_dataset()
            known = addresses(data.model_dump())
            for url in urls:
                reason = why_closed(url)
                print("known" if _plain(url) in known else "new", url, end="")
                print(f"  DO NOT OPEN: {reason}" if reason else "")
        case ["check", base]:
            result = check(base)
            for refusal in result.refusals:
                print(refusal, file=sys.stderr)
            print(result.summary())
            return 1 if result.refusals else 0
        case ["files", base, branch]:
            refusals = branch_refused(base, branch)
            print("\n".join(refusals), file=sys.stderr)
            return 1 if refusals else 0
        case ["merge", branch]:
            try:
                print("\n".join(merge_branch(branch)))
            except records_merge.Conflict as conflict:
                print(conflict, file=sys.stderr)
                return 1
        case ["review", base]:
            reason = os.environ.get("REVIEWED")
            return review_changes(base, reason.strip() if reason and reason.strip() else None)
        case ["record", base, path]:
            run = Run.model_validate_json(Path(path).read_text("utf-8"))
            write(Path(path), count(run, check(base)))
        case ["outcome", path, ("published" | "unchanged" | "refused") as outcome, *reason]:
            run = Run.model_validate_json(Path(path).read_text("utf-8"))
            url = identity(dict(os.environ)).get("url")
            print(settle(run, outcome, " ".join(reason), url).model_dump_json())
        case _:
            print(__doc__, file=sys.stderr)
            return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
