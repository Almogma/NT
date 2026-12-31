import json
import ssl
import struct
from datetime import UTC, date, datetime, timedelta

import httpx
import pytest

from ntintel import sites, trust
from ntintel.dataset import DATA_DIR, Risk, read_dataset
from ntintel.sites import (
    CERT_POLSKA,
    LIMITS,
    Outside,
    Sites,
    ask_dns,
    domain_of,
    read_answer,
    resembles,
    update,
)

NOW = datetime(2026, 12, 24, 12, 0, tzinfo=UTC)
STORE, HOST = "jumpichiban", "jumpichiban.com"
CLEAN = (0, 0, ["203.0.113.5"])
BLOCKED = {sites.QUAD9: (3, 0, []), sites.CLOUDFLARE: (0, 0, ["0.0.0.0"])}


def resolver(server, name):
    return BLOCKED[server] if name == sites.TEST_NAMES[server] else CLEAN


class World(Outside):
    """The network of a good day. Each test spoils one thing."""

    def __init__(self, warned=(), pages=None, status=200, dns=None, ends=None, everywhere=False):
        self.calls = []
        listed = "\n".join([*(f"bad{i}.example" for i in range(2000)), *warned])

        def answer(request: httpx.Request) -> httpx.Response:
            url = str(request.url)
            self.calls.append(url)
            if url == CERT_POLSKA:
                return httpx.Response(status, text=listed)
            for start, body in (pages or {}).items():
                if url.startswith(start):
                    return httpx.Response(200, json=body)
            return httpx.Response(404)

        def certificate(host):
            if isinstance(ends, Exception) and (host != "example.com" or everywhere):
                raise ends
            return NOW + timedelta(days=60)

        client = httpx.Client(transport=httpx.MockTransport(answer))
        super().__init__(client, dns or resolver, certificate)


@pytest.fixture(scope="module")
def data():
    """Only the stores these tests speak of, so that a pass reaches all of them."""
    whole = read_dataset()
    kept = {STORE, "oupi", "nin-nin-game", "gametrade"}
    return whole.model_copy(update={"suppliers": [s for s in whole.suppliers if s.id in kept]})


@pytest.fixture(scope="module")
def history(data):
    return trust.update(None, data, NOW)


def run(data, history, world=None, before=None, now=NOW):
    return update(before, data, history, world or World(), now)


def checks(result, store=STORE):
    return {c.id: c.result for c in result.suppliers[store].checks}


def conditions(result, store=STORE):
    return {c.id: c.result for c in result.suppliers[store].conditions}


def edit(data, **fields):
    records = [c.model_copy(update=fields) if c.supplier == STORE else c for c in data.credibility]
    return data.model_copy(update={"credibility": records})


def record(data):
    return next(c for c in data.credibility if c.supplier == STORE)


def test_a_store_that_passes_everything_is_listed(data, history):
    store = run(data, history).suppliers[STORE]
    assert store.listed and store.result == "passed"
    assert {c.result for c in store.checks} == {"passed"}
    assert {c.id for c in store.checks} == set(sites.CheckId.__args__)


def test_a_store_without_a_register_or_not_for_consumers_is_not(data, history):
    result = run(data, history)
    assert conditions(result, "nin-nin-game")["register"] == "unknown"
    assert conditions(result, "gametrade")["consumer"] == "failed"
    assert not result.suppliers["nin-nin-game"].listed
    assert not result.suppliers["gametrade"].listed


def test_a_store_that_sells_only_to_businesses_is_not_listed(data, history):
    account = data.accounts[0].model_copy(update={"supplier": STORE, "audience": "business"})
    result = run(data.model_copy(update={"accounts": [account]}), history)
    assert conditions(result)["consumer"] == "failed"
    assert not result.suppliers[STORE].listed


@pytest.mark.parametrize("listed", [HOST, "com.example", f"www.{HOST}"])
def test_the_warning_list_covers_the_domain_and_what_is_under_it(data, history, listed):
    result = run(data, history, World(warned=[listed]))
    hit = listed == HOST
    assert checks(result)["phishing_lists"] == ("failed" if hit else "passed")
    assert result.suppliers[STORE].listed is not hit


