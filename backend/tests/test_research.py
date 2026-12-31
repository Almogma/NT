import json
import os
import shutil
import subprocess
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from ntintel import research
from ntintel.agent import read_settings
from ntintel.closed import why_closed
from ntintel.cloud import SourceState, State
from ntintel.credibility import credibility
from ntintel.dataset import read_dataset
from ntintel.research import MOST_ADDED, addresses, compare, count, due, files_refused, settle
from ntintel.runs import Run

ROOT = Path(__file__).parents[2]
NOW = datetime(2026, 12, 24, 5, 0, tzinfo=UTC)
RECORD = {
    "id": "research-20261224",
    "agent": "research",
    "started_at": "2026-12-24T04:30:00Z",
    "finished_at": "2026-12-24T05:00:00Z",
    "status": "ok",
    "trigger": "schedule",
    "searches": 9,
}


@pytest.fixture(scope="module")
def data():
    return read_dataset()


def test_the_daily_list_gives_every_keyword_and_backlog_entry_a_turn(data):
    settings = read_settings()
    days = [due(data, settings, None, [], NOW + timedelta(hours=6 * n)) for n in range(60)]
    places = json.loads((ROOT / "research/places.json").read_text())
    one_day = "\n".join(days[:4])
    assert all(f"- {place['id']}: " in one_day for place in places)
    assert "ebay: eBay" in one_day
    assert all("- game-nerdz: " in day for day in days)  # its deals sell out fast
    assert all("do not open its pages" in line for line in one_day.splitlines() if "ebay:" in line)
    # A run that starts late has the same turn, and the next one another.
    assert due(data, settings, None, [], NOW + timedelta(hours=1)) == days[0] != days[1]
    everything = "\n".join(days)
    assert all(word in everything for word in settings.keywords)
    entries = [e for e in data.research_backlog if not why_closed(str(e.website or ""))]
    assert all(f"- {entry.id} (" in everything for entry in entries)


@pytest.mark.parametrize("answer", ["ok", "barred"])
def test_the_command_notes_one_look_at_a_record(data, tmp_path, monkeypatch, answer):
    (tmp_path / "checks.json").write_text("[]")
    monkeypatch.setattr(research, "data_file", lambda name: tmp_path / f"{name}.json")
    monkeypatch.setattr(research, "read_dataset", lambda: data.model_copy(update={"checks": []}))
    shop = data.suppliers[0].id
    monkeypatch.setattr("sys.argv", ["research", "note", "shipping", shop, answer])
    assert research.main() == 0
    [check] = json.loads((tmp_path / "checks.json").read_text())
    assert (check["ref"], check["topic"]) == (shop, "shipping")
    assert (check["failures"], check["reason"]) == ((0, None) if answer == "ok" else (1, "barred"))


def test_closed_websites_are_named_and_left_out(data, monkeypatch, capsys):
    pages = ["https://www.ebay.co.uk/itm/1", "https://store.401games.ca/x", "https://notebay.com/"]
    monkeypatch.setattr("sys.argv", ["research", "known", *pages])
    assert research.main() == 0
    lines = capsys.readouterr().out.splitlines()
    assert ["DO NOT OPEN" in line for line in lines] == [True, True, False]
    entry = data.research_backlog[0].model_copy(update={"website": pages[0], "id": "closed-shop"})
    closed = data.model_copy(update={"research_backlog": [entry]})
    assert "closed-shop" not in due(closed, read_settings(), None, [], NOW)


def test_addresses_are_recognised_however_they_are_written(data):
    known = addresses(data.model_dump())
    assert "nosolomerch.com" in known
    assert all("utm_" not in address for address in known)


def test_the_research_may_not_delete_flood_or_vouch(data):
    assert compare(data, data).refusals == []
    fewer = data.model_copy(update={"posts": data.posts[1:]})
    assert any("deleted" in r for r in compare(data, fewer).refusals)
    without_backlog = data.model_copy(update={"research_backlog": []})
    assert compare(data, without_backlog).refusals == []

    entry = data.research_backlog[0]
    flood = [
        entry.model_copy(update={"id": f"x{n}", "website": None}) for n in range(MOST_ADDED + 1)
    ]
    many = data.model_copy(update={"research_backlog": [*data.research_backlog, *flood]})
    assert "added in one run" in compare(data, many).refusals[0]

    trusted = data.model_copy(
        update={
            "suppliers": [
                s.model_copy(update={"status": "verified_supplier"}) for s in data.suppliers
            ]
        }
    )
    assert any("was made a verified" in r for r in compare(data, trusted).refusals)


def test_the_research_may_change_data_but_not_its_own_limits():
    fine = ["data/offers.json", "data/he.json", "research/run.json"]
    assert files_refused(fine) == []
    for file in ("data/agent.json", "data/watch.json", "backend/ntintel/research.py", "README.md"):
        assert len(files_refused([file])) == 1


