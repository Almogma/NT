"""Send news to the owner's own channels.

Every address and key comes from the environment. Nothing here may put one in a log or an
error: a Telegram token and a Discord webhook are part of the address they are used with.
"""

import json
import logging
import os
import smtplib
import sys
import time as clock
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, field
from datetime import datetime, time
from email.message import EmailMessage
from typing import Literal
from zoneinfo import ZoneInfo

import httpx
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator
from pywebpush import WebPushException, webpush

from ntintel import discord
from ntintel.connectors import ZERO_DECIMAL
from ntintel.dataset import Language
from ntintel.games import GAME
from ntintel.items import Item, Kind, Text, premium_text
from ntintel.msrp import within_premium
from ntintel.outbox import Event, full_title

CHANNELS = ("telegram", "discord", "email", "web_push")
SITE = f"https://almogma.github.io/NT/{GAME.path}"
SITE_ORIGIN = "https://almogma.github.io"  # push services take no path here
MAX_LISTED = 10  # items spelled out in one message
QUOTE_LIMIT = 500
EVERYTHING = sys.maxsize
WAITS = (2.0, 6.0)  # seconds before each new attempt to send
LONGEST_WAIT = 30.0

log = logging.getLogger("ntintel.alerts")


class AlertError(Exception):
    """Safe to publish: says what went wrong without any address or key.

    `settled` is how many items, from the first, must not be sent again: `ids` names the messages
    that surely arrived, with `arrived` items, and the rest may have arrived without an answer."""

    def __init__(self, problem: str, settled: int = 0) -> None:
        super().__init__(problem)
        self.settled, self.arrived = settled, 0
        self.ids: list[str] = []


# ---------- What to send ----------


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid")


class MaxPrice(Model):
    amount: float = Field(gt=0)
    currency: str = Field(pattern=r"^[A-Z]{3}$")


class Rule(Model):
    """An item fits when it passes every filter. An empty filter lets everything pass."""

    id: str = ""
    name: str = ""
    enabled: bool = True
    kinds: list[Kind] = []
    products: list[str] = []
    suppliers: list[str] = []
    countries: list[str] = []
    languages: list[Language] = []
    units: list[str] = []
    max_price: MaxPrice | None = None
    max_premium: float | None = None  # percent above Bandai's price; 0 is at or below it
    min_premium_drop: float | None = Field(default=None, gt=0)  # percentage points
    wholesale: bool = False  # only suppliers that sell wholesale
    # From here on, what is not known does not pass.
    tiers: list[Literal["super_hot", "hot", "hot_forwarding"]] = []
    min_credibility: int | None = Field(default=None, ge=0, le=100)
    min_reviews: int | None = Field(default=None, ge=1)
    min_rating: float | None = Field(default=None, ge=1, le=5)
    min_quantity: int | None = Field(default=None, ge=1)
    ships_to_israel: bool = False  # only where direct shipping is confirmed
    paypal: bool = False
    priority: int = Field(default=3, ge=1, le=3)  # the least urgent level that still passes
    channels: list[Literal["telegram", "discord", "email", "web_push"]] = []

    @field_validator("kinds")
    @classmethod
    def renamed(cls, kinds: list[Kind]) -> list[Kind]:
        """A rule saved before shipping news had kinds of its own."""
        return ["ships_israel_new" if k == "israel_shipping" else k for k in kinds]


class Quiet(Model):
    from_: time = Field(alias="from")
    to: time
    urgent_passes: bool = True
    timezone: str = "Asia/Jerusalem"

    @field_validator("timezone")
    @classmethod
    def known_timezone(cls, name: str) -> str:
        try:
            ZoneInfo(name)
        except Exception as error:
            raise ValueError("unknown time zone") from error
        return name

    def covers(self, now: datetime) -> bool:
        clock = now.astimezone(ZoneInfo(self.timezone)).time()
        if self.from_ <= self.to:
            return self.from_ <= clock < self.to
        return clock >= self.from_ or clock < self.to


