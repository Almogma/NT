"""What a listing really sells: which product, edition and package, and what its price is for.

Shops and posts name the same goods in many ways, and call a deposit or a single deck by the name
of the whole box. Every agent asks here, so that a price is compared only with the price of the
same thing. frontend/src/identity.ts follows the same rules, from the same data/recognition.json,
and is tested on the same cases.

    python -m ntintel.identity "Naruto Card Game Booster Box NT-01 ENG" [address]
"""

import json
import re
import sys
import unicodedata
from collections.abc import Iterable
from dataclasses import asdict, dataclass, field
from functools import cache
from typing import Literal
from urllib.parse import unquote, urlsplit

from ntintel.connectors import OTHER
from ntintel.dataset import (
    Dataset,
    Language,
    Offer,
    Product,
    read_dataset,
    valid_barcode,
)
from ntintel.games import data_file

PriceKind = Literal["full", "deposit", "interest", "unknown"]
Confidence = Literal["certain", "likely", "possible", "none"]

# The packages of each product, from the smallest. Any other product comes in one form only.
CHAINS = {
    "booster_pack": ("booster_pack", "booster_box", "booster_case"),
    "starter_deck": ("starter_deck", "starter_display", "starter_case"),
    "double_pack": ("double_pack", "display", "double_case"),
    # A blister has no display of its own: whatever holds many of them is the case.
    "blister": ("blister", "blister_case", "blister_case"),
}
LEVELS = ("single", "box", "case")
# Kinds whose name says more than a code beside it: a double pack is often listed with NT-01.
OWN_NAME = ("double_pack", "blister", "starter_set", "premium", "accessory")
# With one of these, the price may belong to something else and is not compared.
UNSAFE = {
    "unit_mixed",
    "unit_mismatch",
    "unit_unclear",
    "several_units",
    "packaging_mismatch",
    "not_genuine",
    "empty_box",
    "mystery",
    "digital",
    "not_sealed",
    "product_mismatch",
}
DOUBTFUL = {"language_unstated", "language_both", "code_and_name", "barcode_conflict"}
LOW_PERCENT = -40  # further below the reference than this, a price is often a deposit or one pack


@dataclass(frozen=True)
class Finding:
    id: str
    value: str | None = None


@dataclass
class Identity:
    product: str | None = None
    unit: str | None = None
    language: Language | None = None
    price_kind: PriceKind = "unknown"
    confidence: Confidence = "none"
    reasons: list[Finding] = field(default_factory=list)
    warnings: list[Finding] = field(default_factory=list)
    comparable: bool = False


@cache
def _rules() -> dict:
    return json.loads(data_file("recognition").read_text("utf-8"))


@cache
def _pattern(source: str) -> re.Pattern:
    return re.compile(source, re.IGNORECASE)


def _plain(text: str) -> str:
    text = unicodedata.normalize("NFKC", text).lower()
    return re.sub(r"\s+", " ", re.sub(r"[\u2010-\u2015]", "-", text)).strip()


def _page_name(url: str | None) -> str:
    """The words in an address. Its longest part names the page; others are often numbers."""
    parts = unquote(urlsplit(url or "").path).split("/")
    name = re.sub(r"\.(html?|php|aspx?)$", "", max(parts, key=len))
    return _plain(re.sub(r"[-_+]", " ", name))


class _Text:
    """The title first. The address answers only what the title leaves open."""

    def __init__(self, title: str, url: str | None):
        self.places = (_plain(title), _page_name(url))

    def find(self, source: str) -> re.Match | None:
        return next((m for p in self.places if (m := _pattern(source).search(p))), None)

    def all(self, source: str) -> list[re.Match]:
        for place in self.places:
            if found := [*_pattern(source).finditer(place)]:
                return found
        return []

    def number(self, source: str) -> int | None:
        found = self.find(source)
        return int(next(g for g in found.groups() if g)) if found else None


def _base(product: Product) -> str:
    return product.id.removesuffix(f"-{product.language}")


