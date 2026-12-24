"""What happened, one event for each thing that happened: outbox.json, which the bot sends from.

A pass writes its events here before anything is sent, and an event keeps its id for as long as it
is in the file. So a sender that was down finds what it missed, and one that notes the ids it sent
never sends an event twice. An event also stays on the site, whatever becomes of its message.
"""

from collections.abc import Iterable
from datetime import datetime, timedelta
from typing import Any, Literal, get_args

from pydantic import AwareDatetime, BaseModel, ConfigDict

from ntintel.alerts import OFFICIAL
from ntintel.connectors import OPEN
from ntintel.history import Change, digest
from ntintel.hot import CREDIBLE_SHOP
from ntintel.items import Item, Text
from ntintel.opportunities import Opportunity

KEPT = timedelta(days=7)
MOST = 400
UNSEEN = 15  # changes that are no news of their own, in one pass. More is a batch of research
FLAPS = timedelta(hours=3)  # stock that comes and goes is told again only after this long

Category = Literal[  # the one that names an event comes first
    "super_hot",
    "hot_deal",
    "shipmycards_deal",
    "risk",
    "health",
    "good_price",
    "sealed_case",
    "wholesale",
    "new_preorder",
    "restock",
    "price_drop",
    "official",
    "deadline",
    "new_product",
    "shipping_update",
    "new_supplier",
    "needs_verification",
    "sold_out",
    "price_rise",
    "update",
    "social",
    "digest",
]
ORDER: tuple[Category, ...] = get_args(Category)
DEALS: dict[str, Category] = {
    "super_hot": "super_hot",
    "hot": "hot_deal",
    "hot_forwarding": "shipmycards_deal",
}
KINDS: dict[str, Category] = {
    "good_price": "good_price",
    "case_offer": "sealed_case",
    "box_offer": "new_preorder",  # or a price drop, or back in stock
    "preorder_open": "new_preorder",
    "restock": "restock",
    "sold_out": "sold_out",
    "price_down": "price_drop",
    "price_up": "price_rise",
    "new_listing": "new_product",
    "new_product": "new_product",
    "official_update": "official",
    "msrp_published": "official",
    "msrp_changed": "official",
    "deadline": "deadline",
    "new_supplier": "new_supplier",
    "israel_shipping": "shipping_update",
    "ships_israel_new": "shipping_update",
    "shipmycards_confirmed": "shipping_update",
    "shipping_cheaper": "shipping_update",
    "route_new": "shipping_update",
    "origin_changed": "shipping_update",
    "shipping_lost": "shipping_update",
    "social_post": "social",
    "opportunity_lost": "update",
    "record_changed": "update",
    "source_problem": "update",
    "daily_report": "digest",
    "health": "health",
}
OPENINGS = ("new_preorder", "restock", "new_product", "price_drop")
CLOSINGS = ("restock", "sold_out", "new_preorder")
RISKS = ("flag", "status", "risks")  # of a supplier


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Moved(Model):
    field: str
    before: str | None
    after: str | None


class Event(Model):
    id: str
    key: str  # what it is about: the id of an offer, or "supplier:x" and the like
    at: AwareDatetime
    category: Category
    tags: list[str] = []
    priority: int  # 1 is the most urgent, 3 the least
    critical: bool = False  # the only ones that may break quiet hours, if the owner allows it
    ref: str | None = None  # the id in opportunities.json, or of the supplier
    title: Text
    details: Text | None = None
    url: str
    changes: list[Moved] = []
    card: dict[str, Any] | None = None
    supplier: dict[str, Any] | None = None
    counts: dict[str, int] | None = None  # of a digest


class Outbox(Model):
    version: Literal[1] = 1
    generated_at: AwareDatetime
    events: list[Event] = []  # oldest first

    def add(self, found: Iterable[Event], cooldown: timedelta, now: datetime) -> int:
        """Append what is new. Returns how many were left out as repetitions."""
        self.generated_at = now
        self.events = [e for e in self.events if now - e.at < KEPT]
        ids, repeated = {e.id for e in self.events}, 0
        for event in found:
            if event.id in ids or self._said(event, cooldown):
                repeated += 1
                continue
            self.events.append(event)
        self.events = self.events[-MOST:]
        return repeated

    def _said(self, event: Event, cooldown: timedelta) -> bool:
        """The same about the same thing, with the same price and state, a short time ago."""
        if event.category in ("health", "digest"):
            return False
        wait = min(cooldown, FLAPS) if event.category in CLOSINGS else cooldown
        return any(
            e.key == event.key
            and e.category == event.category
            and event.at - e.at < wait
            and _signature(e) == _signature(event)
            for e in self.events
        )


def _signature(event: Event) -> tuple:
    price = (event.card or {}).get("price", {})
    moved = sorted((c.field, c.after or "") for c in event.changes)
    # Without a card or a change, only the words can tell two events apart.
    said = event.title.en if not event.card and not moved else ""
    return price.get("minor"), price.get("currency"), moved, said


def offer_of(item: Item, offers: dict[tuple, Opportunity]) -> str | None:
    if item.ref:
        return item.ref
    offer = offers.get((item.supplier, item.product, item.unit)) if item.supplier else None
    return offer.id if offer else None


def category_of(item: Item) -> Category:
    if item.kind == "opportunity":
        return DEALS.get(item.tier or "", "hot_deal")
    if item.kind in OFFICIAL:
        # A page of Bandai's that changed in some way is no news from Bandai yet.
        minor: Category = "new_product" if item.kind == "new_product" else "update"
        return "official" if item.priority == 1 else minor
    if item.kind == "box_offer" and item.previous_price_minor is not None:
        return "price_drop"
    return KINDS[item.kind]


