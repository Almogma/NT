"""Where shops ship to, read again every day at the shops whose terms allow it.

Two kinds of page are read. A Shopify shop publishes the countries its checkout accepts, which
settles Israel and the USA. A page of shipping rules is only compared with itself: when a line
about shipping changed, research is asked to read it, because rules cannot understand a sentence.

A page that does not answer never changes what is known. It is marked to be verified again.
"""

import hashlib
import json
import re
from collections.abc import Callable, Iterable, Mapping
from datetime import datetime, timedelta
from typing import Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict

from ntintel.connectors import Unreadable, read_lines
from ntintel.dataset import Claim, Dataset, Delivery, Money, Supplier

COUNTRIES, PAGE = "shipping_countries", "shipping_page"
CONNECTORS = (COUNTRIES, PAGE)
LOOK_AGAIN = timedelta(hours=2)  # after a failure, and before a new answer is believed
REVERIFY_AFTER = 3  # failures in a row, some hours apart

Status = Literal[
    "confirmed", "international_unconfirmed", "no", "forwarder", "inquiry", "not_investigated"
]
Answer = Literal["yes", "no"]


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Reading(Model):
    """What a program last read about one shop, twice in a row."""

    supplier: str
    url: str
    israel: Answer | None
    usa: Answer | None
    read_at: AwareDatetime


class Israel(Model):
    status: Status
    evidence: list[Claim]


class Laid(Model):
    """What the site lays over its own copy of a supplier. None: the copy stands as it is."""

    supplier: str
    israel: Israel | None = None
    usa: Delivery | None = None
    reverify: bool = False


def reaches_warehouse(supplier: Supplier) -> bool:
    """The owner's rule: a shop that ships to the USA ships to ShipMyCards, their warehouse there.
    What the shop itself says about forwarding companies wins. A US shop ships within the USA."""
    said, usa = supplier.shipping.shipmycards, supplier.shipping.usa
    if said:
        return said.status in ("verified", "policy")
    return usa.answer == "yes" if usa else supplier.country == "US"


def reaches_netherlands(supplier: Supplier) -> bool | None:
    """Whether a forwarder's Dutch address can receive from the shop. None when it is not known."""
    said, europe = supplier.shipping.shipmycards, supplier.shipping.europe
    if said and said.status in ("unsupported", "restricted"):
        return False  # It refuses forwarding companies, whichever they are.
    if europe and europe.netherlands:
        return europe.netherlands == "yes"
    if europe and europe.answer == "no":
        return False
    listed = any(rate.to == "NL" for rate in supplier.shipping.rates)
    return True if listed or supplier.country == "NL" else None


def israel_price(supplier: Supplier, goods: float, ils: Callable[[Money], float | None]):
    """What the shop charges to send goods worth so many shekels to Israel, or None."""
    listed = [r for r in supplier.shipping.rates if r.to == "IL"]
    for rate in listed:
        low = ils(rate.from_) if rate.from_ else 0
        high = ils(rate.up_to) if rate.up_to else float("inf")
        if rate.up_to_kg is None and low is not None and high is not None and low <= goods <= high:
            return ils(rate.price) if rate.price else 0
    only = supplier.shipping.israel_rate
    return ils(only.price) if only and not listed else None


# ---------- Reading ----------


def read_countries(body: str) -> list[str]:
    """Israel and the USA in the list of countries that a Shopify checkout accepts.

    A "*" stands for countries the list does not name, so with it a missing one is not a no.
    """
    try:
        listed = json.loads(body).get("ships_to_countries")
    except (ValueError, AttributeError):
        listed = None
    if not isinstance(listed, list) or not listed:
        raise Unreadable("the page lists no countries")
    found = []
    for place, code in (("israel", "IL"), ("usa", "US")):
        if code in listed:
            found.append(f"{place}:yes")
        elif "*" not in listed:
            found.append(f"{place}:no")
    return found


SHIPS = (
    r"ship|deliver|dispatch|versand|liefer|livraison|expédi|spedizion|consegn|env[ií]o|entrega"
    r"|frete|porto\b|frakt|leverans|運費|送貨|配送|送料|発送|寄送|משלוח"
)
TOPICS = {
    "israel": r"israel|israël|以色列|イスラエル|ישראל",
    "usa": r"united states|\bu\.?s\.?a\b|estados unidos|états-unis|stati uniti|vereinigte staaten"
    r"|arizona|美國|アメリカ",
    "forwarding": r"forward(?!ed to you)|freight|shipmycards|reship|transitaire|轉運|転送",
    "origin": r"warehouse|(?:ship|dispatch)\w* from|versandlager|magazzino|almac[eé]n|entrepôt"
    r"|倉庫",
    "abroad": r"international|worldwide|abroad|weltweit|ausland|internazional|internacional"
    r"|à l.étranger|海外|國際",
    "cost": r"[€$£¥]\s?\d|\d\s?[€£¥]|\b(?:euros?|eur|usd|gbp|jpy|hkd|sgd|cad)\b",
}
PLACES_ALONE = ("israel", "forwarding", "origin")  # worth a look in any sentence


def read_page(html: str) -> list[str]:
    """A fingerprint of each line about shipping, by topic. The text itself is not kept."""
    found: set[str] = set()
    lines = [(line, re.search(SHIPS, line, re.IGNORECASE)) for line in read_lines(html)]
    if not any(about for _, about in lines):
        raise Unreadable("the page says nothing about shipping")
    for line, about in lines:
        for topic, words in TOPICS.items():
            if (about or topic in PLACES_ALONE) and re.search(words, line, re.IGNORECASE):
                found.add(f"{topic}:{hashlib.sha256(line.encode()).hexdigest()[:12]}")
    return sorted(found)  # Empty for a shop that only speaks of its own country.