def identify(
    data: Dataset,
    title: str,
    *,
    url: str | None = None,
    code: str | None = None,
    barcode: str | None = None,
    unit: str | None = None,
    language: Language | None = None,
    price_kind: PriceKind | None = None,
    country: str | None = None,
    percent: float | None = None,
    product: str | None = None,
) -> Identity:
    """`unit`, `language` and `price_kind` are what the source states apart from the title.

    `product` is the one that somebody read the page for. A title that has its code or its set need
    not name the game as well.

    `country` is the seller's: it suggests an edition where none is stated. `percent` is the
    distance of the price from the reference price, when it is known.
    """
    rules, text = _rules(), _Text(title, url)
    result = Identity()
    reasons, warnings = result.reasons, result.warnings

    if found := text.find(rules["other_games"]):
        warnings.append(Finding("other_game", found[0]))
        return result

    _read_offer(result, rules, text, price_kind, percent)
    held = _by_barcode(data, text, barcode, warnings)
    if held:
        reasons.append(Finding("barcode", held[1].value))
    expected = next((p for p in data.products if p.id == product), None)
    known = _by_name(data, rules, text, code, held, expected, result)
    if known is None:
        _new_product(rules, text, unit, result)
        return result
    base, strong = known

    edition = _edition(data, rules, text, base, held, language, country, result)
    if edition is None:
        return result
    result.product, result.language = edition.id, edition.language
    result.unit = _package(edition, rules, text, unit, held, result)

    said = {w.id for w in warnings}
    if not strong or said & DOUBTFUL:
        result.confidence = "possible"
    else:
        sure = {r.id for r in reasons} & {"barcode", "code"}
        clear = result.unit and not said & UNSAFE and not any(r.id == "market" for r in reasons)
        result.confidence = "certain" if sure and clear else "likely"
    result.comparable = (
        result.unit is not None
        and result.confidence in ("certain", "likely")
        and result.price_kind in ("full", "unknown")
        and not said & UNSAFE
    )
    return result


@dataclass(frozen=True)
class Sought:
    """What a page is read for, to tell its price from the other prices and products there."""

    product: Product
    unit: str
    whole: bool = True  # the price of all of it, and not a deposit
    sizes: bool = True  # false where a box and its case share the page, whose title names one

    def fits(self, words: str, name: str, unit: bool = True) -> int:
        """`OTHER` when the words name something else, and otherwise how much of what is sought
        they name. The name of the product answers what a price's own words leave open."""
        rules, text = _rules(), _Text(words, None)
        text.places = (_plain(words), _plain(name))
        named = text.find(rules["game"]) is not None
        if text.find(rules["other_games"]) or (text.find(rules["other_brands"]) and not named):
            return OTHER
        part = self.whole and text.find(rules["price_kinds"]["deposit"])
        if part and not text.find(rules["whole_price"]):
            return OTHER
        kind = _kind(rules, text)
        if kind in OWN_NAME and kind != self.product.kind and "starter" not in kind:
            return OTHER
        told = [self._code(rules, text), self._language(rules, text)]
        if unit and (words or self.sizes):
            told.append(self._unit(rules, text, words))
        return OTHER if OTHER in told else sum(told)

    def names(self, words: str) -> bool:
        """Whether the words name the game or this product at all."""
        rules, text = _rules(), _Text(words, None)
        aliases = any(_plain(a.text) in text.places[0] for a in self.product.aliases)
        return aliases or bool(text.find(rules["game"])) or self._code(rules, text) > 0

    def elsewhere(self, words: Iterable[str], before: str) -> bool:
        """Whether the words name another package, and the words of the page before did not."""
        said = {self._package(w) for w in words} - {None}
        old = self._package(re.sub(r"[-_+]", " ", before))
        return self.sizes and bool(said) and not said & {self.unit, old}

    def _package(self, words: str) -> str | None:
        size = {u.kind: u.quantity for u in self.product.units}
        return _stated_package(self.product.kind, size, _rules(), _Text(words, None), [])

    def _code(self, rules: dict, text: _Text) -> int:
        if codes := {f"{m[1]}-{m[2]}".upper() for m in text.all(rules["codes"])}:
            return 1 if self.product.code in codes else OTHER
        base = _base(self.product)
        sets = {b for b, source in rules["names"] if text.find(source)}
        if {b for b in sets if base in (b, f"{b}-{self.product.kind}")}:
            return 1
        return OTHER if sets - {rules["game_name"]} else 0

    def _language(self, rules: dict, text: _Text) -> int:
        for place in text.places:
            said = {n for n, source in rules["language"].items() if _pattern(source).search(place)}
            if self.product.language in said:
                return 1
            if said or _pattern(rules["other_editions"]).search(place):
                # "Japanese 4th Anniversary Set EN" is the English edition of it.
                own = re.search(rf"(?<![a-z]){self.product.language}(?![a-z])", place)
                return 0 if own else OTHER
        return 0

    def _unit(self, rules: dict, text: _Text, words: str) -> int:
        size, doubts = {u.kind: u.quantity for u in self.product.units}, []
        if any(_pattern(source).search(_plain(words)) for source in rules["levels"].values()):
            text = _Text(words, None)  # A price that names its own package needs no other name.
        found = _stated_package(self.product.kind, size, rules, text, doubts)
        boxes = next((w.value for w in doubts if w.id == "several_units"), None)
        case = next((u for u in self.product.units if u.kind == self.unit), None)
        if boxes and case and case.contains == found and boxes == str(case.quantity):
            return 1  # "12 boxes" is a case.
        if found is None:
            return 0
        if found != self.unit:
            # "Booster pack" is the product's own name, but a price's own words mean one pack.
            own = found == self.product.kind and not _pattern(rules["levels"]["single"]).search(
                _plain(words)
            )
            return 0 if own else OTHER
        return OTHER if words and {w.id for w in doubts} & UNSAFE else 1


