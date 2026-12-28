"""Every game that is ready has sound data of its own. The game is chosen when Python starts."""

import json
import os
import subprocess
import sys

import pytest

from ntintel.dataset import Dataset, find_problems, for_game
from ntintel.games import GAME, ROOT, SHARED, data_path, read_games

GAMES = {g.id: g for g in read_games()}
OTHERS = [g for g in GAMES if g != "naruto"]


def run(game: str, *args: str) -> subprocess.CompletedProcess:
    env = os.environ | {"NT_GAME": game}
    return subprocess.run([sys.executable, *args], env=env, capture_output=True, text=True)


def test_without_a_choice_it_is_naruto():
    assert GAME.id == "naruto"
    assert data_path("offers") == "data/offers.json"


@pytest.mark.parametrize("game", OTHERS)
def test_every_game_has_sound_data(game):
    done = run(game, "-m", "ntintel.dataset")
    assert done.stdout.strip() == "dataset is sound", done.stdout + done.stderr


@pytest.mark.parametrize("game", OTHERS)
def test_shared_files_are_kept_once(game):
    folder = ROOT / GAMES[game].data
    assert not {p.stem for p in folder.glob("*.json")} & SHARED
    assert data_path("suppliers", GAMES[game]) == "data/suppliers.json"
    assert data_path("offers", GAMES[game]) == f"{GAMES[game].data}/offers.json"


def test_research_of_one_piece_waits_for_the_owner():
    settings = json.loads((ROOT / GAMES["one-piece"].data / "agent.json").read_text("utf-8"))
    assert settings["research"]["paused"]


def test_a_planned_game_cannot_run():
    done = run("pokemon", "-c", "import ntintel.games")
    assert done.returncode and "has no game 'pokemon' that is ready" in done.stderr


def test_only_bandai_can_name_a_distributor_of_another_game():
    from ntintel.dataset import read_dataset

    data = read_dataset()
    verified = next(s for s in data.suppliers if s.status == "verified_supplier")
    claim = {
        "text": "Named by the shop",
        "text_he": "לפי החנות",
        "url": "https://example.com/",
        "checked_at": "2026-12-24T00:00:00Z",
        "kind": "retailer_page",
    }
    listing = {
        "supplier": verified.id,
        "distributor": True,
        "languages": ["en"],
        "claims": [claim],
    }
    raw = data.model_dump() | {"listings": [listing]}
    problem = f"listing {verified.id}: only Bandai can name a distributor"
    assert problem in find_problems(Dataset.model_validate(raw))

    # Without a listing, being Naruto's distributor says nothing about another game.
    seen = for_game(data, GAMES["one-piece"])
    assert next(s for s in seen.suppliers if s.id == verified.id).status == "trusted_candidate"


def test_a_stores_own_rules_hold_for_every_game():
    from ntintel.dataset import ALLOCATION_ANSWERS, AllocationTerms, read_dataset, store_terms

    def answer(value: str, url: str) -> dict:
        source = {"url": url, "checked_at": "2026-12-24T00:00:00Z", "kind": "retailer_page"}
        return {"value": value, "source": source | {"text": "Read there."}}

    empty = dict.fromkeys(ALLOCATION_ANSWERS)
    policy, page = "https://shop.example/refunds", "https://shop.example/products/naruto-nt-01"
    shared = [
        {"supplier": "a", "products": None}
        | empty
        | {
            "basis": answer("retailer_confirmed", policy),
            "reducible": answer("yes", page),
            "cancellation": answer("no", policy),
            "deposit": answer("no", policy),
        },
        {"supplier": "b", "products": ["nt-01-en"]} | empty | {"deposit": answer("no", policy)},
    ]
    own = {"supplier": "a", "products": None} | empty | {"deposit": answer("refundable", policy)}
    data = read_dataset(ROOT / "data").model_copy(
        update={"allocations": [AllocationTerms.model_validate(own)]}
    )
    [row] = store_terms([AllocationTerms.model_validate(x) for x in shared], data)
    # Nothing about one allocation or from a page about Naruto, and this game's answer comes first.
    assert row.basis is None and row.reducible is None
    assert row.cancellation and row.cancellation.value == "no"
    assert row.deposit and row.deposit.value == "refundable"


CASES = json.loads((ROOT / "frontend/src/samples/blister_cases.json").read_text("utf-8"))


@pytest.mark.parametrize(
    "case", CASES["cases"], ids=lambda c: " ".join([c["title"], c.get("country", "")]).strip()
)
def test_a_blister_is_never_taken_for_something_else(monkeypatch, case):
    from ntintel import identity

    rules = json.loads((ROOT / GAMES["one-piece"].data / "recognition.json").read_text("utf-8"))
    monkeypatch.setattr(identity, "_rules", lambda: rules)
    raw = {"products": CASES["products"]}
    data = Dataset.model_validate({name: raw.get(name, []) for name in Dataset.model_fields})
    found = identity.identify(data, case["title"], country=case.get("country"))
    assert {name: getattr(found, name) for name in ("product", "unit", "comparable")} == {
        name: case[name] for name in ("product", "unit", "comparable")
    }


@pytest.mark.parametrize("game", GAMES)
def test_every_set_picture_is_in_the_repository(game):
    sets = json.loads((ROOT / data_path("sets", GAMES[game])).read_text("utf-8"))
    public = ROOT / ("frontend/public" if game == "naruto" else f"games/{game}/public")
    assert sets
    for one in sets:
        assert one["about"]["en"] and one["about"]["he"], one["products"]
        if one["picture"]:
            assert (public / "sets" / one["picture"]["file"]).is_file(), one["products"]


@pytest.mark.parametrize(
    ("title", "product"),
    [
        ("One Piece Card Game Japanese 4th Anniversary Set - EN", "anniversary-4-en"),
        ("ONE PIECE Card Game 4th Anniversary Set Japanese", "anniversary-4-ja"),
        ("One Piece Chinese 4th Anniversary Set 12 Zodiac", None),
        ("One Piece OP18 The Dominance of God 4th Anniversary Booster Box EN", "op-18-en"),
        ("One Piece Card Game Premium Card Collection 25th Edition", None),
    ],
)
def test_the_anniversary_set_is_told_from_what_resembles_it(monkeypatch, title, product):
    from ntintel import identity

    folder = ROOT / GAMES["one-piece"].data
    rules = json.loads((folder / "recognition.json").read_text("utf-8"))
    monkeypatch.setattr(identity, "_rules", lambda: rules)
    raw = {"products": json.loads((folder / "products.json").read_text("utf-8"))}
    data = Dataset.model_validate({name: raw.get(name, []) for name in Dataset.model_fields})
    assert identity.identify(data, title).product == product
