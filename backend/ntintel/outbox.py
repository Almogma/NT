"""What happened, one event for each thing that happened: outbox.json, which the bot sends from.

A pass writes its events here before anything is sent, and an event keeps its id for as long as it
is in the file. So a sender that was down finds what it missed, and one that notes the ids it sent
never sends an event twice. An event also stays on the site, whatever becomes of its message.
"""

from collections import Counter
from collections.abc import Container, Iterable, Mapping
from datetime import datetime, timedelta
from typing import Any, Literal, get_args
from urllib.parse import unquote

from pydantic import AwareDatetime, BaseModel, ConfigDict

from ntintel.connectors import OPEN, is_opening, is_restock
from ntintel.credibility import RULES
from ntintel.dataset import comes_later
from ntintel.games import GAME, HOME
from ntintel.history import Change, digest
from ntintel.hot import CREDIBLE_SHOP, DANGERS, FAR_BELOW, SHOP_DANGERS, UNITS, premium_of
from ntintel.items import Item, Text, in_language
from ntintel.opportunities import Opportunity

SITE = f"{HOME}{GAME.path}"
KEPT = timedelta(days=3)  # the bot takes older news as history (NEWS_FOR in deliver.ts)
REMEMBERED = timedelta(days=7)  # what `never_told` looks for
# As on the site (OPEN_FOR_HOURS in stock.ts). What was read longer ago was open, no more.
OPEN_FOR = timedelta(hours=24)
STALE = timedelta(hours=12)  # news of an offer or a shop that could not be sent until then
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
OFFICIAL = ("official_update", "new_product", "msrp_published", "msrp_changed")

# What the owner is told of without asking, by their messages of 24 December 2026.
BLISTERS = ("blister", "blister_case")
# On 28 December they asked for the 4th Anniversary Set too: the only premium product there.
ONE_PIECE = (*BLISTERS, "premium")
WANTED = ONE_PIECE if GAME.id == "one-piece" else UNITS
# On 25 December they asked for a message about every shop. So all that a credible shop sells is
# told and read often, decks and single packs too, while the round-ups keep to boxes and cases.
SINGLES = ("starter_deck", "starter_set", "double_pack", "booster_pack", "blister", "premium")
TOLD = ONE_PIECE if GAME.id == "one-piece" else (*UNITS, *SINGLES)
STATES = {
    "in_stock": Text(en="in stock", he="במלאי"),
    "preorder": Text(en="open for pre-order", he="פתוח להזמנה מוקדמת"),
    "interest_list": Text(en="waiting list", he="רשימת המתנה"),
    "announced": Text(en="orders not open yet", he="ההזמנות עוד לא נפתחו"),
    "sold_out": Text(en="sold out", he="אזל"),
    "unknown": Text(en="stock not stated", he="המלאי לא צוין"),
}
ALWAYS = ("super_hot", "hot_deal", "shipmycards_deal", "good_price", "health")
AT_SHOPS = ("case_offer", "box_offer")
MOVES = ("new_listing", "preorder_open", "restock", "price_down", "social_post", *AT_SHOPS)
ARRIVES = ("ships_israel_new", "shipmycards_confirmed")
LEAST_DROP = 0.99  # a smaller one is a shop rounding its price
OF_A_SHOP = 3  # products of one shop that get a message of their own in one pass
MOST_AT_ONCE = 6  # messages of one pass. What is left becomes one list
# The bot sends these three whatever their tags are.
LOUD = ("deadline", "new_supplier", "shipping_update")


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Moved(Model):
    field: str
    before: str | None
    after: str | None


class Also(Model):
    title: Text
    url: str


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
    also: list[Also] = []  # other news of the same shop in the same pass
    game: str = "naruto"


class Outbox(Model):
    version: Literal[1] = 1
    generated_at: AwareDatetime
    events: list[Event] = []  # oldest first

    def add(self, found: Iterable[Event], cooldown: timedelta, now: datetime) -> int:
        """Append what is new. Returns how many were left out as repetitions."""
        self.generated_at = now
        kept = max(KEPT, cooldown)  # what may not be repeated yet must be remembered
        self.events = [
            e
            for e in self.events
            if now - e.at < (max(kept, REMEMBERED) if _of_a_shop(e) else kept)
        ]
        ids, asked = {e.id for e in self.events}, [*found]
        # What was said lately leaves first, or it could take other news of its shop with it.
        fresh = [e for e in asked if e.id not in ids and not self._said(e, cooldown)]
        repeated = len(asked) - len(fresh)
        self.events = _shorten([*self.events, *_gather(fresh, now)], now)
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