OFFICIAL: list[Kind] = ["official_update", "new_product", "msrp_published", "msrp_changed"]


class Settings(Model):
    """The NOTIFY_RULES secret. Without it only what the owner asked for on 24 December 2026 is
    sent: a good price at a credible shop, every sealed box or case that opens or gets cheaper at
    one, what Bandai says about products, dates, prices and orders, and word when the monitoring
    fails."""

    version: Literal[1] = 1
    language: Literal["en", "he"] = "he"
    quiet: Quiet | None = None
    rules: list[Rule] = [
        Rule(kinds=["opportunity", "good_price", "case_offer", "box_offer", "health"]),
        Rule(kinds=OFFICIAL, priority=1),
    ]


def read_settings(env: Mapping[str, str]) -> Settings:
    raw = env.get("NOTIFY_RULES", "").strip()
    if not raw:
        return Settings()
    try:
        return Settings.model_validate_json(raw)
    except ValidationError as error:
        # Name the fields only: the values are the owner's private limits.
        fields = {".".join(map(str, e["loc"])) or "the text itself" for e in error.errors()}
        raise AlertError(f"NOTIFY_RULES is not valid: {', '.join(sorted(fields))}") from None


Rates = Mapping[str, float]  # units of each currency for one shekel


def fits(item: Item, rule: Rule, channel: str, rates: Callable[[], Rates]) -> bool:
    if not rule.enabled or item.priority > rule.priority:
        return False
    if rule.channels and channel not in rule.channels:
        return False
    filters = (
        (rule.kinds, item.kind),
        (rule.products, item.product),
        (rule.suppliers, item.supplier),
        (rule.countries, item.country),
        (rule.languages, item.language),
        (rule.units, item.unit),
        (rule.tiers, item.tier),
    )
    if any(allowed and value not in allowed for allowed, value in filters):
        return False
    if rule.wholesale and not item.wholesale:
        return False
    if rule.ships_to_israel and item.ships_to_israel != "confirmed":
        return False
    if rule.paypal and not item.paypal:
        return False
    for least, value in (
        (rule.min_credibility, item.credibility),
        (rule.min_reviews, item.reviews),
        (rule.min_rating, item.rating),
        (rule.min_quantity, item.quantity),
    ):
        if least is not None and (value is None or value < least):
            return False
    if rule.max_premium is not None and not within_premium(item.premium, rule.max_premium):
        return False
    if rule.min_premium_drop is not None and _drop(item) < rule.min_premium_drop:
        return False
    return rule.max_price is None or _within(item, rule.max_price, rates)


def _drop(item: Item) -> float:
    """Percentage points the premium fell by. Nothing when either side is unknown."""
    if item.premium is None or item.previous_premium is None:
        return 0
    return item.previous_premium - item.premium


def _within(item: Item, limit: MaxPrice, rates: Callable[[], Rates]) -> bool:
    if item.price_minor is None or item.currency is None:
        return False
    amount = item.price_minor / (1 if item.currency in ZERO_DECIMAL else 100)
    if item.currency != limit.currency:
        table = {"ILS": 1.0, **rates()}
        if item.currency not in table or limit.currency not in table:
            return True  # Without a rate, one message too many beats a missed offer.
        amount *= table[limit.currency] / table[item.currency]
    return amount <= limit.amount


# ---------- How to send ----------


@dataclass(frozen=True)
class Message:
    title: str
    body: str
    url: str
    embeds: tuple[dict, ...] = ()  # the same news as Discord shows it


WORDS = {
    "en": {"many": "{n} updates", "more": "and {n} more", "test": "Test message"},
    "he": {"many": "{n} עדכונים", "more": "ועוד {n}", "test": "הודעת בדיקה"},
}
TEST_BODY = Text(
    en="This channel works. Real alerts will arrive here.",
    he="הערוץ עובד. ההתראות האמיתיות יגיעו לכאן.",
)