def trusted(offer: Opportunity) -> bool:
    """The shop is credible enough for a message about its offers."""
    return (offer.credibility or 0) >= CREDIBLE_SHOP and "supplier_high_risk" not in offer.gates


def pushed(item: Item) -> bool:
    """Whether the owner asked to hear of this without opening the bot."""
    if item.kind in OFFICIAL:
        return item.priority == 1
    return item.kind in ("case_offer", "box_offer")


def _tags(event: Event, offer: Opportunity | None, item: Item | None) -> list[str]:
    tags = ["push"] if item and pushed(item) else []
    unit = offer.unit if offer else item.unit if item else None
    if unit and unit.endswith("_case"):
        tags.append("sealed_case")
    if offer and trusted(offer):
        tags.append("trusted")
    if (item and item.wholesale) or ((event.card or {}).get("supplier") or {}).get("wholesale"):
        tags.append("wholesale")
    if offer and offer.route == "us_forwarding":
        tags.append("shipmycards")
    if offer and offer.prices.estimate and not offer.prices.msrp:
        tags.append("estimate")
    return tags


def _narrow(event: Event, offer: Opportunity | None) -> None:
    """A sealed case that opens is told as a case, not as one more pre-order."""
    if event.category in OPENINGS and (offer is None or offer.state in OPEN):
        for tag in ("sealed_case", "wholesale"):
            if tag in event.tags:
                event.category = tag  # type: ignore[assignment]
                return


def build(
    found: Iterable[Item],
    changes: Iterable[Change],
    ranked: Iterable[Opportunity],
    earlier: dict[str, Opportunity] | None,
    *,
    card,  # from an offer to its card
    shops: dict[str, dict],
    label,  # from an offer to its name
    page,  # from an offer to its page on the site
    now: datetime,
    counts: dict[str, int] | None = None,
) -> list[Event]:
    """One event for each offer that something happened to, and one for each other piece of news."""
    items = {o.id: o for o in ranked}
    offers = {(o.supplier, o.product, o.unit): o for o in items.values() if o.supplier}
    moved: dict[str, list[Change]] = {}
    for change in changes:
        if change.importance != "low" and change.field not in ("added", "removed", "tier"):
            moved.setdefault(change.ref, []).append(change)

    news: dict[str, list[Item]] = {}
    for item in found:
        if item.kind == "source_problem" and item.source == "research":
            continue  # The state of the system says it, once when it starts and once at its end.
        ref = offer_of(item, offers)
        about = f"supplier:{item.supplier}" if item.supplier else item.url
        if item.kind == "health":
            about = item.source.removeprefix("health:")
        news.setdefault(ref or f"{category_of(item)}:{about}:{item.id}", []).append(item)

    events = []
    for key, about in news.items():
        offer = items.get(key)
        about.sort(key=lambda i: (ORDER.index(category_of(i)), i.priority))
        first, ref = about[0], offer.id if offer else about[0].supplier
        steps = moved.pop(key, [])
        told = [Moved(field=c.field, before=c.before, after=c.after) for c in steps]
        if not told and first.previous_price_minor is not None:
            before, after = first.previous_price_minor, first.price_minor
            told = [Moved(field="price", before=str(before), after=str(after))]
        event = Event(
            id=first.id,
            key=key if offer else key.rsplit(":", 1)[0],
            at=now,
            category="restock"
            if first.kind == "box_offer" and _of_change(steps) == "restock"
            else category_of(first),
            priority=min(i.priority for i in about),
            ref=ref,
            title=first.title,
            details=first.details,
            url=page(offer) if offer else first.url,
            changes=told,
            card=card(offer) if offer else None,
            supplier=None if offer else shops.get(first.supplier or ""),
            counts=counts if first.kind == "daily_report" else None,
        )
        event.tags = _tags(event, offer, first)
        events.append(event)

    # What moved without being news: a quantity, a deposit, a smaller step of the price.
    quiet = [(items[ref], about) for ref, about in moved.items() if ref in items]
    for offer, about in quiet if len(quiet) <= UNSEEN else []:
        event = Event(
            id=about[0].id,
            key=offer.id,
            at=now,
            category=_of_change(about),
            priority=2,
            ref=offer.id,
            title=label(offer),
            url=page(offer),
            changes=[Moved(field=c.field, before=c.before, after=c.after) for c in about],
            card=card(offer),
        )
        event.tags = _tags(event, offer, None)
        events.append(event)

    told_of = {e.key for e in events}
    for offer in items.values() if earlier is not None else []:
        old = earlier.get(offer.id)
        if offer.promising and not (old and old.promising) and offer.id not in told_of:
            event = Event(
                id=digest("promising", offer.id, now),
                key=offer.id,
                at=now,
                category="needs_verification",
                priority=3,
                ref=offer.id,
                title=label(offer),
                url=page(offer),
                card=card(offer),
            )
            event.tags = _tags(event, offer, None)
            events.append(event)

    risky = {c.ref: c for c in changes if c.record == "supplier" and c.field in RISKS}
    for event in events:
        change = risky.get(event.ref or "")
        if event.category == "update" and change and change.importance in ("high", "critical"):
            event.category = "risk"
        _narrow(event, items.get(event.ref or ""))
        event.critical = event.category == "super_hot" or (
            event.category in ("health", "risk") and event.priority == 1
        )
    return events


def _of_change(changes: list[Change]) -> Category:
    for change in changes:
        if change.field == "price" and change.price:
            return "price_drop" if change.price.percent < 0 else "price_rise"
        if change.field == "state":
            if change.after in OPEN:
                return "restock" if change.before == "sold_out" else "new_preorder"
            if change.after == "sold_out":
                return "sold_out"
    return "update"
