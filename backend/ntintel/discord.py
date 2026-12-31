"""News as Discord shows it: one embed for each item, with the offer's card where there is one.

The words, icons and pictures are the Telegram bot's (frontend/telegram), so both look alike."""

import re
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass
from datetime import datetime
from typing import Any
from urllib.parse import quote
from zoneinfo import ZoneInfo

from ntintel.connectors import OPEN, is_reopening
from ntintel.games import HOME, ROOT
from ntintel.items import UNITS, UNSTATED, Item, money
from ntintel.outbox import SITE, Event, full_title

NAME, ICON = "TCG MA", f"{HOME}icon-512.png"
PICTURES = ROOT / "frontend" / "public" / "bot"  # drawn for the bot, and published with the site
ISRAEL = ZoneInfo("Asia/Jerusalem")
MOST = 10  # embeds, by Discord's own limit
LARGE = 8  # with more cards than this in one message the pictures become small
LONGEST = 5800  # characters of all embeds in one message. Discord allows 6,000
TEXT = 1000
WAITING = 6
ALSO = 8
FAR_ABOVE = 50  # percent over the reference. The bot marks it from here too
GREEN, AMBER, ORANGE, BLUE = 0x2ECC71, 0xF1C40F, 0xE67E22, 0x3498DB
GOLD, RED, GREY = 0xC9A227, 0xE74C3C, 0x95A5A6
STYLES = {  # an icon, and a colour for what has no price
    "opportunity": ("🔥", GREEN),
    "good_price": ("💎", GREEN),
    "box_offer": ("🛡", BLUE),
    "case_offer": ("📦", BLUE),
    "restock": ("🔄", BLUE),
    "preorder_open": ("📝", BLUE),
    "price_down": ("📉", BLUE),
    "official_update": ("🏛", GOLD),
    "new_product": ("🆕", GOLD),
    "msrp_published": ("🏛", GOLD),
    "msrp_changed": ("🏛", GOLD),
    "health": ("🩺", RED),
}
WORDS = {
    "en": {
        "ja": "Japanese",
        "fr": "French",
        "unstated": UNSTATED.en,
        "en": "English",
        "none": "No price shown yet",
        "deposit": "deposit only",
        "restock": "Back in stock",
        "new_preorder": "Pre-order opened",
        "reopened": "Pre-order open again",
        "price_drop": "Price drop",
        "price_rise": "Price rise",
        "good_price": "Good price",
        "hot": "Hot deal",
        "new": "New offer",
        "test": "🧪 *A test, not news. The offer is real.*",
        "below": "{n}% below {what}",
        "at": "At {what}",
        "above": "{n}% above {what}",
        "official": "the official price",
        "estimate": "our estimate",
        "shop": "🏪 Store",
        "credibility": "🛡 Credibility",
        "unrated": "No score yet",
        "ships": "🚚 Shipping",
        "israel": "Israel",
        "usa": "USA",
        "preorder": "Pre-order open",
        "in_stock": "In stock",
        "sold_out": "Sold out",
        "interest_list": "Waiting list open",
        "announced": "Announced, not open yet",
        "also": "More",
        "closes": "Orders close {day}",
        "checked": "Checked {when}",
        "proof": "Details",
        "unknown": "not stated",
        "now": "🟢 Open now at reliable stores",
        "now_text": "Open for orders when last read, at the time on each card. Not news."
        " Stores with a credibility score of 70 and above. ❔ means that shipping"
        " there is not confirmed.",
        "now_none": "Right now no reliable store that ships to Israel or the USA has a box or a"
        " case open.",
        "round": "🕐 Round-up, {at}",
        "round_read": "{n} pages were read since {since}, and {failed} did not answer.",
        "round_read_first": "{n} pages were read in this pass, and {failed} did not answer.",
        "round_quiet": "Nothing new at stores scored 70 and above.",
        "round_news": "🆕 What is new",
        "round_missed": "🆕 Not sent before, and still of use",
        "round_more": "and {n} more",
        "round_open": "🟢 Open now",
        "round_blisters": "🏴‍☠️ One Piece, blisters only",
        "round_blisters_none": "None is open at a reliable store that may ship to you."
        " {n} are watched.",
        "round_blisters_waiting": "{n} more are sold out and watched.",
        "waiting": "⏳ Sold out, and watched",
        "waiting_text": "A message comes here when one of them opens again:",
    },
    "he": {
        "ja": "יפנית",
        "fr": "צרפתית",
        "unstated": UNSTATED.he,
        "en": "אנגלית",
        "none": "עוד לא מוצג מחיר",
        "deposit": "מקדמה בלבד",
        "restock": "חזר למלאי",
        "new_preorder": "נפתחה הזמנה מוקדמת",
        "reopened": "שוב פתוח להזמנה מוקדמת",
        "price_drop": "ירידת מחיר",
        "price_rise": "עליית מחיר",
        "good_price": "מחיר טוב",
        "hot": "הזדמנות חמה",
        "new": "הצעה חדשה",
        "test": "🧪 *הודעת בדיקה, לא חידוש. ההצעה אמיתית.*",
        "below": "{n}% מתחת ל{what}",
        "at": "כמו {what}",
        "above": "{n}% מעל {what}",
        "official": "המחיר הרשמי",
        "estimate": "האומדן שלנו",
        "shop": "🏪 חנות",
        "credibility": "🛡 אמינות",
        "unrated": "אין עדיין ציון",
        "ships": "🚚 משלוח",
        "israel": "ישראל",
        "usa": "ארה״ב",
        "preorder": "הזמנה מוקדמת פתוחה",
        "in_stock": "במלאי",
        "sold_out": "אזל",
        "interest_list": "רשימת המתנה פתוחה",
        "announced": "הוכרז, עוד לא נפתח",
        "also": "עוד עדכונים",
        "closes": "ההזמנות נסגרות ב-{day}",
        "checked": "נבדק {when}",
        "proof": "פרטים",
        "unknown": "לא צוין",
        "now": "🟢 פתוח עכשיו בחנויות אמינות",
        "now_text": "מה שהיה פתוח להזמנה בבדיקה האחרונה, והשעה רשומה בכל כרטיס. לא חדשות."
        " רק חנויות עם ציון אמינות 70 ומעלה. ❔ פירושו שהמשלוח ליעד הזה לא אומת.",
        "now_none": "כרגע אין בוקס או קייס פתוח בחנות אמינה ששולחת לישראל או לארה״ב.",
        "round": "🕐 סיכום {at}",
        "round_read": "נקראו {n} עמודים מאז {since}, ו-{failed} לא נענו.",
        "round_read_first": "נקראו {n} עמודים בסבב הזה, ו-{failed} לא נענו.",
        "round_quiet": "אין שום דבר חדש בחנויות עם ציון 70 ומעלה.",
        "round_news": "🆕 מה חדש",
        "round_missed": "🆕 עוד לא נשלח, ועדיין רלוונטי",
        "round_more": "ועוד {n}",
        "round_open": "🟢 פתוח עכשיו",
        "round_blisters": "🏴‍☠️ One Piece, רק בליסטרים",
        "round_blisters_none": "אין כרגע בליסטר פתוח בחנות אמינה שאולי שולחת אליך."
        " {n} נמצאים במעקב.",
        "round_blisters_waiting": "עוד {n} אזלו ונמצאים במעקב.",
        "waiting": "⏳ אזלו, ונמצאים במעקב",
        "waiting_text": "תגיע לכאן הודעה כשאחד מהם ייפתח שוב:",
    },
}
SHIPS = {"confirmed": "✅", "yes": "✅", "no": "❌"}  # any other answer: nobody knows yet
CATEGORIES = {
    "super_hot": ("🔥", GREEN),
    "hot_deal": ("⚡", GREEN),
    "shipmycards_deal": ("📮", GREEN),
    "good_price": ("💎", GREEN),
    "sealed_case": ("📦", BLUE),
    "new_preorder": ("📝", BLUE),
    "restock": ("🔄", BLUE),
    "price_drop": ("📉", BLUE),
    "new_product": ("🆕", BLUE),
    "official": ("🏛", GOLD),
    "deadline": ("⏰", AMBER),
    "new_supplier": ("🏪", BLUE),
    "shipping_update": ("🚚", BLUE),
    "social": ("📰", GOLD),
    "health": ("🩺", RED),
}
HAPPENED = {  # what a card says of its category. Any other says its title
    **{c: "hot" for c in ("super_hot", "hot_deal", "shipmycards_deal")},
    **{c: "new" for c in ("new_product", "sealed_case", "wholesale")},
    **{c: c for c in ("restock", "new_preorder", "price_drop", "price_rise", "good_price")},
}
Card = Mapping[str, Any]
Embed = dict[str, Any]