@pytest.mark.parametrize(
    ("server", "answer", "expected"),
    [
        (sites.QUAD9, (3, 0, []), "failed"),  # blocked
        (sites.QUAD9, (3, 1, []), "unknown"),  # there is no such name
        (sites.QUAD9, (2, 0, []), "unknown"),
        (sites.QUAD9, None, "unknown"),
        (sites.CLOUDFLARE, (0, 0, ["0.0.0.0"]), "failed"),
        (sites.CLOUDFLARE, (0, 0, []), "unknown"),
        (sites.CLOUDFLARE, None, "unknown"),
    ],
)
def test_filtering_resolvers(data, history, server, answer, expected):
    def dns(asked, name):
        return answer if (asked, name) == (server, HOST) else resolver(asked, name)

    world = World(dns=dns)
    result = run(data, history, world)
    assert checks(result)["phishing_lists"] == expected
    assert not result.suppliers[STORE].listed


@pytest.mark.parametrize("always", [(3, 0, []), CLEAN, (0, 0, ["0.0.0.0"])])
def test_a_network_that_answers_for_the_resolvers_accuses_nobody(data, history, always):
    result = run(data, history, World(dns=lambda server, name: always))
    assert {checks(result, s.id)["phishing_lists"] for s in data.suppliers} == {"unknown"}


def test_an_unreadable_or_empty_list_is_not_a_clean_answer(data, history):
    assert checks(run(data, history, World(status=503)))["phishing_lists"] == "unknown"
    short = World()
    short.client = httpx.Client(
        transport=httpx.MockTransport(lambda r: httpx.Response(200, text="<html>sorry</html>"))
    )
    assert checks(run(data, history, short))["phishing_lists"] == "unknown"


def test_certificates(data, history):
    bad = ssl.SSLCertVerificationError("no")
    bad.verify_message = "certificate has expired"
    assert checks(run(data, history, World(ends=bad)))["https_certificate"] == "failed"
    blind = run(data, history, World(ends=bad, everywhere=True))
    assert checks(blind)["https_certificate"] == "unknown"
    silent = run(data, history, World(ends=TimeoutError()))
    assert checks(silent)["https_certificate"] == "unknown"
    assert silent.suppliers[STORE].result == "incomplete"


@pytest.mark.parametrize(
    ("pages", "expected"),
    [
        ({"https://rdap.org/": ("rdap", "2015-01-01")}, "passed"),
        ({"https://rdap.org/": ("rdap", "2026-06-01")}, "failed"),
        ({"https://archive.org/": ("copy", "20190101000000")}, "passed"),
        # A young copy does not prove that the site is young.
        ({"https://archive.org/": ("copy", "20260901000000")}, "unknown"),
        ({}, "unknown"),
    ],
)
def test_age_of_a_domain_we_hold_no_date_for(data, history, pages, expected):
    def body(kind, value):
        if kind == "rdap":
            events = [{"eventAction": "registration", "eventDate": f"{value}T00:00:00Z"}]
            return {"events": events}
        return {"archived_snapshots": {"closest": {"status": "200", "timestamp": value}}}

    world = World(pages={start: body(*told) for start, told in pages.items()})
    assert checks(run(data, history, world), "oupi")["domain_age"] == expected


def test_domains():
    assert domain_of("https://www.chaoscards.co.uk/x") == "chaoscards.co.uk"
    assert domain_of("https://webshopnl.asmodee.com/") == "asmodee.com"
    assert domain_of("https://store.example.nl/") == "example.nl"
    assert domain_of("https://some-store.myshopify.com/") == "some-store.myshopify.com"


@pytest.mark.parametrize(
    ("domain", "twin"),
    [
        ("cardrnarket.com", "cardmarket.com"),
        ("card-market.com", "cardmarket.com"),
        ("cardmarket.shop", "cardmarket.com"),
        ("cardmarkets.com", "cardmarket.com"),
        ("cadrmarket.com", "cardmarket.com"),
        ("cardmarket.com", None),
        ("supermarket.com", None),
        ("ebuy.com", None),  # short names are alike by chance
    ],
)
def test_names_that_resemble_another(domain, twin):
    assert resembles(domain, {"cardmarket.com", "ebay.com"}) == twin