def test_the_counts_come_from_the_changes(data):
    offer = data.offers[0].model_copy(update={"quantity": 1})
    now = data.model_copy(update={"offers": [offer, *data.offers[1:]]})
    before = data.model_copy(update={"posts": data.posts[1:]})
    run = count(Run.model_validate(RECORD | {"new_suppliers": 99}), compare(before, now))
    assert (run.new_suppliers, run.new_opportunities, run.records_updated) == (0, 1, 1)
    refused = settle(run, "refused", "x" * 400, None)
    assert (refused.status, refused.published) == ("failed", False)
    assert settle(run, "unchanged", "", None).published is False


# ---------- Publishing, with the real script and a real repository ----------


class Repository:
    """A copy of the project with a remote, as the workflow sees it."""

    def __init__(self, place: Path) -> None:
        self.remote, self.work, self.temp = place / "remote.git", place / "work", place / "temp"
        self.temp.mkdir()
        (self.work / "backend").mkdir(parents=True)
        for part in ("data", "games", ".github", "backend/ntintel", "backend/pyproject.toml"):
            source = ROOT / part
            if source.is_dir():
                ignore = shutil.ignore_patterns("__pycache__")
                shutil.copytree(source, self.work / part, ignore=ignore)
            else:
                shutil.copy(source, self.work / part)
        (self.work / "research").mkdir()
        for name in ("excluded", "also_at"):
            shutil.copy(ROOT / f"research/{name}.json", self.work / "research")
        # The script calls uv. Here the tests' own Python stands in for it.
        tools = place / "tools"
        tools.mkdir()
        (tools / "uv").write_text(f'#!/bin/sh\nshift 3\nexec "{sys.executable}" "$@"\n')
        (tools / "uv").chmod(0o755)
        self.env = {
            "PATH": f"{tools}:{os.environ['PATH']}",
            "HOME": str(place),
            "GIT_AUTHOR_NAME": "t",
            "GIT_AUTHOR_EMAIL": "t@example.com",
            "GIT_COMMITTER_NAME": "t",
            "GIT_COMMITTER_EMAIL": "t@example.com",
            "PYTHONDONTWRITEBYTECODE": "1",
            # The package is installed from the project itself, so point at the copy instead.
            "PYTHONPATH": str(self.work / "backend"),
        }
        subprocess.run(["git", "init", "-q", "--bare", self.remote], check=True)
        self.git("init", "-q", "-b", "main")
        self.git("remote", "add", "origin", str(self.remote))
        self.commit("start")
        self.git("push", "-q", "origin", "main")

    def git(self, *arguments: str) -> str:
        return subprocess.run(
            ["git", "-C", self.work, *arguments],
            check=True,
            capture_output=True,
            text=True,
            env=self.env,
        ).stdout.strip()

    def commit(self, message: str) -> str:
        self.git("add", "-A")
        self.git("commit", "-q", "-m", message)
        return self.git("rev-parse", "HEAD")

    def edit(self, name: str, change) -> None:
        path = self.work / "data" / f"{name}.json"
        records = json.loads(path.read_text())
        change(records)
        path.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n")

    def research(self, change) -> str:
        """A research branch with its record and the change. Returns its commit."""
        self.git("checkout", "-q", "-b", "claude/research-1")
        (self.work / "research/run.json").write_text(json.dumps(RECORD))
        change()
        sha = self.commit("findings")
        self.git("checkout", "-q", "main")
        return sha

    def publish(self, sha: str, checks: str = "success") -> tuple[str, str]:
        out = self.temp / "env"
        out.write_text("")
        env = self.env | {
            "SHA": sha,
            "CHECKS": checks,
            "DEFAULT": "main",
            "GITHUB_ENV": str(out),
            "RUNNER_TEMP": str(self.temp),
        }
        script = ".github/scripts/publish-research.sh"
        subprocess.run(["bash", script], cwd=self.work, env=env, check=True, capture_output=True)
        lines = dict(line.split("=", 1) for line in out.read_text().splitlines())
        return lines["OUTCOME"], lines["REASON"].strip()

    def published(self) -> list[str]:
        """The subjects of the commits on the remote's main branch, the newest first."""
        return (
            self.git("ls-remote", "origin", "main")
            and self.git("log", "--format=%s", "origin/main").splitlines()
        )


@pytest.fixture
def repository(tmp_path):
    return Repository(tmp_path)


def sell_out(records) -> None:
    records[0]["state"] = "sold_out"


def test_a_finding_reaches_the_default_branch_as_one_commit(repository):
    sha = repository.research(lambda: repository.edit("offers", sell_out))
    # Someone else changed another file in the meantime.
    repository.edit("events", lambda records: records[0].update(note=None))
    repository.commit("other work")
    repository.git("push", "-q", "origin", "main")

    assert repository.publish(sha) == ("published", "")
    assert repository.published()[:2] == ["Daily research: 1 offers updated", "other work"]
    assert not (repository.work / "research/run.json").exists()
    offers = json.loads((repository.work / "data/offers.json").read_text())
    assert offers[0]["state"] == "sold_out"


def test_a_run_that_found_nothing_makes_no_commit(repository):
    sha = repository.research(lambda: None)
    assert repository.publish(sha) == ("unchanged", "")
    assert repository.published() == ["start"]


