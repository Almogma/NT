import httpx
import pytest

from ntintel.fetch import MAX_BYTES, Fetcher, FetchError


def fetcher(pages: dict[str, httpx.Response], waits: list[float] | None = None) -> Fetcher:
    def answer(request: httpx.Request) -> httpx.Response:
        return pages.get(str(request.url)) or httpx.Response(404)

    client = httpx.Client(transport=httpx.MockTransport(answer))
    sleep = (waits if waits is not None else []).append
    return Fetcher(client, {"shop.test"}, clock=lambda: 0.0, sleep=sleep)


def test_only_shops_on_one_platform_wait_for_each_other():
    waits: list[float] = []
    client = httpx.Client(transport=httpx.MockTransport(lambda request: httpx.Response(200)))
    hosts, shared = {"a.test", "b.test", "own.test"}, {"a.test", "b.test"}
    fetcher = Fetcher(client, hosts, clock=lambda: 0.0, sleep=waits.append, shared=shared)
    fetcher.get("https://a.test/")
    fetcher.get("https://own.test/")
    assert waits == [5, 5]  # its own robots.txt first, then the page: nothing for the other site
    fetcher.get("https://b.test/")
    assert waits == [5, 5, 4, 5]


def test_reads_a_page_and_leaves_a_gap_between_requests():
    waits: list[float] = []
    assert (
        fetcher({"https://shop.test/a": httpx.Response(200, text="hi")}, waits).get(
            "https://shop.test/a"
        )
        == "hi"
    )
    assert waits == [5.0]  # after robots.txt


@pytest.mark.parametrize(
    "url", ["http://shop.test/", "https://other.test/", "https://shop.test:8443/", "file:///etc"]
)
def test_refuses_unreviewed_addresses(url):
    with pytest.raises(FetchError, match="not a reviewed address"):
        fetcher({}).get(url)


def test_refuses_a_redirect_to_another_site():
    pages = {"https://shop.test/a": httpx.Response(302, headers={"location": "http://10.0.0.1/"})}
    with pytest.raises(FetchError, match="not a reviewed address"):
        fetcher(pages).get("https://shop.test/a")


def test_obeys_robots_with_wildcards():
    robots = httpx.Response(200, text="User-agent: *\nAllow: /\nDisallow: /*?order=\n")
    page = httpx.Response(200, text="ok")
    pages = {"https://shop.test/robots.txt": robots, "https://shop.test/a": page}
    assert fetcher(pages).get("https://shop.test/a") == "ok"
    with pytest.raises(FetchError, match="robots"):
        fetcher(pages).get("https://shop.test/a?order=1")


def test_a_failing_robots_file_stops_the_check():
    with pytest.raises(FetchError, match="robots"):
        fetcher({"https://shop.test/robots.txt": httpx.Response(503)}).get("https://shop.test/a")


def test_passes_on_how_long_to_wait():
    pages = {"https://shop.test/a": httpx.Response(429, headers={"retry-after": "900"})}
    with pytest.raises(FetchError) as caught:
        fetcher(pages).get("https://shop.test/a")
    assert (caught.value.status, caught.value.retry_after) == (429, 900)


def test_stops_reading_a_huge_page():
    pages = {"https://shop.test/a": httpx.Response(200, content=b"x" * (MAX_BYTES + 1))}
    with pytest.raises(FetchError, match="too large"):
        fetcher(pages).get("https://shop.test/a")
