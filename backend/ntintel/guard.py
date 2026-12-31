"""Looks after the bot from outside: `python -m ntintel.guard DIRECTORY`, in every whole pass.
With `refused` after it, DIRECTORY holds the last good files, and it only tells that newer ones were
not published.

A part that stopped cannot say so. The bot's Worker tells when GitHub's passes stop. This tells when
the Worker stops, when its messages fail, when the short passes that it starts do not come, and when
the pages of another game are read no more, because the Worker looks only at Naruto's. And when
the history, a Worker of its own, takes nothing in any more (HISTORY.md). It writes to Discord, and
to Telegram without the Worker. Each fault is told once and so is its end.

watchdog.json, beside the monitoring's other files, remembers what was told. It is public, so it
holds no address and no text of an error.
"""

import logging
import os
import sys
import time as clock
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx
from pydantic import AwareDatetime, BaseModel, ConfigDict, ValidationError

from ntintel import alerts
from ntintel.cloud import ISRAEL
from ntintel.direct import address
from ntintel.games import read_games
from ntintel.health import STOPPED_AFTER, Health
from ntintel.items import Text
from ntintel.operations import HISTORY_LATE, BotDelivery, Kept
from ntintel.runs import write

log = logging.getLogger(__name__)

FILE = "watchdog.json"
BOT_LATE = timedelta(minutes=15)  # its clock runs every minute
SENDING_LATE = timedelta(minutes=10)  # one refusal is tried again and may pass
WAITED_LONG = timedelta(minutes=45)  # counted from the event, and a whole pass takes its time
AHEAD = timedelta(minutes=10)  # clocks differ by seconds
QUICK_LATE = timedelta(minutes=45)  # a short pass comes every three minutes, but not in a whole one
ASKED_AGAIN = (5, 15)  # seconds, before a silent bot counts as stopped

BOT, HISTORY = "tcg-ma-bot", "tcg-ma-history"  # the names of the Workers

# "bot", "sending", "quick", "saving", "clock", "history", or "game:" and the id of a game
Fault = str
WORDS: dict[Fault, tuple[Text, Text]] = {
    "bot": (
        Text(
            en="The Telegram bot stopped. The shops are still checked, and news comes to Discord.",
            he="הבוט בטלגרם הפסיק לעבוד. בדיקת החנויות נמשכת, והחדשות מגיעות לדיסקורד.",
        ),
        Text(en="The Telegram bot works again", he="הבוט בטלגרם חזר לעבוד"),
    ),
    "sending": (
        Text(
            en="The bot works, but its messages do not reach Telegram. They are in Discord.",
            he="הבוט עובד, אבל ההודעות שלו לא מגיעות לטלגרם. הן נמצאות בדיסקורד.",
        ),
        Text(en="The bot's messages arrive again", he="ההודעות של הבוט שוב מגיעות"),
    ),
    "quick": (
        Text(
            en="The short stock checks stopped. The full check, every half hour, goes on.",
            he="בדיקות המלאי הקצרות נעצרו. הבדיקה המלאה, כל חצי שעה, נמשכת.",
        ),
        Text(en="The short stock checks are back", he="בדיקות המלאי הקצרות חזרו"),
    ),
    "saving": (
        Text(
            en="What the checks found was not saved, because the new files are damaged or lost much"
            " of what they held. The last good data stays, and no stock alerts are sent until it is"
            " repaired. See ARCHITECTURE.md.",
            he="מה שהבדיקות מצאו לא נשמר, כי הקבצים החדשים פגומים או שחסר בהם הרבה. הנתונים"
            " התקינים האחרונים נשארים, והתראות מלאי לא יישלחו עד התיקון. הפרטים ב-ARCHITECTURE.md.",
        ),
        Text(en="What the checks find is saved again", he="ממצאי הבדיקות שוב נשמרים"),
    ),
    "history": (
        Text(
            en="The lasting history takes nothing in. The checks and the alerts go on, and what it"
            " missed is filled in by itself if it works again within two weeks.",
            he="ההיסטוריה הקבועה הפסיקה להתעדכן. הבדיקות וההתראות נמשכות, ומה שחסר יושלם לבד אם"
            " התקלה תיפתר תוך שבועיים.",
        ),
        Text(en="The lasting history is kept again", he="ההיסטוריה הקבועה שוב מתעדכנת"),
    ),
    "clock": (
        Text(
            en="A check was saved with a time that has not come yet, because a clock was ahead. The"
            " checks wait until that time.",
            he="בדיקה נשמרה עם שעה שעוד לא הגיעה, כי שעון של מחשב הקדים. הבדיקות מחכות עד השעה"
            " הזאת.",
        ),
        Text(en="The checks' clock is right again", he="השעון של הבדיקות שוב נכון"),
    ),
}
GAME_WORDS = (
    Text(
        en="The checks of {name} stopped. Its prices and stock are old. The other games go on.",
        he="הבדיקות של {name} נעצרו. המחירים והמלאי שם ישנים. שאר המשחקים ממשיכים.",
    ),
    Text(en="The checks of {name} are back", he="הבדיקות של {name} חזרו"),
)
# The bot itself tells Telegram of these.
ONLY_DISCORD: tuple[Fault, ...] = ("quick", "clock", "history")
ALONE: tuple[Fault, ...] = ("bot", "saving", "clock", "history")  # known also while the bot is down
LATER: tuple[Fault, ...] = ("saving", "clock", "history")  # that an older version does not know


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Ran(Model):
    """Of a game's live.json, the last whole pass."""

    ran_at: AwareDatetime


