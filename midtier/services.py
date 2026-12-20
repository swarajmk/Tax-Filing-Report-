"""CSV import, consolidated category pivot CSV export, and itemized exports for Mid-Tier."""

from __future__ import annotations

import csv
import io
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

from . import database

ITEMIZED_CSV_COLUMNS = [
    "item_id",
    "purchase_date",
    "description",
    "category",
    "amount",
    "card_used",
    "url",
    "pdf_image",
    "created_at",
    "updated_at",
]

HEADER_ALIASES: dict[str, set[str]] = {
    "purchase_date": {"purchase_date", "date", "txn_date", "transaction_date", "order_date"},
    "description": {"description", "desc", "bill_of_purchase", "item", "memo", "details", "name"},
    "category": {"category", "cat", "expense_category", "type"},
    "amount": {"amount", "total", "price", "cost", "usd", "value"},
    "card_used": {"card_used", "card", "payment_method", "payment_card", "account"},
    "url": {"url", "link", "product_link", "product_url", "bill_link", "receipt_url"},
    "pdf_image": {"pdf_image", "pdf", "image", "receipt", "attachment", "file", "product_image_or_url"},
}


def _normalize_header(raw: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", (raw or "").strip().lower()).strip("_")


def _parse_amount(raw: Any) -> float:
    text = str(raw or "").strip().replace("$", "").replace(",", "")
    if not text:
        return 0.0
    return round(float(text), 2)


def _normalize_date(raw: Any) -> str:
    text = str(raw or "").strip()
    if not text:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d")
    for fmt in ("%Y-%m-%d", "%m/%d/%Y", "%m-%d-%Y", "%Y/%m/%d", "%m/%d/%y"):
        try:
            return datetime.strptime(text, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return text


def import_csv_bytes(
    content: bytes, db_path: Path | None = None
) -> dict[str, Any]:
    """Parse an uploaded CSV file and bulk-insert valid purchase rows into SQLite."""
    text = content.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        return {"imported_count": 0, "skipped_count": 0, "errors": ["CSV file has no header row."]}

    col_map: dict[str, str] = {}
    for orig in reader.fieldnames:
        norm = _normalize_header(orig)
        for canonical, aliases in HEADER_ALIASES.items():
            if norm in aliases and canonical not in col_map:
                col_map[canonical] = orig

    if "description" not in col_map:
        return {
            "imported_count": 0,
            "skipped_count": 0,
            "errors": [
                "CSV must contain a description column (e.g., 'description', 'bill_of_purchase', or 'item')."
            ],
        }

    records_to_insert: list[dict[str, Any]] = []
    errors: list[str] = []
    skipped = 0

    for row_num, raw_row in enumerate(reader, start=2):
        desc = str(raw_row.get(col_map["description"], "") or "").strip()
        if not desc:
            skipped += 1
            errors.append(f"Row {row_num}: skipped empty description")
            continue

        try:
            amount = _parse_amount(raw_row.get(col_map["amount"], 0)) if "amount" in col_map else 0.0
            if amount < 0:
                raise ValueError("negative amount")
        except ValueError:
            skipped += 1
            errors.append(f"Row {row_num}: invalid amount '{raw_row.get(col_map.get('amount', ''), '')}'")
            continue

        records_to_insert.append(
            {
                "purchase_date": _normalize_date(
                    raw_row.get(col_map["purchase_date"], "") if "purchase_date" in col_map else ""
                ),
                "description": desc,
                "category": (
                    str(raw_row.get(col_map["category"], "") or "").strip() or "Office purchase"
                    if "category" in col_map
                    else "Office purchase"
                ),
                "amount": amount,
                "card_used": (
                    str(raw_row.get(col_map["card_used"], "") or "").strip()
                    if "card_used" in col_map
                    else ""
                ),
                "url": (
                    str(raw_row.get(col_map["url"], "") or "").strip()
                    if "url" in col_map
                    else ""
                ),
                "pdf_image": (
                    str(raw_row.get(col_map["pdf_image"], "") or "").strip()
                    if "pdf_image" in col_map
                    else ""
                ),
            }
        )

    inserted_ids = database.bulk_insert_records(records_to_insert, db_path=db_path)
    return {
        "imported_count": len(inserted_ids),
        "skipped_count": skipped,
        "errors": errors[:25],
        "first_item_id": inserted_ids[0] if inserted_ids else None,
        "last_item_id": inserted_ids[-1] if inserted_ids else None,
    }


def export_pivot_csv_bytes(pivot: dict[str, Any]) -> bytes:
    """Serialize consolidated Category Pivot summary (+ Card columns) to UTF-8 BOM CSV."""
    buf = io.StringIO()
    cards = pivot["matrix"]["cards"]
    matrix_lookup = {r["category"]: r["cells"] for r in pivot["matrix"]["rows"]}

    fieldnames = [
        "Category",
        "Transactions",
        "Total Amount (USD)",
        "Average Amount (USD)",
        "Min Amount (USD)",
        "Max Amount (USD)",
        "Share (%)",
        *cards,
    ]
    writer = csv.DictWriter(buf, fieldnames=fieldnames)
    writer.writeheader()

    for item in pivot["categories"]:
        cells = matrix_lookup.get(item["category"], {})
        row_dict: dict[str, Any] = {
            "Category": item["category"],
            "Transactions": item["transaction_count"],
            "Total Amount (USD)": f"{item['total_amount']:.2f}",
            "Average Amount (USD)": f"{item['avg_amount']:.2f}",
            "Min Amount (USD)": f"{item['min_amount']:.2f}",
            "Max Amount (USD)": f"{item['max_amount']:.2f}",
            "Share (%)": f"{item['share_pct']:.2f}%",
        }
        for card in cards:
            row_dict[card] = f"{cells.get(card, 0.0):.2f}"
        writer.writerow(row_dict)

    kpis = pivot["kpis"]
    total_row: dict[str, Any] = {
        "Category": "GRAND TOTAL",
        "Transactions": kpis["total_transactions"],
        "Total Amount (USD)": f"{kpis['grand_total']:.2f}",
        "Average Amount (USD)": f"{kpis['avg_amount']:.2f}",
        "Min Amount (USD)": f"{kpis['min_amount']:.2f}",
        "Max Amount (USD)": f"{kpis['max_amount']:.2f}",
        "Share (%)": "100.00%" if kpis["grand_total"] > 0 else "0.00%",
    }
    for card in cards:
        total_row[card] = f"{pivot['matrix']['card_totals'].get(card, 0.0):.2f}"
    writer.writerow(total_row)

    return buf.getvalue().encode("utf-8-sig")


def export_itemized_csv_bytes(rows: list[dict[str, Any]]) -> bytes:
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=ITEMIZED_CSV_COLUMNS, extrasaction="ignore")
    writer.writeheader()
    for r in rows:
        writer.writerow({c: r.get(c, "") for c in ITEMIZED_CSV_COLUMNS})
    return buf.getvalue().encode("utf-8-sig")


def export_itemized_xlsx_bytes(rows: list[dict[str, Any]], pivot: dict[str, Any]) -> bytes:
    wb = Workbook()
    header_fill = PatternFill(start_color="1A132B", end_color="1A132B", fill_type="solid")
    header_font = Font(name="Calibri", size=11, bold=True, color="F6F4FF")

    ws = wb.active
    ws.title = "Tax Ledger"
    headers = ["ID", "Date", "Description", "Category", "Amount", "Card Used", "URL", "PDF / Image"]
    ws.append(headers)
    for col in range(1, len(headers) + 1):
        c = ws.cell(row=1, column=col)
        c.fill = header_fill
        c.font = header_font
    for r in rows:
        ws.append([
            r.get("item_id"),
            r.get("purchase_date", ""),
            r.get("description", ""),
            r.get("category", ""),
            float(r.get("amount") or 0.0),
            r.get("card_used", ""),
            r.get("url", ""),
            r.get("pdf_image", ""),
        ])
    for idx, width in enumerate([10, 14, 38, 22, 14, 24, 28, 28], start=1):
        ws.column_dimensions[get_column_letter(idx)].width = width

    pws = wb.create_sheet("Category Pivot")
    p_headers = ["Category", "Transactions", "Total Amount", "Average", "Share %"]
    pws.append(p_headers)
    for col in range(1, len(p_headers) + 1):
        c = pws.cell(row=1, column=col)
        c.fill = header_fill
        c.font = header_font
        c.alignment = Alignment(horizontal="left")
    for item in pivot["categories"]:
        pws.append([
            item["category"],
            item["transaction_count"],
            item["total_amount"],
            item["avg_amount"],
            item["share_pct"] / 100.0,
        ])
    for idx, width in enumerate([26, 15, 16, 16, 12], start=1):
        pws.column_dimensions[get_column_letter(idx)].width = width

    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()