def _shorten(events: list[Event], now: datetime) -> list[Event]:
    """Down to MOST, the oldest first. What the owner must hear of stays, however much it is, and
    what this pass found leaves last."""
    quiet = [e for e in events if "push" not in e.tags]
    quiet.sort(key=lambda e: (_of_a_shop(e), e.at == now, e.at))
    cut = {e.id for e in quiet[: max(len(events) - MOST, 0)]}
    return [e for e in events if e.id not in cut]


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
    """The shop is credible enough for a message about its offers. A price that is far too low is
    looked at by a person first, whoever asks it."""
    if offer.elsewhere:
        return False  # The score is about another website.
    if offer.identity and any(w.id == "price_low" for w in offer.identity.warnings):
        return False
    return (offer.credibility or 0) >= CREDIBLE_SHOP and not DANGERS & {*offer.gates}


def wanted(
    category: str,
    about: list[Item],
    offer: Opportunity | None,
    shops: Mapping[str, dict],
    selling: Iterable[str],
    now: datetime,
) -> bool:
    """Whether the owner asked to hear of this without opening the bot. What a shop sells or says
    counts only when the shop is credible, whatever else is good about it. Since their message of
    29 December an offer must be open for orders, and a shop must be `selling`: have such an offer.
    """
    first = about[0]
    if category == "health":
        return True
    if GAME.id == "one-piece" and (offer.unit if offer else first.unit) not in TOLD:
        return False
    if category in ALWAYS:
        return offer is not None and is_open(offer, now) and trusted(offer)
    if offer:
        return trusted(offer) and _wanted_offer(about, offer, now)
    if first.supplier:
        if (shops.get(first.supplier, {}).get("credibility") or 0) < CREDIBLE_SHOP:
            return False
        if first.kind == "new_supplier":
            return first.supplier in selling
        if first.kind == "social_post":  # the shop's own words that something can be ordered
            return first.priority < 3 and first.unit in (None, *TOLD)
        # The first page of a product is told before anybody read its stock, so that a sale that
        # opens with it is not missed. One that names no package is told too: it may be a box.
        listed = first.unit in TOLD or (first.unit is None and first.product is not None)
        return (first.kind in ARRIVES and first.supplier in selling) or (
            first.kind == "new_listing" and listed
        )
    if first.kind == "deadline":
        return first.status == "verified" and first.unit in (None, *TOLD)
    if first.kind == "social_post":  # the news sites tell only of articles about buying
        return first.source.startswith("feed-")
    return first.kind in OFFICIAL and first.priority == 1


def _with_reviews(title: Text, shop: dict) -> Text:
    """A shop can be credible with no review of an order at it, and its news says so."""
    if not shop.get("reviews"):
        en, he = "No customer reviews were found", "לא נמצאו ביקורות של לקוחות"
    elif not (orders := shop.get("order_reviews", shop["reviews"])):
        en, he = "No reviews of online orders were found", "לא נמצאו ביקורות על הזמנות באתר"
    elif orders < RULES["credible_min_reviews"]:
        en = "Few reviews of online orders were found: " + str(orders)
        he = "נמצאו מעט ביקורות על הזמנות באתר: " + str(orders)
    else:
        return title
    return Text(en=f"{title.en}. {en}", he=f"{title.he}. {he}")


def _wanted_offer(about: list[Item], offer: Opportunity, now: datetime) -> bool:
    if offer.unit not in TOLD or not is_open(offer, now):
        return False
    if about[0].kind == "deadline":
        return offer.route != "none"
    kinds = {i.kind for i in about if i.kind != "price_down" or _real_drop(i)} & {*MOVES}
    above, gap = premium_of(offer), offer.market_gap
    cheap = (above is not None and above <= 0) or (gap is not None and gap <= FAR_BELOW)
    return bool(kinds) and (offer.route != "none" or cheap or bool(kinds & {*AT_SHOPS}))