def compose(
    items: list[Item],
    language: str,
    quotes: Mapping[str, str],
    cards: Mapping[str, dict] | None = None,  # by the offer's id
) -> Message:
    """One message for everything found in one pass, the most urgent first."""
    items = sorted(items, key=lambda i: i.priority)
    shown = tuple(
        discord.embed(
            i,
            (cards or {}).get(i.ref or ""),
            language,
            lambda i: _more(i, language, quotes),
            large=len(items) <= discord.LARGE,
        )
        for i in items[: discord.MOST]
    )
    if left := len(items) - len(shown):
        more = {"title": WORDS[language]["more"].format(n=left), "url": f"{SITE}#/changes"}
        shown = (*shown, more)
    if len(items) == 1:
        [item] = items
        body = "\n".join(_more(item, language, quotes))
        return Message(getattr(item.title, language), body, item.url, shown)
    lines = []
    for item in items[:MAX_LISTED]:
        lines += [f"• {getattr(item.title, language)}", item.url]
        lines += _more(item, language, quotes)
    if len(items) > MAX_LISTED:
        lines.append(WORDS[language]["more"].format(n=len(items) - MAX_LISTED))
    return Message(WORDS[language]["many"].format(n=len(items)), "\n".join(lines), SITE, shown)


def of_events(events: list[Event], language: str) -> Message:
    """The same for what the queue marks for the owner."""
    large = len(events) <= discord.LARGE
    embeds = tuple(discord.event(e, language, large) for e in events)
    lines = []
    for event in events:
        lines += [f"• {getattr(full_title(event), language)}", event.url]
        lines += [f"  {getattr(a.title, language)}" for a in event.also]
    [first, *others] = events
    if others or first.also:
        title = WORDS[language]["many"].format(n=len(events) + sum(len(e.also) for e in events))
        return Message(title, "\n".join(lines), SITE, embeds)
    body = getattr(first.details, language) if first.details else ""
    return Message(getattr(full_title(first), language), body, first.url, embeds)


def _more(item: Item, language: str, quotes: Mapping[str, str]) -> list[str]:
    # The details name the price's place beside the official one themselves.
    said = getattr(item.details, language) if item.details else _premium(item, language)
    return [line for line in (said, quotes.get(item.id)) if line]


def _premium(item: Item, language: str) -> str | None:
    if item.premium is None or item.kind.startswith("msrp_"):  # those say it in the title
        return None
    return getattr(premium_text(item.premium), language)


def test_message(language: str, example: dict | None = None) -> Message:
    """With a real offer, it also shows how news of one looks. It says that it is no news."""
    title, body = f"TCG MA: {WORDS[language]['test']}", getattr(TEST_BODY, language)
    embeds = (discord.example(example, language),) if example else ()
    return Message(title, body, SITE, embeds)


Sender = Callable[[Message], list[str] | None]  # gives the ids of the messages, when it knows


def configured(env: Mapping[str, str], client: httpx.Client) -> dict[str, Sender]:
    """A sender for each channel whose secrets are all present."""

    def has(*names: str) -> bool:
        return all(env.get(name, "").strip() for name in names)

    senders: dict[str, Sender] = {}
    if has("TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"):
        senders["telegram"] = lambda m: _telegram(client, env, m)
    if has("DISCORD_WEBHOOK_URL"):
        senders["discord"] = lambda m: _discord(client, env, m)
    if has("EMAIL_ADDRESS", "EMAIL_PASSWORD"):
        senders["email"] = lambda m: _email(env, m)
    if has("WEB_PUSH"):
        senders["web_push"] = lambda m: _web_push(env, m)
    return senders


