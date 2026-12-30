"""Looks after the bot from outside: `python -m ntintel.guard DIRECTORY`, in every whole pass.

A part that stopped cannot say so. The bot's Worker tells when GitHub's passes stop. This tells when
the Worker stops, when its messages fail, and when the short passes that it starts do not come. It
writes to Discord, and to Telegram without the Worker. Each fault is told once and so is its end.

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
from typing import Literal

import httpx
from pydantic import AwareDatetime, BaseModel, ConfigDict, ValidationError

from ntintel import alerts
from ntintel.cloud import ISRAEL
from ntintel.direct import address
from ntintel.health import Health
from ntintel.items import Text
from ntintel.operations import BotDelivery
from ntintel.runs import write

FILE = "watchdog.json"
BOT_LATE = timedelta(minutes=15)  # its clock runs every minute
SENDING_LATE = timedelta(minutes=10)  # one refusal is tried again and may pass
QUICK_LATE = timedelta(minutes=45)  # a short pass comes every three minutes, but not in a whole one
ASKED_AGAIN = (5, 15)  # seconds, before a silent bot counts as stopped

Fault = Literal["bot", "sending", "quick"]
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
}
# The bot itself tells Telegram of the short checks, because it starts them.
ONLY_DISCORD: tuple[Fault, ...] = ("quick",)


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Told(Model):
    fault: Fault
    since: AwareDatetime
    channels: list[str] = []


class Watchdog(Model):
    checked_at: AwareDatetime | None = None
    delivery: BotDelivery | None = None  # counts only, of the last answer
    faults: list[Told] = []


class Counted(Model):
    sent: int = 0
    waiting: int = 0
    failed: int = 0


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
    if health and health.quick_ok_at and now - health.quick_ok_at > QUICK_LATE:
        down["quick"] = health.quick_ok_at
    return down


def message(fault: Fault, since: datetime, over: bool, now: datetime) -> alerts.Message:
    text = WORDS[fault][over].he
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

    def send(channel: str, told: Told, over: bool) -> bool:
        try:
            senders[channel](message(told.fault, told.since, over, now))
        except alerts.AlertError as error:
            problems.append(f"{channel}: {error}")
            return False
        return True

    for fault, since in down.items():
        told = next((t for t in memory.faults if t.fault == fault), None)
        if told is None:
            told = Told(fault=fault, since=since or now)
            memory.faults.append(told)
        for channel in senders:
            silent = channel in told.channels or (fault in ONLY_DISCORD and channel != "discord")
            if not silent and send(channel, told, False):
                told.channels.append(channel)
    for told in memory.faults:
        # While the bot is down, nothing is known of what depends on it.
        if told.fault not in down and (told.fault == "bot" or "bot" not in down):
            told.channels = [c for c in told.channels if c in senders and not send(c, told, True)]
    memory.faults = [t for t in memory.faults if t.fault in down or t.channels]
    memory.checked_at = now
    return problems


def main() -> int:
    logging.getLogger("httpx").setLevel(logging.ERROR)  # It logs addresses, which hold the token.
    directory, now = Path(sys.argv[1]), datetime.now(UTC)
    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    if not token:
        print("no bot is set up")
        return 0

    def read[T: BaseModel](name: str, kind: type[T]) -> T | None:
        path = directory / name
        return kind.model_validate_json(path.read_text("utf-8")) if path.exists() else None

    memory = read(FILE, Watchdog) or Watchdog()
    with httpx.Client(timeout=15, follow_redirects=False) as client:
        bot = ask(client, token)
        down = faults(bot, read("health.json", Health), now)
        if bot and bot.delivery:
            told = bot.delivery
            memory.delivery = BotDelivery(
                at=now, sent_24h=told.sent, waiting=told.waiting, failed_24h=told.failed
            )
        senders = alerts.configured(alerts.environment(), client)
        senders = {n: s for n, s in senders.items() if n in ("telegram", "discord")}
        problems = follow(memory, down, senders, now)
    write(directory / FILE, memory)
    print("down: " + ", ".join(down) if down else "the bot works")
    for problem in problems:
        print(f"::warning::{problem}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
