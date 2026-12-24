"""News as Discord shows it: one embed for each item, with the offer's card where there is one."""

from collections.abc import Callable, Mapping
from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

from ntintel.games import ROOT
from ntintel.items import Item, money

SITE = "https://almogma.github.io/NT/"
PICTURES = ROOT / "frontend" / "public" / "bot"  # drawn for the bot, and published with the site
ISRAEL = ZoneInfo("Asia/Jerusalem")
MOST = 10  # embeds, by Discord's own limit
TEXT = 380  # characters of a description, so that ten embeds stay under Discord's 6,000 together
GREEN, BLUE, GOLD, RED, GREY = 0x2ECC71, 0x3498DB, 0xF1C40F, 0xE74C3C, 0x95A5A6
COLOURS = {
    "opportunity": GREEN,
    "good_price": GREEN,
    "box_offer": BLUE,
    "case_offer": BLUE,
    "official_update": GOLD,
    "new_product": GOLD,
    "msrp_published": GOLD,
    "msrp_changed": GOLD,
    "health": RED,
}
WORDS = {
    "en": {
        "price": "Price",
        "deposit": "Deposit",
        "before": "was {price}",
        "reference": "Against {what}",
        "msrp": "the official price",
        "estimate": "our estimate",
        "shop": "Store",
        "unrated": "not scored",
        "score": "score {n}/100",
        "ships": "Shipping",
        "israel": "Israel",
        "usa": "USA",
        "state": "Status",
        "preorder": "Pre-order open",
        "in_stock": "In stock",
        "until": "until {day}",
        "read": "Last read",
        "links": "Links",
        "buy": "Product page",
        "more": "Details and proof",
        "unknown": "not stated",
    },
    "he": {
        "price": "מחיר",
        "deposit": "מקדמה",
        "before": "היה {price}",
        "reference": "מול {what}",
        "msrp": "המחיר הרשמי",
        "estimate": "ההערכה שלנו",
        "shop": "חנות",
        "unrated": "בלי ציון",
        "score": "ציון {n}/100",
        "ships": "משלוח",
        "israel": "ישראל",
        "usa": "ארה״ב",
        "state": "מצב",
        "preorder": "הזמנה מוקדמת פתוחה",
        "in_stock": "במלאי",
        "until": "עד {day}",
        "read": "נבדק לאחרונה",
        "links": "קישורים",
        "buy": "לעמוד המוצר בחנות",
        "more": "פרטים והוכחות",
        "unknown": "לא צוין",
    },
}
SHIPS = {"confirmed": "✅", "yes": "✅", "no": "❌"}  # any other answer: nobody knows yet


def embed(
    item: Item, card: Mapping[str, Any] | None, language: str, more: Callable[[Item], list[str]]
) -> dict[str, Any]:
    found = {
        "title": getattr(item.title, language)[:250],
        "url": item.url,
        "color": COLOURS.get(item.kind, GREY),
        "timestamp": item.found_at.isoformat(),
        "footer": {"text": "TCG MA"},
    }
    if not card:
        return found | {"description": "\n".join(more(item))[:TEXT]}
    found |= {"url": card["url"], "fields": _fields(item, card, WORDS[language])}
    if picture := _picture(card["product"]):
        found["thumbnail"] = {"url": picture}
    return found


def _fields(item: Item, card: Mapping[str, Any], words: Mapping[str, str]) -> list[dict[str, Any]]:
    price, shop, bought = card["price"], card["supplier"], card["purchase"]
    shown = _ltr(money(price["minor"], price["currency"]))
    cost = shown or words["unknown"]
    if shown and price["ils"] is not None:
        cost = f"**{_ltr(f'₪{price["ils"]:,}')}**\n{shown}"
    if was := _ltr(money(item.previous_price_minor, item.currency)):
        cost += f"\n{words['before'].format(price=was)}"
    fields = [(words["deposit" if price["kind"] == "deposit" else "price"], cost)]
    if price["reference"] and price["premium"] is not None:
        name = words["msrp" if price["reference"]["kind"] == "msrp" else "estimate"]
        fields.append((words["reference"].format(what=name), _ltr(f"{price['premium']:+.0f}%")))
    score = shop["credibility"]
    rated = words["unrated"] if score is None else words["score"].format(n=score)
    fields.append((words["shop"], f"{_plain(shop['name'])}\n{rated}"))
    ships = (f"{words[to]} {SHIPS.get(card['shipping'][to], '❔')}" for to in ("israel", "usa"))
    fields.append((words["ships"], "\n".join(ships)))
    state = words.get(bought["state"], words["unknown"])
    if bought["deadline"]:
        day = f"{datetime.fromisoformat(bought['deadline']):%d.%m}"
        state += f"\n{words['until'].format(day=day)}"
    fields.append((words["state"], state))
    if read := card["verification"]["verified_at"]:
        fields.append(
            (words["read"], f"{datetime.fromisoformat(read).astimezone(ISRAEL):%d.%m %H:%M}")
        )
    links = [_link(words["buy"], card["url"]), _link(words["more"], item.url)]
    return [
        *({"name": name, "value": value, "inline": True} for name, value in fields),
        {"name": words["links"], "value": " · ".join(links), "inline": False},
    ]


def _picture(product: Mapping[str, Any]) -> str | None:
    for name in (f"{product['id']}-{product['unit']}", product["id"]):
        if (PICTURES / f"{name}.jpg").is_file():
            return f"{SITE}bot/{name}.jpg"
    return None


def _link(text: str, url: str) -> str:
    return f"[{text}]({url.replace('(', '%28').replace(')', '%29')})"


def _plain(name: str | None) -> str:
    """A shop's name must not become a link or a format of Discord's."""
    return "".join(c for c in name or "" if c not in "[]()*_~`|<>")


def _ltr(text: str | None) -> str | None:
    """Keeps a number and its sign together inside a Hebrew line."""
    return f"\u2066{text}\u2069" if text else None
