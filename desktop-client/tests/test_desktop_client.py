"""End-to-end test launching the live Mid-Tier REST server and PyQt6 Windows Thick Client."""

from __future__ import annotations

import csv
import io
import os
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.request
from pathlib import Path

os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")

ROOT = Path(__file__).resolve().parent.parent.parent
CLIENT_DIR = ROOT / "desktop-client"
if str(CLIENT_DIR) not in sys.path:
    sys.path.insert(0, str(CLIENT_DIR))

from PyQt6.QtWidgets import QApplication

from api_client import MidTierClient
from main_window import MainWindow


class DesktopClientEndToEndTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.app = QApplication.instance() or QApplication(sys.argv)
        cls.tmp = tempfile.TemporaryDirectory()
        cls.db_path = Path(cls.tmp.name) / "e2e_midtier.db"
        cls.port = 8022
        cls.base_url = f"http://127.0.0.1:{cls.port}"

        env = {
            **os.environ,
            "TAX_DB_PATH": str(cls.db_path),
            "TAX_DATA_DIR": cls.tmp.name,
            "TAX_UPLOADS_DIR": str(Path(cls.tmp.name) / "uploads"),
            "TAX_EXPORTS_DIR": str(Path(cls.tmp.name) / "exports"),
        }
        cls.server = subprocess.Popen(
            [
                str(ROOT / "backend/.venv/bin/python"),
                str(ROOT / "midtier/run_midtier.py"),
                "--host",
                "127.0.0.1",
                "--port",
                str(cls.port),
            ],
            cwd=str(ROOT),
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )

        for _ in range(40):
            try:
                with urllib.request.urlopen(f"{cls.base_url}/api/v1/health", timeout=1) as r:
                    if r.status == 200:
                        break
            except Exception:
                time.sleep(0.2)
        else:
            cls.server.terminate()
            out = cls.server.communicate(timeout=3)[0]
            raise RuntimeError(f"Mid-Tier failed to boot:\n{out}")

    @classmethod
    def tearDownClass(cls) -> None:
        cls.server.terminate()
        try:
            cls.server.wait(timeout=5)
        except Exception:
            cls.server.kill()
        cls.tmp.cleanup()

    def test_full_thick_client_workflow(self) -> None:
        client = MidTierClient(base_url=self.base_url)
        win = MainWindow(api_client=client)
        win.show()
        self.app.processEvents()
        self.assertEqual(win.status_badge.text(), "Mid-Tier Connected")

        # Verify 9 SQLite categories loaded into side drawer dropdown
        drawer_cats = [
            win.side_drawer.category_combo.itemText(i)
            for i in range(win.side_drawer.category_combo.count())
        ]
        self.assertIn("Rent", drawer_cats)
        self.assertIn("Comcast", drawer_cats)
        self.assertIn("PSEG", drawer_cats)
        self.assertIn("NJ Gov", drawer_cats)
        self.assertIn("Office purchase", drawer_cats)

        # 1. Import 30 rows via CSV import endpoint
        csv_lines = ["Date,Description,Category,Amount,Card Used,URL"]
        sample_cats = ["Rent", "Comcast", "PSEG", "Fuel", "Meals"]
        for i in range(1, 31):
            csv_lines.append(
                f"2026-04-{(i % 28) + 1:02d},Expense Row {i},{sample_cats[i % 5]},{50.0 + i:.2f},Amex Business Gold ••4012,https://example.com/{i}"
            )
        csv_file = Path(self.tmp.name) / "bulk_import.csv"
        csv_file.write_text("\n".join(csv_lines), encoding="utf-8")

        imp_res = client.import_csv(csv_file)
        self.assertEqual(imp_res["imported_count"], 30)

        # 2. Verify Pagination in Desktop Grid (page_size = 10 -> 3 pages)
        win.page_size_combo.setCurrentText("10")
        win.refresh_all(show_errors=False)
        self.assertEqual(win.total_count, 30)
        self.assertEqual(win.total_pages, 3)
        self.assertEqual(win.table.rowCount(), 10)

        win.go_to_page(2)
        self.assertEqual(win.current_page, 2)
        self.assertEqual(win.table.rowCount(), 10)
        self.assertEqual(win.range_label.text(), "11 - 20 of 30")

        # 3. Verify Side Drawer Add + Resizable Splitter
        win.open_add_drawer()
        self.assertTrue(win.side_drawer.isVisible())
        win._set_drawer_ratio(0.60)
        win.side_drawer.desc_input.setPlainText("NJ Business Filing Fee")
        win.side_drawer.category_combo.setCurrentText("NJ Gov")
        win.side_drawer.amount_input.setValue(125.00)
        created = win.side_drawer.submit(interactive=False)
        self.assertIsNotNone(created)
        assert created is not None
        self.assertEqual(created["category"], "NJ Gov")

        # 4. Verify Side Drawer Edit
        win.open_edit_drawer(created)
        win.side_drawer.amount_input.setValue(150.00)
        updated = win.side_drawer.submit(interactive=False)
        self.assertIsNotNone(updated)
        assert updated is not None
        self.assertAlmostEqual(updated["amount"], 150.00)

        # 5. Verify Read by Input Filter (Category = NJ Gov)
        idx = win.cat_filter.findData("NJ Gov")
        self.assertGreaterEqual(idx, 0)
        win.cat_filter.setCurrentIndex(idx)
        self.assertEqual(win.total_count, 1)
        self.assertEqual(win.table.rowCount(), 1)
        win._reset_filters()
        self.assertEqual(win.total_count, 31)

        # 6. Verify Consolidate by Category (Pivot display BEFORE exporting CSV)
        win.open_category_pivot()
        self.assertEqual(win.tabs.currentIndex(), 1)
        self.assertIsNotNone(win.last_pivot)
        # 6 categories (Rent, Comcast, PSEG, Fuel, Meals, NJ Gov) + 1 GRAND TOTAL row = 7
        self.assertEqual(win.pivot_table.rowCount(), 7)
        self.assertEqual(win.pivot_table.item(6, 0).text(), "GRAND TOTAL")

        # 7. Verify Export Pivoted Data to CSV
        pivot_csv_bytes = client.export_pivot_csv_bytes()
        parsed = list(csv.DictReader(io.StringIO(pivot_csv_bytes.decode("utf-8-sig"))))
        self.assertEqual(len(parsed), 7)
        self.assertEqual(parsed[-1]["Category"], "GRAND TOTAL")

        # 8. Verify Delete
        del_res = client.delete_record(created["item_id"])
        self.assertTrue(del_res["deleted"])
        win.refresh_all(show_errors=False)
        self.assertEqual(win.total_count, 30)
        win.close()


if __name__ == "__main__":
    unittest.main()