class Told(Model):
    fault: Fault
    since: AwareDatetime
    channels: list[str] = []


class Watchdog(Model):
    checked_at: AwareDatetime | None = None
    delivery: BotDelivery | None = None  # counts only, of the last answer
    history: Kept | None = None  # what the history's Worker last said
    faults: list[Told] = []
    # Apart, because an older version knows only its own faults: those of games, and LATER.
    games: list[Told] = []


class Counted(Model):
    sent: int = 0
    waiting: int = 0
    failed: int = 0
    # Of what may be sent now. None when nothing waits, and from a Worker that does not say.
    oldest_waiting_minutes: int | None = None


class Bot(Model):
    """What the Worker's /health says: counts only."""

    connected: bool
    last_run_at: AwareDatetime | None = None
    owner_failed_at: AwareDatetime | None = None  # since when Telegram takes no message for them
    delivery: Counted | None = None  # of the last 24 hours


def ask(client: httpx.Client, token: str, sleep: Callable = clock.sleep) -> Bot | None:
    """None when neither Telegram nor the bot gave a usable answer, also when asked again."""
    for wait in (*ASKED_AGAIN, None):
        try:
            if event := address(client, token):
                answer = client.get(event.removesuffix("/event") + "/health")
                if answer.status_code == 200:
                    return Bot.model_validate_json(answer.content)
        except (httpx.HTTPError, httpx.InvalidURL, ValidationError, ValueError, AttributeError):
            pass  # Its text may hold the token or the address.
        if wait:
            sleep(wait)
    return None


def ask_history(client: httpx.Client, token: str) -> Kept | None:
    """None when it did not answer, or has taken nothing in yet. It lives beside the bot."""
    try:
        event = address(client, token)
        if not event.startswith(f"https://{BOT}."):
            return None
        place = event.removesuffix("/event").replace(f"//{BOT}.", f"//{HISTORY}.", 1)
        answer = client.get(place + "/health")
        return Kept.model_validate_json(answer.content) if answer.status_code == 200 else None
    except (httpx.HTTPError, httpx.InvalidURL, ValidationError, ValueError, AttributeError):
        return None  # Its text may hold the token or the address.


def faults(bot: Bot | None, health: Health | None, now: datetime) -> dict[Fault, datetime | None]:
    """What is down, and since when as far as it is known. A stopped bot starts no short passes and
    sends nothing, so only the cause is told."""
    if bot is None or not bot.connected:
        return {"bot": None}
    if bot.last_run_at is None or now - bot.last_run_at > BOT_LATE:
        return {"bot": bot.last_run_at}
    down: dict[Fault, datetime | None] = {}
    if bot.owner_failed_at and now - bot.owner_failed_at > SENDING_LATE:
        down["sending"] = bot.owner_failed_at
    waited = timedelta(minutes=(bot.delivery and bot.delivery.oldest_waiting_minutes) or 0)
    if waited > WAITED_LONG:  # The queue stands still, whatever the reason.
        down.setdefault("sending", now - waited)
    if health and health.quick_ok_at and now - health.quick_ok_at > QUICK_LATE:
        down["quick"] = health.quick_ok_at
    return down


def games_stopped(root: Path, now: datetime) -> dict[Fault, datetime | None]:
    """The other games whose last whole pass is too old, or left nothing that can be read."""
    down: dict[Fault, datetime | None] = {}
    for game in read_games():
        if not game.live:  # Naruto's own files are what the Worker looks at.
            continue
        try:
            ran_at = Ran.model_validate_json((root / game.live / "live.json").read_bytes()).ran_at
        except (OSError, ValueError):
            ran_at = None
        if ran_at and ran_at - now > AHEAD:
            ran_at = None
        if ran_at is None or now - ran_at > STOPPED_AFTER:
            down[f"game:{game.id}"] = ran_at
    return down


def clock_ahead(root: Path, health: Health | None, now: datetime) -> bool:
    """The last pass has a time still to come. Until then every pass stops, see `on_time`, and
    nothing looks old."""
    seen = [health.quick_ok_at if health else None]
    try:
        seen.append(Ran.model_validate_json((root / "live.json").read_bytes()).ran_at)
    except (OSError, ValueError):
        pass
    return any(at - now > AHEAD for at in seen if at)


def said(fault: Fault, over: bool) -> str:
    if name := next((g.name_he for g in read_games() if fault == f"game:{g.id}"), None):
        return GAME_WORDS[over].he.format(name=name)
    return WORDS[fault][over].he


