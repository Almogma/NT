"""The agents' run log. A run is written here only after it really happened.

`python -m ntintel.runs DIR` records that this workflow run failed, for the step that follows
a failed pass.
"""

import logging
import os
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Annotated, Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

from ntintel.agent import AgentSettings, next_daily, read_settings
from ntintel.items import Text

AgentId = Literal["monitor", "research"]
KEEP = {"monitor": 300, "research": 360}
EVERY_MINUTES = 30  # keep in step with .github/workflows/monitor.yml
MINUTES = (11, 41)  # the same
RESEARCH_GRACE = timedelta(hours=3)  # beyond the time between two turns

WorkerId = Literal[
    "discovery",
    "price",
    "availability",
    "trust",
    "reviews",
    "japan",
    "english",
    "social",
    "shipping",
    "official",
    "quality",
    "ranking",
    "reporting",
    "health",
]

Count = Annotated[int, Field(ge=0, le=100_000)]
Https = Annotated[str, Field(pattern=r"^https://\S+$", max_length=500)]

log = logging.getLogger("ntintel.runs")


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


ERRORS = 50


class Failure(Model):
    source: str = Field(max_length=120)
    message: str = Field(max_length=300)
    url: Https | None = None


class Worker(Model):
    """What one specialised part of a run did. `checked: 0` with `skipped` means none was due."""

    id: WorkerId
    checked: Count = 0
    verified: Count = 0  # checks that succeeded
    new: Count = 0
    updated: Count = 0
    unchanged: Count = 0
    failed: Count = 0
    skipped: Count = 0  # not due yet, or not allowed
    seconds: float | None = Field(default=None, ge=0)


class Run(Model):
    id: str = Field(pattern=r"^[A-Za-z0-9:._-]{1,80}$")
    agent: AgentId
    started_at: AwareDatetime
    finished_at: AwareDatetime
    status: Literal["ok", "partial", "failed"]
    trigger: Literal["schedule", "manual", "research"]
    sources_checked: Count = 0
    sources_failed: Count = 0
    searches: Count = 0
    new_suppliers: Count = 0
    new_opportunities: Count = 0
    records_updated: Count = 0
    duplicates_prevented: Count = 0
    workers: list[Worker] = Field(default=[], max_length=14)
    published: bool | None = None  # research only: whether its changes reached the site
    note: Text | None = None
    errors: list[Failure] = Field(default=[], max_length=ERRORS)  # the first ones
    url: Https | None = None

    @model_validator(mode="after")
    def _in_order(self) -> "Run":
        if self.finished_at < self.started_at:
            raise ValueError("a run cannot finish before it starts")
        return self


class Agent(Model):
    id: AgentId
    paused: bool
    every_minutes: int | None = None
    daily_at: str | None = None  # Israel time
    every_hours: int | None = None  # counted from daily_at
    next_run_at: AwareDatetime | None  # when it is due; GitHub and Claude may start it later


class Runs(Model):
    version: Literal[1] = 1
    agents: list[Agent] = []
    runs: list[Run] = []  # newest first

    def add(self, run: Run) -> None:
        kept = [r for r in self.runs if r.id != run.id]
        kept.append(run)
        kept.sort(key=lambda r: r.started_at, reverse=True)
        left = dict(KEEP)
        self.runs = []
        for each in kept:
            if left[each.agent]:
                left[each.agent] -= 1
                self.runs.append(each)

    def latest(self, agent: AgentId) -> Run | None:
        return next((r for r in self.runs if r.agent == agent), None)

    def describe(self, settings: AgentSettings, now: datetime) -> None:
        self.agents = [
            Agent(
                id="monitor",
                paused=settings.monitor.paused,
                every_minutes=EVERY_MINUTES,
                next_run_at=None if settings.monitor.paused else next_pass(now),
            ),
            Agent(
                id="research",
                paused=settings.research.paused,
                daily_at=settings.research.daily_at,
                every_hours=settings.research.every_hours,
                next_run_at=None
                if settings.research.paused
                else next_daily(settings.research.daily_at, now, settings.research.every_hours),
            ),
        ]


def next_pass(now: datetime) -> datetime:
    hour = now.replace(minute=0, second=0, microsecond=0)
    slots = [hour + timedelta(minutes=m) for m in (*MINUTES, 60 + MINUTES[0])]
    return next(slot for slot in slots if slot > now)


def load(directory: Path) -> Runs:
    path = directory / "runs.json"
    return Runs.model_validate_json(path.read_text("utf-8")) if path.exists() else Runs()


def store(directory: Path, runs: Runs) -> None:
    write(directory / "runs.json", runs)


def write(path: Path, record: BaseModel, indent: int | None = 1) -> None:
    """Whole or not at all: a run that is stopped must not leave half a file."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(f"{path.name}.new")
    temporary.write_text(record.model_dump_json(indent=indent) + "\n", encoding="utf-8")
    temporary.replace(path)


def identity(env: dict[str, str]) -> dict:
    """What GitHub says about the run this process is part of."""
    number, attempt = env.get("GITHUB_RUN_ID"), env.get("GITHUB_RUN_ATTEMPT", "1")
    planned = env.get("GITHUB_EVENT_NAME") == "schedule" or env.get("PLANNED") == "true"
    trigger = "schedule" if planned else "manual"
    if env.get("RESEARCH_RUN", "").strip():
        trigger = "research"
    if not number:
        return {"id": f"local:{datetime.now(UTC):%Y%m%dT%H%M%S}", "trigger": trigger}
    server, repository = env["GITHUB_SERVER_URL"], env["GITHUB_REPOSITORY"]
    return {
        "id": f"github:{number}.{attempt}",
        "trigger": trigger,
        "url": f"{server}/{repository}/actions/runs/{number}",
    }


def main() -> int:
    directory, now = Path(sys.argv[1]), datetime.now(UTC)
    runs = load(directory)
    started = datetime.fromisoformat(os.environ.get("PASS_STARTED_AT") or now.isoformat())
    runs.add(
        Run(
            **identity(dict(os.environ)),
            agent="monitor",
            started_at=started,
            finished_at=now,
            status="failed",
            errors=[Failure(source="monitor", message="The pass stopped. Its log says why.")],
        )
    )
    runs.describe(read_settings(), now)
    store(directory, runs)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