READERS = {COUNTRIES: read_countries, PAGE: read_page}


def topics(before: Iterable[str], now: Iterable[str]) -> list[str]:
    """What the lines that came or went are about."""
    changed = {mark.split(":")[0] for mark in set(before) ^ set(now)}
    return [topic for topic in TOPICS if topic in changed]


# ---------- Laying it over the dataset ----------


NAMES = {"israel": ("Israel", "ישראל"), "usa": ("The United States", "ארה״ב")}


def _claim(place: str, answer: Answer, reading: Reading) -> Claim:
    en, he = NAMES[place]
    is_, he_is = ("is", "נמצאת") if answer == "yes" else ("is not", "לא נמצאת")
    return Claim(
        url=reading.url,  # type: ignore[arg-type]
        checked_at=reading.read_at,
        kind="retailer_page",
        text=f"{en} {is_} in the shop's checkout country list.",
        text_he=f"{he} {he_is} ברשימת המדינות בקופה של החנות.",
    )


def _with(evidence: list[Claim], fresh: Claim, changed: bool) -> list[Claim]:
    """The evidence with the new reading in the place of the old one from the same page."""
    if changed or not any(c.url == fresh.url for c in evidence):
        return [*(c for c in evidence if c.url != fresh.url), fresh]
    return [
        c.model_copy(update={"checked_at": max(c.checked_at, fresh.checked_at)})
        if c.url == fresh.url
        else c
        for c in evidence
    ]


def _own(evidence: list[Claim], reading: Reading) -> bool:
    return any(str(c.url) == reading.url for c in evidence)


def _newer(evidence: list[Claim], reading: Reading) -> bool:
    """Research read the same page later."""
    return any(str(c.url) == reading.url and c.checked_at > reading.read_at for c in evidence)


def _israel(supplier: Supplier, reading: Reading) -> tuple[Israel | None, bool]:
    """What the checkout says about Israel, and whether it contradicts a page of the shop."""
    had, evidence = supplier.shipping.status, supplier.shipping.evidence
    if reading.israel is None or _newer(evidence, reading):
        return None, False
    own = _own(evidence, reading)
    others = any(str(c.url) != reading.url for c in evidence)
    open_ = had in ("international_unconfirmed", "not_investigated")
    if reading.israel == "yes":
        now: Status = "confirmed"
        may = open_ or (had == "no" and not others)
    else:
        now = "no"
        may = open_ or (had == "confirmed" and own)
    if had != now and not may:
        # "Ask us first" does not contradict a checkout without Israel.
        return None, not (had in ("inquiry", "forwarder") and now == "no")
    fresh = _claim("israel", reading.israel, reading)
    return Israel(status=now, evidence=_with(evidence, fresh, had != now)), False


def _usa(supplier: Supplier, reading: Reading) -> tuple[Delivery | None, bool]:
    had = supplier.shipping.usa
    evidence = had.evidence if had else []
    if reading.usa is None or _newer(evidence, reading):
        return None, False
    if had and had.answer != reading.usa and not _own(evidence, reading):
        return None, True
    fresh = _claim("usa", reading.usa, reading)
    kept = _with(evidence, fresh, had is None or had.answer != reading.usa)
    if had is None:
        return Delivery(answer=reading.usa, evidence=kept), False
    return had.model_copy(update={"answer": reading.usa, "evidence": kept}), False


def _unanswered(data: Dataset, supplier: Supplier, last: datetime | None) -> bool:
    """Research tried to read the shop's shipping since it was last read, and got no answer."""
    check = next((c for c in data.checks if (c.topic, c.ref) == ("shipping", supplier.id)), None)
    return bool(
        check
        and check.reason == "unreachable"
        and check.failures
        and (last is None or check.attempted_at > last)
    )


def lay(
    data: Dataset, readings: Iterable[Reading], failures: Mapping[str, int]
) -> tuple[Dataset, list[Laid], list[str]]:
    """The dataset with the newest readings in it, the same for the site, and the suppliers whose
    checkout contradicts their own page. `failures` counts them in a row, by supplier."""
    by_supplier = {r.supplier: r for r in readings}
    suppliers, laid, differs = [], [], []
    for supplier in data.suppliers:
        reading = by_supplier.get(supplier.id)
        israel, usa = None, None
        if reading:
            israel, odd = _israel(supplier, reading)
            usa, odd_usa = _usa(supplier, reading)
            if odd or odd_usa:
                differs.append(supplier.id)
        shipping = supplier.shipping
        fields: dict = {}
        if israel:
            fields |= {"status": israel.status, "evidence": israel.evidence}
        if usa:
            fields["usa"] = usa
        known = shipping.status != "not_investigated" or shipping.usa is not None or bool(fields)
        evidence = [*fields.get("evidence", shipping.evidence)]
        last = max((c.checked_at for c in evidence), default=None)
        if known and (
            failures.get(supplier.id, 0) >= REVERIFY_AFTER or _unanswered(data, supplier, last)
        ):
            fields["reverify"] = True
        if fields:
            update: dict = {"shipping": shipping.model_copy(update=fields)}
            if israel:
                update["ships_to_israel"] = israel.status == "confirmed"
            laid.append(
                Laid(
                    supplier=supplier.id,
                    israel=israel,
                    usa=usa,
                    reverify=fields.get("reverify", False),
                )
            )
            supplier = supplier.model_copy(update=update)
        suppliers.append(supplier)
    return data.model_copy(update={"suppliers": suppliers}), laid, differs
