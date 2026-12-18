"""CSV, Excel (.xlsx) Tax Report, Compressed Pivot Analysis Excel, and Markdown (.md) exporters."""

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


def _resolve_link_for_markdown(raw_value: str) -> str:
    val = (raw_value or "").strip()
    if not val:
        return ""
    if val.startswith("/api/uploads/"):
        filename = val.split("/api/uploads/", 1)[1]
        return f"./uploads/{filename}"
    return val


def _resolve_link_for_excel(raw_value: str) -> str:
    val = (raw_value or "").strip()
    if not val:
        return ""
    if val.startswith("/api/uploads/"):
        filename = val.split("/api/uploads/", 1)[1]
        return (UPLOADS_DIR / filename).resolve().as_uri()
    return val


def _style_header_row(ws, row_idx: int, num_cols: int) -> None:
    header_fill = PatternFill(start_color="1A132B", end_color="1A132B", fill_type="solid")
    header_font = Font(name="Calibri", size=11, bold=True, color="F6F4FF")
    for col_idx in range(1, num_cols + 1):
        cell = ws.cell(row=row_idx, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="left", vertical="center")
    ws.row_dimensions[row_idx].height = 26


def export_csv_bytes(rows: list[dict[str, Any]], save_copy: bool = True) -> tuple[bytes, Path | None]:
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
        saved_path = EXPORTS_DIR / f"FintechDataLLC_Tax_Report_{stamp}.csv"
        saved_path.write_bytes(data)

    return data, saved_path


def _populate_itemized_sheet(ws, rows: list[dict[str, Any]]) -> None:
    body_font = Font(name="Calibri", size=11, color="141413")
    link_font = Font(name="Calibri", size=11, color="6D28D9", underline="single")
    total_font = Font(name="Calibri", size=11, bold=True, color="1A132B")
    border_side = Side(style="thin", color="D6D1E6")
    cell_border = Border(bottom=border_side)

    headers = [
        "ID",
        "Date",
        "Description",
        "Category",
        "Amount",
        "Card Used",
        "URL",
        "PDF / Image",
    ]
    ws.append(headers)
    _style_header_row(ws, 1, len(headers))

    for row_idx, r in enumerate(rows, start=2):
        url_target = _resolve_link_for_excel(r.get("url", ""))
        pdf_target = _resolve_link_for_excel(r.get("pdf_image", ""))

        ws.append([
            f"#{r.get('item_id')}",
            r.get("purchase_date", ""),
            r.get("description", ""),
            r.get("category", ""),
            float(r.get("amount") or 0.0),
            r.get("card_used", ""),
            "Open URL" if url_target else "",
            "Open PDF / Image" if pdf_target else "",
        ])
        ws.row_dimensions[row_idx].height = 23

        for col_idx in range(1, len(headers) + 1):
            c = ws.cell(row=row_idx, column=col_idx)
            c.font = body_font
            c.border = cell_border
            c.alignment = Alignment(vertical="center")

        amt_cell = ws.cell(row=row_idx, column=5)
        amt_cell.number_format = "$#,##0.00"
        amt_cell.alignment = Alignment(horizontal="right", vertical="center")

        if url_target:
            c7 = ws.cell(row=row_idx, column=7)
            c7.hyperlink = url_target
            c7.font = link_font

        if pdf_target:
            c8 = ws.cell(row=row_idx, column=8)
            c8.hyperlink = pdf_target
            c8.font = link_font

    if rows:
        total_row = len(rows) + 2
        ws.cell(row=total_row, column=4, value="GRAND TOTAL").font = total_font
        sum_cell = ws.cell(row=total_row, column=5, value=f"=SUM(E2:E{len(rows) + 1})")
        sum_cell.font = total_font
        sum_cell.number_format = "$#,##0.00"
        sum_cell.alignment = Alignment(horizontal="right", vertical="center")

    widths = [10, 14, 38, 24, 15, 26, 20, 22]
    for idx, width in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(idx)].width = width


