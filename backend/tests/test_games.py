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


def test_monitoring_and_research_of_one_piece_wait_for_the_owner():
    settings = json.loads((ROOT / GAMES["one-piece"].data / "agent.json").read_text("utf-8"))
    assert settings["monitor"]["paused"] and settings["research"]["paused"]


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
