"""Backend unit and integration tests for FintechDataLLC Tax Folio."""

from __future__ import annotations

import csv
import io
import os
import tempfile
import unittest
from pathlib import Path

from openpyxl import load_workbook

from backend import db, exporters


class TaxBackendTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.db_path = self.root / "test_tax.db"
        self.reports_dir = self.root / "reports"
        db.init_db(self.db_path)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_crud_and_exports_preserve_links(self) -> None:
        created = db.create_purchase(
            {
                "date": "2026-03-14",
                "item_number": "FD-2026-001",
                "bill_of_purchase": "Mac Studio M4 Workstation Invoice #9912",
                "vendor": "Apple Business",
                "category": "Computer Hardware",
                "amount": 2499.00,
                "currency": "USD",
                "card_used": "Amex Business Gold ••4012",
                "product_image_or_url": "https://apple.com/mac-studio",
                "bill_link": "/api/uploads/20260314_inv9912.pdf",
                "notes": "Primary data engineering workstation",
            },
            db_path=self.db_path,
        )
        self.assertEqual(created["item_number"], "FD-2026-001")
        self.assertEqual(created["product_link"], "https://apple.com/mac-studio")

        second = db.create_purchase(
            {
                "date": "2026-04-02",
                "item_number": "FD-2026-002",
                "bill_of_purchase": "Annual Cloud Ledger Hosting",
                "vendor": "AWS",
                "category": "Cloud Infrastructure",
                "amount": 320.50,
                "card_used": "Chase Ink ••8810",
                "product_image_or_url": "/api/uploads/20260402_aws_rack.png",
                "product_link": "https://aws.amazon.com/ec2/",
                "bill_link": "https://console.aws.amazon.com/billing/inv-442",
            },
            db_path=self.db_path,
        )

        rows = db.list_purchases_asc("2026-01-01", "2026-12-31", db_path=self.db_path)
        self.assertEqual(len(rows), 2)

        # CSV export check
        csv_bytes, _ = exporters.export_csv_bytes(rows, save_copy=False)
        csv_text = csv_bytes.decode("utf-8-sig")
        parsed = list(csv.DictReader(io.StringIO(csv_text)))
        self.assertEqual(len(parsed), 2)
        self.assertEqual(parsed[0]["item_number"], "FD-2026-001")
        self.assertEqual(parsed[1]["bill_link"], "https://console.aws.amazon.com/billing/inv-442")

        # Excel export check (hyperlinks preserved)
        xlsx_bytes, _ = exporters.export_xlsx_bytes(rows, save_copy=False)
        wb = load_workbook(io.BytesIO(xlsx_bytes))
        ws = wb["Tax Ledger"]
        self.assertEqual(ws["C2"].value, "FD-2026-001")
        self.assertIsNotNone(ws["J2"].hyperlink)
        self.assertIsNotNone(ws["K2"].hyperlink)
        self.assertEqual(ws["K2"].hyperlink.target, "https://apple.com/mac-studio")

        # Markdown report check
        report = exporters.generate_markdown_report(
            rows=rows,
            start_date="2026-01-01",
            end_date="2026-12-31",
            reports_dir=self.reports_dir,
        )
        out_file = Path(report["file_path"])
        self.assertTrue(out_file.is_file())
        md_text = out_file.read_text(encoding="utf-8")
        self.assertIn("FintechDataLLC", md_text)
        self.assertIn("$2,819.50", md_text)
        self.assertIn("[View Bill](./uploads/20260314_inv9912.pdf)", md_text)
        self.assertIn("[View Product](https://apple.com/mac-studio)", md_text)
        self.assertIn("## Bills & Product Links Directory", md_text)

        # Update & Delete check
        updated = db.update_purchase(second["id"], {"amount": 400.00}, db_path=self.db_path)
        self.assertIsNotNone(updated)
        self.assertEqual(updated["amount"], 400.0)
        self.assertTrue(db.delete_purchase(second["id"], db_path=self.db_path))


if __name__ == "__main__":
    unittest.main()
