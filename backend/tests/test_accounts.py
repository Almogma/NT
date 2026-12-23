from datetime import date

import pytest

from ntintel.accounts import stores
from ntintel.dataset import Shipping, read_dataset


@pytest.fixture(scope="module")
def listed() -> dict[str, dict]:
    return {s["id"]: s for s in stores(read_dataset(), date(2026, 12, 24))}


def test_advice_puts_what_can_be_bought_first(listed):
    assert listed["gameology"]["advice"] == "register"  # members see some products first
    assert listed["samurai-sword-tokyo"]["advice"] == "optional"  # points and coupons only
    assert listed["many-realms"]["advice"] == "guest"


def test_a_store_that_sells_only_to_members_needs_an_account():
    data = read_dataset()
    # It refuses Israel, which would hide the advice.
    open_shipping = {"ships_to_israel": None, "shipping": Shipping()}
    suppliers = [
        s.model_copy(update=open_shipping) if s.id == "nosolomerch" else s for s in data.suppliers
    ]
    data = data.model_copy(update={"suppliers": suppliers})
    found = {s["id"]: s for s in stores(data, date(2026, 12, 24))}["nosolomerch"]
    assert found["advice"] == "register"  # no account, no order
    assert found["route"] == "ask"


def test_a_business_account_is_never_advised_to_a_person(listed):
    for store in listed.values():
        if store["audience"] == "business":
            assert store["advice"] == "business", store["id"]
    assert listed["southern-hobby"]["advice"] == "business"  # a distributor, whatever its form says


def test_a_store_that_cannot_reach_israel_is_not_advised(listed):
    # Refuses Israel, and a warehouse in the US does not help with a French store.
    assert listed["lorenzone"]["advice"] == "unreachable"
    assert listed["lorenzone"]["route"] == "other_forwarder"


def test_israel_comes_before_the_warehouse(listed):
    assert listed["gameology"]["route"] == "israel"
    assert listed["dragon-eye-gaming"]["route"] == "either"  # both are open, so costs decide
    assert listed["many-realms"]["route"] == "forwarder"
    assert listed["samurai-sword-tokyo"]["route"] == "ask"
