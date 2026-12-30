"""One line of news, and its wording in English and Hebrew."""

from datetime import date
from typing import Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict

from ntintel.connectors import ZERO_DECIMAL
from ntintel.dataset import Language
from ntintel.msrp import AT

Kind = Literal[
    "preorder_open",
    "restock",
    "sold_out",
    "price_down",
    "price_up",
    "new_listing",
    "new_product",
    "official_update",
    "deadline",
    "new_supplier",
    "israel_shipping",  # in older files; now ships_israel_new
    "ships_israel_new",
    "shipmycards_confirmed",
    "shipping_cheaper",
    "route_new",
    "origin_changed",
    "shipping_lost",
    "msrp_published",
    "msrp_changed",
    "social_post",
    "source_problem",
    "opportunity",
    "good_price",  # a good price at a credible shop, by simpler rules than a hot offer's
    # At a credible shop: opened, back in stock, cheaper, or the shop became credible.
    "case_offer",
    "box_offer",  # only where it can reach Israel or a warehouse in the USA, as far as is known
    "opportunity_lost",
    "daily_report",
    "record_changed",
    "health",  # a part of the system stopped, or works again
]
LANGUAGES = ("en", "he")


class Text(BaseModel):
    en: str
    he: str


class Item(BaseModel):
    """Public: it may state facts and link to their source, but never quote a page."""

    model_config = ConfigDict(extra="ignore")  # an older version must be able to read newer files

    id: str
    kind: Kind
    title: Text
    url: str
    source: str  # the watch that found it, or "dataset"
    status: Literal["unverified", "corroborated", "verified"]
    priority: int  # 1 is the most urgent, 3 the least
    found_at: AwareDatetime
    ref: str | None = None  # the offer's id in opportunities.json
    product: str | None = None
    supplier: str | None = None
    unit: str | None = None
    language: Language | None = None
    country: str | None = None
    codes: list[str] = []
    state: str | None = None
    price_minor: int | None = None
    previous_price_minor: int | None = None
    currency: str | None = None
    due: date | None = None
    # Percent above Bandai's own price. On a new official price: that of the cheapest open listing.
    premium: float | None = None
    previous_premium: float | None = None
    wholesale: bool = False  # the supplier sells wholesale
    # What the ranking knows about the offer, for the owner's rules.
    tier: str | None = None
    score: int | None = None
    credibility: int | None = None
    reviews: int | None = None
    rating: float | None = None  # out of 5
    ships_to_israel: str | None = None
    paypal: bool | None = None
    quantity: int | None = None
    details: Text | None = None  # more lines for a message


UNITS = {
    "booster_pack": Text(en="booster pack", he="חבילת בוסטר"),
    "booster_box": Text(en="booster box", he="בוקס בוסטרים"),
    "booster_case": Text(en="sealed case", he="קייס סגור"),
    "starter_deck": Text(en="starter deck", he="חפיסת התחלה"),
    "starter_display": Text(en="starter deck display", he="מארז חפיסות התחלה"),
    "starter_case": Text(en="starter deck case", he="קייס חפיסות התחלה"),
    "starter_set": Text(en="starter set", he="ערכת התחלה"),
    "double_pack": Text(en="double pack", he="חבילה כפולה"),
    "blister": Text(en="blister", he="בליסטר"),
    "blister_case": Text(en="case of blisters", he="קייס בליסטרים"),
    "display": Text(en="double pack display", he="מארז חבילות כפולות"),
    "double_case": Text(en="double pack case", he="קייס חבילות כפולות"),
}

EDITIONS = {
    "en": Text(en="English", he="אנגלית"),
    "ja": Text(en="Japanese", he="יפנית"),
    "fr": Text(en="French", he="צרפתית"),
}
UNSTATED = Text(en="language not stated by the store", he="השפה לא כתובה בחנות")

CHANGES = {
    "preorder_open": Text(en="orders are open", he="ההזמנות נפתחו"),
    "restock": Text(en="available again", he="חזר למלאי"),
    "sold_out": Text(en="sold out", he="אזל"),
    "price_down": Text(en="price down", he="המחיר ירד"),
    "price_up": Text(en="price up", he="המחיר עלה"),
}


def in_language(title: Text, language: str, stated: bool = True) -> Text:
    """A title that names a product, with the language of its cards."""
    name = EDITIONS.get(language, Text(en=language, he=language))
    en, he = (
        (name.en, name.he)
        if stated
        else (f"{name.en} ({UNSTATED.en})", f"{name.he} ({UNSTATED.he})")
    )
    return Text(en=f"{title.en} · {en}", he=f"{title.he} · {he}")


def money(minor: int | None, currency: str | None) -> str | None:
    if not minor or not currency:
        return None
    if currency in ZERO_DECIMAL:
        return f"{currency} {minor:,}"
    return f"{currency} {minor / 100:,.2f}"


def listing_title(
    kind: str, label: str, unit: str, shop: str, price: str | None, previous: str | None
) -> Text:
    change = CHANGES[kind]
    name = UNITS.get(unit, Text(en=unit.replace("_", " "), he=unit.replace("_", " ")))
    if kind in ("price_down", "price_up"):
        en, he = f" from {previous} to {price}", f" מ-{previous} ל-{price}"
    else:
        en = he = f", {price}" if price and kind != "sold_out" else ""
    return Text(
        en=f"{label} {name.en} at {shop}: {change.en}{en}",
        he=f"{label} {name.he} ב-{shop}: {change.he}{he}",
    )


def premium_text(percent: float) -> Text:
    if abs(percent) <= AT:
        return Text(en="at the official price", he="במחיר הרשמי")
    size = f"{abs(percent):.0f}%" if abs(percent) >= 1 else f"{abs(percent):.1f}%"
    if percent > 0:
        return Text(en=f"{size} above the official price", he=f"{size} מעל המחיר הרשמי")
    return Text(en=f"{size} below the official price", he=f"{size} מתחת למחיר הרשמי")


def days_left(days: int) -> Text:
    if days == 0:
        return Text(en="today", he="היום")
    if days == 1:
        return Text(en="tomorrow", he="מחר")
    return Text(en=f"in {days} days", he=f"בעוד {days} ימים")
