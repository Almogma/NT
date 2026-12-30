"""Posts that may be read automatically: feeds of news sites, and followed Discord channels.

Headlines and posts are their writers' words. They go into the owner's messages, never into a file.
A post the owner forwards to the Telegram bot is read by frontend/telegram/post.ts.
"""

import re
from dataclasses import dataclass
from datetime import UTC, datetime
from urllib.parse import urlsplit
from xml.etree import ElementTree

import httpx

from ntintel.connectors import Unreadable
from ntintel.items import Text

# ---------- News feeds ----------


@dataclass(frozen=True)
class Article:
    url: str
    title: str


# What a buyer wants to hear of, and our own words for it. The first match names the article.
SUBJECTS = {
    "preorder": (
        r"pre-?orders?|reservations?|pré-?commandes?|vorbestell\w*|予約|預購",
        Text(en="pre-orders", he="הזמנות מוקדמות"),
    ),
    "restock": (
        r"restock\w*|back in stock|reprint\w*|再販",
        Text(en="stock returning", he="חזרה למלאי"),
    ),
    "allocation": (
        r"allocations?|shortages?|wholesal\w*|distribut(?:or|ion)s?|großhandel",
        Text(en="supply to shops", he="הקצאות ואספקה לחנויות"),
    ),
    "price": (
        r"prices?|pricing|msrp|preis\w*|prix|価格",
        Text(en="prices", he="מחירים"),
    ),
    "release": (
        r"release\w*|launch\w*|boosters?|starter (?:decks?|sets?)|発売",
        Text(en="a release or a product", he="יציאה לשוק או מוצר"),
    ),
}


def read_feed(xml: str, base_url: str) -> list[Article]:
    """The articles of an RSS feed, newest first as the site orders them."""
    try:
        root = ElementTree.fromstring(xml)
    except ElementTree.ParseError as error:
        raise Unreadable("the feed is not valid XML") from error
    host = urlsplit(base_url).hostname
    found = []
    for item in root.iter("item"):
        url = (item.findtext("link") or "").strip()
        title = " ".join((item.findtext("title") or "").split())
        parts = urlsplit(url)
        if title and parts.scheme == "https" and parts.hostname == host:
            found.append(Article(url, title))
    if not found:
        raise Unreadable("the feed lists no articles")
    return found


def subject(title: str) -> str | None:
    """Why a buyer would open the article. None for card analysis, events and the like."""
    return next((s for s, (words, _) in SUBJECTS.items() if _has(words, title)), None)


# How a shop itself says that something can be ordered.
SELLING = (
    r"in stock|available|now live|on sale|just (?:landed|arrived|dropped)|order now"
    r"|(?:wieder )?(?:verfügbar|auf lager|lieferbar)|jetzt bestellen"
    r"|disponibles?|en stock|de retour|disponibil[ei]|i lager"
)
NOT_NOW = (
    r"(?:not|no longer|nicht(?: mehr)?|plus|non|pas) (?:yet |encore |più )?"
    r"(?:in stock|available|verfügbar|auf lager|lieferbar|disponib\w+)"
    r"|sold out|ausverkauft|épuisée?s?|esaurit[oiae]"
)


def sells(text: str) -> bool:
    """Whether a shop's announcement speaks of orders or stock that are open, in any of its lines
    that does not say the opposite: one product may be sold out where another opens."""
    lines = [line for line in re.split(r"[\n.!?]+\s", text) if not _has(NOT_NOW, line)]
    return any(subject(x) in ("preorder", "restock") or _has(SELLING, x) for x in lines)


def _has(words: str, text: str) -> bool:
    return re.search(rf"(?<![a-z])(?:{words})(?![a-z])", text, re.IGNORECASE) is not None


# ---------- Discord ----------


@dataclass(frozen=True)
class Followed:
    """An announcement that Discord copied into the owner's own server."""

    id: str
    url: str
    server: str
    text: str
    guild: str = ""  # Discord's number of the server it came from


CROSSPOST = 1 << 1  # the message flag that marks a copy from a followed channel
DISCORD = "https://discord.com/api/v10"


def posted_at(message: str) -> datetime:
    """Discord's message numbers begin with the time, in milliseconds since 2015."""
    return datetime.fromtimestamp(((int(message) >> 22) + 1_420_070_400_000) / 1000, UTC)


class DiscordError(Exception):
    pass


def followed_posts(client: httpx.Client, token: str, channel: str, after: str | None):
    """New announcements in the owner's channel, oldest first, and the last message id seen.

    The first call only finds where to start.
    """
    if not channel.isdecimal():
        raise DiscordError("DISCORD_READ_CHANNEL must be the channel's number")
    params = {"after": after, "limit": "100"} if after else {"limit": "1"}
    try:
        response = client.get(
            f"{DISCORD}/channels/{channel}/messages",
            params=params,
            headers={"Authorization": f"Bot {token}"},
        )
        response.raise_for_status()
        rows = response.json()
    except httpx.HTTPStatusError as error:
        raise DiscordError(f"Discord answered {error.response.status_code}") from None
    except (httpx.HTTPError, ValueError) as error:
        raise DiscordError(f"could not read Discord ({type(error).__name__})") from None
    rows.sort(key=lambda row: int(row["id"]))
    last = rows[-1]["id"] if rows else after or "0"
    return [p for row in rows if (p := _followed(row))] if after else [], last


def _followed(row: dict) -> Followed | None:
    origin = row.get("message_reference") or {}
    if not row.get("flags", 0) & CROSSPOST or not origin.get("guild_id"):
        return None  # someone wrote it in the owner's own server
    parts = [row.get("content") or ""]
    for embed in row.get("embeds") or []:
        parts += [embed.get("title") or "", embed.get("description") or "", embed.get("url") or ""]
    where = "/".join(origin.get(k) or "" for k in ("guild_id", "channel_id", "message_id"))
    return Followed(
        id=row["id"],
        url=f"https://discord.com/channels/{where}",
        server=(row.get("author") or {}).get("name") or (row.get("author") or {})["username"],
        text="\n".join(part for part in parts if part),
        guild=str(origin["guild_id"]),
    )
