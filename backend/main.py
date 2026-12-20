"""FastAPI backend for FintechDataLLC Tax Ledger, Reports & Pivot Analysis."""

from __future__ import annotations

import re
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, HTTPException, Query, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from . import db, exporters

ALLOWED_UPLOAD_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".pdf"}
EXCLUDED_DOC_NAMES = {"AGENTS.md", "DESIGN.md", "README.md", "SKILL.md"}


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init_db()
    yield


app = FastAPI(
    title="FintechDataLLC Tax & Pivot API",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:4400",
        "http://127.0.0.1:4400",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class RecordCreate(BaseModel):
    purchase_date: str = Field(..., min_length=4, max_length=32)
    description: str = Field(..., min_length=1, max_length=1000)
    category: str = Field(default="Office purchase", max_length=128)
    amount: float = Field(default=0.0, ge=0.0)
    card_used: str = Field(default="", max_length=128)
    url: str = Field(default="", max_length=2048)
    pdf_image: str = Field(default="", max_length=2048)


class CategoryCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=128)


class CardCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=128)


class RecordUpdate(BaseModel):
    purchase_date: Optional[str] = Field(default=None, min_length=4, max_length=32)
    description: Optional[str] = Field(default=None, min_length=1, max_length=1000)
    category: Optional[str] = Field(default=None, max_length=128)
    amount: Optional[float] = Field(default=None, ge=0.0)
    card_used: Optional[str] = Field(default=None, max_length=128)
    url: Optional[str] = Field(default=None, max_length=2048)
    pdf_image: Optional[str] = Field(default=None, max_length=2048)


class ReportGenerateRequest(BaseModel):
    start_date: str = Field(..., min_length=8, max_length=32)
    end_date: str = Field(..., min_length=8, max_length=32)
    category: Optional[str] = Field(default=None, max_length=128)
    card_used: Optional[str] = Field(default=None, max_length=128)
    report_title: str = Field(default="", max_length=200)
    extra_notes: str = Field(default="", max_length=4000)


@app.get("/api/health")
def health() -> dict[str, str]:
    db.init_db()
    return {"status": "ok", "db": str(db.DB_PATH), "table": "tax_report"}


@app.get("/api/categories")
def get_categories() -> dict:
    db.init_db()
    items = db.list_categories()
    return {"categories": items, "names": [c["name"] for c in items]}


@app.post("/api/categories", status_code=201)
def add_category(payload: CategoryCreate) -> dict:
    db.init_db()
    item = db.create_category(payload.name)
    return {"category": item}


@app.get("/api/cards")
def get_cards() -> dict:
    db.init_db()
    items = db.list_cards()
    return {"cards": items, "names": [c["name"] for c in items]}


@app.post("/api/cards", status_code=201)
def add_card(payload: CardCreate) -> dict:
    db.init_db()
    item = db.create_card(payload.name)
    return {"card": item}


@app.get("/api/stats")
def stats(
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
) -> dict:
    db.init_db()
    return db.get_summary_stats(start_date=start_date, end_date=end_date)


@app.get("/api/records")
def list_records(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=500),
    sort_by: str = Query(default="item_id"),
    sort_dir: str = Query(default="desc"),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    card_used: Optional[str] = Query(default=None),
) -> dict:
    db.init_db()
    return db.query_records(
        page=page,
        page_size=page_size,
        sort_by=sort_by,
        sort_dir=sort_dir,
        start_date=start_date,
        end_date=end_date,
        search=search,
        category=category,
        card_used=card_used,
    )


@app.post("/api/records", status_code=201)
def create_record(payload: RecordCreate) -> dict:
    db.init_db()
    row = db.create_record(payload.model_dump())
    return {"item": row}


@app.put("/api/records/{item_id}")
def update_record(item_id: int, payload: RecordUpdate) -> dict:
    db.init_db()
    row = db.update_record(item_id, payload.model_dump(exclude_unset=True))
    if not row:
        raise HTTPException(status_code=404, detail="Record not found")
    return {"item": row}


@app.delete("/api/records/{item_id}")
def delete_record(item_id: int) -> dict:
    db.init_db()
    deleted = db.delete_record(item_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Record not found")
    return {"deleted": True, "item_id": item_id}


@app.get("/api/pivot")
def pivot_analysis(
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    card_used: Optional[str] = Query(default=None),
) -> dict:
    db.init_db()
    return db.get_pivot_analysis(
        start_date=start_date,
        end_date=end_date,
        category=category,
        card_used=card_used,
    )


@app.post("/api/upload")
async def upload_file(file: UploadFile = File(...)) -> dict[str, str]:
    db.ensure_dirs()
    original_name = Path(file.filename or "attachment.png").name
    ext = Path(original_name).suffix.lower()
    if ext not in ALLOWED_UPLOAD_EXTS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(ALLOWED_UPLOAD_EXTS))}",
        )

    stem = re.sub(r"[^A-Za-z0-9_-]+", "_", Path(original_name).stem).strip("_") or "file"
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
    short_id = uuid.uuid4().hex[:8]
    saved_name = f"{stamp}_{short_id}_{stem[:40]}{ext}"
    dest = db.UPLOADS_DIR / saved_name

    content = await file.read()
    if len(content) > 20 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File exceeds 20 MB limit")

    dest.write_bytes(content)
    return {
        "filename": saved_name,
        "url": f"/api/uploads/{saved_name}",
        "local_path": f"./uploads/{saved_name}",
    }


