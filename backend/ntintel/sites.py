"""Whether a store may be shown as verified, and the safety checks of its website.

Every pass checks some of the websites and applies the whole rule again to every supplier. The
result is sites.json on the live-data branch. The limits are `listing` in data/scoring.json.

It fails closed: a check that could not be made is "unknown", unknown never passes, and a check
that was not repeated in time becomes unknown again. A failed check is a suspicion with its source,
not a verdict. No page of a store is opened: the checks use a DNS question, the TLS handshake and
public registers.
"""

import logging
import secrets
import socket
import ssl
import struct
import time
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from typing import Literal
from urllib.parse import parse_qsl, quote, urlsplit

import httpx
from pydantic import AwareDatetime, BaseModel, ConfigDict

from ntintel.credibility import (
    RULES,
    SURE,
    assess,
    basis_of,
    counted,
    domain_since,
    is_protected,
    is_recent,
    open_risks,
    ways_to_pay,
)
from ntintel.dataset import INDEPENDENT, Credibility, Dataset, Supplier
from ntintel.fetch import USER_AGENT
from ntintel.trust import Trust

log = logging.getLogger(__name__)

LIMITS = RULES["listing"]
Result = Literal["passed", "failed", "unknown"]
CheckId = Literal[
    "phishing_lists",
    "https_certificate",
    "domain_age",
    "lookalike",
    "official_address",
    "scam_reports",
    "payment",
]
ConditionId = Literal["score", "register", "reviews", "risks", "consumer", "site"]
ExtraId = Literal["fulfilment", "terms", "contact"]

CERT_POLSKA = "https://hole.cert.pl/domains/v2/domains.txt"
CERT_POLSKA_PAGE = "https://cert.pl/en/warning-list/"
QUAD9, CLOUDFLARE = "9.9.9.9", "1.1.1.2"  # both leave out malicious domains, each in its own way
# Names that each of them blocks so that people can test it.
TEST_NAMES = {QUAD9: "isitblocked.org", CLOUDFLARE: "malware.testcategory.com"}
FRAUD_RULES = {"fraud_report_unconfirmed", "fraud_report"}
# Names that a false store would want to resemble, besides the other stores we know.
BRANDS = {
    "amazon.com",
    "amiami.com",
    "bandai.com",
    "bandai-tcg-plus.com",
    "cardmarket.com",
    "ebay.com",
    "gamenerdz.com",
    "p-bandai.com",
    "paypal.com",
    "pokemoncenter.com",
    "tcgplayer.com",
    "trollandtoad.com",
}
# Two real stores that share a name by chance. Each was looked up on its own: the one in London is
# a registered company that says it has no link to the one in Volos, which has a physical store.
NAMESAKES = [{"mythicvault.com", "mythicvault.co.uk"}]
SECOND_LEVEL = {"ac", "co", "com", "gov", "net", "or", "org"}  # as in co.uk and com.au
SHARED = {
    *("myshopify.com", "wixsite.com", "square.site", "blogspot.com", "ebay.com", "weebly.com"),
    *("tcgplayerpro.com", "bigcartel.com", "wordpress.com", "github.io", "thebase.in", "base.shop"),
    *("stores.jp", "booth.pm", "sumupstore.com", "webnode.page", "company.site", "carrd.co"),
}


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Check(Model):
    id: CheckId
    result: Result
    text: str
    text_he: str
    url: str | None  # where a person can look
    checked_at: AwareDatetime


class Condition(Model):
    id: ConditionId
    result: Result


class Extra(Model):
    id: ExtraId
    result: Result


class SiteRecord(Model):
    url: str | None
    checked_at: AwareDatetime | None  # when the website itself was last checked
    listed: bool
    result: Literal["passed", "failed", "incomplete"]  # of the checks
    conditions: list[Condition]
    # More of them, apart because older copies of the site know only the six above.
    extra: list[Extra] = []
    checks: list[Check]


class Sites(Model):
    """sites.json on the live-data branch."""

    version: Literal[1] = 1
    generated_at: AwareDatetime
    suppliers: dict[str, SiteRecord]