def size(embed: Embed) -> int:
    """What Discord counts of an embed against its limit for one message."""
    texts = [embed.get("title"), embed.get("description")]
    texts += [embed.get("author", {}).get("name"), embed.get("footer", {}).get("text")]
    texts += [text for f in embed.get("fields", []) for text in (f["name"], f["value"])]
    return sum(len(t) for t in texts if t)


def parts(embeds: Iterable[Embed]) -> list[list[Embed]]:
    """As many messages as their number and length ask for."""
    found: list[list[Embed]] = [[]]
    for one in embeds:
        full = len(found[-1]) == MOST or sum(map(size, found[-1])) + size(one) > LONGEST
        if found[-1] and full:
            found.append([])
        found[-1].append(one)
    return found


def message(embeds: Iterable[Embed]) -> dict[str, Any]:
    """Under the app's own name and icon. Outside text must not be able to call @everyone."""
    return {
        "username": NAME,
        "avatar_url": ICON,
        "embeds": [*embeds],
        "allowed_mentions": {"parse": []},
    }


def embed(
    item: Item,
    card: Card | None,
    language: str,
    more: Callable[[Item], list[str]],
    large: bool = True,
) -> Embed:
    icon, colour = STYLES.get(item.kind, ("📰", GREY))
    title = getattr(item.title, language)
    if card:
        said, _, rest = title.partition(": ")
        was = item.previous_price_minor
        return offer(card, language, said if rest else "", was and str(was), large)
    return {
        "title": _side(f"{icon} {title}", language)[:250],
        "url": item.url,
        "color": colour,
        "description": "\n".join(more(item))[:TEXT],
        "timestamp": item.found_at.isoformat(),
        "footer": {"text": NAME, "icon_url": ICON},
    }