def _post(client: httpx.Client, url: str, body: dict) -> httpx.Response:
    """Tries again when the service is busy or down. After that the message waits a whole pass.
    Without an answer it may have arrived, so it is sent once more and then never again."""
    unanswered = 0
    for wait in (*WAITS, None):
        try:
            response = client.post(url, json=body)
        except httpx.InvalidURL as error:
            raise AlertError(f"could not connect ({type(error).__name__})") from None
        except (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout) as error:
            problem = f"could not connect ({type(error).__name__})"
        except httpx.HTTPError as error:
            problem = f"no answer ({type(error).__name__})"
            unanswered += 1
            if unanswered == 2:
                break
        else:
            if response.status_code < 400:
                return response
            problem = f"the service answered {response.status_code}"
            if response.status_code == 429:
                wait = wait and _asked_to_wait(response, wait)
            elif response.status_code < 500:
                break
        if wait is None:
            break
        clock.sleep(wait)
    raise AlertError(problem, EVERYTHING if unanswered == 2 else 0)


def _asked_to_wait(response: httpx.Response, usual: float) -> float | None:
    """Telegram and Discord say how many seconds to wait. A long wait is left to the next pass."""
    try:
        said = response.json()
        seconds = float(said.get("retry_after") or said["parameters"]["retry_after"])
    except (ValueError, KeyError, TypeError, AttributeError):
        return usual
    return max(seconds, usual) if seconds <= LONGEST_WAIT else None


def _telegram(client: httpx.Client, env: Mapping[str, str], message: Message) -> None:
    text = "\n".join(filter(None, (message.title, message.body)))
    _post(
        client,
        f"https://api.telegram.org/bot{env['TELEGRAM_BOT_TOKEN'].strip()}/sendMessage",
        {
            "chat_id": env["TELEGRAM_CHAT_ID"].strip(),
            "text": f"{text[:3500]}\n\n{message.url}",
            "link_preview_options": {"is_disabled": True},
        },
    )


def _discord(client: httpx.Client, env: Mapping[str, str], message: Message) -> list[str]:
    plain = {"title": message.title[:250], "description": message.body[:3500], "url": message.url}
    return post_discord(client, env, message.embeds or [plain])


def post_discord(client: httpx.Client, env: Mapping[str, str], embeds: Iterable[dict]) -> list[str]:
    """Gives the ids of the messages. Discord confirms one that it saved only when asked to wait."""
    url = env.get("DISCORD_WEBHOOK_URL", "").strip()
    if not url.startswith(("https://discord.com/api/webhooks/", "https://discordapp.com/api/")):
        raise AlertError("DISCORD_WEBHOOK_URL is not a Discord webhook address")
    waiting = str(httpx.URL(url).copy_merge_params({"wait": "true"}))
    ids: list[str] = []
    arrived = 0
    for part in discord.parts(embeds):
        try:
            answer = _post(client, waiting, discord.message(part))
        except AlertError as error:
            error.settled = arrived + min(error.settled, len(part))
            error.arrived, error.ids = arrived, ids
            raise
        arrived += len(part)
        ids += _id_of(answer)
    return ids


def _id_of(answer: httpx.Response) -> list[str]:
    try:
        return [str(answer.json()["id"])]
    except (ValueError, KeyError, TypeError):
        return []


def _email(env: Mapping[str, str], message: Message) -> None:
    address = env["EMAIL_ADDRESS"].strip()
    mail = EmailMessage()
    mail["From"] = address
    mail["To"] = env.get("EMAIL_TO", "").strip() or address
    mail["Subject"] = " ".join(message.title.split())
    mail.set_content("\n\n".join(filter(None, (message.title, message.body, message.url))))
    host = env.get("EMAIL_SMTP_HOST", "").strip() or "smtp.gmail.com"
    try:
        with smtplib.SMTP_SSL(host, 465, timeout=20) as server:
            # Google shows app passwords in groups of four with spaces between them.
            server.login(address, env["EMAIL_PASSWORD"].replace(" ", "").strip())
            server.send_message(mail)
    except smtplib.SMTPAuthenticationError:
        raise AlertError("the mail server refused the address or the password") from None
    except (OSError, smtplib.SMTPException) as error:
        raise AlertError(f"could not send the mail ({type(error).__name__})") from None


