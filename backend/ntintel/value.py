"""The price of one box, blister or deck, whichever package a shop sells it in.

A case and a single box of the same set are the same goods, so their prices are compared per piece.
A single pack is never set against a box: nobody who wants a sealed box can buy one in packs.
No network and no database here.
"""

from collections.abc import Mapping
from dataclasses import dataclass

from ntintel.dataset import Product

# The package that a product's prices are told in. Any other kind comes in one form only.
PIECES = {
    "booster_pack": "booster_box",
    "starter_deck": "starter_deck",
    "double_pack": "double_pack",
    "blister": "blister",
}


@dataclass(frozen=True)
class Measure:
    piece: str
    count: int  # how many of it are in the package
    confirmed: bool = True  # and whether more than one source says so


ONE_OF_MANY = 0.4  # of what its pieces cost one by one. No shop sells a case for less


def priced_as_one(
    product: Product, unit: str, price: float | None, singles: Mapping[str, float]
) -> int | None:
    """By how many percent the price of a case or a display is below that of its pieces, where it
    is so far below that it must be the price of something smaller. None where nothing is wrong.

    `singles` are the prices of the same shop for the same product, by unit, in one currency.
    """
    whole = measure(product, unit)
    if not price or not whole:
        return None
    for other, each in singles.items():
        part = measure(product, other)
        if part and each and part.count < whole.count:
            pieces = each / part.count * whole.count
            if price < pieces * ONE_OF_MANY:
                return round((1 - price / pieces) * 100)
    return None


def measure(product: Product, unit: str | None) -> Measure | None:
    """None where the sources do not say how many pieces the package holds."""
    piece = PIECES.get(product.kind)
    if piece is None:
        return Measure(unit, 1) if unit else None
    inside = {u.kind: u for u in product.units}
    count, confirmed, seen = 1, True, set()
    while unit != piece:
        package = inside.get(unit or "")
        if package is None or unit in seen:
            return None
        seen.add(unit)
        count *= package.quantity
        confirmed = confirmed and package.status != "unverified"
        unit = package.contains
    return Measure(piece, count, confirmed)