def event(news: Event, language: str, large: bool = True) -> Embed:
    """One thing of the queue, as the bot sends it to Telegram."""
    icon, colour = CATEGORIES.get(news.category, ("🔔", GREY))
    title = getattr(news.title, language)
    words = WORDS[language]
    if news.card:
        before = next((c.before for c in news.changes if c.field == "price"), None)
        said = words[HAPPENED[news.category]] if news.category in HAPPENED else plain(title)
        if news.category == "new_preorder" and any(
            c.field == "state" and is_reopening(c.before, c.after) for c in news.changes
        ):
            said = words["reopened"]
        shown = offer(news.card, language, said, before, large)
    else:
        shown = {
            "title": _side(f"{icon} {title}", language)[:250],
            "url": news.url,
            "color": colour,
            "description": getattr(news.details, language)[:TEXT] if news.details else "",
            "footer": {"text": NAME, "icon_url": ICON},
        }
        if news.supplier:
            fields = _shop(news.supplier, news.supplier, WORDS[language])
            shown["fields"] = _shown(fields, language)
    if news.also:
        more = [
            f"• [{plain(getattr(a.title, language))}]({_escaped(a.url, whole=True)})"
            for a in news.also[:ALSO]
        ]
        if (left := len(news.also) - ALSO) > 0:
            more.append(f"[{words['round_more'].format(n=left)}]({SITE}#/changes)")
        text = "\n".join([f"**{words['also']}**", *more])
        shown["description"] = f"{shown['description']}\n\n{_sides(text, language)}".strip()
    return shown | {"timestamp": news.at.isoformat()}