def test_failed_checks_and_forbidden_changes_are_refused(repository):
    def rewrite_the_rules() -> None:
        repository.edit("offers", lambda records: records.pop())
        rules = repository.work / "backend/ntintel/research.py"
        rules.write_text("raise SystemExit(0)\n")

    sha = repository.research(rewrite_the_rules)
    outcome, reason = repository.publish(sha, "failure")
    assert (outcome, "ended with: failure" in reason) == ("refused", True)
    outcome, reason = repository.publish(sha)
    assert (outcome, "may not change this file" in reason) == ("refused", True)
    assert repository.published() == ["start"]


def test_failed_checks_say_why_when_the_rules_know(repository):
    sha = repository.research(lambda: repository.edit("offers", lambda records: records.pop()))
    outcome, reason = repository.publish(sha, "failure")
    assert outcome == "refused" and "ended with: failure" in reason and "deleted" in reason
    assert repository.git("status", "--porcelain") == ""


def test_deleted_records_and_conflicts_are_refused(repository):
    sha = repository.research(lambda: repository.edit("offers", lambda records: records.pop()))
    outcome, reason = repository.publish(sha)
    assert (outcome, "deleted" in reason) == ("refused", True)
    assert repository.git("status", "--porcelain") == ""

    repository.edit("offers", lambda records: records[-1].update(quantity=5))
    repository.commit("the same record")
    outcome, reason = repository.publish(sha)
    assert (outcome, "could not be merged" in reason) == ("refused", True)
    assert repository.published() == ["start"]


def test_a_data_file_must_stay_an_ordinary_file(repository):
    def link() -> None:
        path = repository.work / "data/offers.json"
        path.unlink()
        path.symlink_to("/etc/hostname")

    outcome, reason = repository.publish(repository.research(link))
    assert (outcome, "ordinary file" in reason) == ("refused", True)


def test_stores_without_a_score_are_listed_with_the_nearest_first(data):
    rows = research._unrated(data, NOW)
    unrated = [s.id for s in data.suppliers if credibility(data, s.id, NOW).score is None]
    assert sorted(row.split()[0] for row in rows) == sorted(unrated)
    known = [int(row.split(" : ")[1].split("%")[0]) for row in rows]
    assert known == sorted(known, reverse=True)


def test_what_only_a_shops_list_showed_is_named_until_it_is_recorded(data):
    offer = next(o for o in data.offers if o.supplier == "turol" and o.unit == "booster_box")
    recorded = offer.url.path.rsplit("/", 1)[-1]
    links = [
        recorded,
        "1-naruto-card-game-gaara-st-03-beginners-deck-english",
        "2-naruto-tcg-first-set-2nd-edition-booster-box",  # an older game
        "3-naruto-card-game-premier-demo-event",  # nothing to buy
        "9-naruto-card-game-enter-naruto-uzumaki-nt-01-booster-display-english",  # moved
    ]
    state = State(sources={"list-turol": SourceState(known=links)})
    only = data.model_copy(update={"offers": [offer]})
    [row] = research._unrecorded(only, state)
    assert row.startswith("turol (st-03-en starter_deck, certain) 1-naruto-card-game-gaara")
    assert row in due(only, read_settings(), None, [], NOW, state=state)
    deck = offer.model_copy(update={"product": "st-03-en", "unit": "starter_deck"})
    assert research._unrecorded(only.model_copy(update={"offers": [offer, deck]}), state) == []


def new_record(name: str):
    def add(records) -> None:
        records.append(records[0] | {"id": name, "name": name})

    return add


def test_two_runs_that_each_add_a_record_do_not_collide(repository):
    sha = repository.research(
        lambda: repository.edit("research_backlog", new_record("by-research"))
    )
    repository.edit("research_backlog", new_record("by-search"))
    repository.commit("other work")
    repository.git("push", "-q", "origin", "main")

    assert repository.publish(sha) == ("published", "")
    left = json.loads((repository.work / "data/research_backlog.json").read_text())
    assert [r["id"] for r in left[-2:]] == ["by-search", "by-research"]


def test_a_default_branch_that_moves_while_publishing_is_joined_once_more(repository):
    sha = repository.research(lambda: repository.edit("offers", sell_out))
    repository.git("checkout", "-q", "-b", "later")
    repository.edit("events", lambda records: records[0].update(note=None))
    repository.commit("other work")
    repository.git("push", "-q", "origin", "later")
    repository.git("checkout", "-q", "main")
    hook = repository.work / ".git/hooks/pre-push"
    hook.parent.mkdir(exist_ok=True)
    move = f'git -C "{repository.remote}" update-ref refs/heads/main refs/heads/later'
    hook.write_text(f'#!/bin/sh\n[ -e "{hook}.once" ] || {move}\ntouch "{hook}.once"\n')
    hook.chmod(0o755)

    assert repository.publish(sha) == ("published", "")
    assert repository.published() == ["Daily research: 1 offers updated", "other work", "start"]
    offers = json.loads((repository.work / "data/offers.json").read_text())
    assert offers[0]["state"] == "sold_out"
