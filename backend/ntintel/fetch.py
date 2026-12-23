"""Polite page fetching: only reviewed hosts, robots.txt first, bounded size and time."""

import time
from collections.abc import Callable
from dataclasses import dataclass
from urllib.parse import urljoin, urlsplit

import httpx
from protego import Protego

# Names the kind of client, never its owner.
USER_AGENT = "ntintel/0.2 (personal release and price watch)"
MAX_BYTES = 5_000_000
MAX_REDIRECTS = 3
HOST_GAP = 5.0  # seconds between two requests to one host
ROBOTS_TTL = 86_400.0


class FetchError(Exception):
    def __init__(
        self, message: str, status: int | None = None, retry_after: int | None = None
    ) -> None:
        super().__init__(message)
        self.status = status
        self.retry_after = retry_after


@dataclass(frozen=True)
class Response:
    status: int
    text: str
    location: str | None
    retry_after: int | None


class Fetcher:
    def __init__(
        self,
        client: httpx.Client,
        hosts: set[str],
        clock: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self.client = client
        self.hosts = hosts
        self.clock = clock
        self.sleep = sleep
        self._last: dict[str, float] = {}
        self._robots: dict[str, tuple[float, Protego]] = {}

    def get(self, url: str) -> str:
        for _ in range(MAX_REDIRECTS + 1):
            self._check_host(url)
            if not self._robots_for(url).can_fetch(url, USER_AGENT):
                raise FetchError("robots.txt does not allow this page")
            response = self._request(url)
            if response.location:
                url = urljoin(url, response.location)
                continue
            if response.status != 200:
                raise FetchError(
                    f"the site answered {response.status}", response.status, response.retry_after
                )
            return response.text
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

    def _request(self, url: str) -> Response:
        host = urlsplit(url).hostname or ""
        wait = self._last.get(host, float("-inf")) + HOST_GAP - self.clock()
        if wait > 0:
            self.sleep(wait)
        try:
            with self.client.stream("GET", url, headers={"User-Agent": USER_AGENT}) as response:
                body = bytearray()
                for chunk in response.iter_bytes():
                    body += chunk
                    if len(body) > MAX_BYTES:
                        raise FetchError("the page is too large", response.status_code)
                retry_after = response.headers.get("retry-after", "")
                return Response(
                    status=response.status_code,
                    text=body.decode(response.encoding or "utf-8", errors="replace"),
                    location=response.headers.get("location") if response.is_redirect else None,
                    retry_after=int(retry_after) if retry_after.isdecimal() else None,
                )
        except httpx.HTTPError as error:
            raise FetchError(f"could not reach the site ({type(error).__name__})") from error
        finally:
            self._last[host] = self.clock()