def _web_push(env: Mapping[str, str], message: Message) -> None:
    """WEB_PUSH holds one line per device, each made by the site on that device."""
    lines = [line for line in env["WEB_PUSH"].splitlines() if line.strip()]
    data = json.dumps(
        {"title": message.title, "body": message.body[:QUOTE_LIMIT], "url": message.url}
    )
    problems = []
    for number, line in enumerate(lines, 1):
        try:
            device = json.loads(line)
            webpush(
                subscription_info=device["subscription"],
                data=data,
                vapid_private_key=device["key"],
                vapid_claims={"sub": SITE_ORIGIN},
                ttl=86_400,
                timeout=20,
            )
        except (ValueError, KeyError, TypeError):
            problems.append(f"line {number} of WEB_PUSH is not valid")
        except WebPushException as error:
            status = error.response.status_code if error.response is not None else None
            gone = status in (404, 410)
            reason = "is no longer subscribed" if gone else f"was refused ({status or 'no answer'})"
            problems.append(f"device {number} {reason}")
        except Exception as error:
            problems.append(f"device {number} failed ({type(error).__name__})")
    if len(problems) == len(lines):
        raise AlertError("; ".join(problems))
    for problem in problems:  # Another device got it, so sending again would only repeat it.
        log.warning("web push: %s", problem)


def answer_telegram_newcomers(env: Mapping[str, str], client: httpx.Client) -> bool:
    """Before a chat id is set, tell each private chat that wrote to the bot its own id."""
    token = env.get("TELEGRAM_BOT_TOKEN", "").strip()
    if not token or env.get("TELEGRAM_CHAT_ID", "").strip():
        return False
    base = f"https://api.telegram.org/bot{token}"
    updates = _post(client, f"{base}/getUpdates", {"allowed_updates": ["message"]}).json()
    chats = {
        update["message"]["chat"]["id"]
        for update in updates.get("result", [])
        if update.get("message", {}).get("chat", {}).get("type") == "private"
    }
    for chat in chats:
        text = f"TELEGRAM_CHAT_ID\n{chat}"
        _post(client, f"{base}/sendMessage", {"chat_id": chat, "text": text})
    if not chats:
        # A bot's name is public. It shows whether the token is of the bot that was opened.
        name = _post(client, f"{base}/getMe", {}).json().get("result", {}).get("username")
        raise AlertError(f"nobody wrote to the bot of this token, @{name}, in the last day")
    return True


# ---------- Delivery ----------


@dataclass
class Outcome:
    """What became of one channel in one pass."""

    pending: list[str] = field(default_factory=list)
    sent: int = 0
    error: str | None = None
    ids: list[str] = field(default_factory=list)  # of Discord's messages


def told(send: Sender, message: Message, items: list[str]) -> Outcome:
    """Sends news of these ids, in the message's order. What surely arrived, or may have, does not
    stay pending."""
    try:
        return Outcome(sent=len(items), ids=send(message) or [])
    except AlertError as error:
        sent = min(error.arrived, len(items))
        return Outcome(items[error.settled :], sent, str(error), error.ids)


def deliver(
    channel: str,
    send: Sender,
    items: list[Item],
    settings: Settings,
    quotes: Mapping[str, str],
    rates: Callable[[], Rates],
    now: datetime,
    cards: Mapping[str, dict] | None = None,
) -> Outcome:
    """Send what fits the rules. What must wait, or failed, stays pending."""
    wanted = [i for i in items if any(fits(i, r, channel, rates) for r in settings.rules)]
    held: list[Item] = []
    if settings.quiet and settings.quiet.covers(now):
        held = [i for i in wanted if i.priority > 1 or not settings.quiet.urgent_passes]
        wanted = [i for i in wanted if i not in held]
    if not wanted:
        return Outcome(pending=[i.id for i in held])
    wanted.sort(key=lambda i: i.priority)
    outcome = told(send, compose(wanted, settings.language, quotes, cards), [i.id for i in wanted])
    left = {*outcome.pending, *(i.id for i in held)}
    outcome.pending = [i.id for i in items if i.id in left]
    return outcome


def environment() -> dict[str, str]:
    return dict(os.environ)
