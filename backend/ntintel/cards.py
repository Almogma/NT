"""Offers as the Telegram bot shows them: cards.json, read by the Worker in telegram/.

Everything here is on the site already. What is not known is null, never a guess. The file is kept
small, because the Worker has 10 milliseconds of processor time to read it.
"""

from collections.abc import Mapping
from datetime import date, datetime
from typing import Any

from pydantic import AwareDatetime, BaseModel, ConfigDict

from ntintel.dataset import Dataset, Supplier
from ntintel.games import GAME
from ntintel.hot import CREDIBLE_SHOP, Reviews, boosts, premium_of, read_reviews
from ntintel.items import Text
from ntintel.opportunities import Opportunity, Rating, shekels
from ntintel.shipping import reaches_netherlands, reaches_warehouse

# HOLDS in frontend/src/held.ts. The first that applies is told.
HOLDS = (
    "supplier_high_risk",
    "preorders_broken",
    "sign_waits_for_review",
    "price_too_low",
)
CURRENCIES = ("USD", "EUR", "JPY", "GBP")
Card = dict[str, Any]


class Cards(BaseModel):
    model_config = ConfigDict(extra="ignore")

    version: int = 1
    generated_at: AwareDatetime
    rates: dict[str, float]  # shekels for one unit of the currency
    rates_on: date | None = None  # the day they are of, and who gave them
    rates_from: str | None = None
    cards: list[Card]
    suppliers: list[Card]
    products: list[Card]
    releases: list[Card]


def supplier_card(supplier: Supplier, rating: Rating | None, reviews: Reviews | None) -> Card:
    shipping = supplier.shipping
    said = shipping.shipmycards
    usa = shipping.usa.answer if shipping.usa else "yes" if supplier.country == "US" else None
    refuses = said.status in ("unsupported", "restricted") if said else usa == "no"
    warehouse = "yes" if reaches_warehouse(supplier) else "no" if refuses else None
    return {
        "id": supplier.id,
        "name": supplier.name,
        "country": supplier.country,
        "israel": shipping.status,
        "usa": usa,
        "shipmycards": warehouse,
        "credibility": rating.score if rating else None,
        "rating": reviews.rating if reviews else None,
        "reviews": reviews.count if reviews else None,
        "order_reviews": reviews.orders if reviews else None,
        "wholesale": supplier.wholesale,
        "url": str(supplier.website) if supplier.website else None,
    }