def test_no_store_on_the_list_is_called_an_imitation_by_mistake():
    whole = read_dataset()
    known = {domain_of(str(s.website)) for s in whole.suppliers if s.website} | sites.BRANDS
    found = {
        s.id: resembles(domain_of(str(s.website)), known)
        for s in whole.suppliers
        if s.website and s.status != "verified_supplier"
    }
    assert {k: v for k, v in found.items() if v} == {}


def test_a_fraud_report_keeps_a_store_out_and_is_told_as_unconfirmed(data, history):
    told = Risk(
        url="https://example.org/x",
        checked_at=NOW,
        kind="third_party_report",
        text="One buyer says so.",
        text_he="קונה אחד טוען כך.",
        rule="fraud_report_unconfirmed",
        severity=2,
    )
    result = run(edit(data, risks=[told]), history)
    check = next(c for c in result.suppliers[STORE].checks if c.id == "scam_reports")
    assert check.result == "failed" and "could not confirm" in check.text
    assert not result.suppliers[STORE].listed


def test_old_research_no_longer_rules_out_reports(data, history):
    then = NOW - timedelta(days=LIMITS["research_days"] + 1)
    result = run(edit(data, checked_at=then), history)
    assert checks(result)["scam_reports"] == "unknown"


@pytest.mark.parametrize(
    ("fields", "expected"),
    [
        ({"rating": 3.9}, "failed"),
        ({"count": 24}, "failed"),
        ({"recent_count": 4, "themes": []}, "failed"),
        ({"recent_count": None, "themes": []}, "failed"),
    ],
)
def test_reviews_must_be_many_good_and_recent(data, history, fields, expected):
    page = record(data).reviews[0].model_copy(update=fields)
    result = run(edit(data, reviews=[page]), history)
    assert conditions(result)["reviews"] == expected
    assert not result.suppliers[STORE].listed


def test_a_flag_or_a_missing_history_keeps_a_store_out(data, history):
    flagged = history.model_copy(deep=True)
    flagged.suppliers[STORE].flags = [trust.Flag(kind="rating_drop")]
    assert conditions(run(data, flagged))["risks"] == "failed"
    assert not run(data, None).suppliers[STORE].listed


def test_a_check_is_repeated_daily_kept_briefly_and_then_expires(data, history):
    first = run(data, history)
    soon = World()
    again = run(data, history, soon, first, NOW + timedelta(hours=1))
    assert soon.calls == [] and again.suppliers[STORE].checked_at == NOW

    silent = World(status=503, dns=lambda server, name: None, ends=TimeoutError())
    next_day = NOW + timedelta(days=1)
    held = run(data, history, silent, again, next_day)
    assert held.suppliers[STORE].listed
    check = held.suppliers[STORE].checks[0]
    assert check.checked_at == NOW  # it never pretends to be newer than it is

    later = NOW + timedelta(days=LIMITS["site_days"], hours=1)
    gone = run(data, history, silent, held, later)
    assert checks(gone)["phishing_lists"] == "unknown"
    assert not gone.suppliers[STORE].listed


def test_a_new_hit_counts_at_once(data, history):
    first = run(data, history)
    result = run(data, history, World(warned=[HOST]), first, NOW + timedelta(days=1))
    assert checks(result)["phishing_lists"] == "failed"


def test_another_address_starts_from_nothing(data, history):
    first = run(data, history)
    moved = [
        s.model_copy(update={"website": "https://elsewhere.example/"}) if s.id == STORE else s
        for s in data.suppliers
    ]
    silent = World(status=503, dns=lambda server, name: None, ends=TimeoutError())
    after = run(
        data.model_copy(update={"suppliers": moved}), history, silent, first, NOW
    ).suppliers[STORE]
    assert not after.listed
    assert {c.result for c in after.checks[:2]} == {"unknown"}


def test_a_pass_does_not_run_long_and_starts_with_scored_stores(data, history):
    # Little enough is known of this one that it has no score, whatever research finds next.
    bare = {"payments": [], "terms": [], "accepts_paypal": None}
    data = data.model_copy(
        update={
            "suppliers": [
                s.model_copy(update=bare) if s.id == "gametrade" else s for s in data.suppliers
            ],
            "credibility": [c for c in data.credibility if c.supplier != "gametrade"],
        }
    )
    ticks = iter(range(0, 10_000, LIMITS["seconds_per_pass"]))
    result = update(None, data, history, World(), NOW, clock=lambda: next(ticks))
    visited = {k for k, v in result.suppliers.items() if v.checked_at}
    assert 0 < len(visited) < len(data.suppliers) and "gametrade" not in visited