def message(fault: Fault, since: datetime, over: bool, now: datetime) -> alerts.Message:
    text = said(fault, over)
    at = since.astimezone(ISRAEL)
    when = f"{at:%H:%M}" if at.date() == now.astimezone(ISRAEL).date() else f"{at:%d.%m, %H:%M}"
    if over:
        body = f"התקלה התחילה ב-{when}."
    else:
        body = f"מאז {when}. תגיע הודעה כשזה יחזור לעבוד."
    return alerts.Message(
        f"{'✅' if over else '🩺'} {text}", body, f"{alerts.SITE}#/agents?tab=health"
    )


def follow(
    memory: Watchdog,
    down: dict[Fault, datetime | None],
    senders: dict[str, alerts.Sender],
    now: datetime,
) -> list[str]:
    """Tell what changed. A channel that did not take a message gets it from the next pass."""
    problems: list[str] = []
    known = {f"game:{g.id}" for g in read_games()} | {*LATER}
    told_of = [*memory.faults, *(t for t in memory.games if t.fault in known)]

    def send(channel: str, told: Told, over: bool) -> bool:
        try:
            senders[channel](message(told.fault, told.since, over, now))
        except alerts.AlertError as error:
            problems.append(f"{channel}: {error}")
            return False
        return True

    for fault, since in down.items():
        told = next((t for t in told_of if t.fault == fault), None)
        if told is None:
            told = Told(fault=fault, since=since or now)
            told_of.append(told)
        for channel in senders:
            silent = channel in told.channels or (fault in ONLY_DISCORD and channel != "discord")
            if not silent and send(channel, told, False):
                told.channels.append(channel)
    for told in told_of:
        # While the bot is down, nothing is known of what depends on it.
        apart = told.fault in ALONE or told.fault.startswith("game:")
        if told.fault not in down and (apart or "bot" not in down):
            told.channels = [c for c in told.channels if c in senders and not send(c, told, True)]
    left = [t for t in told_of if t.fault in down or t.channels]
    memory.faults = [t for t in left if t.fault not in known]
    memory.games = [t for t in left if t.fault in known]
    memory.checked_at = now
    return problems


def remembered(path: Path) -> Watchdog:
    """A damaged file costs one repeated message. Without a guard no message would come at all."""
    try:
        return Watchdog.model_validate_json(path.read_text("utf-8"))
    except FileNotFoundError:
        return Watchdog()
    except ValueError:
        log.warning("%s is damaged and is made again", path)
        return Watchdog()


def read_health(path: Path) -> Health | None:
    try:
        return Health.model_validate_json(path.read_text("utf-8")) if path.exists() else None
    except ValueError:
        return None  # The next pass makes it again.


def tell_refused(directory: Path, now: datetime) -> list[str]:
    """In the last good files, because the new ones and what they remember are thrown away."""
    memory = remembered(directory / FILE)
    down = {t.fault: t.since for t in (*memory.faults, *memory.games)}
    with httpx.Client(timeout=15, follow_redirects=False) as client:
        problems = follow(memory, down | {"saving": down.get("saving")}, _senders(client), now)
    write(directory / FILE, memory)
    return problems


def _senders(client: httpx.Client) -> dict[str, alerts.Sender]:
    senders = alerts.configured(alerts.environment(), client)
    return {n: s for n, s in senders.items() if n in ("telegram", "discord")}


def main() -> int:
    from ntintel import keep  # it builds on cloud.py too

    logging.getLogger("httpx").setLevel(logging.ERROR)  # It logs addresses, which hold the token.
    directory, now = Path(sys.argv[1]), datetime.now(UTC)
    if sys.argv[2:] == ["refused"]:
        for problem in tell_refused(directory, now):
            print(f"::warning::{problem}")
        return 0
    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    memory = remembered(directory / FILE)
    health = read_health(directory / "health.json")
    down = games_stopped(directory, now)
    if clock_ahead(directory, health, now):
        down["clock"] = None
    with httpx.Client(timeout=15, follow_redirects=False) as client:
        bot = ask(client, token) if token else None
        if token:
            down |= faults(bot, health, now)
            memory.history = ask_history(client, token) or memory.history
        else:
            print("no bot is set up")
        kept = memory.history  # A history that never began is not one that stopped.
        if kept and now - kept.last_at > HISTORY_LATE:
            down["history"] = kept.last_at
        if bot and bot.delivery:
            told = bot.delivery
            memory.delivery = BotDelivery(
                at=now, sent_24h=told.sent, waiting=told.waiting, failed_24h=told.failed
            )
        if keep.refused(directory).exists() or keep.refusals(directory):
            # The rest follows from it. What was told before stays as it is.
            down = {f: at for f, at in down.items() if f in ("bot", "sending")}
            told_of = [*memory.games, *(t for t in memory.faults if t.fault == "quick")]
            down |= {t.fault: t.since for t in told_of} | {"saving": None}
        problems = follow(memory, down, _senders(client), now)
    write(directory / FILE, memory)
    print("down: " + ", ".join(down) if down else "all of it works")
    for problem in problems:
        print(f"::warning::{problem}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
