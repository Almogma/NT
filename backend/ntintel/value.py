"""The price of one box, blister or deck, whichever package a shop sells it in.

A case and a single box of the same set are the same goods, so their prices are compared per piece.
A single pack is never set against a box: nobody who wants a sealed box can buy one in packs.
No network and no database here.
"""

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


def measure(product: Product, unit: str | None) -> Measure | None:
    """None where the sources do not say how many pieces the package holds."""
    piece = PIECES.get(product.kind)
    if piece is None:
        return Measure(unit, 1) if unit else None
    inside = {u.kind: u for u in product.units}
    count, seen = 1, set()
    while unit != piece:
        package = inside.get(unit or "")
        if package is None or unit in seen:
            return None
        seen.add(unit)
        count *= package.quantity
        unit = package.contains
    return Measure(piece, count)
