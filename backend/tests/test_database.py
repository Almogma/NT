import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError, IntegrityError

from ntintel.dataset import read_dataset
from ntintel.load import Loader

SUPPLIER = (
    "INSERT INTO supplier (name, kind, source_url, status)"
    " VALUES (:n, 'retailer', 'u', :s) RETURNING id"
)
CHECK_NOW = text("SET CONSTRAINTS ALL IMMEDIATE")


def count(db, table: str) -> int:
    return db.scalar(text(f"SELECT count(*) FROM {table}"))


def add_evidence(db, supplier_id: int, kind: str) -> None:
    db.execute(
        text("INSERT INTO evidence (supplier_id, kind, url) VALUES (:i, :k, 'u')"),
        {"i": supplier_id, "k": kind},
    )


def test_nothing_is_verified_without_evidence(db):
    db.execute(text(SUPPLIER), {"n": "A", "s": "verified"})
    with pytest.raises(DBAPIError, match="cannot be verified"):
        db.execute(CHECK_NOW)


def test_third_party_report_is_not_enough(db):
    row = db.scalar(text(SUPPLIER), {"n": "A", "s": "verified"})
    add_evidence(db, row, "third_party_report")
    with pytest.raises(DBAPIError, match="cannot be verified"):
        db.execute(CHECK_NOW)


def test_official_statement_is_enough(db):
    row = db.scalar(text(SUPPLIER), {"n": "A", "s": "verified"})
    add_evidence(db, row, "official_statement")
    db.execute(CHECK_NOW)


def test_source_cannot_run_before_its_terms_are_reviewed(db):
    with pytest.raises(IntegrityError):
        db.execute(
            text(
                "INSERT INTO source (name, kind, access, connector, enabled)"
                " VALUES ('s', 'retailer', 'rss', 'c', true)"
            )
        )


def test_balance_counts_promised_quantity_and_refunds(db):
    supplier = db.scalar(text(SUPPLIER), {"n": "A", "s": "unverified"})
    product = db.scalar(
        text(
            "INSERT INTO product (language, kind, name, source_url)"
            " VALUES ('en', 'booster_box', 'b', 'u') RETURNING id"
        )
    )
    order = db.scalar(
        text("INSERT INTO purchase_order (supplier_id, currency) VALUES (:s, 'EUR') RETURNING id"),
        {"s": supplier},
    )
    db.execute(
        text(
            "INSERT INTO purchase_order_line"
            " (purchase_order_id, product_id, qty_requested, qty_promised, unit_price_minor)"
            " VALUES (:o, :p, 24, 12, 10000)"
        ),
        {"o": order, "p": product},
    )
    db.execute(
        text(
            "INSERT INTO payment (purchase_order_id, kind, method, amount_minor, paid_at) VALUES"
            " (:o, 'deposit', 'paypal', 50000, now()), (:o, 'refund', 'paypal', 10000, now()),"
            " (:o, 'balance', 'paypal', 80000, NULL)"
        ),
        {"o": order},
    )
    outstanding = db.scalar(
        text("SELECT outstanding_minor FROM purchase_order_balance WHERE purchase_order_id = :o"),
        {"o": order},
    )
    assert outstanding == 80000


def test_dataset_loads_once_however_often_it_runs(db):
    data = read_dataset()
    tables = ("product", "supplier", "offer", "offer_observation", "evidence", "risk_signal")
    Loader(db).load(data)
    db.execute(CHECK_NOW)
    first = {t: count(db, t) for t in tables}
    Loader(db).load(data)
    assert {t: count(db, t) for t in tables} == first
    assert first["supplier"] == len(data.suppliers)
    assert first["offer"] == len(data.offers)


def test_case_holds_boxes_that_hold_packs(db):
    Loader(db).load(read_dataset())
    packs = db.scalar(
        text(
            "SELECT c.contains_qty * b.contains_qty FROM product c"
            " JOIN product b ON b.id = c.contains_id WHERE c.kind = 'booster_case'"
        )
    )
    assert packs == 288
