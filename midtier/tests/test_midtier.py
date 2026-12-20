"""Unit & service tests for the standalone FintechDataLLC Mid-Tier."""

from __future__ import annotations

import csv
import io
import tempfile
import unittest
from pathlib import Path

from midtier import database, services


class MidTierServiceTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "midtier_test.db"
        database.init_db(self.db_path)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_crud_read_by_input_and_pagination(self) -> None:
        r1 = database.create_record(
            {
                "purchase_date": "2026-01-15",
                "description": "Office Rent January",
                "category": "Rent",
                "amount": 2200.00,
                "card_used": "Mercury Corporate ••1104",
                "url": "https://landlord.example.com/inv1",
            },
            db_path=self.db_path,
        )
        r2 = database.create_record(
            {
                "purchase_date": "2026-02-10",
                "description": "Comcast Business Fiber",
                "category": "Comcast",
                "amount": 189.50,
                "card_used": "Amex Business Gold ••4012",
            },
            db_path=self.db_path,
        )
        self.assertEqual(r1["item_id"], 1)
        self.assertEqual(r2["item_id"], 2)

        # Read all
        all_rows = database.read_all_records(db_path=self.db_path)
        self.assertEqual(len(all_rows), 2)

        # Read by input data (category + min_amount)
        filtered = database.query_records_paginated(
            category="Rent",
            min_amount=1000.0,
            page=1,
            page_size=10,
            db_path=self.db_path,
        )
        self.assertEqual(filtered["total_count"], 1)
        self.assertEqual(filtered["items"][0]["item_id"], r1["item_id"])

        # Update
        updated = database.update_record(r2["item_id"], {"amount": 210.00}, db_path=self.db_path)
        self.assertIsNotNone(updated)
        self.assertEqual(updated["amount"], 210.0)

        # Delete
        self.assertTrue(database.delete_record(r1["item_id"], db_path=self.db_path))
        self.assertIsNone(database.get_record(r1["item_id"], db_path=self.db_path))

    def test_csv_import_and_category_pivot_export(self) -> None:
        sample_csv = (
            "Date,Description,Category,Amount,Card Used,URL\n"
            "2026-03-01,Monthly Office Rent,Rent,$2400.00,Mercury Corporate ••1104,https://rent.example/1\n"
            "2026-03-05,PSEG Electric Bill,PSEG,145.75,Amex Business Gold ••4012,\n"
            "2026-03-12,Shell Station Gas,Fuel,62.40,Chase Ink Business ••8810,\n"
            "2026-03-18,Client Lunch,Meals,84.60,Amex Business Gold ••4012,\n"
            "2026-03-22,Exxon Fuel Refill,Fuel,57.60,Chase Ink Business ••8810,\n"
        ).encode("utf-8")

        import_res = services.import_csv_bytes(sample_csv, db_path=self.db_path)
        self.assertEqual(import_res["imported_count"], 5)
        self.assertEqual(import_res["skipped_count"], 0)

        # Pagination check (page_size=2 -> 3 pages)
        p1 = database.query_records_paginated(page=1, page_size=2, db_path=self.db_path)
        self.assertEqual(p1["total_count"], 5)
        self.assertEqual(p1["total_pages"], 3)
        self.assertEqual(len(p1["items"]), 2)
        self.assertTrue(p1["has_next"])
        self.assertFalse(p1["has_prev"])

        # Consolidate by Category (Pivot)
        pivot = database.consolidate_by_category(db_path=self.db_path)
        self.assertEqual(pivot["kpis"]["total_transactions"], 5)
        self.assertAlmostEqual(pivot["kpis"]["grand_total"], 2750.35)
        fuel_row = next(c for c in pivot["categories"] if c["category"] == "Fuel")
        self.assertEqual(fuel_row["transaction_count"], 2)
        self.assertAlmostEqual(fuel_row["total_amount"], 120.00)

        # Export Consolidated Pivot to CSV
        pivot_csv = services.export_pivot_csv_bytes(pivot).decode("utf-8-sig")
        parsed = list(csv.DictReader(io.StringIO(pivot_csv)))
        self.assertEqual(parsed[-1]["Category"], "GRAND TOTAL")
        self.assertEqual(parsed[-1]["Total Amount (USD)"], "2750.35")
        self.assertEqual(len(parsed), 5)  # 4 categories + GRAND TOTAL


if __name__ == "__main__":
    unittest.main()
