import httpx
import pytest
from test_cloud import news, site  # noqa: F401

from ntintel import outbox, social
from ntintel.connectors import Unreadable

FEED = "feed-kunai"
URL = "https://kunai.gg/en/rss.xml"


def feed(*articles: tuple[str, str]) -> str:
    items = "".join(
        f"<item><title>{title}</title><link>{link}</link></item>" for title, link in articles
    )
    return f"<?xml version='1.0'?><rss><channel><title>x</title>{items}</channel></rss>"


OLD = ("Naruto release date", "https://kunai.gg/en/news/old/")
CARD = ("Gaara card analysis", "https://kunai.gg/en/news/gaara/")
SALE = ("Secret headline: NT-02 pre-orders open", "https://kunai.gg/en/news/nt02/")


def test_new_articles_about_buying_are_told_without_their_headline(site):  # noqa: F811
    assert news(site.check({FEED: feed(OLD)})) == []
    run = site.check({FEED: feed(SALE, CARD, OLD)})
    [item] = [i for i in run.found if i.source == FEED]
    assert item.title.en == "Kunai.gg: new article about pre-orders (NT-02)"
    assert (item.kind, item.status, item.url) == ("social_post", "unverified", SALE[1])
    assert run.quotes[item.id] == SALE[0]
    assert "Secret headline" not in run.live.model_dump_json() + run.state.model_dump_json()
    assert news(site.check({FEED: feed(SALE, CARD, OLD)})) == []


def test_a_feed_keeps_to_its_own_site_and_says_when_it_is_broken():
    elsewhere = ("Naruto price", "https://example.com/x")
    assert social.read_feed(feed(OLD, elsewhere), URL) == [social.Article(OLD[1], OLD[0])]
    for broken in ("<html><p>Down", feed(), feed(elsewhere)):
        with pytest.raises(Unreadable):
            social.read_feed(broken, URL)


def message(number: int, content: str, **extra) -> dict:
    origin = {"guild_id": "1", "channel_id": "2", "message_id": str(number)}
    return {
        "id": str(number),
        "content": content,
        "flags": social.CROSSPOST,
        "message_reference": origin,
        "author": {"username": "Card Shop #news"},
    } | extra


def discord(rows: list[dict], asked: list[httpx.Request], status: int = 200) -> httpx.Client:
    def answer(request: httpx.Request) -> httpx.Response:
        asked.append(request)
        return httpx.Response(status, json=rows)

    return httpx.Client(transport=httpx.MockTransport(answer))


def test_followed_announcements_begin_after_the_first_look():
    asked: list[httpx.Request] = []
    client = discord([message(7, "old")], asked)
    assert social.followed_posts(client, "secret", "55", None) == ([], "7")
    rows = [message(10, "second"), message(9, "first"), message(11, "my own note", flags=0)]
    posts, last = social.followed_posts(discord(rows, asked), "secret", "55", "7")
    assert [p.text for p in posts] == ["first", "second"] and last == "11"
    assert posts[0].url == "https://discord.com/channels/1/2/9"
    assert asked[1].url.params["after"] == "7"
    assert social.followed_posts(discord([], asked), "secret", "55", "11") == ([], "11")


def test_a_refusal_by_discord_never_shows_the_token():
    with pytest.raises(social.DiscordError) as failure:
        social.followed_posts(discord([], [], 401), "secret", "55", "7")
    assert "401" in str(failure.value) and "secret" not in str(failure.value)


def test_an_announcement_becomes_news_and_its_text_stays_private(site):  # noqa: F811
    run = site.check({})
    run.found.clear()
    text = "Naruto Card Game NT-01 English sealed case. Ask Dana for a private price"
    for number, words in ((1, text), (2, "Pokemon box is back")):
        url = f"https://discord.com/channels/1/2/{number}"
        run.take_posts([social.Followed(str(number), url, "Card Shop #news", words)])
    [item] = run.found
    assert (item.unit, item.codes, item.priority) == ("booster_case", ["NT-01"], 1)
    assert item.title.en == "Card Shop #news: new announcement on Discord (NT-01)"
    assert "Dana" not in item.model_dump_json() and run.quotes[item.id] == text


@pytest.mark.parametrize(
    "text, guild, score, told",
    [
        ("Naruto Card Game NT-01 booster box is back in stock", "123456789012345678", 84, True),
        ("Naruto Card Game NT-01 booster box is back in stock", "123456789012345678", 69, False),
        ("Naruto Card Game NT-01 booster box is back in stock", "999999999999999999", 84, False),
        ("Naruto Card Game NT-01 booster box tournament", "123456789012345678", 84, False),
    ],
)
def test_only_a_credible_shop_that_opens_orders_is_told(site, text, guild, score, told):  # noqa: F811
    run = site.check({})
    run.found.clear()
    channel = next(c for c in run.data.channels if c.platform == "discord")
    mine = channel.model_copy(update={"server": "123456789012345678", "supplier": "shop"})
    run.data = run.data.model_copy(update={"channels": [mine]})
    url = f"https://discord.com/channels/{guild}/2/3"
    run.take_posts([social.Followed("3", url, "Card Shop #news", text, guild)])
    [item] = run.found
    assert (
        outbox.wanted("social", [item], None, {"shop": {"credibility": score}}, [], run.now) is told
    )


def test_a_shop_says_in_its_own_language_that_something_can_be_ordered():
    for text in (
        "Naruto NT-01 Display wieder verfügbar!",
        "Naruto just landed",
        "Vorbestellung NT-01",
    ):
        assert social.sells(text), text
    for text in ("NT-01 ist nicht mehr verfügbar", "Pre-orders are sold out", "Naruto tournament"):
        assert not social.sells(text), text
