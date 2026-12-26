"""The search for new shops, against a stand-in for the service."""

import httpx
from pinned import pinned

from ntintel import finder
from ntintel.dataset import read_dataset


def row(url, title="Naruto Card Game NT-01 Booster Box", **about):
    return {"url": url, "title": title, "acquired_at": "2026-12-16T01:00:00Z"} | about


def test_only_new_sites_that_name_the_game_are_leads():
    known = finder.recorded(pinned(read_dataset()))
    assert {"nosolomerch.com", "collectorsemporium.com"} <= known
    found = finder.leads(
        [
            row("https://www.nosolomerch.com/x"),
            row("https://shop.collectorsemporium.com/x"),
            row("https://new-shop.test/box", snippet="In stock"),
            row("https://www.new-shop.test/deck"),
            row("https://food.test/garlic", title="Garlic oil"),
            row("https://www.ebay.com.test/itm/1"),
        ],
        known,
    )
    assert [lead.host for lead in found] == ["new-shop.test", "ebay.com.test"]
    assert (found[0].text, found[0].seen, found[0].closed) == ("In stock", "2026-12-16", None)


def test_a_site_that_bars_programs_is_marked():
    [lead] = finder.leads([row("https://cartellgames.com.au/products/x")], set())
    assert lead.closed


def test_a_refusal_stops_the_search_and_keeps_what_was_found(capsys):
    answers = [httpx.Response(200, json={"results": [row("https://a.test")]}), httpx.Response(429)]
    client = httpx.Client(transport=httpx.MockTransport(lambda _: answers.pop(0)))
    assert len(finder.search(client, ["one", "two", "three"], pause=0)) == 1
    assert answers == [] and "429" in capsys.readouterr().err
