"""The branch of the live files, on a repository in a folder: what is published, what is refused,
and how the monitoring comes back after damage."""

import json
import os
import shutil
import subprocess
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from ntintel import cloud, daily, keep, runs
from ntintel.cloud import Live, SourceHealth, SourceState, State
from ntintel.daily import ReportIndex
from ntintel.history import Change, Changes, Text
from ntintel.opportunities import Opportunities
from ntintel.outbox import Outbox
from ntintel.trust import Trust

NOW = datetime(2026, 12, 25, 8, tzinfo=UTC)
SCRIPT = Path(__file__).parents[2] / ".github/scripts/live-data.sh"
GIT = shutil.which("git")


def text(value) -> str:
    return value if isinstance(value, str) else value.model_dump_json()


def fill(place: Path, changes: int = 40) -> None:
    """A game's files after some passes."""
    source = SourceHealth(
        watch="page",
        name="A shop",
        url="https://shop.test/a",
        kind="retailer",
        every_minutes=60,
        health="ok",
        last_checked_at=NOW,
        last_error=None,
        failures=0,
        next_run_at=None,
    )
    change = Change(
        id="1",
        at=NOW,
        record="opportunity",
        ref="offer:a/b/c",
        field="state",
        before="open",
        after="sold_out",
        title=Text(en="A box", he="בוקס"),
        url="https://shop.test/a",
    )
    files = {
        "live.json": Live(ran_at=NOW, sources=[source]),
        "state.json": State(sources={"page": SourceState(last_checked_at=NOW)}),
        "opportunities.json": Opportunities(generated_at=NOW, items=[]),
        "changes.json": Changes(items=[change] * changes),
        "runs.json": runs.Runs(),
        "outbox.json": Outbox(generated_at=NOW),
        "trust.json": Trust(generated_at=NOW, suppliers={}),
        "reports/index.json": ReportIndex(),
        "reports/2026-12-24.json": "{}",
        "archive/changes-2026-11.json": Changes(items=[change]),
        "cards.json": "{}",
        "evidence/index.json": "{}",
    }
    for name, value in files.items():
        (place / name).parent.mkdir(parents=True, exist_ok=True)
        (place / name).write_text(text(value))


class Branch:
    """The script, with a bare repository in place of GitHub's."""

    def __init__(self, place: Path) -> None:
        self.place, self.remote = place, place / "remote.git"
        subprocess.run([GIT, "init", "-q", "--bare", self.remote], check=True)
        subprocess.run(
            [GIT, "-C", self.remote, "config", "uploadpack.allowFilter", "true"], check=True
        )
        self.tools = place / "tools"
        self.tools.mkdir()
        # The script calls uv, for which the tests' own Python stands in.
        self.tool("uv", f'shift 2\nshift\nexec "{sys.executable}" "$@"')

    def tool(self, name: str, body: str) -> None:
        (self.tools / name).write_text(f"#!/bin/sh\n{body}\n")
        (self.tools / name).chmod(0o755)

    def run(self, *arguments, **env) -> tuple[int, str]:
        base = {
            "LIVE_DATA_REMOTE": f"file://{self.remote}",
            "PATH": f"{self.tools}:{os.environ['PATH']}",
        }
        done = subprocess.run(
            ["bash", SCRIPT, *map(str, arguments)],
            env=base | env | {"HOME": str(self.place)},
            capture_output=True,
            text=True,
        )
        return done.returncode, done.stdout + done.stderr

    def git(self, *arguments: str) -> str:
        found = subprocess.run(
            [GIT, "-C", self.remote, *arguments], check=True, capture_output=True, text=True
        )
        return found.stdout.strip()

    def on(self, day: datetime) -> None:
        """What `date` says from now on."""
        self.tool("date", f'exec {shutil.which("date")} -d "{day:%F %T} UTC" "$@"')

    def days(self) -> list[str]:
        return self.git("ls-tree", "--name-only", "live-data-backup").split()


@pytest.fixture
def branch(tmp_path):
    return Branch(tmp_path)


@pytest.fixture
def live(tmp_path):
    fill(tmp_path / "live")
    fill(tmp_path / "live/one-piece")
    return tmp_path / "live"


def files_of(place: Path) -> dict[str, str]:
    return {p.relative_to(place).as_posix(): p.read_text() for p in place.rglob("*.json")}


def test_every_file_survives_the_branch(branch, live, tmp_path):
    assert branch.run("save", live)[0] == 0
    assert branch.run("load", tmp_path / "second")[0] == 0
    assert files_of(tmp_path / "second") == files_of(live)
    assert branch.run("save", tmp_path / "second")[0] == 0
    assert branch.git("rev-list", "--count", "live-data") == "1"


