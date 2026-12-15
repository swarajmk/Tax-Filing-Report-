"""CSV, Excel (.xlsx), and Markdown (.md) tax report exporters for FintechDataLLC."""

from __future__ import annotations

import csv
import io
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

from .db import EXPORTS_DIR, REPORTS_DIR, UPLOADS_DIR

CSV_COLUMNS = [
    "id",
    "date",
    "item_number",
    "bill_of_purchase",
    "vendor",
    "category",
    "amount",
    "currency",
    "card_used",
    "product_image_or_url",
    "product_link",
    "bill_link",
    "notes",
    "created_at",
    "updated_at",
]


def _resolve_link_for_markdown(raw_value: str) -> tuple[str, str]:
    """Return (label_hint, markdown_target) for local uploads or external URLs."""
    val = (raw_value or "").strip()
    if not val:
        return ("", "")
    if val.startswith("/api/uploads/"):
        filename = val.split("/api/uploads/", 1)[1]
        return (filename, f"./uploads/{filename}")
    if val.startswith(("http://", "https://")):
        return (val, val)
    return (val, val)


def _resolve_link_for_excel(raw_value: str) -> str:
    """Return a usable URL or file URI for Excel hyperlinks."""
    val = (raw_value or "").strip()
    if not val:
        return ""
    if val.startswith("/api/uploads/"):
        filename = val.split("/api/uploads/", 1)[1]
        return (UPLOADS_DIR / filename).resolve().as_uri()
    return val


def export_csv_bytes(rows: list[dict[str, Any]], save_copy: bool = True) -> tuple[bytes, Path | None]:
    """Serialize tabular purchase rows to UTF-8 BOM CSV bytes and optionally save to exports/."""
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=CSV_COLUMNS, extrasaction="ignore")
    writer.writeheader()
    for row in rows:
        writer.writerow({col: row.get(col, "") for col in CSV_COLUMNS})

    data = buf.getvalue().encode("utf-8-sig")
    saved_path: Path | None = None
    if save_copy:
        EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
        saved_path = EXPORTS_DIR / f"FintechDataLLC_Tax_Ledger_{stamp}.csv"
        saved_path.write_bytes(data)

    return data, saved_path


