"""Whether the monitoring itself works: health.json, and the same record in live.json.

A program that stopped cannot say so. Every pass writes when it ran and when the next is due, and
whoever reads the file, the site or the bot's Worker, sees that the next one did not come. The parts
of a pass that fail while it goes on are told by the pass itself, once when it starts and once when
it ends. Only what was measured is here. The bot is looked after from outside, in guard.py.
"""

from collections.abc import Iterable
from datetime import datetime, timedelta
from statistics import median, quantiles
from typing import Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from ntintel.items import Text
from ntintel.runs import EVERY_MINUTES, Runs

STOPPED_AFTER = timedelta(minutes=75)  # two passes and a slow start
INCIDENTS = 20
DAY = timedelta(hours=24)
KEEP_DELIVERIES = timedelta(days=7)
OFFICIAL_FAILURES = 3  # in a row, of every page of Bandai's
MOST_SHOPS = 0.9  # of the shops' pages failing at once
# All awaited pages of a reliable shop. That Shopify refuses for some hours is no fault.
UNREAD_AFTER = timedelta(hours=12)
RATES_OLD = timedelta(days=3)
NAMED = 5  # shops in one message

# Of one game: too many of its pages, or most of its open offers, were not read for so long. The
# limits differ for the start and the end, so that a value near them is not told again and again.
OLD_AFTER = timedelta(hours=24)
OLD_UNTIL = timedelta(hours=20)
MOST_OLD = {"start": 0.4, "end": 0.3}
# A part that fails again so soon after a message about it is told only once it lasted that long.
COOLDOWN = timedelta(hours=3)
REFUSED_RUNS = 2  # of the research in a row, whose findings did not reach the site

Part = Literal["monitoring", "official", "shops", "old", "research", "refused", "rates", "telegram"]
WORDS: dict[Part, tuple[Text, Text]] = {
    "monitoring": (
        Text(en="The monitoring stopped", he="המעקב הפסיק לפעול"),
        Text(en="The monitoring works again", he="המעקב חזר לפעול"),
    ),
    "official": (
        Text(en="Bandai's pages can't be read", he="אי אפשר לקרוא את הדפים של Bandai"),
        Text(en="Bandai's pages are read again", he="הדפים של Bandai נקראים שוב"),
    ),
    "shops": (
        Text(en="Almost no shop page can be read", he="כמעט אף דף חנות לא נקרא"),
        Text(en="The shops' pages are read again", he="דפי החנויות נקראים שוב"),
    ),
    "old": (
        Text(
            en="Many pages were not read for over a day, so stock and prices there may be old",
            he="הרבה דפים לא נקראו כבר יותר מיום, והמלאי והמחירים שם עלולים להיות ישנים",
        ),
        Text(en="Most pages are read every day again", he="רוב הדפים שוב נקראים כל יום"),
    ),
    "refused": (
        Text(
            en="What the web research found was refused twice in a row and is not on the site",
            he="מה שהחיפוש ברשת מצא נדחה פעמיים ברצף ולא עלה לאתר",
        ),
        Text(
            en="What the web research finds reaches the site again",
            he="מה שהחיפוש ברשת מוצא שוב עולה לאתר",
        ),
    ),
    "research": (
        Text(en="The web research did not run on time", he="החיפוש ברשת לא רץ בזמן"),
        Text(en="The web research runs again", he="החיפוש ברשת חזר לרוץ"),
    ),
    "rates": (
        Text(en="The exchange rates are more than 3 days old", he="שערי המטבע בני יותר מ-3 ימים"),
        Text(en="The exchange rates are up to date again", he="שערי המטבע שוב מעודכנים"),
    ),
    "telegram": (
        Text(en="Telegram messages fail", he="ההודעות בטלגרם נכשלות"),
        Text(en="Telegram messages arrive again", he="ההודעות בטלגרם שוב מגיעות"),
    ),
}


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Delivery(Model):
    """One attempt to send, or items that were given up."""

    channel: str
    at: AwareDatetime
    result: Literal["sent", "failed", "dead"]
    items: int = 1
    ids: list[str] = []  # Discord's own of its messages


class Worker(Model):
    # As of this pass, so always "ok". A reader compares last_ok_at with its own clock.
    status: Literal["ok", "late", "stopped"] = "ok"
    last_ok_at: AwareDatetime
    next_at: AwareDatetime
    down_since: AwareDatetime | None = None


class Queue(Model):
    waiting: int
    retrying: int
    dead: int  # given up in the last seven days
    oldest_at: AwareDatetime | None


class Channel(Model):
    channel: str
    sent_24h: int
    failed_24h: int
    last_error: str | None


class Latency(Model):
    """How old the last good reading of a watched page is, over all of them."""

    median: int
    p90: int


class Usage(Model):
    name: str
    used: int
    limit: int | None
    period: Literal["day", "pass"]


class Incident(Model):
    part: Part
    at: AwareDatetime
    ended_at: AwareDatetime | None = None
    what: Text
    told: bool = Field(default=True, exclude_if=lambda told: told)  # False while it waits


class Unread(Model):
    """A reliable shop whose awaited pages could not be read for long. It was told once."""

    shop: str
    since: AwareDatetime | None  # the last good reading, or none ever
    told: bool = True  # False while a wider incident says it for all of them


