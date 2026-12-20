"""Exposed REST API Mid-Tier Service for FintechDataLLC Tax Desktop & Web Clients."""

from __future__ import annotations

import re
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, HTTPException, Query, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, RedirectResponse
from pydantic import BaseModel, Field

from . import database, services

ALLOWED_UPLOAD_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".pdf"}


@asynccontextmanager
async def lifespan(_: FastAPI):
    database.init_db()
    yield


TAGS_METADATA = [
    {
        "name": "Health & Stats",
        "description": "Mid-Tier service connectivity checks and summary telemetry.",
    },
    {
        "name": "Tax Records (CRUD & Pagination)",
        "description": "Add, update, delete, read all, and read by input data with server-side pagination for desktop UI grids.",
    },
    {
        "name": "CSV Import & Exports",
        "description": "Bulk import records from CSV files and export itemized ledgers to CSV or Excel.",
    },
    {
        "name": "Category Pivot Consolidation",
        "description": "Consolidate records by Category for previewing pivoted summaries and exporting to CSV.",
    },
    {
        "name": "Categories",
        "description": "Manage SQLite-backed Category dropdown options.",
    },
    {
        "name": "Cards",
        "description": "Manage SQLite-backed Card dropdown options.",
    },
    {
        "name": "Attachments",
        "description": "Upload and retrieve receipt PDFs and product images.",
    },
]

app = FastAPI(
    title="FintechDataLLC Mid-Tier Tax API",
    description=(
        "Decoupled Mid-Tier REST API exposing CRUD, input-based filtering, server-side pagination, "
        "CSV import, Category Pivot consolidation, and CSV/Excel exports for Windows thick clients."
    ),
    version="1.0.0",
    openapi_tags=TAGS_METADATA,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    swagger_ui_parameters={
        "docExpansion": "list",
        "filter": True,
        "displayRequestDuration": True,
    },
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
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


class RecordUpdate(BaseModel):
    purchase_date: Optional[str] = Field(default=None, min_length=4, max_length=32)
    description: Optional[str] = Field(default=None, min_length=1, max_length=1000)
    category: Optional[str] = Field(default=None, max_length=128)
    amount: Optional[float] = Field(default=None, ge=0.0)
    card_used: Optional[str] = Field(default=None, max_length=128)
    url: Optional[str] = Field(default=None, max_length=2048)
    pdf_image: Optional[str] = Field(default=None, max_length=2048)


class RecordQueryRequest(BaseModel):
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=25, ge=1, le=500)
    sort_by: str = Field(default="item_id")
    sort_dir: str = Field(default="desc")
    item_id: Optional[int] = None
    purchase_date: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None
    card_used: Optional[str] = None
    min_amount: Optional[float] = None
    max_amount: Optional[float] = None
    search: Optional[str] = None


class CategoryCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=128)


class CardCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=128)


@app.get("/", include_in_schema=False)
def root_to_swagger():
    return RedirectResponse(url="/docs")


@app.get("/api/v1/health", tags=["Health & Stats"], summary="Mid-Tier health check")
def health() -> dict[str, str]:
    database.init_db()
    return {"status": "ok", "service": "fintechdatallc-midtier", "db": str(database.DB_PATH)}


@app.get("/api/v1/stats", tags=["Health & Stats"], summary="Aggregate ledger KPIs & dropdowns")
def stats(
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
) -> dict:
    database.init_db()
    return database.get_summary_stats(start_date=start_date, end_date=end_date)


@app.get("/api/v1/categories", tags=["Categories"], summary="List all SQLite dropdown categories")
def list_categories() -> dict:
    database.init_db()
    items = database.list_categories()
    return {"categories": items, "names": [c["name"] for c in items]}


@app.post("/api/v1/categories", status_code=201, tags=["Categories"], summary="Add a new category")
def add_category(payload: CategoryCreate) -> dict:
    database.init_db()
    item = database.create_category(payload.name)
    return {"category": item}


@app.get("/api/v1/cards", tags=["Cards"], summary="List all SQLite dropdown cards")
def list_cards() -> dict:
    database.init_db()
    items = database.list_cards()
    return {"cards": items, "names": [c["name"] for c in items]}