def export_xlsx_bytes(rows: list[dict[str, Any]], save_copy: bool = True) -> tuple[bytes, Path | None]:
    """Build an Excel .xlsx workbook with formatted ledger, clickable links, and summary sheet."""
    wb = Workbook()
    ws = wb.active
    ws.title = "Tax Ledger"

    header_fill = PatternFill(start_color="141413", end_color="141413", fill_type="solid")
    header_font = Font(name="Calibri", size=11, bold=True, color="FAF8F4")
    body_font = Font(name="Calibri", size=11, color="141413")
    link_font = Font(name="Calibri", size=11, color="B83B24", underline="single")
    total_font = Font(name="Calibri", size=11, bold=True, color="141413")
    border_side = Side(style="thin", color="D2CCC0")
    cell_border = Border(bottom=border_side)

    headers = [
        "ID",
        "Date",
        "Item Number",
        "Bill of Purchase",
        "Vendor",
        "Category",
        "Amount",
        "Currency",
        "Card Used",
        "Bill Link",
        "Product / Image Link",
        "Notes",
    ]
    ws.append(headers)
    for col_idx in range(1, len(headers) + 1):
        cell = ws.cell(row=1, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="left", vertical="center")
    ws.row_dimensions[1].height = 28

    for row_idx, r in enumerate(rows, start=2):
        bill_target = _resolve_link_for_excel(r.get("bill_link", ""))
        product_target = _resolve_link_for_excel(
            r.get("product_link") or r.get("product_image_or_url", "")
        )

        values = [
            r.get("id"),
            r.get("date", ""),
            r.get("item_number", ""),
            r.get("bill_of_purchase", ""),
            r.get("vendor", ""),
            r.get("category", ""),
            float(r.get("amount") or 0.0),
            r.get("currency", "USD"),
            r.get("card_used", ""),
            "Open Bill Link" if bill_target else "",
            "Open Product / Image" if product_target else "",
            r.get("notes", ""),
        ]
        ws.append(values)
        ws.row_dimensions[row_idx].height = 24

        for col_idx in range(1, len(headers) + 1):
            c = ws.cell(row=row_idx, column=col_idx)
            c.font = body_font
            c.border = cell_border
            c.alignment = Alignment(vertical="center")

        amount_cell = ws.cell(row=row_idx, column=7)
        amount_cell.number_format = "$#,##0.00"
        amount_cell.alignment = Alignment(horizontal="right", vertical="center")

        if bill_target:
            bill_cell = ws.cell(row=row_idx, column=10)
            bill_cell.hyperlink = bill_target
            bill_cell.font = link_font

        if product_target:
            prod_cell = ws.cell(row=row_idx, column=11)
            prod_cell.hyperlink = product_target
            prod_cell.font = link_font

    if rows:
        total_row = len(rows) + 2
        ws.cell(row=total_row, column=6, value="TOTAL").font = total_font
        sum_cell = ws.cell(row=total_row, column=7, value=f"=SUM(G2:G{len(rows) + 1})")
        sum_cell.font = total_font
        sum_cell.number_format = "$#,##0.00"
        sum_cell.alignment = Alignment(horizontal="right", vertical="center")

    widths = [8, 14, 18, 32, 22, 24, 14, 10, 24, 20, 22, 32]
    for idx, width in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(idx)].width = width

    # Second sheet: Direct Link Index with raw URLs/paths for reference
    links_ws = wb.create_sheet("Links & Evidence")
    links_ws.append(["Date", "Item Number", "Bill of Purchase", "Bill Raw Path/URL", "Product Image / URL"])
    for col_idx in range(1, 6):
        c = links_ws.cell(row=1, column=col_idx)
        c.fill = header_fill
        c.font = header_font
    for row_idx, r in enumerate(rows, start=2):
        bill_raw = _resolve_link_for_excel(r.get("bill_link", ""))
        prod_raw = _resolve_link_for_excel(
            r.get("product_link") or r.get("product_image_or_url", "")
        )
        links_ws.append([
            r.get("date", ""),
            r.get("item_number", ""),
            r.get("bill_of_purchase", ""),
            bill_raw,
            prod_raw,
        ])
        if bill_raw:
            c4 = links_ws.cell(row=row_idx, column=4)
            c4.hyperlink = bill_raw
            c4.font = link_font
        if prod_raw:
            c5 = links_ws.cell(row=row_idx, column=5)
            c5.hyperlink = prod_raw
            c5.font = link_font

    for idx, width in enumerate([14, 18, 32, 48, 48], start=1):
        links_ws.column_dimensions[get_column_letter(idx)].width = width

    stream = io.BytesIO()
    wb.save(stream)
    data = stream.getvalue()

    saved_path: Path | None = None
    if save_copy:
        EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
        saved_path = EXPORTS_DIR / f"FintechDataLLC_Tax_Ledger_{stamp}.xlsx"
        saved_path.write_bytes(data)

    return data, saved_path


def _escape_md_cell(text: str) -> str:
    """Escape pipe characters and newlines inside Markdown table cells."""
    return (text or "").replace("|", "\\|").replace("\n", " ").strip()