@pytest.mark.parametrize("name", ["state.json", "one-piece/changes.json"])
def test_a_damaged_or_missing_file_is_not_published(branch, live, name):
    assert branch.run("save", live)[0] == 0
    before = branch.git("rev-parse", "live-data")
    whole = (live / name).read_text()
    for spoil in (
        lambda: (live / name).write_text(whole[: len(whole) // 2]),
        lambda: (live / name).unlink(),
    ):
        spoil()
        code, said = branch.run("save", live)
        assert code != 0 and name in said
    assert branch.git("rev-parse", "live-data") == before


def test_a_sudden_shrink_is_refused_unless_a_person_accepts_it(branch, live, tmp_path):
    branch.run("save", live)
    copy = tmp_path / "copy"
    branch.run("load", copy)
    changes = Changes.model_validate_json((copy / "one-piece/changes.json").read_text())
    changes.items = changes.items[:30]
    (copy / "one-piece/changes.json").write_text(changes.model_dump_json())
    code, said = branch.run("save", copy)
    assert code != 0 and "one-piece/changes: 30 left of 40" in said
    assert branch.run("save", copy, ALLOW_SHRINK="true")[0] == 0


def test_a_missing_branch_never_starts_from_nothing_by_itself(branch, live, tmp_path):
    code, said = branch.run("load", tmp_path / "a")
    assert code != 0 and "NT_FIRST_PASS" in said
    assert branch.run("load", tmp_path / "a", FIRST_PASS="true")[0] == 0

    branch.run("save", live)
    branch.run("backup")
    branch.git("update-ref", "-d", "refs/heads/live-data")
    assert branch.run("load", tmp_path / "b")[0] == 0
    assert files_of(tmp_path / "b") == files_of(live)


def test_damage_on_the_branch_is_mended_from_the_copy(branch, live, tmp_path):
    branch.run("save", live)
    branch.run("backup")

    def publish_damaged(**files) -> None:
        """As a version without the checks could have."""
        place = tmp_path / "bad"
        shutil.rmtree(place, ignore_errors=True)
        shutil.copytree(live, place, ignore=shutil.ignore_patterns(".git"))
        for name, content in files.items():
            (place / f"{name}.json").write_text(content)
        identity = ["-c", "user.name=t", "-c", "user.email=t@example.com"]
        for arguments in (
            ["init", "-q", "-b", "x"],
            ["add", "-A"],
            [*identity, "commit", "-qm", "x"],
            ["push", "-qf", str(branch.remote), "x:live-data"],
        ):
            subprocess.run([GIT, *arguments], cwd=place, check=True)

    # Sound JSON, and a monitoring that forgot everything it knew.
    publish_damaged(state="{}", cards="{", changes="")
    code, said = branch.run("load", tmp_path / "back")
    assert code == 0, said
    assert "state.json was put back" in said and "cards.json was damaged" in said
    found = files_of(tmp_path / "back")
    assert "cards.json" not in found
    assert {n: found[n] for n in found} == {n: t for n, t in files_of(live).items() if n in found}

    branch.git("update-ref", "-d", "refs/heads/live-data-backup")
    code, said = branch.run("load", tmp_path / "none")
    assert code != 0 and "changes.json is damaged" in said


def test_one_records_damaged_file_does_not_stop_the_monitoring(branch, live):
    record = live / "evidence/opportunity/offer=a~b~c.json"
    record.parent.mkdir(parents=True)
    record.write_text("{")
    assert keep.faults(live)["evidence/opportunity/offer=a~b~c.json"] == "damaged"
    subprocess.run([sys.executable, "-m", "ntintel.keep", "mend", live], check=True)
    assert not record.exists() and (live / "state.json").exists()


def test_a_new_game_without_files_is_not_a_fault(live):
    shutil.rmtree(live / "one-piece")
    assert keep.grave(keep.faults(live)) == {}


def test_an_old_reading_never_comes_with_a_new_state(live, tmp_path):
    copy = tmp_path / "2026-12-24"
    fill(copy)
    (copy / "live.json").write_text(Live(ran_at=NOW - timedelta(days=1)).model_dump_json())
    (live / "state.json").write_text("{")
    assert sorted(keep.mend(live, copy)) == ["live.json", "state.json"]
    assert json.loads((live / "live.json").read_text())["ran_at"].startswith("2026-12-24")


def test_the_backup_holds_the_last_fourteen_days_in_one_commit(branch, live, tmp_path):
    branch.run("save", live)
    for n in range(16):
        branch.on(NOW + timedelta(days=n))
        code, said = branch.run("backup")
        assert code == 0, said
    days = branch.days()
    assert (len(days), days[0], days[-1]) == (14, "2026-12-27", "2027-01-09")
    assert branch.git("rev-list", "--count", "live-data-backup") == "1"
    before = branch.git("rev-parse", "live-data-backup")
    assert branch.run("backup")[0] == 0  # A second one on the same day does nothing.
    assert branch.git("rev-parse", "live-data-backup") == before


def test_a_day_can_be_restored_and_published(branch, live, tmp_path):
    branch.on(NOW)
    branch.run("save", live)
    branch.run("backup")
    fill(live, changes=70)
    branch.on(NOW + timedelta(days=1))
    branch.run("save", live)
    branch.run("backup")
    old, newest = tmp_path / "old", tmp_path / "newest"
    assert branch.run("restore", old, "2026-12-25")[0] == 0
    assert branch.run("restore", newest)[0] == 0
    count = [len(json.loads((p / "changes.json").read_text())["items"]) for p in (old, newest)]
    assert count == [40, 70]
    assert branch.run("save", old)[0] == 0  # A person chose the day, so its size is no surprise.
    for bad in ("2026-01-01", "../..", "$(id)"):
        code, said = branch.run("restore", tmp_path / "bad", bad)
        assert code != 0 and "no copy of that day" in said


def unsaved(folder: Path) -> tuple[Live, State, daily.Files]:
    live = Live.model_validate_json((folder / "live.json").read_text())
    return (
        live,
        State.model_validate_json((folder / "state.json").read_text()),
        daily.Files.load(folder),
    )


def test_a_pass_knows_before_it_is_saved_that_it_would_be_refused(live, monkeypatch):
    monkeypatch.delenv("ALLOW_SHRINK", raising=False)
    monkeypatch.setattr("sys.argv", ["keep", "mend", str(live)])
    assert keep.main() == 0  # notes the sizes
    for name in ("", "one-piece/"):
        now, state, files = unsaved(live / name)
        assert keep.pass_would_lose(live, name, now, state, files) == []
        files.changes.items = files.changes.items[:30]
        [line] = keep.pass_would_lose(live, name, now, state, files)
        assert "changes: 30 left of 40" in line
        (live / name / "changes.json").write_text(files.changes.model_dump_json())
        assert any(line in said for said in keep.refusals(live))  # the save says the same
        monkeypatch.setenv("ALLOW_SHRINK", "true")
        assert keep.pass_would_lose(live, name, now, state, files) == []
        monkeypatch.delenv("ALLOW_SHRINK")
        assert keep.pass_would_lose(live, name, now, State(), files)


def test_a_pass_that_would_be_refused_tells_nobody(tmp_path, monkeypatch, capsys):
    root = tmp_path / "live"
    root.mkdir()
    keep._sizes(root).write_text(json.dumps({"": {"opportunities": 100_000}}))
    told: list[str] = []
    monkeypatch.setattr(cloud, "notify", lambda *_, **__: told.append("alerts"))
    monkeypatch.setattr(cloud, "send_roundup", lambda *_: told.append("round-up"))
    monkeypatch.setattr(cloud.Pass, "run", lambda run: None)
    monkeypatch.setattr("sys.argv", ["cloud", str(root)])
    monkeypatch.setenv("QUICK", "true")
    monkeypatch.delenv("ALLOW_SHRINK", raising=False)
    assert cloud.main() == 1
    assert told == [] and not (root / "state.json").exists() and keep.refused(root).exists()
    assert "of 100000" in capsys.readouterr().out
    monkeypatch.setenv("ALLOW_SHRINK", "true")
    assert cloud.main() == 0
    assert told == ["alerts", "round-up"] and (root / "state.json").exists()


def test_a_game_whose_folder_was_lost_comes_back_from_the_copy(branch, live, tmp_path):
    branch.run("save", live)
    branch.run("backup")
    whole = files_of(live)
    shutil.rmtree(live / "one-piece")
    fresh = tmp_path / "fresh.git"
    subprocess.run([GIT, "init", "-q", "--bare", fresh], check=True)
    branch.git("push", "-q", str(fresh), "live-data-backup")
    branch.remote = fresh
    assert branch.run("save", live)[0] == 0
    code, said = branch.run("load", tmp_path / "back")
    assert code == 0 and "one-piece/ is missing" in said
    assert files_of(tmp_path / "back") == whole


def test_a_new_game_starts_where_no_copy_knows_it(branch, live, tmp_path):
    shutil.rmtree(live / "one-piece")
    branch.run("save", live)
    for place in ("a", "b"):
        assert branch.run("load", tmp_path / place)[0] == 0
        assert files_of(tmp_path / place) == files_of(live)
        branch.run("backup")