@app.post("/api/v1/cards", status_code=201, tags=["Cards"], summary="Add a new card")
def add_card(payload: CardCreate) -> dict:
    database.init_db()
    item = database.create_card(payload.name)
    return {"card": item}


@app.get(
    "/api/v1/records",
    tags=["Tax Records (CRUD & Pagination)"],
    summary="Read records with input filters, sorting, and grid pagination",
)
def read_records_paginated(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=500),
    sort_by: str = Query(default="item_id"),
    sort_dir: str = Query(default="desc"),
    item_id: Optional[int] = Query(default=None),
    purchase_date: Optional[str] = Query(default=None),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    description: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    card_used: Optional[str] = Query(default=None),
    min_amount: Optional[float] = Query(default=None),
    max_amount: Optional[float] = Query(default=None),
    search: Optional[str] = Query(default=None),
) -> dict:
    """Read all or read by input filters with server-side pagination for the UI grid."""
    database.init_db()
    return database.query_records_paginated(
        page=page,
        page_size=page_size,
        sort_by=sort_by,
        sort_dir=sort_dir,
        item_id=item_id,
        purchase_date=purchase_date,
        start_date=start_date,
        end_date=end_date,
        description=description,
        category=category,
        card_used=card_used,
        min_amount=min_amount,
        max_amount=max_amount,
        search=search,
    )


@app.get(
    "/api/v1/records/all",
    tags=["Tax Records (CRUD & Pagination)"],
    summary="Read all matching records (unpaginated)",
)
def read_all_records(
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    card_used: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
) -> dict:
    """Read all matching records without pagination."""
    database.init_db()
    items = database.read_all_records(
        start_date=start_date,
        end_date=end_date,
        category=category,
        card_used=card_used,
        search=search,
    )
    return {"items": items, "total_count": len(items)}


@app.post(
    "/api/v1/records/query",
    tags=["Tax Records (CRUD & Pagination)"],
    summary="Read records by structured JSON input filters with pagination",
)
def query_records_by_input(req: RecordQueryRequest) -> dict:
    """Read records by structured input filter criteria with pagination."""
    database.init_db()
    return database.query_records_paginated(
        page=req.page,
        page_size=req.page_size,
        sort_by=req.sort_by,
        sort_dir=req.sort_dir,
        item_id=req.item_id,
        purchase_date=req.purchase_date,
        start_date=req.start_date,
        end_date=req.end_date,
        description=req.description,
        category=req.category,
        card_used=req.card_used,
        min_amount=req.min_amount,
        max_amount=req.max_amount,
        search=req.search,
    )


@app.get(
    "/api/v1/records/export-csv",
    tags=["CSV Import & Exports"],
    summary="Export itemized records to CSV",
)
def export_records_csv(
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    card_used: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
):
    database.init_db()
    rows = database.read_all_records(
        start_date=start_date,
        end_date=end_date,
        category=category,
        card_used=card_used,
        search=search,
    )
    data = services.export_itemized_csv_bytes(rows)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
    return Response(
        content=data,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="FintechDataLLC_Ledger_{stamp}.csv"'},
    )


@app.get(
    "/api/v1/records/export-xlsx",
    tags=["CSV Import & Exports"],
    summary="Export itemized records and Category Pivot to Excel (.xlsx)",
)
def export_records_xlsx(
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    card_used: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
):
    database.init_db()
    rows = database.read_all_records(
        start_date=start_date,
        end_date=end_date,
        category=category,
        card_used=card_used,
        search=search,
    )
    pivot = database.consolidate_by_category(
        start_date=start_date,
        end_date=end_date,
        category=category,
        card_used=card_used,
        search=search,
    )
    data = services.export_itemized_xlsx_bytes(rows, pivot)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="FintechDataLLC_Tax_{stamp}.xlsx"'},
    )


@app.post(
    "/api/v1/records/import-csv",
    tags=["CSV Import & Exports"],
    summary="Bulk-import tax records from an uploaded CSV file",
)
async def import_records_csv(file: UploadFile = File(...)) -> dict:
    """Bulk-import purchase rows from an uploaded CSV file."""
    database.init_db()
    filename = Path(file.filename or "import.csv").name
    if not filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only .csv files are supported for CSV import.")
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded CSV file is empty.")
    result = services.import_csv_bytes(content)
    if result["imported_count"] == 0 and result["errors"]:
        raise HTTPException(status_code=400, detail=result["errors"][0])
    return result