def _real_drop(item: Item) -> bool:
    before, after = item.previous_price_minor, item.price_minor
    return not before or not after or after <= before * LEAST_DROP


def _tags(event: Event, offer: Opportunity | None, item: Item | None) -> list[str]:
    tags = []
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
    queue: Iterable[Event] = (),  # what earlier passes said
    silent: Container[str] = (),  # offers and shops that only our own rules moved
    held: Iterable[str] = (),  # shops that nothing is recommended of, with an offer here or not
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

    risky = {*held} | {o.supplier for o in items.values() if SHOP_DANGERS & {*o.gates}}
    credible = {id: shop for id, shop in shops.items() if id not in risky}
    sold: dict[str, list[Opportunity]] = {}
    for offer in items.values():
        open_ = is_open(offer, now) and offer.unit in TOLD and offer.route != "none"
        if offer.supplier and open_ and trusted(offer):
            sold.setdefault(offer.supplier, []).append(offer)
    risen = {
        c.ref
        for c in changes
        if c.record == "supplier" and c.field == "credibility" and not c.rules
        if int(c.before or 0) < CREDIBLE_SHOP <= int(c.after or 0)
    }
    rises = {
        shop: credible[shop].get("credibility") or 0
        for shop in sorted(risen | {s for s in never_told(queue) if s not in silent})
        if shop in credible and shop in sold
    }
    at_url = {o.url: o for o in items.values()}
    events = []
    for key, about in news.items():
        offer = items.get(key)
        about.sort(key=lambda i: (ORDER.index(category_of(i)), i.priority))
        first, ref = about[0], offer.id if offer else about[0].supplier
        steps = moved.pop(key, [])
        told = [Moved(field=c.field, before=c.since, after=c.after) for c in steps]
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
            game=GAME.id,
        )
        # A deadline names its page and not its offer.
        near = offer or at_url.get(first.url)
        if first.kind == "deadline" and near:
            event.card = card(near)
        elif not offer and first.unit and first.language:
            event.title = in_language(first.title, first.language)
        if first.kind == "new_supplier" and event.supplier:
            event.title = _with_reviews(first.title, event.supplier)
        event.tags = _tags(event, near, first)
        rise = rises.get(first.supplier or "") if first.kind == "record_changed" else None
        if rise and not offer:
            continue  # told below, as what it means
        if wanted(event.category, about, near, credible, sold, now):
            event.tags.insert(0, "push")
        elif event.category in LOUD:
            event.category = "update"
        events.append(event)

    for shop, score in rises.items():
        name = shops[shop].get("name", "")
        events.append(
            Event(
                id=digest("credible", shop, now),
                key=f"credible:{shop}",
                at=now,
                category="new_supplier",
                tags=["push", "trusted"],
                priority=2,
                ref=shop,
                title=_with_reviews(
                    Text(
                        en=f"A shop found credible: {name}, {score}/100",
                        he=f"חנות שנמצאה אמינה: {name}, {score}/100",
                    ),
                    shops[shop],
                ),
                url=f"{SITE}#/suppliers?id={shop}",
                supplier=shops[shop],
                also=[
                    Also(
                        title=in_language(
                            _with_state(label(o), o.state), o.language, o.language_stated
                        ),
                        url=page(o),
                    )
                    for o in sold[shop]
                ],
                game=GAME.id,
            )
        )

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
            game=GAME.id,
        )
        event.tags = _tags(event, offer, None)
        events.append(event)

    told_of = {e.key for e in events}
    for offer in items.values() if earlier is not None else []:
        old = earlier.get(offer.id)
        if offer.id in silent or offer.id in told_of:
            continue
        if offer.promising and not (old and old.promising):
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
                game=GAME.id,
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


def _of_a_shop(event: Event) -> bool:
    """That a shop was added, or that the owner was told of it."""
    return "push" in event.tags or event.key.startswith(("new_supplier:", "credible:"))


def never_told(queue: Iterable[Event]) -> set[str]:
    """Shops that were added before they had a good score, which was then no news for the owner."""
    added, told = set(), set()
    for event in queue:
        shop = event.supplier or (event.card or {}).get("supplier") or {}
        if "push" in event.tags or event.key.startswith("credible:"):
            told.add(shop.get("id"))
        elif event.key.startswith("new_supplier:") and event.ref:
            if (shop.get("credibility") or 0) < CREDIBLE_SHOP:
                added.add(event.ref)
    return added - told