def check_offer(data: Dataset, offer: Offer, percent: float | None = None) -> Identity | None:
    """What the shop's own title says against the record. Without a title the words in the page's
    address can confirm the record, but never speak against it. None when nothing does either."""
    product = next(p for p in data.products if p.id == offer.product)
    if not offer.title:
        found = _by_address(data, offer, product.language, percent)
        return _unstated(data, offer, product, offer.url, found)
    found = identify(
        data,
        offer.title,
        unit=offer.unit,
        # A shop may leave the edition out of its title: the record says how it was read.
        language=None if _states_language(offer.title) else product.language,
        price_kind=offer.price_kind,
        percent=percent,
        product=offer.product,
    )
    if found.product != offer.product:
        found.warnings.append(Finding("product_mismatch", found.product))
        found.comparable = False
    return _unstated(data, offer, product, offer.title, found)


def _unstated(
    data: Dataset, offer: Offer, product: Product, words: object, found: Identity | None
) -> Identity | None:
    """What the page leaves open is no fact, even where somebody had to file it as something."""
    missing = [] if offer.unit_stated else ["unit_unstated"]
    if not offer.language_stated and not _states_language(str(words)):
        country = next((s.country for s in data.suppliers if s.id == offer.supplier), None)
        if not _sold_there(data, product, country):
            missing.append("language_unstated")
    if missing:
        found = found or Identity(product.id, offer.unit, product.language, offer.price_kind)
        found.warnings += [Finding(m) for m in missing]
        found.confidence, found.comparable = "possible", False
    elif found and not offer.language_stated and found.confidence == "certain":
        found.confidence = "likely"
    return found


def _sold_there(data: Dataset, product: Product, country: str | None) -> bool:
    """Whether sources name this edition for the shop's country, or no other can be sold there."""
    homes = _rules().get("home_of", {})

    def places(edition: Product) -> set[str] | None:
        """None where it may be sold anywhere."""
        markets = [m.countries for m in edition.sold_in]
        if edition.language in homes:
            markets.append(homes[edition.language])
        return {c for m in markets for c in m} if markets and all(markets) else None

    if any(country in market.countries for market in product.sold_in):
        return True
    others = [p for p in data.products if _base(p) == _base(product) and p.id != product.id]
    here = (lambda found: found is None or country in found) if country else (lambda _: True)
    return not any(here(places(p)) for p in others)


