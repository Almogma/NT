"""What the owner may tune about the agents: data/agent.json. The twin of frontend/src/agent.ts."""

import re
from datetime import datetime, time, timedelta
from pathlib import Path
from typing import Annotated, Literal, get_args
from zoneinfo import ZoneInfo

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from ntintel.dataset import DATA_DIR, Topic

ZONE = ZoneInfo("Asia/Jerusalem")

Factor = Literal[
    "premium",
    "market",
    "credibility",
    "evidence",
    "sealed_case",
    "quantity",
    "allocation",
    "israel",
    "international",
    "forwarder",
    "paypal",
    "deadline",
    "landed",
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


class ReportSettings(Model):
    daily_at: Clock = "08:00"
    send: bool = True  # through the channels that are set up


class Thresholds(Model):
    hot: Percent = 70
    good: Percent = 55
    min_credibility: Percent = 60
    min_coverage: Percent = 50
    stale_days: int = Field(default=7, ge=1, le=60)

    @model_validator(mode="after")
    def _ordered(self) -> "Thresholds":
        if self.good > self.hot:
            raise ValueError("good must not be above hot")
        return self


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


def read_settings(directory: Path = DATA_DIR) -> AgentSettings:
    return AgentSettings.model_validate_json((directory / "agent.json").read_text("utf-8"))


def next_daily(clock: str, after: datetime) -> datetime:
    """The next time it is `clock` in Israel, across changes to and from summer time."""
    hour, minute = map(int, re.findall(r"\d+", clock))
    local = after.astimezone(ZONE)
    moment = datetime.combine(local.date(), time(hour, minute), ZONE)
    if moment <= after:
        moment = datetime.combine(local.date() + timedelta(days=1), time(hour, minute), ZONE)
    return moment
