"""Backend unit tests for tax_report SQLite schema, 10k-row pagination, Pivot Analysis, and Excel exports."""

from __future__ import annotations

import csv
import io
import tempfile
import time
import unittest
from pathlib import Path

from openpyxl import load_workbook

from backend import db, exporters


class TaxReportBackendTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.db_path = self.root / "test_tax_report.db"
        self.reports_dir = self.root / "reports"
        db.init_db(self.db_path)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_categories_table_seeded(self) -> None:
        cats = [c["name"] for c in db.list_categories(db_path=self.db_path)]
        self.assertEqual(
            cats,
            [
                "Rent",
                "Comcast",
                "PSEG",
                "Transportation",
                "Fuel",
                "Health insurance",
                "Meals",
                "NJ Gov",
                "Office purchase",
            ],
        )

    def test_crud_pivot_and_excel_exports(self) -> None:
        r1 = db.create_record(
            {
                "purchase_date": "2026-03-14",
                "description": "Mac Studio M4 Workstation",
                "category": "Computer Hardware",
                "amount": 2499.00,
                "card_used": "Amex Business Gold ••4012",
                "url": "https://apple.com/mac-studio",
                "pdf_image": "/api/uploads/20260314_receipt.pdf",
            },
            db_path=self.db_path,
        )
        self.assertEqual(r1["item_id"], 1)

        r2 = db.create_record(
            {
                "purchase_date": "2026-04-02",
                "description": "AWS Production Hosting",
                "category": "Cloud Infrastructure",
                "amount": 320.50,
                "card_used": "Chase Ink Business ••8810",
                "url": "https://aws.amazon.com/",
                "pdf_image": "/api/uploads/20260402_aws.png",
            },
            db_path=self.db_path,
        )
        self.assertEqual(r2["item_id"], 2)

        page_res = db.query_records(page=1, page_size=10, sort_by="amount", sort_dir="desc", db_path=self.db_path)
        self.assertEqual(page_res["total_count"], 2)
        self.assertEqual(page_res["items"][0]["item_id"], 1)

        pivot = db.get_pivot_analysis(db_path=self.db_path)
        self.assertEqual(pivot["kpis"]["total_entries"], 2)
        self.assertAlmostEqual(pivot["kpis"]["total_amount"], 2819.50)
        self.assertEqual(len(pivot["matrix"]["rows"]), 2)
        self.assertEqual(len(pivot["matrix"]["cards"]), 2)

        rows = db.list_all_records(db_path=self.db_path)
        xlsx_bytes, _ = exporters.export_xlsx_bytes(rows, pivot=pivot, save_copy=False)
        wb = load_workbook(io.BytesIO(xlsx_bytes))
        self.assertIn("Tax Report", wb.sheetnames)
        self.assertIn("Summary", wb.sheetnames)
        self.assertEqual(wb["Tax Report"]["G2"].hyperlink.target, "https://apple.com/mac-studio")

        pivot_bytes, _ = exporters.export_pivot_xlsx_bytes(pivot, rows, save_copy=False)
        pwb = load_workbook(io.BytesIO(pivot_bytes))
        self.assertEqual(pwb.sheetnames, ["Pivot Summary", "Category x Card Matrix", "Itemized Records"])

        csv_bytes, _ = exporters.export_csv_bytes(rows, save_copy=False)
        parsed = list(csv.DictReader(io.StringIO(csv_bytes.decode("utf-8-sig"))))
        self.assertEqual(len(parsed), 2)

        md_rep = exporters.generate_markdown_report(
            rows, "2026-01-01", "2026-12-31", reports_dir=self.reports_dir
        )
        md_text = Path(md_rep["file_path"]).read_text(encoding="utf-8")
        self.assertIn("Mac Studio M4 Workstation", md_text)
        self.assertIn("https://apple.com/mac-studio", md_text)

        updated = db.update_record(r2["item_id"], {"amount": 400.00}, db_path=self.db_path)
        self.assertEqual(updated["amount"], 400.0)
        self.assertTrue(db.delete_record(r2["item_id"], db_path=self.db_path))

    def test_10000_row_pagination_and_pivot_speed(self) -> None:
        now = db.utc_now_iso()
        cats = ["Computer Hardware", "Software & SaaS", "Cloud Infrastructure", "Office & Supplies"]
        cards = ["Amex Business Gold ••4012", "Chase Ink Business ••8810", "Mercury Corporate ••1104"]
        bulk = [
            (
                f"2026-{(i % 12) + 1:02d}-{(i % 28) + 1:02d}",
                f"Corporate Item #{i + 1}",
                cats[i % len(cats)],
                round(15.0 + (i % 500) * 1.25, 2),
                cards[i % len(cards)],
                f"https://vendor.example.com/item/{i + 1}",
                "",
                now,
                now,
            )
            for i in range(10000)
        ]
        with db.get_conn(self.db_path) as conn:
            conn.executemany(
                """
                INSERT INTO tax_report (
                    purchase_date, description, category, amount,
                    card_used, url, pdf_image, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                bulk,
            )
            conn.commit()

        t0 = time.perf_counter()
        page_res = db.query_records(page=125, page_size=25, sort_by="purchase_date", sort_dir="desc", db_path=self.db_path)
        pivot = db.get_pivot_analysis(db_path=self.db_path)
        elapsed_ms = (time.perf_counter() - t0) * 1000.0

        self.assertEqual(page_res["total_count"], 10000)
        self.assertEqual(page_res["total_pages"], 400)
        self.assertEqual(len(page_res["items"]), 25)
        self.assertEqual(pivot["kpis"]["total_entries"], 10000)
        self.assertLess(elapsed_ms, 500.0, f"10k pagination + pivot took {elapsed_ms:.1f}ms")


if __name__ == "__main__":
    unittest.main()