class Counts(Model):
    stores: int
    products: int
    sources_ok: int
    sources_failing: int
    sources_waiting: int
    pending_verification: int


class Health(Model):
    version: Literal[1] = 1
    worker: Worker
    stopped_after_minutes: int = int(STOPPED_AFTER.total_seconds() // 60)
    due_at: AwareDatetime | None = None  # when a page that is urgent now should be read again
    queue: Queue | None = None
    delivery: list[Channel] = []
    latency_minutes: Latency | None = None
    usage: list[Usage] = []
    counts: Counts | None = None
    incidents: list[Incident] = []  # newest first
    quick_ok_at: AwareDatetime | None = None  # the last short pass, which the bot's Worker starts
    unread: list[Unread] = []


def begin(before: Health | None, now: datetime) -> Health:
    after = now + timedelta(minutes=EVERY_MINUTES)
    return Health(
        worker=Worker(last_ok_at=now, next_at=after),
        incidents=before.incidents if before else [],
        quick_ok_at=before.quick_ok_at if before else None,
        unread=before.unread if before else [],
    )


def running(health: Health, part: Part) -> bool:
    return any(i.part == part and i.ended_at is None for i in health.incidents)


def mostly_old(
    pages: Iterable[tuple[datetime | None, timedelta]],
    offers: Iterable[datetime],
    now: datetime,
    already: bool,
) -> bool:
    """`pages`: the last good reading of each, and within what time one is expected. `offers`: when
    each open one that is watched was last read."""
    late = [at is None or now - at > max(OLD_AFTER, every) for at, every in pages]
    share = MOST_OLD["end" if already else "start"]
    ages = [now - at for at in offers]
    limit = OLD_UNTIL if already else OLD_AFTER
    return sum(late) > share * len(late) or (bool(ages) and median(ages) > limit)


def follow_shops(
    health: Health, read: dict[str, datetime | None], now: datetime, quiet: bool = False
) -> tuple[list[Unread], list[str]]:
    """From the newest good reading of each reliable shop: which are unread for long since this
    pass, and which are read again. One that is not awaited any more leaves without a word. With
    `quiet` they are only noted, because an incident tells of all of them."""
    late = {s: at for s, at in read.items() if at is None or now - at > UNREAD_AFTER}
    known = {u.shop for u in health.unread}
    new = [Unread(shop=s, since=at, told=not quiet) for s, at in late.items() if s not in known]
    back = [u.shop for u in health.unread if u.told and u.shop in read and u.shop not in late]
    health.unread = [*(u for u in health.unread if u.shop in late), *new]
    return [u for u in new if u.told], back


def follow(health: Health, down: dict[Part, bool], now: datetime) -> list[tuple[Incident, bool]]:
    """Open and close incidents by what this pass saw. Returns those to tell of, and if over."""
    turned = []
    open_ = {i.part: i for i in health.incidents if i.ended_at is None}
    for part, bad in down.items():
        incident = open_.get(part)
        if bad:
            if incident is None:
                incident = Incident(part=part, at=now, what=WORDS[part][0], told=False)
                health.incidents.insert(0, incident)
            last = max(
                (i.ended_at or i.at for i in health.incidents if i.part == part and i.told),
                default=None,
            )
            if not incident.told and (last is None or now - last >= COOLDOWN):
                incident.told = True
                turned.append((incident, False))
        elif incident:
            incident.ended_at = now
            if incident.told:
                turned.append((incident, True))
    del health.incidents[INCIDENTS:]
    return turned


def note_gap(health: Health, before: Health | None, now: datetime) -> Incident | None:
    """The time in which no pass came, seen by the first one after it."""
    if before is None or now - before.worker.last_ok_at <= STOPPED_AFTER:
        return None
    gap = Incident(
        part="monitoring", at=before.worker.next_at, ended_at=now, what=WORDS["monitoring"][0]
    )
    health.incidents.insert(0, gap)
    return gap


def latency(readings: Iterable[datetime | None], now: datetime) -> Latency | None:
    ages = [int((now - at).total_seconds() // 60) for at in readings if at]
    if len(ages) < 2:
        return None
    return Latency(median=int(median(ages)), p90=int(quantiles(ages, n=10, method="inclusive")[-1]))


def deliveries(sent: list[Delivery], errors: dict[str, str | None], now: datetime) -> list[Channel]:
    def count(channel: str, result: str) -> int:
        return sum(
            d.items if result == "sent" else 1
            for d in sent
            if d.channel == channel and d.result == result and now - d.at <= DAY
        )

    return [
        Channel(
            channel=name,
            sent_24h=count(name, "sent"),
            failed_24h=count(name, "failed"),
            last_error=error,
        )
        for name, error in errors.items()
    ]


def usage(runs: Runs, now: datetime) -> list[Usage]:
    """GitHub runs a public repository's jobs without charge or a quota of minutes, so no limit."""
    day = [r for r in runs.runs if r.agent == "monitor" and now - r.started_at <= DAY]
    seconds = sum((r.finished_at - r.started_at).total_seconds() for r in day)
    used = {
        "passes": len(day),
        "pages_read": sum(r.sources_checked for r in day),
        "monitor_minutes": round(seconds / 60),
    }
    return [Usage(name=n, used=u, limit=None, period="day") for n, u in used.items()]
