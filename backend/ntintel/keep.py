"""Whether the files of the live-data branch are whole: `python -m ntintel.keep`, which
.github/scripts/live-data.sh runs whenever it fetches or publishes them.

    look DIR         after fetching: what is damaged or missing. Exit code 3 when a copy is needed
    mend DIR [COPY]  take what is damaged or missing from a day's copy
    check DIR        before publishing: damaged files, and files that lost most of what they held

The files carry their own history, and the branch holds one commit. So a bad file that is published
replaces the only good one. SIZES, beside DIR, remembers what they held when they were fetched.
"""

import json
import os
import shutil
import sys
from collections.abc import Iterator
from pathlib import Path
from typing import TYPE_CHECKING

from pydantic import BaseModel, ValidationError

from ntintel.cloud import Live, State
from ntintel.daily import ARCHIVED_AT_ONCE, ReportIndex
from ntintel.evidence import FOLDER, Record
from ntintel.games import read_games
from ntintel.history import KEEP_CHANGES, Changes
from ntintel.opportunities import Opportunities
from ntintel.outbox import Outbox
from ntintel.rhythm import Rhythm
from ntintel.runs import Runs, settle
from ntintel.sites import Sites
from ntintel.trust import Trust

if TYPE_CHECKING:
    from ntintel.daily import Files

# They hold what no pass can find out again. live.json and state.json tell of the same moment.
KEPT: dict[str, type[BaseModel]] = {
    "live.json": Live,
    "state.json": State,
    "opportunities.json": Opportunities,
    "changes.json": Changes,
    "runs.json": Runs,
    "outbox.json": Outbox,
    "trust.json": Trust,
    "reports/index.json": ReportIndex,
}
KEPT_ONCE: dict[str, type[BaseModel]] = {"sites.json": Sites, "openings.json": Rhythm}  # at the top
TOGETHER = ("live.json", "state.json")
# Every pass makes these again, so an older form of one is no harm.
MADE = (
    "cards.json",
    "freshness.json",
    "health.json",
    "market.json",
    "watchdog.json",
    "shops.json",
    "intel.json",
    "profiles.json",
    "ledger.json",
)
# The least part of what a file held that it must still hold. Few records are ever taken out.
LEAST = {
    "changes": 0.9,
    "runs": 0.9,
    "evidence": 0.9,
    "opportunities": 0.8,
    "trust": 0.8,
    "sites": 0.5,
    "history": 0.5,
    "sources read": 0.5,
}
SMALL = 20  # records. Fewer of them may go for any reason
NEEDS_COPY = 3


def folders(root: Path) -> list[str]:
    """The folder of each game that has files here. Naruto's are at the top."""
    return [n for n in _all_folders() if n == "" or (root / n).is_dir()]


def _all_folders() -> list[str]:
    return [game.live for game in read_games() if game.live is not None]


def without_folder(root: Path) -> list[str]:
    """The games whose folder is not there: new ones, or their files were lost. A copy shows it."""
    return [n for n in _all_folders() if n not in folders(root)]


def _fault(path: Path, model: type[BaseModel] | None) -> str | None:
    try:
        text = path.read_text("utf-8")
        if model:
            model.model_validate_json(text)
        else:
            json.loads(text)
    except FileNotFoundError:
        return "missing"
    except (ValidationError, ValueError):
        return "damaged"
    return None


def _kept(folder: str) -> dict[str, type[BaseModel]]:
    return KEPT if folder else KEPT | KEPT_ONCE


def _others(root: Path, folder: str) -> Iterator[Path]:
    """What is there for some records or days only."""
    place = root / folder
    yield from sorted((place / FOLDER).rglob("*.json"))
    yield from sorted(p for p in (place / "reports").glob("*.json") if p.name != "index.json")
    yield from sorted((place / "archive").glob("*.json"))


def faults(root: Path) -> dict[str, str]:
    """The files that hold history and cannot be used, by their path."""
    found: dict[str, str] = {}
    for folder in folders(root):
        for name, model in _kept(folder).items():
            if fault := _fault(root / folder / name, model):
                found[f"{folder}{name}"] = fault
        if not {f"{folder}{n}" for n in TOGETHER} & found.keys() and _lost(root / folder):
            found[f"{folder}state.json"] = "empty"
        for path in _others(root, folder):
            of_record = path.parent.parent.name == FOLDER
            model = Record if of_record else Changes if path.parent.name == "archive" else None
            if fault := _fault(path, model):
                found[path.relative_to(root).as_posix()] = fault
    return found


def grave(found: dict[str, str]) -> dict[str, str]:
    """Without what a pass can go on without: the file of one record or day, and one of the two
    that a young monitoring does not have yet."""

    def bad(name: str, fault: str) -> bool:
        if name in KEPT_ONCE:
            return fault != "missing"
        return name in KEPT or name.partition("/")[2] in KEPT

    return {name: fault for name, fault in found.items() if bad(name, fault)}


def _lost(place: Path) -> bool:
    """`{}` is a sound state file, of a monitoring that never read a page."""
    live = json.loads((place / "live.json").read_text("utf-8"))
    state = json.loads((place / "state.json").read_text("utf-8"))
    return bool(live.get("sources")) and not state.get("sources")


