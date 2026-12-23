"""Load the research dataset into PostgreSQL.

Safe to repeat: known rows are left alone, and an offer gains an observation
only when the dataset holds a newer check. Run `python -m ntintel.load`.
"""

import os

from sqlalchemy import Connection, MetaData, Table, create_engine, select
from sqlalchemy.dialects.postgresql import insert

from ntintel.dataset import Dataset, Money, Product, find_problems, read_dataset

UNIT_LABELS = {
    "booster_box": "box",
    "booster_case": "case",
    "starter_display": "display",
    "display": "display",
}
KIND_IN_DB = {"display": "other"}


class Loader:
    def __init__(self, connection: Connection) -> None:
        self.connection = connection
        self.metadata = MetaData()
        self.product_ids: dict[tuple[str, str], int] = {}
        self.supplier_ids: dict[str, int] = {}

    def load(self, data: Dataset) -> None:
        for product in data.products:
            self._product(product)
        self._suppliers(data)
        self._offers(data)

    def _table(self, name: str) -> Table:
        return Table(name, self.metadata, autoload_with=self.connection)

    def _put(self, name: str, key: dict, values: dict) -> tuple[int, bool]:
        """Insert a row unless one with this key exists. Returns its id and whether it is new."""
        table = self._table(name)
        match = [table.c[k].is_not_distinct_from(v) for k, v in key.items()]
        existing = self.connection.scalar(select(table.c.id).where(*match))
        if existing is not None:
            return existing, False
        row = insert(table).values(**key, **values).returning(table.c.id)
        return self.connection.execute(row).scalar_one(), True

    def _evidence(self, column: str, row_id: int, sources: list) -> None:
        for source in sources:
            self._put(
                "evidence",
                {column: row_id, "url": str(source.url), "quote": getattr(source, "text", None)},
                {"kind": source.kind, "recorded_at": source.checked_at},
            )

    def _product(self, product: Product) -> None:
        source = product.sources[0]
        row_id, _ = self._put(
            "product",
            {
                "code": product.code,
                "language": product.language,
                "kind": product.kind,
                "name": product.name,
            },
            {
                "release_date": product.release_date,
                "msrp_minor": product.msrp and product.msrp.minor,
                "msrp_currency": product.msrp and product.msrp.currency,
                "source_url": str(product.official_url or source.url),
                "discovered_at": source.checked_at,
                "status": product.status,
            },
        )
        self.product_ids[product.id, product.kind] = row_id
        self._evidence("product_id", row_id, product.sources)

        for unit in product.units:
            unit_id, _ = self._put(
                "product",
                {
                    "code": product.code,
                    "language": product.language,
                    "kind": KIND_IN_DB.get(unit.kind, unit.kind),
                    "name": f"{product.name} ({UNIT_LABELS[unit.kind]})",
                },
                {
                    "contains_id": self.product_ids[product.id, unit.contains],
                    "contains_qty": unit.quantity,
                    "release_date": product.release_date,
                    "source_url": str(unit.sources[0].url),
                    "discovered_at": unit.sources[0].checked_at,
                    "status": unit.status,
                },
            )
            self.product_ids[product.id, unit.kind] = unit_id
            self._evidence("product_id", unit_id, unit.sources)

    def _suppliers(self, data: Dataset) -> None:
        for supplier in data.suppliers:
            first = supplier.claims[0]
            verified = supplier.status == "verified_supplier"
            row_id, _ = self._put(
                "supplier",
                {"name": supplier.name, "country": supplier.country},
                {
                    "kind": supplier.kind,
                    "website": str(supplier.website) if supplier.website else None,
                    "ships_to_israel": supplier.ships_to_israel,
                    # Taking PayPal is not proof of Goods & Services, so that stays unknown.
                    "bulk_available": supplier.wholesale,
                    "requires_tcg_plus": supplier.requires_tcg_plus,
                    "naruto_listed": supplier.naruto_listed,
                    "risk_status": supplier.status,
                    "source_url": str(first.url),
                    "discovered_at": first.checked_at,
                    "status": "verified" if verified else "unverified",
                },
            )
            self.supplier_ids[supplier.id] = row_id
            self._evidence("supplier_id", row_id, supplier.claims)
            for contact in supplier.contacts:
                self._put(
                    "supplier_contact",
                    {"supplier_id": row_id, "channel": contact.channel, "value": contact.value},
                    {"source_url": str(contact.source.url)},
                )
            for risk in supplier.risks:
                self._put(
                    "risk_signal",
                    {"supplier_id": row_id, "rule": risk.rule},
                    {
                        "severity": risk.severity,
                        "explanation": risk.text,
                        "source_url": str(risk.url),
                        "detected_at": risk.checked_at,
                    },
                )

    def _offers(self, data: Dataset) -> None:
        source_id, _ = self._put(
            "source",
            {"name": "Research dataset", "kind": "manual"},
            {"access": "manual_entry", "connector": "dataset"},
        )
        for offer in data.offers:
            offer_id, _ = self._put(
                "offer",
                {
                    "supplier_id": self.supplier_ids[offer.supplier],
                    "product_id": self.product_ids[offer.product, offer.unit],
                    "url": str(offer.url),
                },
                {
                    "source_id": source_id,
                    "discovered_at": offer.checked_at,
                    "status": offer.status,
                },
            )
            price: Money | None = offer.price
            self._put(
                "offer_observation",
                {"offer_id": offer_id, "observed_at": offer.checked_at},
                {
                    "state": offer.state,
                    "price_minor": price and price.minor,
                    "currency": price and price.currency,
                    "quantity": offer.quantity,
                    "max_per_customer": offer.max_per_customer,
                },
            )


def main() -> None:
    data = read_dataset()
    if problems := find_problems(data):
        raise SystemExit("\n".join(problems))
    engine = create_engine(os.environ["DATABASE_URL"])
    with engine.begin() as connection:
        Loader(connection).load(data)
    print(f"loaded {len(data.products)} products, {len(data.suppliers)} suppliers")


if __name__ == "__main__":
    main()