@app.get("/api/uploads/{filename}")
def serve_upload(filename: str):
    safe_name = Path(filename).name
    target = (db.UPLOADS_DIR / safe_name).resolve()
    if target.parent != db.UPLOADS_DIR.resolve() or not target.is_file():
        raise HTTPException(status_code=404, detail="Uploaded file not found")
    return FileResponse(target)


@app.get("/api/export/csv")
def export_csv(
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    card_used: Optional[str] = Query(default=None),
):
    db.init_db()
    rows = db.list_all_records(
        start_date=start_date,
        end_date=end_date,
        search=search,
        category=category,
        card_used=card_used,
    )
    csv_bytes, _ = exporters.export_csv_bytes(rows, save_copy=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
    filename = f"FintechDataLLC_Tax_Report_{stamp}.csv"
    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.get("/api/export/xlsx")
def export_xlsx(
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    card_used: Optional[str] = Query(default=None),
):
    db.init_db()
    rows = db.list_all_records(
        start_date=start_date,
        end_date=end_date,
        search=search,
        category=category,
        card_used=card_used,
    )
    pivot = db.get_pivot_analysis(
        start_date=start_date,
        end_date=end_date,
        category=category,
        card_used=card_used,
    )
    xlsx_bytes, _ = exporters.export_xlsx_bytes(rows, pivot=pivot, save_copy=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
    filename = f"FintechDataLLC_Tax_Report_{stamp}.xlsx"
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.get("/api/export/pivot-xlsx")
def export_pivot_xlsx(
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    card_used: Optional[str] = Query(default=None),
):
    db.init_db()
    rows = db.list_all_records(
        start_date=start_date,
        end_date=end_date,
        category=category,
        card_used=card_used,
    )
    pivot = db.get_pivot_analysis(
        start_date=start_date,
        end_date=end_date,
        category=category,
        card_used=card_used,
    )
    xlsx_bytes, _ = exporters.export_pivot_xlsx_bytes(pivot, rows, save_copy=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
    filename = f"FintechDataLLC_Pivot_Analysis_{stamp}.xlsx"
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.post("/api/reports/generate")
def generate_report(req: ReportGenerateRequest) -> dict:
    db.init_db()
    if req.start_date > req.end_date:
        raise HTTPException(
            status_code=400,
            detail="Start date must be on or before end date.",
        )

    rows = db.list_all_records(
        start_date=req.start_date,
        end_date=req.end_date,
        category=req.category or None,
        card_used=req.card_used or None,
        ascending=True,
    )
    return exporters.generate_markdown_report(
        rows=rows,
        start_date=req.start_date,
        end_date=req.end_date,
        report_title=req.report_title,
        extra_notes=req.extra_notes,
    )


@app.get("/api/reports")
def list_reports() -> dict:
    db.ensure_dirs()
    reports: list[dict[str, object]] = []
    for path in sorted(db.REPORTS_DIR.glob("*.md"), key=lambda p: p.stat().st_mtime, reverse=True):
        if path.name in EXCLUDED_DOC_NAMES:
            continue
        stat = path.stat()
        reports.append({
            "filename": path.name,
            "file_path": str(path),
            "size_bytes": stat.st_size,
            "updated_at": datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).strftime(
                "%Y-%m-%dT%H:%M:%SZ"
            ),
        })
    return {"reports": reports}


@app.get("/api/reports/{filename}")
def get_report(filename: str, download: bool = Query(default=False)):
    safe_name = Path(filename).name
    if not safe_name.endswith(".md") or safe_name in EXCLUDED_DOC_NAMES:
        raise HTTPException(status_code=404, detail="Report not found")
    target = (db.REPORTS_DIR / safe_name).resolve()
    if target.parent != db.REPORTS_DIR.resolve() or not target.is_file():
        raise HTTPException(status_code=404, detail="Report not found")

    content = target.read_text(encoding="utf-8")
    if download:
        return Response(
            content=content,
            media_type="text/markdown; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{safe_name}"'},
        )
    return {"filename": safe_name, "file_path": str(target), "markdown": content}
