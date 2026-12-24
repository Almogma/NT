"""What the owner may tune about the agents: data/agent.json. The twin of frontend/src/agent.ts."""

import re
from datetime import datetime, time, timedelta
from pathlib import Path
from typing import Annotated, Literal, get_args
from zoneinfo import ZoneInfo

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from ntintel.dataset import Topic
from ntintel.games import data_file

ZONE = ZoneInfo("Asia/Jerusalem")

Factor = Literal[
    "price",  # against Bandai's own price
    "credibility",
    "shipping",  # to Israel, and what it adds to the cost
    "reviews",
    "availability",
    "payment",
    "quantity",
]
FACTORS: tuple[Factor, ...] = get_args(Factor)
Clock = Annotated[str, Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]
Percent = Annotated[int, Field(ge=0, le=100)]


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid")  # a misspelt setting must not be ignored


class MonitorSettings(Model):
    paused: bool = False


class ResearchSettings(Model):
    paused: bool = False
    daily_at: Clock = "06:23"  # the scheduled research corrects its own schedule to match
    every_hours: Literal[6, 8, 12, 24] = 24  # counted from daily_at


class ReportSettings(Model):
    daily_at: Clock = "08:00"
    send: bool = True  # through the channels that are set up


class Thresholds(Model):
    super_hot: Percent = 90
    hot: Percent = 80
    interesting: Percent = 65
    # What an offer must pass before its score can make it hot.
    min_credibility: Percent = 60
    min_reviews: int = Field(default=20, ge=1, le=10_000)
    min_rating: float = Field(default=4.0, ge=1, le=5)  # out of 5
    max_premium: int = Field(default=10, ge=-90, le=500)  # percent above the official price
    # How far an estimated reference price can take an offer while there is no official one.
    estimate_allows: Literal["interesting", "hot", "super_hot"] = "hot"
    max_age_hours: int = Field(default=36, ge=1, le=720)
    min_coverage: Percent = 50
    stale_days: int = Field(default=7, ge=1, le=60)

    @model_validator(mode="after")
    def _ordered(self) -> "Thresholds":
        if not self.interesting <= self.hot <= self.super_hot:
            raise ValueError("interesting, hot and super_hot must rise in this order")
        return self


class AlertSettings(Model):
    """Before the same thing is told again about one offer."""

    cooldown_hours: int = Field(default=24, ge=1, le=720)
    # Who sends to Telegram: this job, or the bot's own Worker (telegram/). Never both.
    telegram: Literal["github", "worker"] = "github"


Minutes = Annotated[int, Field(ge=5, le=1440)]


class Intervals(Model):
    """How often a page should be read, in minutes, by how much depends on it now.

    These are targets: a pass comes about every half an hour, and a shop that asks for fewer
    requests gets fewer."""

    critical: Minutes = 5  # an open hot offer
    quick: Minutes = 10  # what the owner waits for, while the short passes come. See quick.yml
    high: Minutes = 15  # a good offer, a near deadline, or the days around a release
    preorder: Minutes = 30  # orders are open
    standard: Minutes = 60
    official: Minutes = 30


# Hours a record of each kind stays fresh, unless data/agent.json says otherwise.
FRESH_FOR: dict[Topic, int] = {
    "listing": 24,
    "shipping": 168,
    "payments": 168,
    "reviews": 168,
    "contact": 720,
    "product": 24,
    "msrp": 24,
    "event": 72,
    "channel": 336,
}


class AgentSettings(Model):
    version: Literal[1]
    monitor: MonitorSettings
    research: ResearchSettings
    report: ReportSettings
    weights: dict[Factor, Percent]
    thresholds: Thresholds
    alerts: AlertSettings = AlertSettings()
    intervals: Intervals = Intervals()
    freshness: dict[Topic, Annotated[int, Field(ge=1, le=8760)]] = FRESH_FOR
    countries: list[Annotated[str, Field(pattern=r"^[A-Z]{2}$")]]
    languages: list[Annotated[str, Field(pattern=r"^[a-z]{2}$")]]
    keywords: list[Annotated[str, Field(min_length=2, max_length=120)]] = Field(min_length=1)
    sources: list[
        Literal[
            "supplier_site",
            "distributor",
            "marketplace",
            "facebook",
            "instagram",
            "discord",
            "telegram",
            "reddit",
            "x",
            "official_site",
        ]
    ]

    @field_validator("freshness")
    @classmethod
    def _every_topic(cls, hours: dict[Topic, int]) -> dict[Topic, int]:
        return FRESH_FOR | hours

    @field_validator("weights")
    @classmethod
    def _complete(cls, weights: dict[Factor, int]) -> dict[Factor, int]:
        if missing := set(FACTORS) - set(weights):
            raise ValueError(f"no weight for {', '.join(sorted(missing))}")
        if not sum(weights.values()):
            raise ValueError("at least one weight must be above 0")
        return weights


def read_settings(directory: Path | None = None) -> AgentSettings:
    path = directory / "agent.json" if directory else data_file("agent")
    return AgentSettings.model_validate_json(path.read_text("utf-8"))


def next_daily(clock: str, after: datetime, every_hours: int = 24) -> datetime:
    """The next turn in Israel, across changes to and from summer time."""
    hour, minute = map(int, re.findall(r"\d+", clock))
    today = after.astimezone(ZONE).date()
    turns = [
        datetime.combine(today + timedelta(days=day), time(h, minute), ZONE)
        for day in (0, 1)
        for h in range(hour % every_hours, 24, every_hours)
    ]
    return next(moment for moment in turns if moment > after)


def turn_number(settings: ResearchSettings, now: datetime) -> int:
    """Counts the turns of the research, so that each one takes up where the last one stopped."""
    hour, minute = map(int, re.findall(r"\d+", settings.daily_at))
    local = now.astimezone(ZONE)
    # A run that starts a little early still belongs to its own turn.
    passed = local.toordinal() * 24 + local.hour + local.minute / 60 - hour - minute / 60 + 0.25
    return int(passed // settings.every_hours)