def offer(
    card: Card, language: str, said: str, was: str | None = None, large: bool = True
) -> Embed:
    """In few lines, as the owner asked on 25 December 2026: shop and what happened, product,
    price, credibility and shipping. `was` is a price as the monitoring writes it."""
    words, product, shop = WORDS[language], card["product"], card["supplier"]
    unit, bought = UNITS.get(product["unit"] or ""), card["purchase"]
    state = bought["state"]
    mark = "🟢" if state in OPEN else "🔴" if state == "sold_out" else "🟡"
    # What happened often tells the state already.
    same = {
        "in_stock": (words["restock"],),
        "preorder": (words["new_preorder"], words["reopened"]),
    }.get(state, ())
    status = [said, words.get(state, words["unknown"]) if said not in same else ""]
    name = (language == "he" and product.get("name_he")) or product["name"]
    # The name of a pack says its kind, which stands before it already.
    name = re.sub("^(Booster Pack|Blister) ", "", name) if unit else name
    kind = getattr(unit, language) if unit else None
    game = "One Piece" if card.get("game") == "one-piece" else None
    name = plain(" · ".join(filter(None, (game, kind, name))))
    lines = [
        f"[{name}]({_escaped(card['url'], whole=True)})",
        *_price(card, words, was),
        f"⏳ {words['closes'].format(day=_day(bought['deadline']))}"
        if bought["deadline"]
        else None,
        _trust(card, words),
    ]
    read, foot = card["verification"]["verified_at"], NAME
    if read:
        foot += f" · {words['checked'].format(when=_clock(read))}"
    # A flag counts as a Latin letter, so each part is kept apart, or it ends on the wrong side.
    seller = f"{_ltr(_flag(shop['country'])) or '🏪'} {_ltr(plain(shop['name']))}"
    title = f"{seller} · {mark} {' / '.join(filter(None, status))}"
    shown: Embed = {
        "title": _side(title, language)[:250],
        "url": card["url"],
        "color": _quality(card["price"]),
        "description": _sides("\n".join(filter(None, lines)), language),
        "footer": {"text": _side(foot, language), "icon_url": ICON},
    }
    if picture := _picture(product):
        shown["image" if large else "thumbnail"] = {"url": picture}
    return shown


def example(card: Card, language: str) -> Embed:
    shown = offer(card, language, "")
    test = _side(WORDS[language]["test"], language)
    return shown | {"description": f"{test}\n{shown['description']}"}


def _price(card: Card, words: Mapping[str, str], was: str | None) -> list[str]:
    price, product = card["price"], card["product"]
    now = money(price["minor"], price["currency"])
    own, ils = _ltr(now), None if price["ils"] is None else _ltr(f"₪{price['ils']:,}")
    code = f"`{product['code']}`" if product["code"] else None
    parts = [
        f"**{ils or own}**" if now else words["none"],
        own if ils else None,
        words["deposit"] if price["kind"] == "deposit" else None,
        " ".join(filter(None, (code, _edition(product, words)))),
    ]
    lines = [f"💰 {' · '.join(filter(None, parts))}"]
    if now is None:
        return lines
    before = money(int(was), price["currency"]) if was and was.isdigit() else was
    if before and before != now:
        # The mark shows the way only when both prices are in one currency.
        up = _amount(before) < _amount(now) and before[:3] == now[:3]
        lines.append(f"{'📈' if up else '📉'} {_ltr(f'{before} → {now}')}")
    if price["reference"] and price["premium"] is not None:
        n = round(price["premium"])
        what = words["estimate" if price["reference"]["kind"] == "estimate" else "official"]
        said = words["above" if n > 0 else "below" if n else "at"].format(n=abs(n), what=what)
        lines.append(f"{'🔴' if n >= FAR_ABOVE else '🎯'} {said}")
    return lines