def _with_state(name: Text, state: str) -> Text:
    said = STATES.get(state)
    return Text(en=f"{name.en}: {said.en}", he=f"{name.he}: {said.he}") if said else name


def is_open(offer: Opportunity, now: datetime) -> bool:
    return offer.state in OPEN and now - offer.verified_at <= OPEN_FOR


def can_order(offer: Opportunity, now: datetime) -> bool:
    """It can be ordered, and it may reach the owner."""
    return is_open(offer, now) and offer.unit in WANTED and offer.route != "none"


def still_true(
    events: Iterable[Event], offers: Iterable[Opportunity] | None, now: datetime
) -> list[Event]:
    """Of the news that could not be sent in its own pass, what still helps: the offer can be
    ordered now, and the news is not old. `offers` are None when nobody knows how they are."""
    known = None if offers is None else [*offers]
    by_id = {o.id: o for o in known or []}
    selling = {o.supplier for o in known or [] if can_order(o, now) and trusted(o)}
    kept = []
    for event in events:
        about_shop = event.card is not None or event.supplier is not None
        if now - event.at > (STALE if about_shop else KEPT):
            continue
        if known is not None:
            offer = by_id.get(event.card.get("id") or event.ref or "") if event.card else None
            if event.card and not (offer and is_open(offer, now) and trusted(offer)):
                continue
            if event.category == "new_supplier" and event.ref not in selling:
                continue
            also = []
            for line in event.also:
                about = by_id.get(unquote(line.url.partition("#/opportunities?id=")[2]))
                if about is None or is_open(about, now):
                    also.append(line)
            if event.key == "rest" and not also:
                continue
            title = _many(len(also)) if event.key == "rest" else event.title
            event = event.model_copy(update={"also": also, "title": title})
        kept.append(event)
    return kept


def _gather(events: list[Event], now: datetime) -> list[Event]:
    """A message for each product, up to a few of one shop, whose other news joins the first of
    them. What is too much at once becomes one list."""
    pushed = [e for e in events if "push" in e.tags]
    pushed.sort(key=lambda e: (ORDER.index(e.category), later(e), e.priority))
    leaders: dict[str, Event] = {}
    products: Counter[str] = Counter()
    for event in pushed:
        shop = (event.card or {}).get("supplier") or event.supplier or {}
        name = shop.get("id") or event.id
        leader = leaders.setdefault(name, event)
        own = event.card is not None and products[name] < OF_A_SHOP
        products[name] += own
        if leader is not event and not own and event.category not in ALWAYS:
            _join(leader, event)
    left = [e for e in pushed if "push" in e.tags and e.category not in ALWAYS][MOST_AT_ONCE:]
    if len(left) > 1:
        rest = Event(
            id=digest("rest", left[0].id, now),
            key="rest",
            at=now,
            category="update",
            tags=["push"],
            priority=2,
            title=Text(en="", he=""),
            url=SITE,
            game=GAME.id,
        )
        for event in left:
            _join(rest, event)
        rest.title = _many(len(rest.also))
        events = [*events, rest]
    return events


def _many(count: int) -> Text:
    return Text(en=f"{count} more updates", he=f"עוד {count} עדכונים")


def later(event: Event) -> bool:
    """News of cards that are not in English comes after the others of its kind."""
    return comes_later((event.card or {}).get("product", {}).get("language"))


def full_title(event: Event) -> Text:
    """With the language, for a line that stands without the card of its offer."""
    product = (event.card or {}).get("product")
    if not product:
        return event.title
    return in_language(event.title, product["language"], product.get("language_stated", True))


def _join(leader: Event, event: Event) -> None:
    leader.also += [Also(title=full_title(event), url=event.url), *event.also]
    event.also = []
    event.tags.remove("push")
    if event.category in LOUD:
        event.category = "update"


def _of_change(changes: list[Change]) -> Category:
    for change in changes:
        if change.field == "price" and change.price:
            return "price_drop" if change.price.percent < 0 else "price_rise"
        if change.field == "state":
            if is_opening(change.since, change.after):
                return "restock" if is_restock(change.since, change.after) else "new_preorder"
            if change.after == "sold_out":
                return "sold_out"
    return "update"
