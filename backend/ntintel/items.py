"""One line of news, and its wording in English and Hebrew."""

from datetime import date
from typing import Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict

from ntintel.connectors import ZERO_DECIMAL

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
    "israel_shipping",
    "source_problem",
]
LANGUAGES = ("en", "he")


class Text(BaseModel):
    en: str
    he: str


class Item(BaseModel):
    """Public: it may state facts and link to their source, but never quote a page."""

    model_config = ConfigDict(extra="forbid")

    id: str
    kind: Kind
    title: Text
    url: str
    source: str  # the watch that found it, or "dataset"
    status: Literal["unverified", "corroborated", "verified"]
    priority: int  # 1 is the most urgent, 3 the least
    found_at: AwareDatetime
    product: str | None = None
    supplier: str | None = None
    unit: str | None = None
    language: Literal["en", "ja"] | None = None
    country: str | None = None
    codes: list[str] = []
    state: str | None = None
    price_minor: int | None = None
    previous_price_minor: int | None = None
    currency: str | None = None
    due: date | None = None


UNITS = {
    "booster_pack": Text(en="booster pack", he="חבילת בוסטר"),
    "booster_box": Text(en="booster box", he="קופסת בוסטרים"),
    "booster_case": Text(en="sealed case", he="קרטון סגור"),
    "starter_deck": Text(en="starter deck", he="חפיסת התחלה"),
    "starter_display": Text(en="starter deck display", he="מארז חפיסות התחלה"),
    "starter_set": Text(en="starter set", he="ערכת התחלה"),
    "double_pack": Text(en="double pack", he="חבילה כפולה"),
}

CHANGES = {
    "preorder_open": Text(en="orders are open", he="ההזמנות נפתחו"),
    "restock": Text(en="available again", he="חזר למלאי"),
    "sold_out": Text(en="sold out", he="אזל"),
    "price_down": Text(en="price down", he="המחיר ירד"),
    "price_up": Text(en="price up", he="המחיר עלה"),
}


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


def days_left(days: int) -> Text:
    if days == 0:
        return Text(en="today", he="היום")
    if days == 1:
        return Text(en="tomorrow", he="מחר")
    return Text(en=f"in {days} days", he=f"בעוד {days} ימים")
