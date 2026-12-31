"""Polite page fetching: only reviewed hosts, robots.txt first, bounded size and time."""

import math
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from urllib.parse import urljoin, urlsplit

import httpx
from protego import Protego

# Names the kind of client, never its owner.
USER_AGENT = "ntintel/0.2 (personal release and price watch)"
MAX_BYTES = 5_000_000
MAX_REDIRECTS = 3
HOST_GAP = 5.0  # seconds between two requests to one host
SHARED_GAP = 4.0  # between shops on one platform, which counts their visitors together
ROBOTS_TTL = 86_400.0


class FetchError(Exception):
    def __init__(
        self, message: str, status: int | None = None, retry_after: int | None = None
    ) -> None:
        super().__init__(message)
        self.status = status
        self.retry_after = retry_after


class Unchanged(Exception):
    """The site says the page is the one that was read last time."""


class Page(str):
    """The text of a page, and the address it was found at, after the site sent the reader on."""

    url: str

    def __new__(cls, text: str, url: str) -> "Page":
        page = super().__new__(cls, text)
        page.url = url
        return page


@dataclass(frozen=True)
class Response:
    status: int
    text: str
    location: str | None
    retry_after: int | None
    etag: str | None = None


class Fetcher:
    def __init__(
        self,
        client: httpx.Client,
        hosts: set[str],
        clock: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], None] = time.sleep,
        etags: dict[str, str] | None = None,
        shared: set[str] | None = None,
    ) -> None:
        """With `etags`, a page that did not change is not sent again and raises Unchanged. The
        caller drops the entry of a page it could not make sense of. The `shared` hosts are on one
        platform, so a request to one of them also waits for the others."""
        self.client = client
        self.hosts = hosts
        self.clock = clock
        self.sleep = sleep
        self.etags = etags
        self.shared = shared or set()
        self._last: dict[str, float] = {}
        self._robots: dict[str, tuple[float, Protego]] = {}

    def get(self, url: str) -> Page:
        asked = url
        for _ in range(MAX_REDIRECTS + 1):
            self._check_host(url)
            if not self._robots_for(url).can_fetch(url, USER_AGENT):
                raise FetchError("robots.txt does not allow this page")
            response = self._request(url, (self.etags or {}).get(url))
            if response.status == 304:
                raise Unchanged
            if response.location:
                url = urljoin(url, response.location)
                continue
            if response.status != 200:
                raise FetchError(
                    f"the site answered {response.status}", response.status, response.retry_after
                )
            if self.etags is not None:
                self.etags.pop(url, None)
                if response.etag and url == asked:
                    self.etags[url] = response.etag
            return Page(response.text, url)
        raise FetchError("too many redirects")

    def _check_host(self, url: str) -> None:
        parts = urlsplit(url)
        if parts.scheme != "https" or parts.hostname not in self.hosts or parts.port:
            raise FetchError(f"{parts.scheme}://{parts.netloc} is not a reviewed address")

    def _robots_for(self, url: str) -> Protego:
        host = urlsplit(url).hostname or ""
        cached = self._robots.get(host)
        if cached and self.clock() - cached[0] < ROBOTS_TTL:
            return cached[1]
        robots_url = f"https://{host}/robots.txt"
        for _ in range(MAX_REDIRECTS + 1):
            self._check_host(robots_url)
            response = self._request(robots_url)
            if not response.location:
                break
            robots_url = urljoin(robots_url, response.location)
        # RFC 9309: a missing file allows everything, a failing server allows nothing.
        if response.status >= 500 or response.status == 429 or response.location:
            raise FetchError("robots.txt could not be read", response.status, response.retry_after)
        robots = Protego.parse(response.text if response.status == 200 else "")
        self._robots[host] = (self.clock(), robots)
        return robots

    def _request(self, url: str, etag: str | None = None) -> Response:
        host = urlsplit(url).hostname or ""
        never = float("-inf")
        free = self._last.get(host, never) + HOST_GAP
        if host in self.shared:
            latest = max((self._last.get(h, never) for h in self.shared), default=never)
            free = max(free, latest + SHARED_GAP)
        wait = free - self.clock()
        if wait > 0:
            self.sleep(wait)
        try:
            headers = {"User-Agent": USER_AGENT} | ({"If-None-Match": etag} if etag else {})
            with self.client.stream("GET", url, headers=headers) as response:
                body = bytearray()
                for chunk in response.iter_bytes():
                    body += chunk
                    if len(body) > MAX_BYTES:
                        raise FetchError("the page is too large", response.status_code)
                return Response(
                    status=response.status_code,
                    text=body.decode(response.encoding or "utf-8", errors="replace"),
                    location=response.headers.get("location") if response.is_redirect else None,
                    retry_after=_seconds(response.headers.get("retry-after", "")),
                    etag=response.headers.get("etag"),
                )
        except httpx.HTTPError as error:
            raise FetchError(f"could not reach the site ({type(error).__name__})") from error
        finally:
            self._last[host] = self.clock()


def _seconds(retry_after: str) -> int | None:
    """How long a site asks to be left alone. It may name the moment instead."""
    if retry_after.isdecimal():
        return int(retry_after)
    try:
        at = parsedate_to_datetime(retry_after)
    except ValueError:
        return None
    at = at if at.tzinfo else at.replace(tzinfo=UTC)
    return max(0, math.ceil((at - datetime.now(UTC)).total_seconds()))