def sizes(root: Path) -> dict[str, dict[str, int]]:
    """How much each game's files hold. Only of sound files."""
    found = {}
    for folder in folders(root):

        def read(name: str, folder=folder) -> dict:
            path = root / folder / f"{name}.json"
            return json.loads(path.read_text("utf-8")) if path.exists() else {}

        found[folder] = {
            "changes": len(read("changes").get("items", [])),
            "runs": len(read("runs").get("runs", [])),
            "evidence": sum(1 for _ in (root / folder / FOLDER).rglob("*.json")),
            "opportunities": len(read("opportunities").get("items", [])),
            "trust": len(read("trust").get("suppliers", {})),
            "sites": len(read("sites").get("suppliers", {})),
            "history": len(read("live").get("history", [])),
            "sources read": sum(
                s.get("last_checked_at") is not None
                for s in read("state").get("sources", {}).values()
            ),
        }
    return found


def shrunk(before: dict[str, dict[str, int]], now: dict[str, dict[str, int]]) -> list[str]:
    found = []
    for folder, held in before.items():
        for name, count in held.items():
            left = now.get(folder, {}).get(name, 0)
            if count >= SMALL and left < LEAST.get(name, 0) * count:
                found.append(f"{folder}{name}: {left} left of {count}")
    return found


def pass_would_lose(root: Path, folder: str, live: Live, state: State, files: "Files") -> list[str]:
    """What `check` would refuse of a pass that is not saved yet. A pass asks before it tells
    anybody: what is refused is found again by the next pass, and was told each time."""
    rows = len(files.changes.items)
    if rows > KEEP_CHANGES + ARCHIVED_AT_ONCE:
        rows = KEEP_CHANGES
    records = files.evidence.records if files.evidence else {}
    held = {
        "changes": rows,
        "runs": len(files.runs.runs),
        "evidence": len(records) + bool(records),  # and their index
        "opportunities": len(files.opportunities.items) if files.opportunities else 0,
        "trust": len(files.trust.suppliers) if files.trust else 0,
        "history": len(live.history),
        "sources read": sum(s.last_checked_at is not None for s in state.sources.values()),
    }
    if folder == "":
        held["sites"] = len(files.sites.suppliers) if files.sites else 0
    before = {name: n for name, n in _before(root).get(folder, {}).items() if name in held}
    less = [] if _allowed() else shrunk({folder: before}, {folder: held})
    return less + [f"{folder}state.json is empty"] * (bool(live.sources) and not state.sources)


def drop_made(root: Path) -> list[str]:
    """Damaged files that the next pass makes again. Left there, they would stop it."""
    dropped = []
    for folder in folders(root):
        for name in MADE:
            path = root / folder / name
            if path.exists() and _fault(path, None):
                path.unlink()
                dropped.append(f"{folder}{name}")
    return dropped


def mend(root: Path, copy: Path) -> list[str]:
    """Put a day's copy in the place of what cannot be used. Returns what was put."""
    wanted = [*faults(root)]
    for folder in without_folder(root):  # with its older months and days
        wanted += [p.relative_to(copy).as_posix() for p in (copy / folder).rglob("*.json")]
    wanted += [f"{f}{n}" for f in folders(copy) for n in _kept(f) if not (root / f / n).exists()]
    for name in [*wanted]:
        folder, _, last = name.rpartition("/")
        if last in TOGETHER:  # An old reading with a new date would be a false one.
            wanted += [f"{folder}/{n}".lstrip("/") for n in TOGETHER]
    done = []
    for name in dict.fromkeys(wanted):
        if (copy / name).exists():
            (root / name).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(copy / name, root / name)
            done.append(name)
    return done


def main() -> int:
    match sys.argv[1:]:
        case ["look", place]:
            root = Path(place)
            for folder in folders(root):
                settle(root / folder)
            for name in drop_made(root):
                print(f"::warning::{name} was damaged. The next pass makes it again.")
            found = faults(root) | dict.fromkeys(without_folder(root), "missing")
            if found:
                for name, fault in found.items():
                    print(f"::warning::{name} is {fault}")
                return NEEDS_COPY
            _remember(root)
        case ["mend", place, *copy]:
            root = Path(place)
            for name in mend(root, Path(copy[0])) if copy else []:
                print(f"::warning::{name} was put back from the copy of {Path(copy[0]).name}")
            found = faults(root)
            if lost := grave(found):
                for name, fault in lost.items():
                    print(f"::error::{name} is {fault}, and there is no copy that helps")
                return 1
            for name in found:  # one record's or one day's file, which must not stop all the rest
                (root / name).unlink(missing_ok=True)
                print(f"::warning::{name} is {found[name]}, has no copy, and is left out")
            _remember(root)
        case ["check", place]:
            root = Path(place)
            for folder in folders(root):
                settle(root / folder)
            drop_made(root)
            if found := refusals(root):
                for line in found:
                    print(f"::error::{line}. Nothing is published. See ARCHITECTURE.md")
                refused(root).touch()
                return 1
        case _:
            print(__doc__, file=sys.stderr)
            return 2
    return 0


def _sizes(root: Path) -> Path:
    return root.with_name(f"{root.name}.sizes")


def refused(root: Path) -> Path:
    """Is there when nothing of this pass is published. guard.py tells it."""
    return root.with_name(f"{root.name}.refused")


def _before(root: Path) -> dict[str, dict[str, int]]:
    path = _sizes(root)
    return json.loads(path.read_text("utf-8")) if path.exists() else {}


def _allowed() -> bool:
    return os.environ.get("ALLOW_SHRINK") == "true"


def refusals(root: Path) -> list[str]:
    """Why these files may not be published."""
    found = [f"{n} is {f}" for n, f in faults(root).items() if f != "missing" or n not in KEPT_ONCE]
    return found or ([] if _allowed() else shrunk(_before(root), sizes(root)))


def _remember(root: Path) -> None:
    refused(root).unlink(missing_ok=True)
    _sizes(root).write_text(json.dumps(sizes(root)), encoding="utf-8")


if __name__ == "__main__":
    raise SystemExit(main())