# ---------- Addresses ----------


def domain_of(url: str) -> str:
    """The registered domain: shop.example.co.uk gives example.co.uk. On a platform that many
    stores share, it is the store's own part."""
    host = (urlsplit(url).hostname or "").rstrip(".")
    labels = host.split(".")
    size = 3 if len(labels) > 2 and len(labels[-1]) == 2 and labels[-2] in SECOND_LEVEL else 2
    domain = ".".join(labels[-size:])
    return host if domain in SHARED else domain


def _skeleton(domain: str) -> str:
    """What a hasty eye sees."""
    name = domain.split(".")[0].replace("-", "")
    for seen, meant in (("rn", "m"), ("vv", "w"), ("0", "o"), ("1", "l"), ("5", "s"), ("i", "l")):
        name = name.replace(seen, meant)
    return name


def _near(a: str, b: str) -> bool:
    """Equal, or one letter added, removed, changed or swapped."""
    if a == b:
        return True
    if min(len(a), len(b)) < 6 or abs(len(a) - len(b)) > 1:  # short names are alike by chance
        return False
    start = next((i for i, (x, y) in enumerate(zip(a, b, strict=False)) if x != y), None)
    if start is None:
        return True
    x, y = a[start:], b[start:]
    swapped = x[:2] == y[:2][::-1] and x[2:] == y[2:]
    return swapped or x[1:] == y or x == y[1:] or x[1:] == y[1:]


def resembles(domain: str, others: Iterable[str]) -> str | None:
    mine = _skeleton(domain)
    apart = {domain}.union(*(pair for pair in NAMESAKES if domain in pair))
    return next((o for o in sorted(others) if o not in apart and _near(mine, _skeleton(o))), None)


# ---------- Reading the outside world ----------


def ask_dns(server: str, name: str, timeout: float = 4.0) -> tuple[int, int, list[str]] | None:
    """An A question: the answer's code, its count of authority records, and the addresses."""
    ident = secrets.randbits(16)
    question = b"".join(bytes([len(p)]) + p for p in name.encode("idna").split(b".")) + b"\0"
    question += struct.pack(">HH", 1, 1)
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.settimeout(timeout)
            sock.connect((server, 53))
            sock.send(struct.pack(">HHHHHH", ident, 0x0100, 1, 0, 0, 0) + question)
            answer = sock.recv(4096)
    except OSError:
        return None
    return read_answer(answer, ident, question)


def read_answer(answer: bytes, ident: int, question: bytes) -> tuple[int, int, list[str]] | None:
    try:
        got, bits, _, answers, authority, _ = struct.unpack_from(">HHHHHH", answer)
        if got != ident or not bits & 0x8000 or answer[12 : 12 + len(question)] != question:
            return None
        at, found = 12 + len(question), []
        for _ in range(answers):
            while answer[at] and answer[at] < 0xC0:
                at += answer[at] + 1
            at += 2 if answer[at] else 1
            kind, _, _, size = struct.unpack_from(">HHIH", answer, at)
            at += 10
            if kind == 1 and size == 4:
                found.append(socket.inet_ntoa(answer[at : at + 4]))
            at += size
    except (struct.error, IndexError, OSError):
        return None
    return bits & 0xF, authority, found


def verdict(server: str, answer: tuple[int, int, list[str]] | None) -> Result:
    if answer is None:
        return "unknown"
    code, authority, addresses = answer
    if server == QUAD9 and code == 3 and authority == 0:  # a name that does not exist has a source
        return "failed"
    if server == CLOUDFLARE and "0.0.0.0" in addresses:
        return "failed"
    return "passed" if code == 0 and addresses else "unknown"


def certificate_end(host: str, timeout: float = 8.0) -> datetime:
    """Raises SSLCertVerificationError when a browser would warn, OSError when nobody answers."""
    context = ssl.create_default_context()
    with (
        socket.create_connection((host, 443), timeout) as raw,
        context.wrap_socket(raw, server_hostname=host) as sock,
    ):
        ends = sock.getpeercert()["notAfter"]
    return datetime.fromtimestamp(ssl.cert_time_to_seconds(ends), UTC)