def export_xlsx_bytes(
    rows: list[dict[str, Any]],
    pivot: dict[str, Any] | None = None,
    save_copy: bool = True,
    filename_prefix: str = "FintechDataLLC_Tax_Report",
) -> tuple[bytes, Path | None]:
    """Generate a full Tax Report Excel workbook with itemized ledger + summary sheets."""
    wb = Workbook()
    ws = wb.active
    ws.title = "Tax Report"
    _populate_itemized_sheet(ws, rows)

    if pivot:
        summary_ws = wb.create_sheet("Summary")
        _populate_pivot_summary_sheet(summary_ws, pivot)

    stream = io.BytesIO()
    wb.save(stream)
    data = stream.getvalue()

    saved_path: Path | None = None
    if save_copy:
        EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
        saved_path = EXPORTS_DIR / f"{filename_prefix}_{stamp}.xlsx"
        saved_path.write_bytes(data)

    return data, saved_path


def _populate_pivot_summary_sheet(ws, pivot: dict[str, Any]) -> None:
    title_font = Font(name="Calibri", size=14, bold=True, color="1A132B")
    sub_font = Font(name="Calibri", size=12, bold=True, color="5B21B6")
    bold_font = Font(name="Calibri", size=11, bold=True, color="141413")
    body_font = Font(name="Calibri", size=11, color="141413")

    kpis = pivot["kpis"]
    ws.cell(row=1, column=1, value="FintechDataLLC — Compressed Tax Report (Pivot Analysis)").font = title_font
    ws.cell(row=2, column=1, value="Total Transactions").font = bold_font
    ws.cell(row=2, column=2, value=kpis["total_entries"]).font = body_font
    ws.cell(row=3, column=1, value="Total Claimable Amount").font = bold_font
    tot_c = ws.cell(row=3, column=2, value=kpis["total_amount"])
    tot_c.font = bold_font
    tot_c.number_format = "$#,##0.00"
    ws.cell(row=4, column=1, value="Average Purchase").font = bold_font
    avg_c = ws.cell(row=4, column=2, value=kpis["avg_amount"])
    avg_c.font = body_font
    avg_c.number_format = "$#,##0.00"

    # Category Summary
    row = 6
    ws.cell(row=row, column=1, value="Summary by Category").font = sub_font
    row += 1
    cat_headers = ["Category", "Transactions", "Total Amount", "Average", "Share %"]
    for idx, h in enumerate(cat_headers, start=1):
        ws.cell(row=row, column=idx, value=h)
    _style_header_row(ws, row, len(cat_headers))
    row += 1
    for item in pivot["by_category"]:
        ws.cell(row=row, column=1, value=item["category"]).font = body_font
        ws.cell(row=row, column=2, value=item["count"]).font = body_font
        c_tot = ws.cell(row=row, column=3, value=item["total_amount"])
        c_tot.font = body_font
        c_tot.number_format = "$#,##0.00"
        c_avg = ws.cell(row=row, column=4, value=item["avg_amount"])
        c_avg.font = body_font
        c_avg.number_format = "$#,##0.00"
        c_pct = ws.cell(row=row, column=5, value=item["share_pct"] / 100.0)
        c_pct.font = body_font
        c_pct.number_format = "0.0%"
        row += 1

    # Card Summary
    row += 1
    ws.cell(row=row, column=1, value="Summary by Card Used").font = sub_font
    row += 1
    card_headers = ["Card Used", "Transactions", "Total Amount", "Average", "Share %"]
    for idx, h in enumerate(card_headers, start=1):
        ws.cell(row=row, column=idx, value=h)
    _style_header_row(ws, row, len(card_headers))
    row += 1
    for item in pivot["by_card"]:
        ws.cell(row=row, column=1, value=item["card_used"]).font = body_font
        ws.cell(row=row, column=2, value=item["count"]).font = body_font
        c_tot = ws.cell(row=row, column=3, value=item["total_amount"])
        c_tot.font = body_font
        c_tot.number_format = "$#,##0.00"
        c_avg = ws.cell(row=row, column=4, value=item["avg_amount"])
        c_avg.font = body_font
        c_avg.number_format = "$#,##0.00"
        c_pct = ws.cell(row=row, column=5, value=item["share_pct"] / 100.0)
        c_pct.font = body_font
        c_pct.number_format = "0.0%"
        row += 1

    # Monthly Trend
    row += 1
    ws.cell(row=row, column=1, value="Monthly Spend Summary").font = sub_font
    row += 1
    m_headers = ["Month (YYYY-MM)", "Transactions", "Total Amount"]
    for idx, h in enumerate(m_headers, start=1):
        ws.cell(row=row, column=idx, value=h)
    _style_header_row(ws, row, len(m_headers))
    row += 1
    for item in pivot["by_month"]:
        ws.cell(row=row, column=1, value=item["month"]).font = body_font
        ws.cell(row=row, column=2, value=item["count"]).font = body_font
        c_tot = ws.cell(row=row, column=3, value=item["total_amount"])
        c_tot.font = body_font
        c_tot.number_format = "$#,##0.00"
        row += 1

    for idx, width in enumerate([30, 16, 18, 16, 12], start=1):
        ws.column_dimensions[get_column_letter(idx)].width = width