@app.get(
    "/api/v1/records/{item_id}",
    tags=["Tax Records (CRUD & Pagination)"],
    summary="Read a single record by item_id",
)
def read_single_record(item_id: int) -> dict:
    database.init_db()
    row = database.get_record(item_id)
    if not row:
        raise HTTPException(status_code=404, detail="Record not found")
    return {"item": row}


@app.post(
    "/api/v1/records",
    status_code=201,
    tags=["Tax Records (CRUD & Pagination)"],
    summary="Add a new tax record (auto-generated item_id)",
)
def add_record(payload: RecordCreate) -> dict:
    database.init_db()
    row = database.create_record(payload.model_dump())
    return {"item": row}


@app.put(
    "/api/v1/records/{item_id}",
    tags=["Tax Records (CRUD & Pagination)"],
    summary="Update an existing tax record by item_id",
)
def update_record(item_id: int, payload: RecordUpdate) -> dict:
    database.init_db()
    row = database.update_record(item_id, payload.model_dump(exclude_unset=True))
    if not row:
        raise HTTPException(status_code=404, detail="Record not found")
    return {"item": row}


@app.delete(
    "/api/v1/records/{item_id}",
    tags=["Tax Records (CRUD & Pagination)"],
    summary="Delete a tax record by item_id",
)
def delete_record(item_id: int) -> dict:
    database.init_db()
    deleted = database.delete_record(item_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Record not found")
    return {"deleted": True, "item_id": item_id}


@app.get(
    "/api/v1/pivot/category",
    tags=["Category Pivot Consolidation"],
    summary="Consolidate records by Category (Pivot summary + Card matrix)",
)
def pivot_by_category(
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    card_used: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
) -> dict:
    """Consolidate tax records by Category and return pivoted data for display prior to export."""
    database.init_db()
    return database.consolidate_by_category(
        start_date=start_date,
        end_date=end_date,
        category=category,
        card_used=card_used,
        search=search,
    )


@app.get(
    "/api/v1/pivot/export-csv",
    tags=["Category Pivot Consolidation"],
    summary="Export consolidated Category Pivot data to CSV",
)
def export_pivot_csv(
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    card_used: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
):
    """Export the consolidated Category Pivot summary to CSV."""
    database.init_db()
    pivot = database.consolidate_by_category(
        start_date=start_date,
        end_date=end_date,
        category=category,
        card_used=card_used,
        search=search,
    )
    data = services.export_pivot_csv_bytes(pivot)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
    return Response(
        content=data,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="FintechDataLLC_Category_Pivot_{stamp}.csv"'
        },
    )


@app.post(
    "/api/v1/uploads",
    tags=["Attachments"],
    summary="Upload a receipt PDF or product image",
)
async def upload_attachment(file: UploadFile = File(...)) -> dict[str, str]:
    database.ensure_dirs()
    original_name = Path(file.filename or "attachment.png").name
    ext = Path(original_name).suffix.lower()
    if ext not in ALLOWED_UPLOAD_EXTS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(ALLOWED_UPLOAD_EXTS))}",
        )
    stem = re.sub(r"[^A-Za-z0-9_-]+", "_", Path(original_name).stem).strip("_") or "file"
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
    saved_name = f"{stamp}_{uuid.uuid4().hex[:8]}_{stem[:40]}{ext}"
    dest = database.UPLOADS_DIR / saved_name
    content = await file.read()
    if len(content) > 20 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File exceeds 20 MB limit")
    dest.write_bytes(content)
    return {
        "filename": saved_name,
        "url": f"/api/v1/uploads/{saved_name}",
        "local_path": f"./uploads/{saved_name}",
    }


@app.get(
    "/api/v1/uploads/{filename}",
    tags=["Attachments"],
    summary="Download or view an uploaded attachment",
)
def get_uploaded_attachment(filename: str):
    safe_name = Path(filename).name
    target = (database.UPLOADS_DIR / safe_name).resolve()
    if target.parent != database.UPLOADS_DIR.resolve() or not target.is_file():
        raise HTTPException(status_code=404, detail="Uploaded file not found")
    return FileResponse(target)