def _by_address(
    data: Dataset, offer: Offer, language: Language, percent: float | None
) -> Identity | None:
    words = _page_name(str(offer.url))
    found = identify(
        data,
        words,
        unit=offer.unit,
        language=None if _states_language(words) else language,
        price_kind=offer.price_kind,
        percent=percent,
    )
    if found.product != offer.product or not found.comparable:
        return None
    found.confidence = "likely"  # An address can keep the words of an earlier listing.
    found.reasons.append(Finding("address"))
    return found


def _states_language(title: str) -> bool:
    text = _plain(title)
    return any(_pattern(source).search(text) for source in _rules()["language"].values())


def _read_offer(
    result: Identity, rules: dict, text: _Text, price_kind: PriceKind | None, percent: float | None
) -> None:
    if price_kind and price_kind != "unknown":
        result.price_kind = price_kind
    else:
        result.price_kind = next(
            (kind for kind, source in rules["price_kinds"].items() if text.find(source)), "unknown"
        )
    if result.price_kind in ("deposit", "interest"):
        result.warnings.append(Finding(f"price_{result.price_kind}"))
    for name, source in rules["suspicious"]:
        if found := text.find(source):
            result.warnings.append(Finding(name, found[0]))
    if percent is not None and percent <= LOW_PERCENT:
        result.warnings.append(Finding("price_low", str(round(abs(percent)))))


def _by_barcode(data: Dataset, text: _Text, barcode: str | None, warnings: list[Finding]):
    """The product and the barcode record that a number on the page belongs to."""
    printed = {b.value.zfill(13): (p, b) for p in data.products for b in p.barcodes}
    if barcode:
        digits = re.sub(r"\D", "", barcode)
        if not valid_barcode(digits):
            warnings.append(Finding("barcode_invalid", barcode))
        elif held := printed.get(digits.zfill(13)):
            return held
        else:
            warnings.append(Finding("barcode_unknown", digits))
    for found in text.all(r"(?<!\d)\d{12,13}(?!\d)"):
        if held := printed.get(found[0].zfill(13)):
            return held
    return None


def _kind(rules: dict, text: _Text) -> str | None:
    """A code in the title settles it, whatever the address says about another product."""
    places = text.places[:1] if _pattern(rules["codes"]).search(text.places[0]) else text.places
    return next(
        (k for place in places for k, source in rules["kinds"] if _pattern(source).search(place)),
        None,
    )