@dataclass
class Outside:
    """Everything the checks ask of the network, so that tests can answer instead."""

    client: httpx.Client
    dns: Callable[[str, str], tuple[int, int, list[str]] | None] = ask_dns
    certificate: Callable[[str], datetime] = certificate_end
    _warned: set[str] | None = field(default=None, init=False)
    _asked: bool = field(default=False, init=False)
    _sound: dict[str, bool] = field(default_factory=dict, init=False)

    def filtered(self, server: str, name: str) -> Result:
        """Whether this resolver blocks the name. Some networks answer in the resolver's place, and
        then every store would look blocked, or none. So it first has to tell two known names apart.
        """
        if server not in self._sound:
            good = verdict(server, self.dns(server, "example.com"))
            bad = verdict(server, self.dns(server, TEST_NAMES[server]))
            self._sound[server] = good == "passed" and bad == "failed"
            if not self._sound[server]:
                log.warning("the answers of %s cannot be trusted here", server)
        return verdict(server, self.dns(server, name)) if self._sound[server] else "unknown"

    def warned(self) -> set[str] | None:
        """The warning list of CERT Polska, free for any use. Read once in a pass."""
        if not self._asked:
            self._asked = True
            text = self._get(CERT_POLSKA)
            domains = set(text.text.split()) if text else set()
            # An error page or half a file must not look like a clean bill of health.
            self._warned = domains if len(domains) > 1000 else None
        return self._warned

    def registered(self, domain: str) -> date | None:
        answer = self._get(f"https://rdap.org/domain/{quote(domain)}", follow_redirects=True)
        try:
            return domain_since(answer.json()) if answer else None
        except (ValueError, KeyError, AttributeError, TypeError):
            return None

    def first_archived(self, domain: str) -> tuple[date, str] | None:
        """The oldest copy in the Internet Archive, for registers that hide the date."""
        answer = self._get(
            f"https://archive.org/wayback/available?url={quote(domain)}&timestamp=19960101"
        )
        try:
            copy = answer.json()["archived_snapshots"]["closest"] if answer else None
            if not copy or copy["status"] != "200":
                return None
            stamp = copy["timestamp"]
            when = datetime.strptime(stamp[:8], "%Y%m%d").date()  # noqa: DTZ007
            return when, f"https://web.archive.org/web/{stamp}/https://{domain}/"
        except (ValueError, KeyError, AttributeError, TypeError):
            return None

    def _get(self, url: str, *, follow_redirects: bool = False) -> httpx.Response | None:
        try:
            answer = self.client.get(
                url,
                headers={"User-Agent": USER_AGENT},
                follow_redirects=follow_redirects,
                timeout=15,
            )
        except httpx.HTTPError:
            return None
        return answer if answer.status_code == 200 else None


# ---------- The checks of a website ----------


def _phishing(domain: str, host: str, outside: Outside, now: datetime) -> Check:
    def done(result: Result, text: str, text_he: str, url: str) -> Check:
        return Check(
            id="phishing_lists", result=result, text=text, text_he=text_he, url=url, checked_at=now
        )

    def hit(who: str, who_he: str, url: str) -> Check:
        return done(
            "failed",
            f"{domain} is blocked as dangerous by {who}. We have not confirmed why.",
            f"{domain} חסום כמסוכן אצל {who_he}. לא אימתנו את הסיבה.",
            url,
        )

    unread = []
    lists = outside.warned()
    if lists is None:
        unread.append("CERT Polska")
    else:
        parts = host.split(".")
        if any(".".join(parts[i:]) in lists for i in range(len(parts) - 1)):
            return hit("CERT Polska", "CERT Polska", CERT_POLSKA_PAGE)
    page = f"https://quad9.net/result/?url={quote(host)}"
    radar = f"https://radar.cloudflare.com/domains/domain/{quote(domain)}"
    for server, name, url in ((QUAD9, "Quad9", page), (CLOUDFLARE, "Cloudflare", radar)):
        found = outside.filtered(server, host)
        if found == "failed":
            return hit(name, name, url)
        if found == "unknown":
            unread.append(name)
    if unread:
        names = ", ".join(unread)
        return done(
            "unknown",
            f"No answer about this address from {names}.",
            f"לא התקבלה תשובה על הכתובת מ-{names}.",
            page,
        )
    return done(
        "passed",
        "Not on the phishing and malware lists of CERT Polska, Quad9 and Cloudflare.",
        "לא מופיע ברשימות הפישינג והנוזקות של CERT Polska, ‏Quad9 ו-Cloudflare.",
        page,
    )