def _amount(price: str) -> float:
    return float(re.sub(r"[^\d.]", "", price) or 0)


def _ships(shipping: Card, words: Mapping[str, str]) -> list[str]:
    return [f"{words[to]} {SHIPS.get(shipping[to], '❔')}" for to in ("israel", "usa")]


def _shop(shop: Card, shipping: Card, words: Mapping[str, str]) -> list[tuple[str, str]]:
    score = shop["credibility"]
    rated = words["unrated"] if score is None else f"{meter(score)}\n**{_ltr(f'{score}/100')}**"
    return [
        (words["shop"], f"**{plain(shop['name'])}** {_flag(shop['country'])}".strip()),
        (words["credibility"], rated),
        (words["ships"], "\n".join(_ships(shipping, words))),
    ]


def _shown(fields: list[tuple[str, str]], language: str) -> list[dict[str, Any]]:
    return [{"name": n, "value": _sides(v, language), "inline": True} for n, v in fields]


def _trust(card: Card, words: Mapping[str, str]) -> str:
    score = card["supplier"]["credibility"]
    rated = words["unrated"] if score is None else _ltr(f"{score}/100")
    site = f"{HOME}one-piece/" if card.get("game") == "one-piece" else HOME
    proof = f"{site}#/opportunities?id={_escaped(card['id'])}"
    ships = " ".join(_ships(card["shipping"], words))
    return f"🛡 {rated} · 🚚 {ships} · [{words['proof']}]({_escaped(proof, whole=True)})"


def _day(date: str) -> str:
    return f"{datetime.fromisoformat(date):%d.%m}"


def _escaped(text: str, whole: bool = False) -> str:
    return quote(text, safe=":/?#&=%+,;@!~." if whole else "")


def _edition(product: Card, words: Mapping[str, str]) -> str:
    name = words[product["language"]]
    return name if product.get("language_stated", True) else f"{name} ({words['unstated']})"


def _quality(price: Card) -> int:
    premium = price["premium"]
    if price["minor"] is None or premium is None:
        return BLUE
    return GREEN if premium <= 10 else AMBER if premium <= 50 else ORANGE


def open_now(offers: list[Card], waiting: list[Card], language: str, now: datetime) -> list[Embed]:
    """A look at what is open, sent when somebody asks for it. Its head says that it is no news."""
    words = WORDS[language]
    head: Embed = {
        "title": _side(words["now"], language),
        "url": f"{SITE}#/prices",
        "color": GREEN if offers else GREY,
        "description": _side(words["now_text" if offers else "now_none"], language),
        "timestamp": now.isoformat(),
        "footer": {"text": NAME, "icon_url": ICON},
    }
    shown = [offer(c, language, "", None, len(offers) <= LARGE) for c in offers]
    if not waiting:
        return [head, *shown]
    lines = [words["waiting_text"], *(_line(card, language) for card in waiting[:WAITING])]
    return [
        head,
        *shown,
        {
            "title": _side(words["waiting"], language),
            "color": GREY,
            "description": "\n".join(_side(line, language) for line in lines),
        },
    ]


def _line(card: Card, language: str, ships: bool = False) -> str:
    price, unit = card["price"], UNITS.get(card["product"]["unit"] or "")
    cost = _ltr(f"₪{price['ils']:,}") if price["ils"] is not None else WORDS[language]["none"]
    shop = f"[{plain(card['supplier']['name'])}]({_escaped(card['url'], whole=True)})"
    kind = f"{getattr(unit, language) if unit else ''} {card['product']['code'] or ''}".strip()
    kind = " ".join(filter(None, (kind, _edition(card["product"], WORDS[language]))))
    if price["kind"] == "deposit":
        cost = f"{cost} ({WORDS[language]['deposit']})"
    parts = [f"• {kind}", shop, f"**{cost}**", f"🛡 {card['supplier']['credibility']}"]
    if ships:
        to = card["shipping"]["israel"]
        parts.append(f"🚚 {WORDS[language]['israel']} {SHIPS.get(to, '❔')}")
        parts.append(WORDS[language]["checked"].format(when=_clock(_read(card))))
    # Without the marks the names and prices, which are Latin, would run in the wrong order.
    return ("\u200f · \u200f" if language == "he" else " · ").join(parts)