def export_pivot_xlsx_bytes(
    pivot: dict[str, Any],
    rows: list[dict[str, Any]],
    save_copy: bool = True,
) -> tuple[bytes, Path | None]:
    """Generate a Compressed Tax Report (Pivot Analysis) Excel workbook."""
    wb = Workbook()

    # Sheet 1: Pivot Summary
    summary_ws = wb.active
    summary_ws.title = "Pivot Summary"
    _populate_pivot_summary_sheet(summary_ws, pivot)

    # Sheet 2: Category x Card Cross-Tab Matrix
    matrix_ws = wb.create_sheet("Category x Card Matrix")
    cards = pivot["matrix"]["cards"]
    headers = ["Category", *cards, "Row Total", "Txns"]
    matrix_ws.append(headers)
    _style_header_row(matrix_ws, 1, len(headers))

    body_font = Font(name="Calibri", size=11, color="141413")
    bold_font = Font(name="Calibri", size=11, bold=True, color="1A132B")

    for r_idx, mrow in enumerate(pivot["matrix"]["rows"], start=2):
        values = [
            mrow["category"],
            *[mrow["cells"].get(c, 0.0) for c in cards],
            mrow["row_total"],
            mrow["row_count"],
        ]
        matrix_ws.append(values)
        matrix_ws.cell(row=r_idx, column=1).font = bold_font
        for col_idx in range(2, len(cards) + 3):
            c = matrix_ws.cell(row=r_idx, column=col_idx)
            c.font = bold_font if col_idx == len(cards) + 2 else body_font
            c.number_format = "$#,##0.00"
        matrix_ws.cell(row=r_idx, column=len(cards) + 3).font = body_font

    tot_row = len(pivot["matrix"]["rows"]) + 2
    matrix_ws.cell(row=tot_row, column=1, value="GRAND TOTAL").font = bold_font
    for c_idx, card in enumerate(cards, start=2):
        c = matrix_ws.cell(row=tot_row, column=c_idx, value=pivot["matrix"]["card_totals"].get(card, 0.0))
        c.font = bold_font
        c.number_format = "$#,##0.00"
    gt = matrix_ws.cell(row=tot_row, column=len(cards) + 2, value=pivot["matrix"]["grand_total"])
    gt.font = bold_font
    gt.number_format = "$#,##0.00"
    matrix_ws.cell(row=tot_row, column=len(cards) + 3, value=pivot["kpis"]["total_entries"]).font = bold_font

    matrix_ws.column_dimensions["A"].width = 28
    for idx in range(2, len(headers) + 1):
        matrix_ws.column_dimensions[get_column_letter(idx)].width = 20

    # Sheet 3: Supporting Itemized Data
    detail_ws = wb.create_sheet("Itemized Records")
    _populate_itemized_sheet(detail_ws, rows)

    stream = io.BytesIO()
    wb.save(stream)
    data = stream.getvalue()

    saved_path: Path | None = None
    if save_copy:
        EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
        saved_path = EXPORTS_DIR / f"FintechDataLLC_Pivot_Analysis_{stamp}.xlsx"
        saved_path.write_bytes(data)

    return data, saved_path


def _escape_md(text: str) -> str:
    return (text or "").replace("|", "\\|").replace("\n", " ").strip()