def _certificate(host: str, outside: Outside, now: datetime) -> Check:
    result: Result
    try:
        ends = outside.certificate(host)
        result = "passed"
        text = f"The connection is encrypted with a valid certificate, until {ends:%Y-%m-%d}."
        text_he = f"החיבור מוצפן עם תעודת אבטחה תקפה, עד {ends:%Y-%m-%d}."
    except ssl.SSLCertVerificationError as error:
        result = "failed"
        text = f"The security certificate is not valid: {error.verify_message}."
        text_he = "תעודת האבטחה של האתר לא תקפה, ודפדפן יציג אזהרה."
        try:  # a machine that trusts nobody must not accuse every store
            outside.certificate("example.com")
        except OSError:
            result = "unknown"
            text = "Certificates could not be checked in this pass."
            text_he = "לא היה אפשר לבדוק תעודות אבטחה בסבב הזה."
    except OSError:
        result = "unknown"
        text = "The website did not answer, so its certificate was not checked."
        text_he = "האתר לא ענה, ולכן תעודת האבטחה לא נבדקה."
    return Check(
        id="https_certificate",
        result=result,
        text=text,
        text_he=text_he,
        url=f"https://{host}/",
        checked_at=now,
    )


def _domain_age(domain: str, record: Credibility | None, outside: Outside, now: datetime) -> Check:
    known = [f for f in (record.findings if record else []) if f.topic == "domain" and f.since]
    since: date | None = None
    archived = False
    url = f"https://rdap.org/domain/{domain}"
    if known:
        since, url = known[0].since, str(known[0].url)
    else:
        since = outside.registered(domain)
        if since is None and (copy := outside.first_archived(domain)):
            (since, url), archived = copy, True
    if since is None:
        result: Result = "unknown"
        text = "We found no public date for this address."
        text_he = "לא מצאנו תאריך פומבי לכתובת הזאת."
    else:
        old = (now.date() - since).days >= 365.25 * LIMITS["domain_years"]
        # An archive copy proves at least that age. A young one proves nothing.
        result = "passed" if old else "unknown" if archived else "failed"
        text = (
            f"The website was already online on {since}, according to the Internet Archive."
            if archived
            else f"The address was registered on {since}."
        )
        text_he = (
            f"האתר כבר היה באוויר ב-{since}, לפי ארכיון האינטרנט."
            if archived
            else f"הכתובת נרשמה ב-{since}."
        )
        if result == "failed":
            text += f" That is under {LIMITS['domain_years']} years, which calls for care."
            text_he += f" זה פחות מ-{LIMITS['domain_years']} שנים, ולכן צריך להיזהר."
    return Check(
        id="domain_age", result=result, text=text, text_he=text_he, url=url, checked_at=now
    )


def _look_alike(named: bool, host: str, domain: str, known: set[str], now: datetime) -> Check:
    """`named`: Bandai itself names the store, and one group may have a site in every country."""
    result: Result = "failed"
    twin = None if named else resembles(domain, known)
    if any(part.startswith("xn--") for part in host.split(".")):
        text = "The address uses letters that can pass for others."
        text_he = "הכתובת כוללת אותיות שיכולות להיראות כמו אותיות אחרות."
    elif twin:
        text = f"The address looks a lot like {twin}. It may be a coincidence."
        text_he = f"הכתובת דומה מאוד ל-{twin}. ייתכן שזה מקרי."
    else:
        result = "passed"
        text = "The address does not resemble a known brand or another store on our list."
        text_he = "הכתובת לא דומה למותג מוכר או לחנות אחרת ברשימה."
    return Check(
        id="lookalike",
        result=result,
        text=text,
        text_he=text_he,
        url=f"https://{host}/",
        checked_at=now,
    )


