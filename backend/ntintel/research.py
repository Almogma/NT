"""Tools of the daily research, whose steps are in research/AGENT.md.

    python -m ntintel.research due [LIVE_DATA_DIR]   what to look at today
    python -m ntintel.research known URL...          which addresses are already recorded
    python -m ntintel.research check BASE            what changed since a git revision, and
                                                     whether it may be published
    python -m ntintel.research files BASE BRANCH     whether a branch touches only what it may
    python -m ntintel.research record BASE RUN.json  fill in a run's counts from the real changes
    python -m ntintel.research outcome RUN.json published|unchanged|refused [REASON]

The research reads pages written by strangers. So what it may change is decided here, by code
taken from the default branch, and never by the research itself.
"""

import os
import re
import subprocess
import sys
import tempfile
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from pathlib import Path

from pydantic import HttpUrl

from ntintel.agent import ZONE, AgentSettings, read_settings
from ntintel.cloud import Live
from ntintel.dataset import DATA_DIR, Dataset, find_problems, read_dataset
from ntintel.runs import Failure, Run, identity, write

ROOT = DATA_DIR.parent
RECORD = "research/run.json"
MAY_CHANGE = {
    f"data/{name}.json"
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
        "he",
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
)
MOST_ADDED = 60  # of one kind in one day; more than this means something went wrong
MOST_CHANGED = 150

RECHECK_OFFER = timedelta(days=2)
RECHECK_POST = timedelta(days=4)
RECHECK_SUPPLIER = timedelta(days=21)
SEARCHES, SUPPLIERS, BACKLOG = 8, 8, 6


# ---------- What to look at ----------


def key(name: str, record) -> str:
    if name == "offers":
        return f"{record.supplier}/{record.product}/{record.unit}"
    if name == "msrp":
        return f"{record.product}/{record.region}/{record.unit}"
    if name == "credibility":
        return record.supplier
    return record.id


def last_checked(supplier) -> datetime:
    """The newest evidence about a supplier."""
    dates = [c.checked_at for c in (*supplier.claims, *supplier.shipping.evidence)]
    return max([*dates, *([supplier.verified_at] if supplier.verified_at else [])])


def due(data: Dataset, settings: AgentSettings, live: Live | None, now: datetime) -> str:
    """Today's work. Every record gets its turn."""
    today = now.astimezone(ZONE).date()
    lines: list[str] = []

    def section(title: str, rows: Iterable[str]) -> None:
        rows = [*rows]
        lines.extend([f"## {title}", *(f"- {r}" for r in rows or ["nothing"]), ""])

    def turn(rows: list, size: int) -> list:
        """A few of them, the next few tomorrow. Some lead nowhere and must not block the rest."""
        start = today.toordinal() * size
        return [rows[(start + i) % len(rows)] for i in range(min(size, len(rows)))]

    section("Search for", turn(settings.keywords, SEARCHES))
    lines += [
        f"Countries: {', '.join(settings.countries)}. Languages: {', '.join(settings.languages)}.",
        f"Kinds of source: {', '.join(settings.sources)}.",
        "",
    ]

    watched = {
        (w.offer.supplier, w.offer.product, w.offer.unit)
        for w in data.watch
        if w.offer and w.allowed and w.publish
    }
    section(
        "Problems the monitoring found",
        [f"{p.kind}: {p.record} {p.url}" for p in live.problems] if live else [],
    )
    section(
        "Open listings to read again",
        [
            f"{key('offers', o)} is {o.state} since {o.checked_at:%Y-%m-%d} {o.url}"
            for o in sorted(data.offers, key=lambda o: o.checked_at)
            if (o.supplier, o.product, o.unit) not in watched
            and o.state != "sold_out"
            and now - o.checked_at > RECHECK_OFFER
        ],
    )
    section(
        "Posts to read again",
        [
            f"{p.id} {p.url}"
            for p in sorted(data.posts, key=lambda p: p.checked_at)
            if p.kind in ("preorder", "interest_list", "allocation", "restock")
            and (p.deadline is None or p.deadline >= today)
            and now - p.checked_at > RECHECK_POST
        ],
    )
    old = [
        s
        for s in data.suppliers
        if s.shipping.status == "not_investigated" or now - last_checked(s) > RECHECK_SUPPLIER
    ]
    old.sort(key=lambda s: (not s.naruto_listed, last_checked(s)))
    section(
        "Suppliers to investigate or check again",
        [
            f"{s.id} ({s.country}), shipping {s.shipping.status},"
            f" checked {last_checked(s):%Y-%m-%d} {s.website}"
            for s in turn(old, SUPPLIERS)
        ],
    )
    backlog = sorted(data.research_backlog, key=lambda b: b.found_at)
    section(
        "From the research backlog",
        [f"{b.id} ({b.country}) {b.website}: {b.next_step}" for b in turn(backlog, BACKLOG)],
    )
    return "\n".join(lines)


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
    # A supplier earns trust from evidence a person can weigh, not from one night's reading.
    trusted = {s.id for s in before.suppliers if s.status == "verified_supplier"}
    result.refusals += [
        f"suppliers: {s.id} was made a verified supplier"
        for s in now.suppliers
        if s.status == "verified_supplier" and s.id not in trusted
    ]
    return result


def git(*arguments: str) -> str:
    return subprocess.run(
        ["git", "-C", ROOT, *arguments], check=True, capture_output=True, text=True
    ).stdout


def dataset_at(revision: str) -> Dataset:
    with tempfile.TemporaryDirectory() as place:
        for name in Dataset.model_fields:
            text = git("show", f"{revision}:data/{name}.json")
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


def main() -> int:
    match sys.argv[1:]:
        case ["due", *rest]:
            path = Path(rest[0]) / "live.json" if rest else None
            live = Live.model_validate_json(path.read_text("utf-8")) if path else None
            print(due(read_dataset(), read_settings(), live, datetime.now(UTC)))
        case ["known", *urls]:
            data = read_dataset()
            known = addresses(data.model_dump())
            for url in urls:
                print("known" if _plain(url) in known else "new", url)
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