def generate_markdown_report(
    rows: list[dict[str, Any]],
    start_date: str,
    end_date: str,
    report_title: str | None = None,
    extra_notes: str | None = None,
    reports_dir: Path | None = None,
) -> dict[str, Any]:
    """Compile a dated Markdown tax report and write it into the workspace tax folder."""
    target_dir = reports_dir or REPORTS_DIR
    target_dir.mkdir(parents=True, exist_ok=True)

    safe_start = start_date.replace("/", "-")
    safe_end = end_date.replace("/", "-")
    filename = f"FintechDataLLC_Tax_Report_{safe_start}_to_{safe_end}.md"
    output_path = target_dir / filename

    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    heading = (report_title or "").strip() or f"FintechDataLLC Tax Filing Report ({start_date} to {end_date})"

    total_amount = sum(float(r.get("amount") or 0.0) for r in rows)

    by_card: dict[str, dict[str, Any]] = defaultdict(lambda: {"count": 0, "amount": 0.0})
    by_category: dict[str, dict[str, Any]] = defaultdict(lambda: {"count": 0, "amount": 0.0})

    for r in rows:
        amt = float(r.get("amount") or 0.0)
        card = r.get("card_used") or "Unspecified Card"
        cat = r.get("category") or "General Business Expense"
        by_card[card]["count"] += 1
        by_card[card]["amount"] += amt
        by_category[cat]["count"] += 1
        by_category[cat]["amount"] += amt

    lines: list[str] = [
        f"# {heading}",
        "",
        f"- **Company:** FintechDataLLC",
        f"- **Reporting Period:** `{start_date}` through `{end_date}`",
        f"- **Generated At:** {generated_at}",
        f"- **Total Transactions:** {len(rows)}",
        f"- **Total Claimable Spend:** ${total_amount:,.2f}",
        "",
    ]

    if extra_notes and extra_notes.strip():
        lines.extend(["## Filing Notes", "", extra_notes.strip(), ""])

    lines.extend([
        "## Summary by Payment Card",
        "",
        "| Card Used | Transactions | Total Amount | Share |",
        "| --- | ---: | ---: | ---: |",
    ])
    if by_card:
        for card, stats in sorted(by_card.items(), key=lambda item: item[1]["amount"], reverse=True):
            share = (stats["amount"] / total_amount * 100.0) if total_amount > 0 else 0.0
            lines.append(
                f"| {_escape_md_cell(card)} | {stats['count']} | ${stats['amount']:,.2f} | {share:.1f}% |"
            )
    else:
        lines.append("| _No transactions in date range_ | 0 | $0.00 | 0.0% |")

    lines.extend([
        "",
        "## Summary by Category",
        "",
        "| Expense Category | Transactions | Total Amount |",
        "| --- | ---: | ---: |",
    ])
    if by_category:
        for cat, stats in sorted(by_category.items(), key=lambda item: item[1]["amount"], reverse=True):
            lines.append(
                f"| {_escape_md_cell(cat)} | {stats['count']} | ${stats['amount']:,.2f} |"
            )
    else:
        lines.append("| _No categories in date range_ | 0 | $0.00 |")

    lines.extend([
        "",
        "## Itemized Purchase Ledger",
        "",
        "| Date | Item Number | Bill of Purchase | Vendor | Category | Amount | Card Used | Bill Link | Product / Image Link |",
        "| --- | --- | --- | --- | --- | ---: | --- | --- | --- |",
    ])

    link_directory_entries: list[dict[str, str]] = []

    if rows:
        for r in rows:
            _, bill_target = _resolve_link_for_markdown(r.get("bill_link", ""))
            _, media_target = _resolve_link_for_markdown(
                r.get("product_link") or r.get("product_image_or_url", "")
            )
            bill_md = f"[View Bill]({bill_target})" if bill_target else "—"
            media_md = f"[View Product]({media_target})" if media_target else "—"
            amt_str = f"${float(r.get('amount') or 0.0):,.2f}"

            lines.append(
                f"| {_escape_md_cell(r.get('date', ''))} "
                f"| {_escape_md_cell(r.get('item_number', ''))} "
                f"| {_escape_md_cell(r.get('bill_of_purchase', ''))} "
                f"| {_escape_md_cell(r.get('vendor', '') or '—')} "
                f"| {_escape_md_cell(r.get('category', ''))} "
                f"| {amt_str} "
                f"| {_escape_md_cell(r.get('card_used', ''))} "
                f"| {bill_md} "
                f"| {media_md} |"
            )

            if bill_target or media_target:
                link_directory_entries.append({
                    "date": r.get("date", ""),
                    "item_number": r.get("item_number", ""),
                    "bill_of_purchase": r.get("bill_of_purchase", ""),
                    "bill_target": bill_target,
                    "media_target": media_target,
                    "raw_image": _resolve_link_for_markdown(r.get("product_image_or_url", ""))[1],
                })
    else:
        lines.append("| — | — | _No records found for this date range_ | — | — | $0.00 | — | — | — |")

    lines.extend([
        "",
        "## Bills & Product Links Directory",
        "",
        "Direct reference links for locating supporting receipts, invoices, and product listings:",
        "",
    ])

    if link_directory_entries:
        for idx, entry in enumerate(link_directory_entries, start=1):
            lines.append(
                f"### {idx}. {entry['date']} — Item `{entry['item_number']}` ({entry['bill_of_purchase']})"
            )
            if entry["bill_target"]:
                lines.append(f"- **Bill / Receipt:** [{entry['bill_target']}]({entry['bill_target']})")
            if entry["media_target"]:
                lines.append(f"- **Product / Reference:** [{entry['media_target']}]({entry['media_target']})")
            if entry["raw_image"] and entry["raw_image"] != entry["media_target"]:
                lines.append(f"- **Product Image:** [{entry['raw_image']}]({entry['raw_image']})")
            lines.append("")
    else:
        lines.append("_No bill or product links attached for entries in this date range._\n")

    markdown_content = "\n".join(lines).rstrip() + "\n"
    output_path.write_text(markdown_content, encoding="utf-8")

    return {
        "filename": filename,
        "file_path": str(output_path),
        "start_date": start_date,
        "end_date": end_date,
        "total_entries": len(rows),
        "total_amount": round(total_amount, 2),
        "markdown": markdown_content,
    }