# ---------- The checks of our own records ----------


def _asks(url: str) -> bool:
    """A search that we wrote ourselves holds whatever name we asked for."""
    parts = urlsplit(url)
    asked = {name for name, _ in parse_qsl(parts.query, keep_blank_values=True)}
    return "search" in parts.path.lower().split("/") or bool(asked & {"q", "query", "search"})


def _official_address(domain: str, record: Credibility | None, now: datetime) -> Check:
    """An independent page about the store names this very address, so it is not a copy of it."""
    source, when = None, now
    slug = domain.replace(".", "-")  # as shop marks write it in their own addresses
    for review in record.reviews if record else []:
        page = str(review.url).lower()
        if (domain in page or slug in page) and not _asks(page):
            source, when = str(review.url), review.checked_at
            break
    else:
        for finding in record.findings if record else []:
            if finding.kind in INDEPENDENT and finding.topic != "domain":
                page = "" if _asks(str(finding.url)) else finding.url
                if domain in f"{page} {finding.text}".lower():
                    source, when = str(finding.url), finding.checked_at
                    break
    return Check(
        id="official_address",
        result="passed" if source else "unknown",
        text=f"An independent page about the store names the address {domain}."
        if source
        else "We found no independent page that names this address as the store's.",
        text_he=f"עמוד עצמאי על החנות מציין את הכתובת {domain}."
        if source
        else "לא מצאנו עמוד עצמאי שמציין שזו הכתובת של החנות.",
        url=source,
        checked_at=when,
    )


def _scam_reports(supplier: Supplier, record: Credibility | None, now: datetime) -> Check:
    reports = [
        *(r for r in open_risks(supplier, record) if r.rule in FRAUD_RULES),
        *(
            f
            for f in (record.findings if record else [])
            if f.topic == "fraud_report" and f.direction == "against"
        ),
    ]
    result: Result
    if reports:
        result, url, when = "failed", str(reports[0].url), reports[0].checked_at
        text = f"There is a report of fraud, which we could not confirm: {reports[0].text}"
        text_he = f"יש דיווח על הונאה שלא הצלחנו לאמת: {reports[0].text_he}"
    elif (
        record
        and record.reviews
        and now - record.checked_at <= timedelta(days=LIMITS["research_days"])
    ):
        result, url, when = "passed", str(record.reviews[0].url), record.checked_at
        text = "We read the review pages we could open and found no report of fraud."
        text_he = "קראנו את עמודי הביקורות שנפתחו לנו, ולא מצאנו דיווח על הונאה."
    else:
        result, url = "unknown", None
        when = record.checked_at if record else now
        text = "No review page was read lately, so reports of fraud were not ruled out."
        text_he = "לא נקרא לאחרונה עמוד ביקורות, ולכן דיווחים על הונאה לא נשללו."
    return Check(
        id="scam_reports", result=result, text=text, text_he=text_he, url=url, checked_at=when
    )


def _payment(supplier: Supplier, record: Credibility | None, now: datetime) -> Check:
    ways = ways_to_pay(supplier, record)
    result: Result
    if safe := is_protected(ways, SURE):
        result = "passed"
        text = "Accepts a payment method through which a buyer can claim the money back."
        text_he = "מקבלת אמצעי תשלום שמאפשר לקונה לבקש את הכסף בחזרה."
    elif safe is False and ("other" not in ways or "irreversible" in ways):
        result = "failed"
        text = "We found only payment methods without buyer protection for these cards."
        text_he = "מצאנו לקלפים האלה רק אמצעי תשלום בלי הגנה לקונה."
    else:
        result = "unknown"
        text = "The payment methods were not confirmed yet."
        text_he = "אמצעי התשלום עוד לא אומתו."
    known = [p.evidence for p in supplier.payments if is_protected({p.method} & ways, SURE)]
    source = next(iter([*known, *(p.evidence for p in supplier.payments)]), None)
    return Check(
        id="payment",
        result=result,
        text=text,
        text_he=text_he,
        url=str(source.url) if source else str(supplier.website or "") or None,
        checked_at=source.checked_at if source else now,
    )


