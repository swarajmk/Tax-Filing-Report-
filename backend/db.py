"""SQLite database layer for FintechDataLLC Tax Report & Pivot Analysis (10k+ rows ready)."""

from __future__ import annotations

import math
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get("TAX_DATA_DIR", str(PROJECT_ROOT / "data")))
DB_PATH = Path(os.environ.get("TAX_DB_PATH", str(DATA_DIR / "fintechdata_tax.db")))
UPLOADS_DIR = Path(os.environ.get("TAX_UPLOADS_DIR", str(PROJECT_ROOT / "uploads")))
EXPORTS_DIR = Path(os.environ.get("TAX_EXPORTS_DIR", str(PROJECT_ROOT / "exports")))
REPORTS_DIR = Path(os.environ.get("TAX_REPORTS_DIR", str(PROJECT_ROOT)))

ALLOWED_SORT_COLUMNS = {
    "item_id",
    "purchase_date",
    "description",
    "category",
    "amount",
    "card_used",
}

DEFAULT_CATEGORIES = [
    "Rent",
    "Comcast",
    "PSEG",
    "Transportation",
    "Fuel",
    "Health insurance",
    "Meals",
    "NJ Gov",
    "Office purchase",
]

DEFAULT_CARDS = [
    "Discover",
    "DCU",
    "BOA",
    "Affinity",
    "Chase",
    "Business Debit",
    "Business Credit",
]

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS categories (
    category_id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS cards (
    card_id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS tax_report (
    item_id INTEGER PRIMARY KEY AUTOINCREMENT,
    purchase_date TEXT NOT NULL DEFAULT (date('now')),
    description TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Office purchase' REFERENCES categories(name),
    amount REAL NOT NULL DEFAULT 0.0,
    card_used TEXT NOT NULL DEFAULT '' REFERENCES cards(name),
    url TEXT NOT NULL DEFAULT '',
    pdf_image TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tax_report_date ON tax_report(purchase_date);
CREATE INDEX IF NOT EXISTS idx_tax_report_category ON tax_report(category);
CREATE INDEX IF NOT EXISTS idx_tax_report_card ON tax_report(card_used);
CREATE INDEX IF NOT EXISTS idx_tax_report_amount ON tax_report(amount);
"""


def ensure_dirs() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)


@contextmanager
def get_conn(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    target = db_path or DB_PATH
    conn = sqlite3.connect(target)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA synchronous=NORMAL;")
    try:
        yield conn
    finally:
        conn.close()


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def init_db(db_path: Path | None = None) -> None:
    ensure_dirs()
    target = db_path or DB_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    with get_conn(target) as conn:
        conn.executescript(SCHEMA_SQL)
        conn.executemany(
            "INSERT OR IGNORE INTO categories (name) VALUES (?)",
            [(cat,) for cat in DEFAULT_CATEGORIES],
        )
        conn.executemany(
            "INSERT OR IGNORE INTO cards (name) VALUES (?)",
            [(card,) for card in DEFAULT_CARDS],
        )
        # Migrate legacy purchases rows once if tax_report is empty and purchases exists
        has_legacy = conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name='purchases'"
        ).fetchone()
        if has_legacy:
            current_count = conn.execute("SELECT COUNT(*) FROM tax_report").fetchone()[0]
            if current_count == 0:
                legacy_rows = conn.execute("SELECT * FROM purchases ORDER BY id ASC").fetchall()
                for r in legacy_rows:
                    desc = r["bill_of_purchase"]
                    if r["vendor"]:
                        desc = f"{desc} ({r['vendor']})"
                    url_val = r["product_link"] or (
                        r["product_image_or_url"]
                        if str(r["product_image_or_url"]).startswith(("http://", "https://"))
                        else ""
                    )
                    pdf_img = r["bill_link"] or (
                        r["product_image_or_url"]
                        if str(r["product_image_or_url"]).startswith("/api/uploads/")
                        else ""
                    )
                    conn.execute(
                        """
                        INSERT INTO tax_report (
                            purchase_date, description, category, amount,
                            card_used, url, pdf_image, created_at, updated_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            r["date"],
                            desc,
                            r["category"] or "General Business Expense",
                            float(r["amount"] or 0.0),
                            r["card_used"] or "",
                            url_val,
                            pdf_img,
                            r["created_at"],
                            r["updated_at"],
                        ),
                    )
        conn.commit()


def _build_where(
    start_date: str | None = None,
    end_date: str | None = None,
    search: str | None = None,
    category: str | None = None,
    card_used: str | None = None,
) -> tuple[str, list[Any]]:
    clauses: list[str] = []
    params: list[Any] = []

    if start_date:
        clauses.append("purchase_date >= ?")
        params.append(start_date)
    if end_date:
        clauses.append("purchase_date <= ?")
        params.append(end_date)
    if category:
        clauses.append("category = ?")
        params.append(category)
    if card_used:
        clauses.append("card_used = ?")
        params.append(card_used)
    if search and search.strip():
        raw = search.strip()
        like = f"%{raw}%"
        numeric_id = raw.lstrip("#")
        if numeric_id.isdigit():
            clauses.append(
                "(item_id = ? OR description LIKE ? OR category LIKE ? OR card_used LIKE ? OR url LIKE ?)"
            )
            params.extend([int(numeric_id), like, like, like, like])
        else:
            clauses.append(
                "(CAST(item_id AS TEXT) LIKE ? OR description LIKE ? OR category LIKE ? OR card_used LIKE ? OR url LIKE ? OR purchase_date LIKE ?)"
            )
            params.extend([like, like, like, like, like, like])

    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    return where, params


def query_records(
    *,
    page: int = 1,
    page_size: int = 25,
    sort_by: str = "item_id",
    sort_dir: str = "desc",
    start_date: str | None = None,
    end_date: str | None = None,
    search: str | None = None,
    category: str | None = None,
    card_used: str | None = None,
    db_path: Path | None = None,
) -> dict[str, Any]:
    """Fast SQLite server-side paginated query designed for 10,000+ rows."""
    safe_col = sort_by if sort_by in ALLOWED_SORT_COLUMNS else "item_id"
    safe_dir = "ASC" if str(sort_dir).lower() == "asc" else "DESC"
    safe_size = max(1, min(int(page_size), 500))
    safe_page = max(1, int(page))

    where, params = _build_where(
        start_date=start_date,
        end_date=end_date,
        search=search,
        category=category,
        card_used=card_used,
    )

    with get_conn(db_path) as conn:
        agg = conn.execute(
            f"SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0.0) AS total FROM tax_report {where}",
            params,
        ).fetchone()
        total_count = int(agg["cnt"])
        filtered_amount = round(float(agg["total"]), 2)
        total_pages = max(1, math.ceil(total_count / safe_size))
        clamped_page = min(safe_page, total_pages)
        offset = (clamped_page - 1) * safe_size

        order_clause = (
            f"ORDER BY {safe_col} {safe_dir}, item_id {safe_dir}"
            if safe_col != "item_id"
            else f"ORDER BY item_id {safe_dir}"
        )
        rows = conn.execute(
            f"SELECT * FROM tax_report {where} {order_clause} LIMIT ? OFFSET ?",
            [*params, safe_size, offset],
        ).fetchall()

        return {
            "items": [dict(r) for r in rows],
            "total_count": total_count,
            "filtered_amount": filtered_amount,
            "page": clamped_page,
            "page_size": safe_size,
            "total_pages": total_pages,
        }


def list_all_records(
    *,
    start_date: str | None = None,
    end_date: str | None = None,
    search: str | None = None,
    category: str | None = None,
    card_used: str | None = None,
    ascending: bool = True,
    db_path: Path | None = None,
) -> list[dict[str, Any]]:
    where, params = _build_where(
        start_date=start_date,
        end_date=end_date,
        search=search,
        category=category,
        card_used=card_used,
    )
    direction = "ASC" if ascending else "DESC"
    with get_conn(db_path) as conn:
        rows = conn.execute(
            f"SELECT * FROM tax_report {where} ORDER BY purchase_date {direction}, item_id {direction}",
            params,
        ).fetchall()
        return [dict(r) for r in rows]


def get_record(item_id: int, db_path: Path | None = None) -> dict[str, Any] | None:
    with get_conn(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM tax_report WHERE item_id = ?", (item_id,)
        ).fetchone()
        return dict(row) if row else None


def list_categories(db_path: Path | None = None) -> list[dict[str, Any]]:
    """Fetch all dropdown categories directly from SQLite categories table."""
    with get_conn(db_path) as conn:
        rows = conn.execute(
            "SELECT category_id, name FROM categories ORDER BY category_id ASC"
        ).fetchall()
        return [dict(r) for r in rows]


def create_category(name: str, db_path: Path | None = None) -> dict[str, Any]:
    clean = name.strip()
    with get_conn(db_path) as conn:
        conn.execute("INSERT OR IGNORE INTO categories (name) VALUES (?)", (clean,))
        conn.commit()
        row = conn.execute(
            "SELECT category_id, name FROM categories WHERE name = ?", (clean,)
        ).fetchone()
        return dict(row)


def list_cards(db_path: Path | None = None) -> list[dict[str, Any]]:
    """Fetch all dropdown cards directly from SQLite cards table."""
    with get_conn(db_path) as conn:
        rows = conn.execute(
            "SELECT card_id, name FROM cards ORDER BY card_id ASC"
        ).fetchall()
        return [dict(r) for r in rows]


def create_card(name: str, db_path: Path | None = None) -> dict[str, Any]:
    clean = name.strip()
    with get_conn(db_path) as conn:
        conn.execute("INSERT OR IGNORE INTO cards (name) VALUES (?)", (clean,))
        conn.commit()
        row = conn.execute(
            "SELECT card_id, name FROM cards WHERE name = ?", (clean,)
        ).fetchone()
        return dict(row)


def create_record(payload: dict[str, Any], db_path: Path | None = None) -> dict[str, Any]:
    now = utc_now_iso()
    category_name = str(payload.get("category") or "Office purchase").strip() or "Office purchase"
    card_name = str(payload.get("card_used") or "").strip()
    values = (
        str(payload.get("purchase_date") or datetime.now(timezone.utc).strftime("%Y-%m-%d")).strip(),
        str(payload["description"]).strip(),
        category_name,
        round(float(payload.get("amount") or 0.0), 2),
        card_name,
        str(payload.get("url") or "").strip(),
        str(payload.get("pdf_image") or "").strip(),
        now,
        now,
    )
    with get_conn(db_path) as conn:
        conn.execute("INSERT OR IGNORE INTO categories (name) VALUES (?)", (category_name,))
        if card_name:
            conn.execute("INSERT OR IGNORE INTO cards (name) VALUES (?)", (card_name,))
        cur = conn.execute(
            """
            INSERT INTO tax_report (
                purchase_date, description, category, amount,
                card_used, url, pdf_image, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            values,
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM tax_report WHERE item_id = ?", (cur.lastrowid,)
        ).fetchone()
        return dict(row)


def update_record(
    item_id: int, payload: dict[str, Any], db_path: Path | None = None
) -> dict[str, Any] | None:
    existing = get_record(item_id, db_path=db_path)
    if not existing:
        return None
    merged = {**existing, **{k: v for k, v in payload.items() if v is not None}}
    category_name = str(merged.get("category") or "Office purchase").strip() or "Office purchase"
    card_name = str(merged.get("card_used") or "").strip()
    now = utc_now_iso()
    with get_conn(db_path) as conn:
        conn.execute("INSERT OR IGNORE INTO categories (name) VALUES (?)", (category_name,))
        if card_name:
            conn.execute("INSERT OR IGNORE INTO cards (name) VALUES (?)", (card_name,))
        conn.execute(
            """
            UPDATE tax_report SET
                purchase_date = ?,
                description = ?,
                category = ?,
                amount = ?,
                card_used = ?,
                url = ?,
                pdf_image = ?,
                updated_at = ?
            WHERE item_id = ?
            """,
            (
                str(merged["purchase_date"]).strip(),
                str(merged["description"]).strip(),
                category_name,
                round(float(merged.get("amount") or 0.0), 2),
                str(merged.get("card_used") or "").strip(),
                str(merged.get("url") or "").strip(),
                str(merged.get("pdf_image") or "").strip(),
                now,
                item_id,
            ),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM tax_report WHERE item_id = ?", (item_id,)
        ).fetchone()
        return dict(row) if row else None


def delete_record(item_id: int, db_path: Path | None = None) -> bool:
    with get_conn(db_path) as conn:
        cur = conn.execute("DELETE FROM tax_report WHERE item_id = ?", (item_id,))
        conn.commit()
        return cur.rowcount > 0


def get_summary_stats(
    start_date: str | None = None,
    end_date: str | None = None,
    db_path: Path | None = None,
) -> dict[str, Any]:
    where, params = _build_where(start_date=start_date, end_date=end_date)
    with get_conn(db_path) as conn:
        agg = conn.execute(
            f"""
            SELECT
                COUNT(*) AS total_entries,
                COALESCE(SUM(amount), 0.0) AS total_amount,
                COALESCE(AVG(amount), 0.0) AS avg_amount,
                MIN(purchase_date) AS min_date,
                MAX(purchase_date) AS max_date,
                SUM(CASE WHEN url != '' OR pdf_image != '' THEN 1 ELSE 0 END) AS linked_entries
            FROM tax_report {where}
            """,
            params,
        ).fetchone()

        stored_cards = [
            r[0]
            for r in conn.execute(
                "SELECT name FROM cards ORDER BY card_id ASC"
            ).fetchall()
        ]
        cards = [
            r[0]
            for r in conn.execute(
                "SELECT DISTINCT card_used FROM tax_report WHERE card_used != '' ORDER BY card_used ASC"
            ).fetchall()
        ]
        stored_categories = [
            r[0]
            for r in conn.execute(
                "SELECT name FROM categories ORDER BY category_id ASC"
            ).fetchall()
        ]
        used_categories = [
            r[0]
            for r in conn.execute(
                "SELECT DISTINCT category FROM tax_report WHERE category != '' ORDER BY category ASC"
            ).fetchall()
        ]

    all_categories = list(dict.fromkeys([*stored_categories, *used_categories]))
    all_cards = list(dict.fromkeys([*stored_cards, *cards]))

    return {
        "total_entries": int(agg["total_entries"] or 0),
        "total_amount": round(float(agg["total_amount"] or 0.0), 2),
        "avg_amount": round(float(agg["avg_amount"] or 0.0), 2),
        "min_date": agg["min_date"],
        "max_date": agg["max_date"],
        "linked_entries": int(agg["linked_entries"] or 0),
        "unique_cards": cards,
        "unique_categories": used_categories,
        "category_options": all_categories,
        "card_options": all_cards,
        "db_path": str(DB_PATH),
        "reports_dir": str(REPORTS_DIR),
    }


def get_pivot_analysis(
    *,
    start_date: str | None = None,
    end_date: str | None = None,
    category: str | None = None,
    card_used: str | None = None,
    db_path: Path | None = None,
) -> dict[str, Any]:
    """Compute compressed tax report (Pivot Analysis) via fast SQLite GROUP BY."""
    where, params = _build_where(
        start_date=start_date,
        end_date=end_date,
        category=category,
        card_used=card_used,
    )

    with get_conn(db_path) as conn:
        kpi = conn.execute(
            f"""
            SELECT
                COUNT(*) AS total_entries,
                COALESCE(SUM(amount), 0.0) AS total_amount,
                COALESCE(AVG(amount), 0.0) AS avg_amount,
                COALESCE(MAX(amount), 0.0) AS max_amount,
                MIN(purchase_date) AS min_date,
                MAX(purchase_date) AS max_date,
                SUM(CASE WHEN url != '' OR pdf_image != '' THEN 1 ELSE 0 END) AS linked_entries
            FROM tax_report {where}
            """,
            params,
        ).fetchone()

        grand_total = float(kpi["total_amount"] or 0.0)

        cat_rows = conn.execute(
            f"""
            SELECT
                category,
                COUNT(*) AS cnt,
                COALESCE(SUM(amount), 0.0) AS total_amount,
                COALESCE(AVG(amount), 0.0) AS avg_amount
            FROM tax_report {where}
            GROUP BY category
            ORDER BY total_amount DESC, category ASC
            """,
            params,
        ).fetchall()

        card_rows = conn.execute(
            f"""
            SELECT
                CASE WHEN card_used = '' THEN 'Unspecified Card' ELSE card_used END AS card_name,
                COUNT(*) AS cnt,
                COALESCE(SUM(amount), 0.0) AS total_amount,
                COALESCE(AVG(amount), 0.0) AS avg_amount
            FROM tax_report {where}
            GROUP BY card_name
            ORDER BY total_amount DESC, card_name ASC
            """,
            params,
        ).fetchall()

        month_rows = conn.execute(
            f"""
            SELECT
                substr(purchase_date, 1, 7) AS month,
                COUNT(*) AS cnt,
                COALESCE(SUM(amount), 0.0) AS total_amount
            FROM tax_report {where}
            GROUP BY month
            ORDER BY month ASC
            """,
            params,
        ).fetchall()

        cross_rows = conn.execute(
            f"""
            SELECT
                category,
                CASE WHEN card_used = '' THEN 'Unspecified Card' ELSE card_used END AS card_name,
                COUNT(*) AS cnt,
                COALESCE(SUM(amount), 0.0) AS total_amount
            FROM tax_report {where}
            GROUP BY category, card_name
            """,
            params,
        ).fetchall()

    by_category = [
        {
            "category": r["category"],
            "count": int(r["cnt"]),
            "total_amount": round(float(r["total_amount"]), 2),
            "avg_amount": round(float(r["avg_amount"]), 2),
            "share_pct": round((float(r["total_amount"]) / grand_total * 100.0) if grand_total > 0 else 0.0, 1),
        }
        for r in cat_rows
    ]

    by_card = [
        {
            "card_used": r["card_name"],
            "count": int(r["cnt"]),
            "total_amount": round(float(r["total_amount"]), 2),
            "avg_amount": round(float(r["avg_amount"]), 2),
            "share_pct": round((float(r["total_amount"]) / grand_total * 100.0) if grand_total > 0 else 0.0, 1),
        }
        for r in card_rows
    ]

    by_month = [
        {
            "month": r["month"],
            "count": int(r["cnt"]),
            "total_amount": round(float(r["total_amount"]), 2),
        }
        for r in month_rows
    ]

    matrix_cards = [c["card_used"] for c in by_card]
    cell_map: dict[tuple[str, str], float] = {}
    for r in cross_rows:
        cell_map[(r["category"], r["card_name"])] = round(float(r["total_amount"]), 2)

    matrix_rows = []
    for cat in by_category:
        cat_name = cat["category"]
        cells = {card: cell_map.get((cat_name, card), 0.0) for card in matrix_cards}
        matrix_rows.append(
            {
                "category": cat_name,
                "cells": cells,
                "row_total": cat["total_amount"],
                "row_count": cat["count"],
            }
        )

    card_totals = {c["card_used"]: c["total_amount"] for c in by_card}

    return {
        "kpis": {
            "total_entries": int(kpi["total_entries"] or 0),
            "total_amount": round(grand_total, 2),
            "avg_amount": round(float(kpi["avg_amount"] or 0.0), 2),
            "max_amount": round(float(kpi["max_amount"] or 0.0), 2),
            "min_date": kpi["min_date"],
            "max_date": kpi["max_date"],
            "linked_entries": int(kpi["linked_entries"] or 0),
            "unique_categories": len(by_category),
            "unique_cards": len(by_card),
        },
        "by_category": by_category,
        "by_card": by_card,
        "by_month": by_month,
        "matrix": {
            "cards": matrix_cards,
            "rows": matrix_rows,
            "card_totals": card_totals,
            "grand_total": round(grand_total, 2),
        },
    }