def _read(card: Card) -> str:
    return card["verification"]["verified_at"]


@dataclass(frozen=True)
class Roundup:
    """What the channel hears every three hours, so that silence is never a riddle."""

    at: datetime
    since: datetime
    read: int
    failed: int
    news: list[Event]
    open: list[Card]
    blisters: list[Card]  # One Piece, open
    blisters_waiting: int
    first: bool = False  # it also tells what came before pushes were widened


def roundup(told: Roundup, language: str) -> Embed:
    words = WORDS[language]
    since = f"{told.since.astimezone(ISRAEL):%H:%M}"
    read = words["round_read_first" if told.first else "round_read"]
    parts = [[read.format(n=told.read, failed=told.failed, since=since)]]
    if told.news:
        parts.append([f"**{words['round_missed' if told.first else 'round_news']}**"])
        for news in told.news[:ALSO]:
            title = plain(getattr(full_title(news), language))
            when = f"{news.at.astimezone(ISRAEL):%H:%M}"
            parts[-1].append(f"• {when} [{title}]({_escaped(news.url, whole=True)})")
        if (left := len(told.news) - ALSO) > 0:
            parts[-1].append(words["round_more"].format(n=left))
    else:
        parts[0].append(words["round_quiet"])
    if told.open:
        parts.append([f"**{words['round_open']}**"])
        parts[-1] += [_line(c, language, ships=True) for c in told.open]
    else:
        parts.append([words["now_none"]])
    parts.append([f"**{words['round_blisters']}**"])
    parts[-1] += [_line(c, language, ships=True) for c in told.blisters]
    said = "round_blisters_waiting" if told.blisters else "round_blisters_none"
    parts[-1].append(words[said].format(n=told.blisters_waiting))
    return {
        "title": _side(words["round"].format(at=f"{told.at.astimezone(ISRAEL):%H:%M}"), language),
        "url": HOME,
        "color": GREEN if told.news else GREY,
        "description": _sides("\n\n".join("\n".join(p) for p in parts), language),
        "footer": {"text": NAME, "icon_url": ICON},
        "timestamp": told.at.isoformat(),
    }


def meter(score: int) -> str:
    """Ten steps, as the bot draws them."""
    full = (score + 5) // 10
    return "▰" * full + "▱" * (10 - full)


def _picture(product: Card) -> str | None:
    for name in (f"{product['id']}-{product['unit']}", product["id"]):
        if (PICTURES / f"{name}.jpg").is_file():
            # Discord keeps a picture by its address: raise the number when they are drawn again.
            return f"{HOME}bot/{name}.jpg?v=3"
    return None


def _flag(country: str | None) -> str:
    if not country or len(country) != 2 or not country.isalpha():
        return ""
    return "".join(chr(0x1F1E6 + ord(c) - ord("A")) for c in country.upper())


def _clock(at: str) -> str:
    return f"{datetime.fromisoformat(at).astimezone(ISRAEL):%d.%m %H:%M}"


def plain(name: str | None) -> str:
    """A shop's name must not become a link or a format of Discord's."""
    return "".join(c for c in name or "" if c not in "[]()*_~`|<>#")


def _ltr(text: str | None) -> str | None:
    """Keeps a number and its sign together inside a Hebrew line."""
    return f"\u2066{text}\u2069" if text else None


def _sides(text: str, language: str) -> str:
    return "\n".join(_side(line, language) for line in text.split("\n"))


def _side(line: str, language: str) -> str:
    """Discord takes the side of a line from its first letter, which may be a shop's or a code's."""
    if language != "he" or not line:
        return line
    mark, _, rest = line.partition(" ")
    # A heading's mark must stay first.
    return f"{mark} \u200f{rest}" if mark.strip("#") == "" and rest else f"\u200f{line}"