# ---------- The rule ----------


def _conditions(
    supplier: Supplier,
    record: Credibility | None,
    audience: str | None,
    flagged: bool,
    site: Result,
    now: datetime,
) -> list[Condition]:
    today = now.astimezone(UTC).date()
    score = assess(supplier, record, today).score
    findings = record.findings if record else []
    register = [
        f.direction for f in findings if f.topic == "registration" and f.kind in INDEPENDENT
    ]
    reviews = [r for r in counted(record, today) if basis_of(r) == "own_orders"]
    count = sum(r.count for r in reviews)
    average = sum(5 * r.rating / r.scale * r.count for r in reviews) / count if count else 0
    recent = any(
        (r.recent_count or 0) >= LIMITS["recent_reviews"]
        or any(is_recent(theme, today) for theme in r.themes)
        for r in reviews
    )
    risky = any(r.severity >= LIMITS["risk_from"] for r in open_risks(supplier, record))

    anyone = audience != "business" and (
        supplier.kind == "retailer" or (supplier.kind == "wholesaler" and audience == "anyone")
    )

    def settle(known: object, good: bool) -> Result:
        return "unknown" if not known else "passed" if good else "failed"

    return [
        Condition(id="score", result=settle(score is not None, (score or 0) >= LIMITS["score"])),
        Condition(
            id="register",
            result="failed"
            if "against" in register
            else "passed"
            if "supports" in register
            else "unknown",
        ),
        Condition(
            id="reviews",
            result=settle(
                count,
                count >= LIMITS["reviews"] and average >= LIMITS["rating"] and recent,
            ),
        ),
        Condition(
            id="risks",
            result="failed"
            if risky or flagged or supplier.status in ("high_risk", "blacklisted")
            else settle(record, True),
        ),
        Condition(id="consumer", result="passed" if anyone else "failed"),
        Condition(id="site", result=site),
    ]


def _extra(supplier: Supplier, record: Credibility | None, now: datetime) -> list[Extra]:
    """Whether buyers get what they ordered, on terms that were read, from a shop that answers."""
    arrived = assess(supplier, record, now.astimezone(UTC).date()).categories["fulfilment"]
    good = arrived.value is not None and arrived.value >= LIMITS["fulfilment"]
    bad = "failed" if arrived.confidence >= LIMITS["fulfilment_evidence"] else "unknown"
    terms = {t.topic for t in supplier.terms} & {"refund", "cancellation"}
    return [
        Extra(id="fulfilment", result="passed" if good else bad),
        Extra(id="terms", result="passed" if terms else "unknown"),
        Extra(id="contact", result="passed" if supplier.contacts else "unknown"),
    ]


OUTSIDE: tuple[CheckId, ...] = ("phishing_lists", "https_certificate", "domain_age", "lookalike")


def _days(check: Check) -> int:
    return LIMITS["domain_days"] if check.id == "domain_age" else LIMITS["site_days"]


def _expired(check: Check, now: datetime) -> Check:
    if now - check.checked_at <= timedelta(days=_days(check)):
        return check
    return check.model_copy(
        update={
            "result": "unknown",
            "text": f"Not checked since {check.checked_at:%Y-%m-%d}.",
            "text_he": f"לא נבדק מאז {check.checked_at:%Y-%m-%d}.",
        }
    )


def _visit(
    supplier: Supplier,
    record: Credibility | None,
    known: set[str],
    before: dict[CheckId, Check],
    outside: Outside,
    now: datetime,
) -> list[Check]:
    host = urlsplit(str(supplier.website)).hostname or ""
    domain = domain_of(str(supplier.website))
    checks = [
        _phishing(domain, host, outside, now),
        _certificate(host, outside, now),
        _domain_age(domain, record, outside, now),
        _look_alike(supplier.status == "verified_supplier", host, domain, known, now),
    ]
    # One silent source does not undo what was seen a day ago. _expired ends that in time.
    return [
        before[c.id]
        if c.result == "unknown" and c.id in before and before[c.id].result != "unknown"
        else c
        for c in checks
    ]


