"""The limits and weights of the intelligence layer, from data/intelligence.json.

What each of them means, and why it has its value, is in INTELLIGENCE.md.
"""

import hashlib
import json
from functools import cache
from pathlib import Path

from pydantic import BaseModel, ConfigDict, Field, model_validator

from ntintel.dataset import DATA_DIR
from ntintel.games import data_file

# Raise it when a score, a class or a warning sign comes out differently by a change that `marks`
# does not see: in a file that is not in CODE.
VERSION = 1
CODE = (
    *("allocation", "checkout", "credibility", "grade", "hot", "identity", "opportunities"),
    *("risks", "rules", "trust", "value"),
)


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid")  # a misspelt limit must not be ignored


class Grades(Model):
    min_credibility: int  # of a strong offer
    max_premium: int  # percent above the reference price
    max_market_gap: int  # percent from the median of other shops, where there is no reference
    far_below: int  # percent from the reference: too low to be believed, at any shop
    low_credibility: int  # below it a shop is a risk, whatever it asks
    fresh_hours: int


class Dimensions(Model):
    business_trust: dict[str, float]
    fulfillment_reliability: dict[str, float]
    risk_cost: dict[str, int]  # points off, by the severity of an open risk
    gap_span: tuple[float, float]  # percent from the market that earn 100 and 0
    min_confidence: int  # percent of evidence, below which a number would mislead

    @model_validator(mode="after")
    def _sums(self) -> "Dimensions":
        for weights in (self.business_trust, self.fulfillment_reliability):
            if abs(sum(weights.values()) - 1) > 0.001:
                raise ValueError("the weights of a dimension must add up to 1")
        return self


class Risks(Model):
    young_domain_days: int
    age_gap_years: int  # that a shop says it is older than its address
    term_change_days: int
    one_star_percent: int
    one_star_least: int  # reviews, before their share says anything
    review_from_severity: int = Field(ge=1, le=5)


class Operations(Model):
    read_hours: int
    read_share_ok: int
    read_share_down: int
    failing_share_ok: int
    failing_share_down: int
    checked_share_ok: int
    passes_share_ok: int  # of the whole passes that were due in a day
    bot_silent_minutes: int


class Rules(Model):
    version: int
    grades: Grades
    dimensions: Dimensions
    risks: Risks
    operations: Operations


@cache
def rules() -> Rules:
    return Rules.model_validate(json.loads((DATA_DIR / "intelligence.json").read_text("utf-8")))


@cache
def marks() -> str:
    """Says whether two passes judged by the same rules. When they did not, what moved between them
    may be our own doing. A change that decides nothing, such as a comment, costs one such pass."""
    files = [Path(__file__).with_name(f"{name}.py") for name in CODE]
    files += [DATA_DIR / "intelligence.json", DATA_DIR / "scoring.json", data_file("agent")]
    seen = hashlib.sha256(str(VERSION).encode())
    for path in files:
        seen.update(path.read_bytes())
    return seen.hexdigest()[:12]