def answer_bytes(code=0, authority=0, addresses=("203.0.113.5",), ident=7):
    question = b"\x07example\x03com\x00" + struct.pack(">HH", 1, 1)
    head = struct.pack(">HHHHHH", ident, 0x8180 | code, 1, len(addresses) + 1, authority, 0)
    alias = b"\xc0\x0c" + struct.pack(">HHIH", 5, 1, 60, 2) + b"\xc0\x0c"
    rows = b"".join(
        b"\xc0\x0c" + struct.pack(">HHIH", 1, 1, 60, 4) + bytes(map(int, a.split(".")))
        for a in addresses
    )
    return head + question + alias + rows, question


def test_reading_a_dns_answer():
    answer, question = answer_bytes(addresses=("0.0.0.0", "203.0.113.5"))
    assert read_answer(answer, 7, question) == (0, 0, ["0.0.0.0", "203.0.113.5"])
    assert read_answer(answer, 8, question) is None  # an answer to another question
    assert read_answer(answer[:-3], 7, question) is None
    assert read_answer(b"", 7, question) is None


def test_a_silent_resolver_gives_nothing():
    assert ask_dns("192.0.2.1", "example.com", timeout=0.05) is None


def test_the_sample_of_the_site_has_this_shape():
    path = DATA_DIR.parent / "frontend/src/samples/sites.json"
    text = path.read_text("utf-8")
    assert json.loads(Sites.model_validate_json(text).model_dump_json()) == json.loads(text)


def test_every_date_in_a_text_is_the_date_of_the_evidence(data, history):
    known = next(f for f in record(data).findings if f.topic == "domain")
    check = next(c for c in run(data, history).suppliers[STORE].checks if c.id == "domain_age")
    assert isinstance(known.since, date) and str(known.since) in check.text


def test_buyers_must_get_their_goods_on_terms_that_were_read(data, history):
    def extra(changed):
        store = run(changed, history).suppliers[STORE]
        assert store.listed is all(c.result == "passed" for c in [*store.conditions, *store.extra])
        return {c.id: c.result for c in store.extra}

    def shop(**fields):
        rows = [s.model_copy(update=fields) if s.id == STORE else s for s in data.suppliers]
        return data.model_copy(update={"suppliers": rows})

    assert set(extra(data).values()) == {"passed"}
    assert extra(shop(terms=[]))["terms"] == "unknown"
    assert extra(shop(contacts=[]))["contact"] == "unknown"
    page = record(data).reviews[0]
    bad = page.themes[0].model_copy(
        update={"topic": "undelivered", "direction": "negative", "reports": "several"}
    )
    never = [bad, bad.model_copy(update={"topic": "refund"})]
    told = edit(data, reviews=[page.model_copy(update={"themes": never})], findings=[])
    assert extra(told)["fulfilment"] == "failed"
    one = [bad.model_copy(update={"reports": "one"})]
    told = edit(data, reviews=[page.model_copy(update={"themes": one})], findings=[])
    assert extra(told)["fulfilment"] == "unknown"


def test_ratings_of_a_place_do_not_list_an_online_shop(data, history):
    page = record(data).reviews[0]
    for basis in ("physical_store", "other_channel", "unsourced"):
        result = run(edit(data, reviews=[page.model_copy(update={"basis": basis})]), history)
        assert conditions(result)["reviews"] != "passed", basis
        assert not result.suppliers[STORE].listed


def test_our_own_search_for_an_address_does_not_prove_it(data):
    page = record(data).reviews[0]
    asked = f"https://www.google.com/maps/search/?api=1&query={HOST}"
    told = record(data).model_copy(
        update={"reviews": [page.model_copy(update={"url": asked})], "findings": []}
    )
    assert sites._official_address(HOST, told, NOW).result == "unknown"
    named = page.model_copy(update={"url": f"https://www.trustpilot.com/review/{HOST}"})
    told = told.model_copy(update={"reviews": [named]})
    assert sites._official_address(HOST, told, NOW).result == "passed"