def inspect(host: str, known: set[str], outside: Outside, now: datetime) -> list[Check]:
    """The same checks for the address of a store that is not recorded."""
    domain = domain_of(f"https://{host}/")
    return [
        _phishing(domain, host, outside, now),
        _certificate(host, outside, now),
        _domain_age(domain, None, outside, now),
        _look_alike(False, host, domain, known, now),
    ]


def known_domains(data: Dataset) -> set[str]:
    return {domain_of(str(s.website)) for s in data.suppliers if s.website} | BRANDS


def update(
    before: Sites | None,
    data: Dataset,
    trust: Trust | None,
    outside: Outside,
    now: datetime,
    clock: Callable[[], float] = time.monotonic,
) -> Sites:
    records = {c.supplier: c for c in data.credibility}
    audiences = {a.supplier: a.audience for a in data.accounts}
    old = before.suppliers if before else {}
    addresses = {s.id: str(s.website) for s in data.suppliers if s.website}
    known = known_domains(data)
    today = now.astimezone(UTC).date()

    def waiting(supplier: Supplier) -> tuple:
        """Scored stores first, because only they can be listed. Then the longest unchecked."""
        seen = old.get(supplier.id)
        last = seen.checked_at if seen and seen.url == addresses[supplier.id] else None
        scored = assess(supplier, records.get(supplier.id), today).score is not None
        return not scored, last or datetime.min.replace(tzinfo=UTC), supplier.id

    due = [
        s
        for s in sorted((s for s in data.suppliers if s.website), key=waiting)
        if waiting(s)[1] <= now - timedelta(hours=LIMITS["site_hours"])
    ]
    fresh: dict[str, list[Check]] = {}
    started = clock()
    for supplier in due[: LIMITS["sites_per_pass"]]:
        if clock() - started > LIMITS["seconds_per_pass"]:
            break
        seen = old.get(supplier.id)
        same = seen and seen.url == addresses[supplier.id]
        earlier = {c.id: c for c in seen.checks} if same else {}
        fresh[supplier.id] = _visit(
            supplier, records.get(supplier.id), known, earlier, outside, now
        )
    log.info("%d of %d websites due were checked", len(fresh), len(due))

    result = {}
    for supplier in data.suppliers:
        record, url = records.get(supplier.id), addresses.get(supplier.id)
        seen = old.get(supplier.id)
        if seen and seen.url != url:
            seen = None  # another address starts from nothing
        visited = supplier.id in fresh
        kept = fresh.get(supplier.id) or [
            c for c in (seen.checks if seen else []) if c.id in OUTSIDE
        ]
        checks = [_expired(c, now) for c in kept]
        if url:
            checks.append(_official_address(domain_of(url), record, now))
        checks += [_scam_reports(supplier, record, now), _payment(supplier, record, now)]
        site: Result = "passed"
        if any(c.result == "failed" for c in checks):
            site = "failed"
        elif len(checks) < 7 or any(c.result == "unknown" for c in checks):
            site = "unknown"
        watched = trust.suppliers.get(supplier.id) if trust else None
        # Without the history of a store nobody can say that nothing in it calls for a look.
        flagged = watched is None or bool(watched.flags)
        extra = _extra(supplier, record, now)
        conditions = _conditions(supplier, record, audiences.get(supplier.id), flagged, site, now)
        result[supplier.id] = SiteRecord(
            url=url,
            checked_at=now if visited else seen.checked_at if seen else None,
            listed=all(c.result == "passed" for c in [*conditions, *extra]),
            result="incomplete" if site == "unknown" else site,
            conditions=conditions,
            extra=extra,
            checks=checks,
        )
    return Sites(generated_at=now, suppliers=result)