def generate_markdown_report(
    rows: list[dict[str, Any]],
    start_date: str,
    end_date: str,
    report_title: str | None = None,
    extra_notes: str | None = None,
    reports_dir: Path | None = None,
) -> dict[str, Any]:
    target_dir = reports_dir or REPORTS_DIR
    target_dir.mkdir(parents=True, exist_ok=True)

    safe_start = start_date.replace("/", "-")
    safe_end = end_date.replace("/", "-")
    filename = f"FintechDataLLC_Tax_Report_{safe_start}_to_{safe_end}.md"
    output_path = target_dir / filename

    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    heading = (report_title or "").strip() or f"FintechDataLLC Tax Report ({start_date} to {end_date})"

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
        "- **Company:** FintechDataLLC",
        f"- **Reporting Period:** `{start_date}` through `{end_date}`",
        f"- **Generated At:** {generated_at}",
        f"- **Total Transactions:** {len(rows)}",
        f"- **Total Claimable Amount:** ${total_amount:,.2f}",
        "",
    ]

    if extra_notes and extra_notes.strip():
        lines.extend(["## Filing Notes", "", extra_notes.strip(), ""])

    lines.extend([
        "## Pivot Summary by Category",
        "",
        "| Category | Transactions | Total Amount | Share |",
        "| --- | ---: | ---: | ---: |",
    ])
    for cat, stats in sorted(by_category.items(), key=lambda x: x[1]["amount"], reverse=True):
        share = (stats["amount"] / total_amount * 100.0) if total_amount > 0 else 0.0
        lines.append(f"| {_escape_md(cat)} | {stats['count']} | ${stats['amount']:,.2f} | {share:.1f}% |")
    if not by_category:
        lines.append("| _No entries_ | 0 | $0.00 | 0.0% |")

    lines.extend([
        "",
        "## Pivot Summary by Card Used",
        "",
        "| Card Used | Transactions | Total Amount | Share |",
        "| --- | ---: | ---: | ---: |",
    ])
    for card, stats in sorted(by_card.items(), key=lambda x: x[1]["amount"], reverse=True):
        share = (stats["amount"] / total_amount * 100.0) if total_amount > 0 else 0.0
        lines.append(f"| {_escape_md(card)} | {stats['count']} | ${stats['amount']:,.2f} | {share:.1f}% |")
    if not by_card:
        lines.append("| _No entries_ | 0 | $0.00 | 0.0% |")

    lines.extend([
        "",
        "## Itemized Tax Report",
        "",
        "| ID | Date | Description | Category | Amount | Card Used | URL | PDF / Image |",
        "| --- | --- | --- | --- | ---: | --- | --- | --- |",
    ])

    link_index: list[dict[str, str]] = []
    for r in rows:
        url_t = _resolve_link_for_markdown(r.get("url", ""))
        pdf_t = _resolve_link_for_markdown(r.get("pdf_image", ""))
        url_md = f"[Open URL]({url_t})" if url_t else "-"
        pdf_md = f"[Open File]({pdf_t})" if pdf_t else "-"
        lines.append(
            f"| #{r.get('item_id')} "
            f"| {_escape_md(r.get('purchase_date', ''))} "
            f"| {_escape_md(r.get('description', ''))} "
            f"| {_escape_md(r.get('category', ''))} "
            f"| ${float(r.get('amount') or 0.0):,.2f} "
            f"| {_escape_md(r.get('card_used', '') or '-')} "
            f"| {url_md} "
            f"| {pdf_md} |"
        )
        if url_t or pdf_t:
            link_index.append({
                "id": str(r.get("item_id")),
                "date": r.get("purchase_date", ""),
                "description": r.get("description", ""),
                "url": url_t,
                "pdf": pdf_t,
            })

    if not rows:
        lines.append("| - | - | _No records found in this range_ | - | $0.00 | - | - | - |")

    lines.extend(["", "## Bills & Product Links Directory", ""])
    if link_index:
        for entry in link_index:
            lines.append(f"### #{entry['id']} · {entry['date']} · {entry['description']}")
            if entry["url"]:
                lines.append(f"- **URL:** [{entry['url']}]({entry['url']})")
            if entry["pdf"]:
                lines.append(f"- **PDF / Image:** [{entry['pdf']}]({entry['pdf']})")
            lines.append("")
    else:
        lines.append("_No URL or PDF/image links attached in this period._\n")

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
