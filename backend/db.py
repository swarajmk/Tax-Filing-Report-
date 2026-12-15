"""SQLite database layer for FintechDataLLC tax & expense folio."""

from __future__ import annotations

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

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS purchases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    item_number TEXT NOT NULL,
    bill_of_purchase TEXT NOT NULL,
    vendor TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'General Business Expense',
    amount REAL NOT NULL DEFAULT 0.0,
    currency TEXT NOT NULL DEFAULT 'USD',
    card_used TEXT NOT NULL,
    product_image_or_url TEXT NOT NULL DEFAULT '',
    product_link TEXT NOT NULL DEFAULT '',
    bill_link TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_purchases_date ON purchases(date);
CREATE INDEX IF NOT EXISTS idx_purchases_item_number ON purchases(item_number);
CREATE INDEX IF NOT EXISTS idx_purchases_card_used ON purchases(card_used);
"""


def ensure_dirs() -> None:
    """Create required storage directories if missing."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)


def init_db(db_path: Path | None = None) -> None:
    """Initialize SQLite schema."""
    ensure_dirs()
    target = db_path or DB_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    with get_conn(target) as conn:
        conn.executescript(SCHEMA_SQL)
        conn.commit()


@contextmanager
def get_conn(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    """Yield a SQLite connection with row_factory set to sqlite3.Row."""
    target = db_path or DB_PATH
    conn = sqlite3.connect(target)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()


def row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    """Convert sqlite3.Row to plain JSON-serializable dict."""
    return dict(row)


def utc_now_iso() -> str:
    """Return current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def list_purchases(
    start_date: str | None = None,
    end_date: str | None = None,
    search: str | None = None,
    card_used: str | None = None,
    db_path: Path | None = None,
) -> list[dict[str, Any]]:
    """Query purchases ordered by date descending, then id descending."""
    clauses: list[str] = []
    params: list[Any] = []

    if start_date:
        clauses.append("date >= ?")
        params.append(start_date)
    if end_date:
        clauses.append("date <= ?")
        params.append(end_date)
    if card_used:
        clauses.append("card_used = ?")
        params.append(card_used)
    if search:
        like = f"%{search.strip()}%"
        clauses.append(
            "(item_number LIKE ? OR bill_of_purchase LIKE ? OR vendor LIKE ? "
            "OR card_used LIKE ? OR category LIKE ? OR notes LIKE ?)"
        )
        params.extend([like, like, like, like, like, like])

    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    sql = f"SELECT * FROM purchases {where} ORDER BY date DESC, id DESC"

    with get_conn(db_path) as conn:
        rows = conn.execute(sql, params).fetchall()
        return [row_to_dict(r) for r in rows]


def list_purchases_asc(
    start_date: str,
    end_date: str,
    db_path: Path | None = None,
) -> list[dict[str, Any]]:
    """Query purchases within an inclusive date range in chronological order."""
    sql = (
        "SELECT * FROM purchases WHERE date >= ? AND date <= ? "
        "ORDER BY date ASC, id ASC"
    )
    with get_conn(db_path) as conn:
        rows = conn.execute(sql, (start_date, end_date)).fetchall()
        return [row_to_dict(r) for r in rows]


def get_purchase(purchase_id: int, db_path: Path | None = None) -> dict[str, Any] | None:
    """Fetch a single purchase by ID."""
    with get_conn(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM purchases WHERE id = ?", (purchase_id,)
        ).fetchone()
        return row_to_dict(row) if row else None


def create_purchase(payload: dict[str, Any], db_path: Path | None = None) -> dict[str, Any]:
    """Insert a new purchase record and return the created row."""
    now = utc_now_iso()
    product_media = (payload.get("product_image_or_url") or "").strip()
    product_link = (payload.get("product_link") or "").strip()
    if not product_link and product_media.startswith(("http://", "https://")):
        product_link = product_media

    values = (
        payload["date"].strip(),
        payload["item_number"].strip(),
        payload["bill_of_purchase"].strip(),
        (payload.get("vendor") or "").strip(),
        (payload.get("category") or "General Business Expense").strip() or "General Business Expense",
        float(payload.get("amount") or 0.0),
        (payload.get("currency") or "USD").strip().upper() or "USD",
        payload["card_used"].strip(),
        product_media,
        product_link,
        (payload.get("bill_link") or "").strip(),
        (payload.get("notes") or "").strip(),
        now,
        now,
    )

    with get_conn(db_path) as conn:
        cur = conn.execute(
            """
            INSERT INTO purchases (
                date, item_number, bill_of_purchase, vendor, category,
                amount, currency, card_used, product_image_or_url,
                product_link, bill_link, notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            values,
        )
        conn.commit()
        new_id = cur.lastrowid
        row = conn.execute("SELECT * FROM purchases WHERE id = ?", (new_id,)).fetchone()
        return row_to_dict(row)


def update_purchase(
    purchase_id: int,
    payload: dict[str, Any],
    db_path: Path | None = None,
) -> dict[str, Any] | None:
    """Update an existing purchase record and return the updated row."""
    existing = get_purchase(purchase_id, db_path=db_path)
    if not existing:
        return None

    merged = {**existing, **{k: v for k, v in payload.items() if v is not None}}
    product_media = str(merged.get("product_image_or_url") or "").strip()
    product_link = str(merged.get("product_link") or "").strip()
    if not product_link and product_media.startswith(("http://", "https://")):
        product_link = product_media

    now = utc_now_iso()
    with get_conn(db_path) as conn:
        conn.execute(
            """
            UPDATE purchases SET
                date = ?,
                item_number = ?,
                bill_of_purchase = ?,
                vendor = ?,
                category = ?,
                amount = ?,
                currency = ?,
                card_used = ?,
                product_image_or_url = ?,
                product_link = ?,
                bill_link = ?,
                notes = ?,
                updated_at = ?
            WHERE id = ?
            """,
            (
                str(merged["date"]).strip(),
                str(merged["item_number"]).strip(),
                str(merged["bill_of_purchase"]).strip(),
                str(merged.get("vendor") or "").strip(),
                str(merged.get("category") or "General Business Expense").strip() or "General Business Expense",
                float(merged.get("amount") or 0.0),
                str(merged.get("currency") or "USD").strip().upper() or "USD",
                str(merged["card_used"]).strip(),
                product_media,
                product_link,
                str(merged.get("bill_link") or "").strip(),
                str(merged.get("notes") or "").strip(),
                now,
                purchase_id,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM purchases WHERE id = ?", (purchase_id,)).fetchone()
        return row_to_dict(row) if row else None


def delete_purchase(purchase_id: int, db_path: Path | None = None) -> bool:
    """Delete a purchase by ID. Returns True if a row was removed."""
    with get_conn(db_path) as conn:
        cur = conn.execute("DELETE FROM purchases WHERE id = ?", (purchase_id,))
        conn.commit()
        return cur.rowcount > 0


def get_summary_stats(
    start_date: str | None = None,
    end_date: str | None = None,
    db_path: Path | None = None,
) -> dict[str, Any]:
    """Compute aggregate ledger statistics for the dashboard & telemetry."""
    rows = list_purchases(start_date=start_date, end_date=end_date, db_path=db_path)
    total_amount = sum(float(r.get("amount") or 0.0) for r in rows)
    cards = sorted({r["card_used"] for r in rows if r.get("card_used")})
    categories = sorted({r["category"] for r in rows if r.get("category")})
    dates = [r["date"] for r in rows if r.get("date")]
    linked_count = sum(
        1
        for r in rows
        if r.get("bill_link") or r.get("product_link") or r.get("product_image_or_url")
    )

    return {
        "total_entries": len(rows),
        "total_amount": round(total_amount, 2),
        "unique_cards": cards,
        "unique_categories": categories,
        "min_date": min(dates) if dates else None,
        "max_date": max(dates) if dates else None,
        "linked_entries": linked_count,
        "db_path": str(DB_PATH),
        "reports_dir": str(REPORTS_DIR),
    }