def _by_name(
    data: Dataset,
    rules: dict,
    text: _Text,
    code: str | None,
    held,
    expected: Product | None,
    result: Identity,
):
    """The product without its edition, and whether that rests on more than there being only one."""
    warnings, reasons = result.warnings, result.reasons
    named = text.find(rules["game"]) is not None
    spelled = _pattern(rules["codes"]).finditer(_plain(code)) if code else text.all(rules["codes"])
    codes = [*dict.fromkeys(f"{m[1]}-{m[2]}".upper() for m in spelled)]
    catalogue = {p.code: p for p in data.products if p.code and p.kind != "blister"}
    kind = _kind(rules, text)
    if expected:  # The page is known to be of this game.
        named = named or expected.code in codes
        sets = (b for b, source in rules["names"] if text.find(source))
        named = named or any(_base(expected) in (b, f"{b}-{expected.kind}") for b in sets)

    if not named and not held and not any(c.startswith(f"{rules['own_code']}-") for c in codes):
        warnings.append(Finding("not_this_game"))
        return None
    for unknown in (c for c in codes if c not in catalogue):
        warnings.append(Finding("code_unknown", unknown))
    ours = [c for c in codes if c in catalogue]
    if held:
        if ours and held[0].code not in ours:
            warnings.append(Finding("barcode_conflict", ours[0]))
        return _base(held[0]), True
    if len(ours) > 1:
        warnings.append(Finding("several_products", ", ".join(ours)))
        return None
    if ours:
        # One set has its packs in boxes and its blisters under the same code.
        same = (p for p in data.products if p.code == ours[0] and p.kind == kind)
        product = next(same, catalogue[ours[0]])
        if kind in (None, product.kind):
            reasons.append(Finding("code", ours[0]))
            return _base(product), True
        warnings.append(Finding("code_and_name", ours[0]))
        if kind not in OWN_NAME:
            reasons.append(Finding("code", ours[0]))
            return _base(product), False
    elif codes:
        return None  # a product that is not in the catalogue yet
    if kind == "promo":
        warnings.append(Finding("promo"))
        return None

    title = text.places[0]
    for product in data.products:
        for alias in product.aliases:
            if _plain(alias.text) in title:
                reasons.append(Finding("alias", alias.text))
                return _base(product), True
    sure = kind in OWN_NAME
    if kind is None and any(text.find(rules["levels"][name]) for name in ("box", "case")):
        kind = "booster_pack"  # what shops mean by a plain "Naruto card game box"
    bases = [*dict.fromkeys(_base(p) for p in data.products if p.kind == kind)]
    named_sets = [b for b, source in rules["names"] if text.find(source)]
    # A set's blisters go by the set's name, with the kind added: op-18-blister.
    match = [b for n in named_sets for b in (n, f"{n}-{kind}") if b in bases]
    if len(match) > 1:  # the hero's name is also the name of the game
        match = [b for b in match if b != rules["game_name"]]
    if len(match) > 1:
        warnings.append(Finding("several_products", ", ".join(m.upper() for m in match)))
        return None
    if match or len(bases) == 1:
        reasons.append(Finding("name"))
        return (match or bases)[0], bool(match) or sure
    warnings.append(Finding("product_unclear"))
    return None


def _edition(
    data: Dataset,
    rules: dict,
    text: _Text,
    base: str,
    held,
    language: Language | None,
    country: str | None,
    result: Identity,
) -> Product | None:
    warnings, reasons = result.warnings, result.reasons
    editions = {p.language: p for p in data.products if _base(p) == base}
    if found := text.find(rules["other_editions"]):
        warnings.append(Finding("edition_untracked", found[0]))
        return None
    said = [name for name, source in rules["language"].items() if text.find(source)]
    if language:
        said = [language]
    if held:
        if len(said) == 1 and said[0] != held[0].language:
            warnings.append(Finding("barcode_conflict", said[0]))
        return held[0]
    if len(said) == 1:
        reasons.append(Finding("language", said[0]))
        if said[0] not in editions:
            warnings.append(Finding("edition_unknown", said[0]))
        return editions.get(said[0])
    if len(said) > 1:
        warnings.append(Finding("language_both"))
        return editions.get("en") or next(iter(editions.values()))
    if len(editions) == 1:
        (only,) = editions.values()
        if only.language not in ("en", "ja"):
            warnings.append(Finding("language_unstated"))
        return only
    # Shops in France and its neighbours sell the French edition and often leave that out.
    at_home = next((n for n, c in rules.get("home_of", {}).items() if country in c), None)
    if at_home in editions:
        warnings.append(Finding("language_unstated"))
        return editions[at_home]
    if "ja" in editions and _pattern(rules["kana"]).search(text.places[0]):
        reasons.append(Finding("language", "ja"))
        return editions["ja"]
    if country:
        for product in editions.values():
            if any(country in market.countries for market in product.sold_in):
                reasons.append(Finding("market", country))
                return product
        if country != "CN":  # China has an edition of its own, which is not followed here
            reasons.append(Finding("market", country))
            return editions["en"]
    warnings.append(Finding("language_unstated"))
    kanji = "ja" in editions and _pattern(r"[\u4e00-\u9fff]").search(text.places[0])
    return editions["ja" if kanji else "en"]