class Deck:
    """Makes the cards of one pass."""

    def __init__(
        self,
        data: Dataset,
        ratings: Mapping[str, Rating],
        rates: Mapping[str, float],
        now: datetime,
        hebrew: Mapping[str, str],
    ) -> None:
        self.data, self.rates, self.now, self.hebrew = data, rates, now, hebrew
        self.products = {p.id: p for p in data.products}
        self.suppliers = {s.id: s for s in data.suppliers}
        records = {c.supplier: c for c in data.credibility}
        self.known = {
            s.id: supplier_card(s, ratings.get(s.id), read_reviews(records.get(s.id), now.date()))
            for s in data.suppliers
        }

    def card(self, item: Opportunity) -> Card:
        product, prices = self.products[item.product], item.prices
        supplier = self.suppliers.get(item.supplier or "")
        shop = self.known.get(item.supplier or "", {})
        reference = prices.msrp or prices.estimate
        landed = prices.landed
        paid = landed and landed.shipping_ils is not None
        shipping = supplier.shipping if supplier else None
        return {
            "id": item.id,
            "game": GAME.id,
            "tier": item.tier,
            "active": item.stage in ("pending", "active"),
            # Missing where nothing holds it, to keep the file small.
            **(
                {"held": held}
                if (held := next((g for g in HOLDS if g in item.gates), None))
                else {}
            ),
            "url": item.url,
            "product": {
                "id": product.id,
                "name": product.name,
                "name_he": self.hebrew.get(product.name),
                "code": product.code,
                "language": item.language,
                # Only where the shop's page does not name it, as few offers do.
                **({} if item.language_stated else {"language_stated": False}),
                "unit": item.unit,
                **({"holds": holds} if (holds := _holds(product, item.unit)) else {}),
            },
            "supplier": {
                "id": item.supplier,
                "name": item.supplier_name,
                "country": item.country,
                "city": supplier.city if supplier else None,
                "ships_from": [*dict.fromkeys(o.country for o in shipping.origins)]
                if shipping
                else [],
                "wholesale": shop.get("wholesale"),
                "credibility": item.credibility,
                "rating": item.reviews.rating if item.reviews else None,
                "reviews": item.reviews.count if item.reviews else None,
                "reviews_url": item.reviews.url if item.reviews else None,
            },
            "price": {
                "minor": item.price_minor,
                "currency": item.currency,
                "kind": item.price_kind,
                "ils": _round(shekels(item.price_minor, item.currency, self.rates)),
                "reference": reference.model_dump() if reference else None,
                "premium": premium_of(item),
                "previous_minor": prices.previous.minor if prices.previous else None,
                "change": prices.previous.percent if prices.previous else None,
                "landed_ils": _round(landed.goods_ils + landed.shipping_ils) if paid else None,
                "landed_unknown": landed.unknown if landed else [],
            },
            "shipping": {
                "israel": item.ships_to_israel,
                "usa": shop.get("usa"),
                "shipmycards": shop.get("shipmycards"),
                "cost_ils": _round(landed.shipping_ils) if paid else None,
                # For the price to the door, which the bot works out with the site's own sums.
                # A field is left out when it has no value, to keep the file small.
                **_door(supplier),
            },
            "purchase": {
                "state": item.state,
                "quantity": item.quantity,
                "max_per_customer": item.max_per_customer,
                "allocation": {
                    "level": item.allocation.level,
                    "confidence": item.allocation.confidence,
                }
                if item.allocation
                else None,
                "deposit_minor": item.deposit_minor,
                "deposit_currency": item.deposit_currency,
                "deadline": item.deadline.isoformat() if item.deadline else None,
                "paypal": item.paypal,
            },
            "verification": {
                "found_at": _clock(item.discovered_at),
                "verified_at": _clock(item.verified_at),
                "status": item.status,
                "sources": [item.url, *item.also_at][:4],
                "score": item.score,
                **({"grade": item.grade} if item.grade else {}),
                "why": [_said(s) for s in item.reasons],
                "but": [_said(s) for s in item.limits],
                "conflicts": len(item.conflicts),
            },
            "boosts": boosts(item, supplier),
        }

    def deal(self, items: list[Opportunity]) -> Cards:
        rates = {c: round(1 / self.rates[c], 4) for c in CURRENCIES if self.rates.get(c)}
        cards = [self.card(i) for i in items if i.stage in ("pending", "active")]
        return Cards(
            generated_at=self.now,
            rates=rates,
            cards=[c for c in cards if _is_shown(c) or _is_measure(c, cards)],
            suppliers=[self.known[s.id] for s in self.data.suppliers if s.status != "blacklisted"],
            products=[self._product(p) for p in self.data.products],
            releases=self._releases(),
        )

    def _product(self, product) -> Card:
        prices = [
            {
                "minor": r.price.minor,
                "currency": r.price.currency,
                "region": r.region,
                "unit": r.unit,
                "url": str(r.source.url),
            }
            for r in self.data.msrp
            if r.product == product.id and r.price
        ]
        return {
            "id": product.id,
            "name": product.name,
            "code": product.code,
            "language": product.language,
            "release_date": product.release_date.isoformat() if product.release_date else None,
            "official_url": str(product.official_url) if product.official_url else None,
            "msrp": prices,
        }

    def _releases(self) -> list[Card]:
        today = self.now.date()
        ahead = sorted((e for e in self.data.events if e.start >= today), key=lambda e: e.start)
        return [
            {
                "title": Text(en=e.title, he=self.hebrew.get(e.title, e.title)).model_dump(),
                "date": e.start.isoformat(),
                "url": str(e.source.url),
            }
            for e in ahead
        ]


def _is_shown(card: Card) -> bool:
    """The bot lists only shops with a good score, and has 10 milliseconds to read the file."""
    return (card["supplier"]["credibility"] or 0) >= CREDIBLE_SHOP


def _is_measure(card: Card, cards: list[Card]) -> bool:
    """The bot compares a post's price with the reference on any card of the same product. Where no
    shown card has one, the first other card that does is kept for that."""

    def same(other: Card) -> bool:
        ours, its = card["product"], other["product"]
        return (ours["id"], ours["unit"]) == (its["id"], its["unit"])

    having = [c for c in cards if same(c) and c["price"]["reference"]]
    return bool(having) and having[0] is card and not any(map(_is_shown, having))


def _holds(product, unit: str | None) -> list[Card]:
    """What is inside, down to the smallest item, because a case weighs what its boxes weigh."""
    found = []
    while step := next((u for u in product.units if u.kind == unit), None):
        if any(row["kind"] == step.kind for row in found):
            break
        found.append({"kind": step.kind, "contains": step.contains, "quantity": step.quantity})
        unit = step.contains
    return found


def _door(supplier: Supplier | None) -> Card:
    if supplier is None:
        return {}
    netherlands = reaches_netherlands(supplier)
    skip = {"kind", "checked_at", "url"}
    rates = [
        rate.model_dump(mode="json", by_alias=True, exclude=skip, exclude_none=True)
        for rate in supplier.shipping.rates
    ]
    minimum = supplier.shipping.minimum_order
    least = minimum and minimum.model_dump(
        mode="json", include={"amount", "boxes"}, exclude_none=True
    )
    return {
        **({} if netherlands is None else {"netherlands": netherlands}),
        **({"rates": rates} if rates else {}),
        **({"minimum": least} if least else {}),
        **({"usa_duty": duty.paid} if (duty := supplier.shipping.usa_duty) else {}),
    }


def _said(said) -> Card:
    return {"id": said.id, "value": said.value}


def _round(amount: float | None) -> int | None:
    return None if amount is None else round(amount)


def _clock(moment: datetime) -> str:
    return moment.strftime("%Y-%m-%dT%H:%M:%SZ")
