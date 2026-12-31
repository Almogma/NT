"""Whether the platform really works, in four steps: collecting, processing, validating, delivering.

A program that runs is not one that works. Each step has a state that comes from what was measured
in this pass, and the whole is only as healthy as its weakest step. The limits are in
data/intelligence.json. When no pass comes at all nobody writes this file, so whoever reads it has
to compare `at` with a clock of their own.
"""

from datetime import datetime, timedelta
from typing import Literal, get_args

from pydantic import AwareDatetime, BaseModel, ConfigDict

from ntintel.rules import rules

StepId = Literal["collecting", "processing", "validating", "delivering"]
State = Literal["ok", "degraded", "down", "unknown"]
STATES: tuple[State, ...] = get_args(State)
WORST = ("ok", "unknown", "degraded", "down")
DAY = timedelta(hours=24)
HISTORY_LATE = timedelta(hours=6)  # its file holds two weeks, so nothing is lost by then


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Measured(Model):
    id: str
    value: float
    of: float | None = None  # what the value is a part of
    state: State = "ok"


class Step(Model):
    id: StepId
    state: State
    measures: list[Measured]


class Operations(Model):
    at: AwareDatetime
    state: State
    steps: list[Step]


class BotDelivery(Model):
    """What the bot's own Worker says of its messages, as guard.py last read it."""

    at: AwareDatetime
    sent_24h: int
    waiting: int
    failed_24h: int


class Kept(Model):
    """What the lasting history says of itself, as guard.py last read it."""

    last_at: AwareDatetime  # the newest pass that it took in
    since: AwareDatetime
    changes: int


class Collected(Model):
    """What the pass found about its sources and offers."""

    sources: int
    failing: int
    refused: int  # of the failing ones: the shop asked for fewer requests
    offers: int  # that can be ordered, by their last reading
    offers_read: int  # of these, read within the hours the rules name
    offers_checked: int  # of these, whose title or address confirms what is sold
    runs_failed: int
    runs: int
    passes: int  # of the whole monitoring, in the last 24 hours
    passes_due: int
    waiting_review: int


def share(part: int, whole: int) -> float:
    return 100 * part / whole if whole else 100.0


def worst(states: list[State]) -> State:
    return max(states, key=WORST.index, default="unknown")


def operations(
    found: Collected,
    bot: BotDelivery | None,
    discord_error: bool | None,  # None: not set up
    now: datetime,
    history: Kept | None = None,  # None: it was not set up, or never answered
) -> Operations:
    limits = rules().operations

    def step(name: StepId, *measures: Measured) -> Step:
        return Step(id=name, state=worst([m.state for m in measures]), measures=[*measures])

    failing = share(found.failing, found.sources) if found.sources else 0
    read = share(found.offers_read, found.offers)
    collecting = step(
        "collecting",
        Measured(
            id="sources_failing",
            value=found.failing,
            of=found.sources,
            state="down"
            if failing > limits.failing_share_down
            else "degraded"
            if failing > limits.failing_share_ok
            else "ok",
        ),
        Measured(id="sources_refused", value=found.refused, of=found.failing),
        Measured(
            id="offers_read",
            value=found.offers_read,
            of=found.offers,
            state="down"
            if read < limits.read_share_down
            else "degraded"
            if read < limits.read_share_ok
            else "ok",
        ),
    )
    bad = found.runs_failed
    came = share(found.passes, found.passes_due)
    processing = step(
        "processing",
        Measured(
            id="passes",
            value=found.passes,
            of=found.passes_due,
            state="ok" if came >= limits.passes_share_ok else "degraded",
        ),
        Measured(
            id="runs_failed",
            value=bad,
            of=found.runs,
            state="unknown"
            if not found.runs
            else "down"
            if bad == found.runs
            else "degraded"
            if bad
            else "ok",
        ),
    )
    if history:
        late = now - history.last_at > HISTORY_LATE
        processing.measures.append(
            Measured(id="changes_kept", value=history.changes, state="degraded" if late else "ok")
        )
        processing.state = worst([m.state for m in processing.measures])
    sure = share(found.offers_checked, found.offers)
    validating = step(
        "validating",
        Measured(
            id="offers_checked",
            value=found.offers_checked,
            of=found.offers,
            state="ok" if sure >= limits.checked_share_ok else "degraded",
        ),
        Measured(id="waiting_review", value=found.waiting_review),
    )
    sent: list[Measured] = []
    if bot is None or now - bot.at > timedelta(minutes=limits.bot_silent_minutes):
        sent.append(Measured(id="telegram_sent", value=0, state="unknown"))
    else:
        sent += [
            Measured(id="telegram_sent", value=bot.sent_24h),
            Measured(
                id="telegram_failed",
                value=bot.failed_24h,
                state="degraded" if bot.failed_24h else "ok",
            ),
            Measured(id="telegram_waiting", value=bot.waiting),
        ]
    if discord_error is not None:
        state: State = "degraded" if discord_error else "ok"
        sent.append(Measured(id="discord_failed", value=int(discord_error), state=state))
    steps = [collecting, processing, validating, step("delivering", *sent)]
    return Operations(at=now, state=worst([s.state for s in steps]), steps=steps)