def _package(
    product: Product, rules: dict, text: _Text, stated: str | None, held, result: Identity
) -> str | None:
    warnings, reasons = result.warnings, result.reasons
    found = None
    if not (stated and text.find(rules["mixed_levels"])):
        size = {u.kind: u.quantity for u in product.units}
        found = _stated_package(product.kind, size, rules, text, warnings)
    if stated and found and stated != found:
        # "Booster pack" is the product's own name, so it does not contradict a box.
        by_name = found == product.kind
        warnings.append(Finding("unit_unstated") if by_name else Finding("unit_mismatch", found))
    unit = stated or found
    if unit:
        reasons.append(Finding("unit", unit))
    if held:
        if unit is None and not {w.id for w in warnings} & UNSAFE:
            unit = held[1].unit
            reasons.append(Finding("unit", unit))
        elif unit and held[1].unit != unit:
            warnings.append(Finding("barcode_other_unit", held[1].unit))
    if unit is None and not {w.id for w in warnings} & UNSAFE:
        warnings.append(Finding("unit_unstated"))
    return unit


def _new_product(rules: dict, text: _Text, unit: str | None, result: Identity) -> None:
    """A code that is not in the catalogue yet still tells a case from a box."""
    code = next((w.value for w in result.warnings if w.id == "code_unknown"), None)
    kind = rules["code_kinds"].get(code.split("-")[0]) if code else None
    # A set that is known, but not yet as a blister: the first case of one must not go unnamed.
    if any(w.id == "code_and_name" for w in result.warnings) and _kind(rules, text) == "blister":
        kind = "blister"
    if kind:
        result.unit = unit or _stated_package(kind, {}, rules, text, result.warnings)


def _stated_package(
    kind: str, size: dict[str, int], rules: dict, text: _Text, warnings: list[Finding]
) -> str | None:
    chain = CHAINS.get(kind)
    if chain is None:
        return kind
    if text.find(rules["mixed_levels"]):
        warnings.append(Finding("unit_mixed"))
        return None

    single, box, case = chain
    counts, booster = rules["counts"], kind in ("booster_pack", "blister")
    inside = text.number(counts["booster_pack" if booster else "starter_deck"])
    if not booster:
        inside = inside if inside and inside > 1 else text.number(counts["in_display"])
    boxes = text.number(counts["booster_box"])

    # The title decides first, and in it the largest package named.
    level = next(
        (
            name
            for place in text.places
            for name in reversed(LEVELS)
            if _pattern(rules["levels"][name]).search(place)
        ),
        None,
    )
    if level == "case":
        _compare_size(size.get(case), inside if case == box else boxes, warnings)
        return case
    if level == "box":
        if not booster and not inside and not text.find(r"display"):
            warnings.append(Finding("unit_unclear"))  # shops also call one deck a box
            return None
        if boxes and boxes > 1 and boxes != inside:
            warnings.append(Finding("several_units", str(boxes)))
        _compare_size(size.get(box), inside, warnings)
        return box
    if inside and inside > 1:
        if inside == size.get(box):
            return box
        warnings.append(Finding("several_units", str(inside)))
        return single
    # "Naruto ST-01" alone, or with a barcode, says nothing about one deck or a whole display.
    named = kind != "booster_pack" and text.find(dict(rules["kinds"])[kind])
    return single if level or named else None


def _compare_size(known: int | None, said: int | None, warnings: list[Finding]) -> None:
    if known and said and said > 1 and said != known:
        warnings.append(Finding("packaging_mismatch", f"{said}/{known}"))


def main() -> int:
    if not 2 <= len(sys.argv) <= 3:
        print(__doc__, file=sys.stderr)
        return 2
    address = sys.argv[2] if len(sys.argv) == 3 else None
    found = identify(read_dataset(), sys.argv[1], url=address)
    print(json.dumps(asdict(found), ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
