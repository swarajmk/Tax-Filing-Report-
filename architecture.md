# FintechDataLLC TaxReport — System Architecture

## 1. System Overview

**TaxReport** is a high-capacity local corporate tax ledger, reporting, and pivot-analysis platform built for **FintechDataLLC**. It is engineered to handle **10,000+ rows** in a local SQLite database (`data/fintechdata_tax.db`) with fast server-side pagination, filtering, sorting, multi-format exports (`.xlsx`, `.csv`, `.md`), and category/card pivot consolidation.

The repository implements a **dual-stack architecture** sharing a single SQLite database:

1. **Web Application Stack (`frontend/` + `backend/`)**
   - **Next.js 15 (App Router, React 19, TypeScript)** web interface styled in an Obsidian & Electric Violet cockpit theme (`DESIGN.md`) with GSAP + Lenis motion and an interactive WALL-E deletion compactor.
   - Communicates via Next.js `/api/*` reverse-proxy rewrites to the **FastAPI Backend (`backend/main.py`)**, which handles CRUD, pagination, uploads, pivot analysis, Excel workbooks, and Markdown tax report generation.
2. **Windows Desktop Thick-Client Stack (`desktop-client/` + `midtier/`)**
   - **PyQt6** native desktop application communicating strictly over HTTP REST (`urllib.request`) with zero direct database access.
   - Connects to the standalone **FastAPI Mid-Tier Service (`midtier/app.py`)** exposing versioned `/api/v1/*` endpoints (with Swagger UI at `/docs`), adding bulk CSV import, structured multi-field querying, and category pivot consolidation/export.

```mermaid
flowchart TB
    subgraph Clients["Client Applications"]
        Web["Next.js 15 Web App\n(frontend/ :3000)\nLedger · Reports · Pivot"]
        Desktop["PyQt6 Windows Thick Client\n(desktop-client/)\nGrid · Drawer · Pivot · CSV Import"]
    end

    subgraph APIs["Python FastAPI Service Layer"]
        Backend["Web Backend API\n(backend/main.py :8000)\n/api/*"]
        Midtier["Standalone Mid-Tier REST API\n(midtier/app.py :8000)\n/api/v1/* · /docs"]
    end

    subgraph Storage["Local Persistence & File Outputs"]
        SQLite[("SQLite DB (WAL Mode)\ndata/fintechdata_tax.db\ntables: categories, tax_report")]
        Uploads["Receipt & Image Uploads\nuploads/"]
        Exports["Excel & CSV Copies\nexports/"]
        Reports["Compiled Markdown Reports\nREPORTS_DIR (*.md)"]
    end

    Web -- "Next.js rewrite /api/*" --> Backend
    Desktop -- "HTTP REST JSON/Multipart" --> Midtier

    Backend --> SQLite
    Backend --> Uploads
    Backend --> Exports
    Backend --> Reports

    Midtier --> SQLite
    Midtier --> Uploads
```

> **Port Note:** Both `backend/main.py` (via `start.sh`) and `midtier/app.py` (via `run_midtier.bat`) default to port `8000`. If running both stacks simultaneously, override one port (e.g., `TAX_BACKEND_PORT=8001` or `midtier/run_midtier.py --port 8001`).

---

## 2. Repository Structure

```text
TaxReport/
├── AGENTS.md                       # Workspace rules & stack constraints
├── DESIGN.md                       # Visual design tokens, typography, and UX spec
├── README.md                       # Mid-Tier & Windows Thick Client quickstart
├── architecture.md                 # This architecture specification
├── start.sh                        # Starts backend/ (uvicorn) + frontend/ (Next.js)
├── .agents/skills/web-design-skill/# Project UI/UX design skill specification
├── .tools/                         # Local bundled pnpm toolchain
├── data/
│   └── fintechdata_tax.db          # Shared SQLite database (WAL mode)
├── database/
│   ├── tables/tax_report.sql       # Canonical DDL schema & indexes
│   └── inputdata/insert.sql        # Optional seed SQL placeholder
├── backend/                        # FastAPI backend for Next.js Web UI
│   ├── main.py                     # /api/* routes, CORS, lifespan, file serving
│   ├── db.py                       # SQLite WAL DAL, pagination, stats, pivot SQL
│   ├── exporters.py                # CSV, OpenPyXL (.xlsx), and Markdown (.md) compilers
│   └── tests/test_backend.py       # Unit tests + 10,000-row speed benchmark
├── midtier/                        # Standalone versioned REST API for Desktop Client
│   ├── app.py                      # /api/v1/* endpoints & Swagger/ReDoc docs
│   ├── database.py                 # SQLite WAL DAL, bulk insert, input filtering, pivot
│   ├── services.py                 # Fuzzy CSV importer, pivot CSV & Excel exporters
│   ├── run_midtier.py              # CLI Uvicorn launcher (--host, --port)
│   ├── run_midtier.bat             # Windows venv bootstrapper & service launcher
│   ├── requirements.txt            # FastAPI, Uvicorn, OpenPyXL, Multipart, Pydantic
│   └── tests/test_midtier.py       # Mid-tier CRUD, pagination, CSV import & pivot tests
├── desktop-client/                 # PyQt6 Windows Thick Client
│   ├── main.py                     # PyQt6 entry point (--api-url / TAX_MIDTIER_URL)
│   ├── main_window.py              # KPIs, filters, paginated grid, QSplitter, pivot tab
│   ├── side_drawer.py              # Resizable Add/Edit drawer + attachment uploader
│   ├── api_client.py               # Pure HTTP stdlib REST client (MidTierClient)
│   ├── theme.py                    # Purple & Black Qt stylesheet (PURPLE_BLACK_QSS)
│   ├── requirements.txt            # PyQt6>=6.7.0
│   ├── run_desktop.bat             # Windows venv bootstrapper & client launcher
│   ├── build_windows_exe.bat       # PyInstaller single-file .exe builder
│   └── tests/test_desktop_client.py# Headless PyQt6 E2E test against live midtier
└── frontend/                       # Next.js 15 App Router Web Client
    ├── next.config.ts              # /api/* rewrite proxy & unoptimized images
    ├── package.json                # Next 15, React 19, GSAP, Lenis, Lucide
    ├── public/characters/eve.webp  # EVE character sprite for deletion confirmation
    └── src/
        ├── app/
        │   ├── layout.tsx          # Root layout, Google Fonts, Header/MotionShell/Footer
        │   ├── globals.css         # Obsidian & Electric Violet design system tokens
        │   ├── page.tsx            # Route `/` -> LedgerDrawerWorkspace
        │   ├── ledger/page.tsx     # Legacy `/ledger` redirect -> `/`
        │   ├── reports/page.tsx    # Route `/reports` -> TaxReportPage
        │   └── pivot/page.tsx      # Route `/pivot` -> PivotAnalysisPage
        ├── components/
        │   ├── LedgerDrawerWorkspace.tsx # Paginated table, filters, resizable drawer
        │   ├── TaxReportPage.tsx         # Report generator, Markdown viewer, exports
        │   ├── PivotAnalysisPage.tsx     # Compressed pivot tables, matrix & charts
        │   ├── WallECompactor.tsx        # Interactive WALL-E / Hal / EVE compactor UI
        │   ├── MotionShell.tsx           # Global Lenis + GSAP ticker scroll shell
        │   ├── SiteHeader.tsx            # Top navigation & SQLite status badge
        │   └── SiteFooter.tsx            # Footer navigation links
        └── lib/
            ├── api.ts              # Typed fetch wrappers & export URL builders
            ├── types.ts            # Shared TypeScript API response/entity contracts
            ├── motion.ts           # Scoped GSAP intro/reveal/idle hooks
            └── robotAudio.ts       # Procedural Web Audio API sound synthesizer
```

---

## 3. Data Layer & Persistence

### 3.1 Database Engine & Configuration
- **Database File:** `data/fintechdata_tax.db` (SQLite 3).
- **Concurrency & Durability:** Every connection enables `PRAGMA journal_mode=WAL;` and `PRAGMA synchronous=NORMAL;` to allow concurrent reads/writes and fast transactional commits.
- **Row Scaling:** Designed and benchmarked for **10,000+ records** using `LIMIT / OFFSET` server-side pagination, `GROUP BY` SQL aggregations, and four dedicated B-tree indexes.

### 3.2 Entity-Relationship Schema

Canonical DDL lives in `database/tables/tax_report.sql` and is initialized automatically on startup via `init_db()` in both `backend/db.py` and `midtier/database.py`.

```mermaid
erDiagram
    categories ||--o{ tax_report : "category -> name"

    categories {
        INTEGER category_id PK "AUTOINCREMENT"
        TEXT name UK "NOT NULL"
    }

    tax_report {
        INTEGER item_id PK "AUTOINCREMENT"
        TEXT purchase_date "ISO YYYY-MM-DD, indexed"
        TEXT description "NOT NULL"
        TEXT category FK "Default 'Office purchase', indexed"
        REAL amount "Default 0.0, indexed"
        TEXT card_used "Default '', indexed"
        TEXT url "Vendor/receipt URL"
        TEXT pdf_image "Uploaded file URL or local link"
        TEXT created_at "UTC ISO-8601 timestamp"
        TEXT updated_at "UTC ISO-8601 timestamp"
    }
```

**Indexes:**
- `idx_tax_report_date` on `tax_report(purchase_date)`
- `idx_tax_report_category` on `tax_report(category)`
- `idx_tax_report_card` on `tax_report(card_used)`
- `idx_tax_report_amount` on `tax_report(amount)`

**Seeded Defaults:**
- **Categories (9):** `Rent`, `Comcast`, `PSEG`, `Transportation`, `Fuel`, `Health insurance`, `Meals`, `NJ Gov`, `Office purchase`. Creating or updating a record with a new category automatically upserts it into `categories` (`INSERT OR IGNORE`).
- **Default Corporate Cards (6):** `Amex Business Gold ••4012`, `Chase Ink Business ••8810`, `Mercury Corporate ••1104`, `Capital One Spark ••5529`, `Brex Corporate ••2208`, `Wire / ACH Bank Transfer`.
- **Legacy Migration (`backend/db.py` only):** On first startup, if an older `purchases` table exists and `tax_report` is empty, rows are automatically migrated into `tax_report`.

### 3.3 Storage Directories & Environment Variables

| Environment Variable | Default Value | Used By | Purpose |
| :--- | :--- | :--- | :--- |
| `TAX_DATA_DIR` | `<repo>/data` | `backend`, `midtier` | Directory for SQLite DB |
| `TAX_DB_PATH` | `<TAX_DATA_DIR>/fintechdata_tax.db` | `backend`, `midtier` | Explicit SQLite file path |
| `TAX_UPLOADS_DIR` | `<repo>/uploads` | `backend`, `midtier` | Uploaded receipt PDFs & images |
| `TAX_EXPORTS_DIR` | `<repo>/exports` | `backend`, `midtier` | Server-side backup copies of CSV/Excel exports |
| `TAX_REPORTS_DIR` | `<repo>` (project root) | `backend` | Output directory for compiled `.md` tax reports |
| `TAX_BACKEND_ORIGIN` | `http://127.0.0.1:8000` | `frontend` | Next.js `/api/*` rewrite destination |
| `TAX_BACKEND_PORT` | `8000` | `start.sh` | Uvicorn port for web backend |
| `TAX_FRONTEND_PORT` | `3000` | `start.sh` | Next.js server port |
| `TAX_MIDTIER_URL` | `http://127.0.0.1:8000` | `desktop-client` | Default Mid-Tier API base URL |

---

## 4. Service Layer Architecture

The repository maintains two parallel FastAPI applications tailored to each client ecosystem.

### 4.1 Web Backend (`backend/`)
- **Entry Point:** `backend/main.py` (`FastAPI`, v2.0.0)
- **CORS:** Restricted to `localhost`/`127.0.0.1` on ports `3000` and `4400`.
- **Modules:**
  - `backend/db.py`: Connection context manager, parameterized `_build_where`, `query_records` (clamped pagination up to 500 rows/page), `get_summary_stats`, and `get_pivot_analysis` (category, card, monthly trend, and Category × Card cross-tab matrix).
  - `backend/exporters.py`:
    - **CSV Export:** UTF-8 BOM (`utf-8-sig`) itemized export; saves dated copy to `exports/`.
    - **Tax Report Excel (`.xlsx`):** OpenPyXL workbook with styled `Tax Report` sheet (clickable `file://` / `https://` hyperlinks and `=SUM(...)` formula row) + `Summary` sheet.
    - **Pivot Analysis Excel (`.xlsx`):** 3-sheet workbook (`Pivot Summary`, `Category x Card Matrix`, `Itemized Records`).
    - **Markdown Report Compiler (`.md`):** Generates `FintechDataLLC_Tax_Report_<start>_to_<end>.md` containing KPI metadata, optional filing notes, Category & Card pivot tables, itemized ledger table, and a Bills & Product Links directory.

**Web Backend Endpoints (`/api/*`):**

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Health check returning DB path & table name |
| `GET` / `POST` | `/api/categories` | List or create SQLite category options |
| `GET` | `/api/stats` | Aggregate KPIs, date bounds, and category/card dropdowns |
| `GET` / `POST` | `/api/records` | Server-side paginated/filtered/sorted query; create record |
| `PUT` / `DELETE` | `/api/records/{item_id}` | Update or delete a tax record by ID |
| `GET` | `/api/pivot` | Compressed pivot analysis (KPIs, by category, by card, by month, cross-tab matrix) |
| `POST` | `/api/upload` | Multipart attachment upload (allowlisted images/PDF, 20 MB max) |
| `GET` | `/api/uploads/{filename}` | Serve uploaded attachment with path traversal guard |
| `GET` | `/api/export/csv` | Stream & archive filtered itemized CSV |
| `GET` | `/api/export/xlsx` | Stream & archive itemized + summary Excel workbook |
| `GET` | `/api/export/pivot-xlsx` | Stream & archive 3-sheet Pivot Analysis Excel workbook |
| `POST` | `/api/reports/generate` | Compile and save a dated Markdown tax report |
| `GET` | `/api/reports` | List saved `.md` reports (excludes `AGENTS.md`, `DESIGN.md`, `README.md`, `SKILL.md`) |
| `GET` | `/api/reports/{filename}` | Return report JSON or download raw `.md` (`?download=true`) |

### 4.2 Standalone Mid-Tier REST Service (`midtier/`)
- **Entry Point:** `midtier/app.py` (`FastAPI`, v1.0.0), launched via `midtier/run_midtier.py` or `midtier/run_midtier.bat`.
- **Documentation:** Root `/` redirects to interactive Swagger UI at `/docs` (ReDoc at `/redoc`, OpenAPI schema at `/openapi.json`).
- **CORS:** Open (`allow_origins=["*"]`) to support decoupled desktop or network-hosted clients.
- **Key Capabilities Beyond `backend/`:**
  - **Structured Input Filtering (`POST /api/v1/records/query` & `GET /api/v1/records`):** Supports exact `item_id`, exact `purchase_date`, date ranges (`start_date`/`end_date`), `description` substring, `category`, `card_used`, `min_amount`/`max_amount`, and free-text `search`, returning `has_prev`/`has_next` pagination flags.
  - **Bulk CSV Import (`POST /api/v1/records/import-csv`):** Implemented in `midtier/services.py` with fuzzy header alias matching (e.g., `bill_of_purchase` / `item` / `memo` → `description`, `txn_date` → `purchase_date`), currency stripping (`$`, `,`), multi-format date parsing (`YYYY-MM-DD`, `MM/DD/YYYY`, etc.), per-row validation error reporting, and atomic SQLite bulk insertion (`bulk_insert_records`).
  - **Category Pivot Consolidation & CSV Export:** `GET /api/v1/pivot/category` returns min/max/avg/total/share% per category plus Category × Card cross-tab; `GET /api/v1/pivot/export-csv` serializes the consolidated pivot with appended card columns and a `GRAND TOTAL` row.

**Mid-Tier Endpoints (`/api/v1/*`):**

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health`, `/api/v1/stats` | Connectivity check & aggregate telemetry |
| `GET` / `POST` | `/api/v1/categories` | List or create dropdown categories |
| `GET` | `/api/v1/records` | Paginated, sorted, multi-filter ledger read |
| `POST` | `/api/v1/records/query` | Structured JSON filter query with pagination |
| `GET` | `/api/v1/records/all` | Unpaginated filtered export read |
| `GET` / `POST` / `PUT` / `DELETE` | `/api/v1/records[/{item_id}]` | Single-record CRUD |
| `POST` | `/api/v1/records/import-csv` | Bulk CSV upload, validation & atomic insert |
| `GET` | `/api/v1/records/export-csv`, `export-xlsx` | Itemized CSV & 2-sheet Excel exports |
| `GET` | `/api/v1/pivot/category` | Consolidate records by category + card matrix |
| `GET` | `/api/v1/pivot/export-csv` | Export consolidated category pivot to CSV |
| `POST` / `GET` | `/api/v1/uploads[/{filename}]` | Upload and fetch receipt PDFs / images |

---

## 5. Client Applications

### 5.1 Next.js 15 Web Frontend (`frontend/`)
- **Framework:** Next.js `15.3.1` (App Router), React `19.1`, TypeScript `5.8`, `lucide-react`.
- **Proxy Pattern:** `frontend/next.config.ts` rewrites `/api/:path*` to `TAX_BACKEND_ORIGIN` (`http://127.0.0.1:8000`), keeping browser requests same-origin via `frontend/src/lib/api.ts`.
- **Design System (`DESIGN.md` & `globals.css`):** Obsidian & Electric Violet theme (`#09080D` ground, `#12101B` surface, `#9B5CFF` accent) using `Plus Jakarta Sans` (display), `IBM Plex Sans` (body), and `IBM Plex Mono` (IDs, dates, tabular currency).
- **Three-Page Architecture:**
  1. **`/` — Ledger & Drawer (`LedgerDrawerWorkspace.tsx`):**
     - Server-side paginated table with 180 ms debounced search, category/card filters, multi-column sorting, and KPI summary bar.
     - Right-hand slide-over CRUD drawer with drag-handle width resizing and `Compact` / `Standard` / `Maximize` presets, receipt drag/upload, and inline preview.
     - Integrates `WallECompactor.tsx` for interactive staged deletion.
  2. **`/reports` — Tax Report (`TaxReportPage.tsx`):**
     - Date-range, category, and card scoping with custom title/notes.
     - One-click **Excel (`.xlsx`)**, **CSV (`.csv`)**, and **Compile Markdown (`.md`)** actions.
     - Built-in custom Markdown renderer (`MarkdownDocument`) and saved reports archive browser.
  3. **`/pivot` — Pivot Analysis (`PivotAnalysisPage.tsx`):**
     - Quick Q1–Q4 / Full-Year presets, executive KPIs, Category share bars, Card breakdown, Monthly spend timeline, Category × Card cross-tab matrix, and Pivot `.xlsx` export.
- **Motion & Procedural Audio Subsystems:**
  - `MotionShell.tsx` + `src/lib/motion.ts`: Unifies Lenis smooth scrolling with GSAP's `ScrollTrigger` on a single `gsap.ticker` clock, honoring `prefers-reduced-motion`.
  - `WallECompactor.tsx` + `src/lib/robotAudio.ts`: SVG WALL-E docked bottom-left with pointer eye/head tracking (`gsap.quickTo`), Hal cockroach easter egg, staged row compaction into scrap cubes, hover confirmation ("No, put it back" vs. "Yes, delete it" triggering an EVE swoop-in animation), and zero-asset Web Audio API formant synthesis.

### 5.2 PyQt6 Windows Thick Client (`desktop-client/`)
- **Decoupled Transport (`api_client.py`):** `MidTierClient` uses Python's standard library `urllib.request` (JSON + hand-crafted `multipart/form-data` uploads), avoiding external HTTP dependencies and enforcing strict separation from SQLite.
- **Main Window (`main_window.py`):**
  - Top header with editable Mid-Tier URL, live **Connect** button, status badge (`Mid-Tier Connected` / `Mid-Tier Offline`), **Import CSV**, **Consolidate by Category**, and **+ Add New**.
  - 4 KPI cards (`Total Records`, `Filtered Amount`, `Average Purchase`, `Linked URLs / Files`) and shared search/category/card/date-range filter bar.
  - **Tab 1 — Ledger Grid & Side Drawer:** Horizontal `QSplitter` pairing a server-paginated `QTableWidget` (`10 / 25 / 50 / 100 / 250` rows/page, header click sorting, jump-to-page `QSpinBox`) with `SideDrawerWidget` (`side_drawer.py`, featuring `Compact 34%` / `Standard 46%` / `Wide 66%` presets, attachment upload, and external URL launch).
  - **Tab 2 — Category Pivot Consolidation:** Displays the aggregated Category Pivot table (with `GRAND TOTAL`) above a dynamic Category × Card cross-tab preview, paired with **Export Pivoted Data to CSV** via native Windows Save dialog.
- **Styling & Packaging:** `theme.py` applies `PURPLE_BLACK_QSS` matching the web app's obsidian/violet visual language. `build_windows_exe.bat` bundles the client into a standalone single-file executable (`desktop-client/dist/FintechDataLLC_TaxClient.exe`) via PyInstaller.

---

## 6. Key Runtime Data Flows

### 6.1 Staged Row Deletion (Web Stack)

```mermaid
sequenceDiagram
    actor User
    participant Ledger as LedgerDrawerWorkspace
    participant WallE as WallECompactor + robotAudio
    participant API as FastAPI Backend (/api)
    participant DB as SQLite (tax_report)

    User->>Ledger: Click Delete on row #N
    Ledger->>Ledger: Optimistically stage row in pendingTrash
    Ledger->>WallE: collectAndCrushRow(row)
    WallE->>WallE: Drive to row -> crush into cube -> return to dock
    User->>WallE: Hover cube & choose action
    alt Restore ("No, put it back")
        WallE->>Ledger: onRestore([itemId])
        Ledger->>Ledger: Restore row visually (no DB delete)
    else Confirm ("Yes, delete it")
        WallE->>API: DELETE /api/records/{itemId}
        API->>DB: DELETE FROM tax_report WHERE item_id = ?
        DB-->>API: rowcount = 1
        API-->>WallE: 200 OK
        WallE->>WallE: EVE swoops in & removes cube
        Ledger->>API: Refresh paginated records & stats
    end
```

### 6.2 CSV Bulk Import & Category Pivot Export (Desktop Stack)

```mermaid
sequenceDiagram
    actor User
    participant Win as PyQt6 MainWindow
    participant Client as MidTierClient (urllib)
    participant Mid as FastAPI Mid-Tier (/api/v1)
    participant DB as SQLite (tax_report)

    User->>Win: Click "Import CSV" & select file
    Win->>Client: import_csv(path)
    Client->>Mid: POST /api/v1/records/import-csv (multipart)
    Mid->>Mid: Normalize header aliases, dates & amounts
    Mid->>DB: Atomic transaction: upsert categories + bulk insert
    Mid-->>Client: {imported_count, skipped_count, errors}
    Win->>Mid: Refresh /api/v1/stats, /categories, /records

    User->>Win: Click "Consolidate by Category"
    Win->>Mid: GET /api/v1/pivot/category (with active filters)
    Mid->>DB: SQL GROUP BY category & (category, card_used)
    Mid-->>Win: Pivot KPIs, categories[], matrix{}
    Win->>Win: Render Pivot & Cross-Tab tables in Tab 2

    User->>Win: Click "Export Pivoted Data to CSV"
    Win->>Mid: GET /api/v1/pivot/export-csv
    Mid-->>Win: UTF-8 BOM CSV bytes
    Win->>Win: Save file via native QFileDialog
```

---

## 7. Security, Validation & Reliability

- **SQL Injection Prevention:** All filter values use parameterized SQLite `?` bindings; `ORDER BY` columns are strictly checked against `ALLOWED_SORT_COLUMNS`.
- **Input Validation:** Pydantic models validate string lengths, non-negative `amount >= 0.0`, page bounds (`page >= 1`, `1 <= page_size <= 500`), and date ordering (`start_date <= end_date` for report generation).
- **File Upload Safety:** Uploads enforce an extension allowlist (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.svg`, `.pdf`), 20 MB maximum size, sanitized unique filenames (`YYYYMMDD_<uuid8>_<stem><ext>`), and `.resolve()` parent-directory checks to block path traversal.
- **Report Listing Isolation:** `backend/main.py` excludes project documentation files (`AGENTS.md`, `DESIGN.md`, `README.md`, `SKILL.md`) when listing `.md` reports in `REPORTS_DIR`. *(Note: when `REPORTS_DIR` defaults to the repository root, any additional top-level `.md` file such as `architecture.md` will appear in `GET /api/reports` unless added to `EXCLUDED_DOC_NAMES` or unless `TAX_REPORTS_DIR` points to a dedicated folder.)*

---

## 8. Testing & Operational Workflows

### Test Suites
1. **Backend Unit & Scale Benchmark (`backend/tests/test_backend.py`):**
   - Verifies default category seeding, CRUD, pivot calculations, Excel hyperlinks/sheets, CSV/Markdown output, and a **10,000-row bulk insert benchmark** asserting paginated query + full pivot completes in **< 500 ms**.
2. **Mid-Tier Service Tests (`midtier/tests/test_midtier.py`):**
   - Tests CRUD, structured filtering (`category` + `min_amount`), pagination metadata (`has_prev`/`has_next`), CSV import with currency/date normalization, category consolidation, and pivot CSV export with `GRAND TOTAL`.
3. **Desktop End-to-End Test (`desktop-client/tests/test_desktop_client.py`):**
   - Spawns a live `midtier/run_midtier.py` subprocess on port `8022` with a temporary SQLite DB and drives the real PyQt6 `MainWindow` offscreen (`QT_QPA_PLATFORM=offscreen`) through CSV import (30 rows), pagination, resizable drawer Add/Edit, category filtering, pivot consolidation, pivot CSV export, and deletion.

### Running the Platform

| Stack | Startup Command | Default Endpoints |
| :--- | :--- | :--- |
| **Web Stack (Linux/macOS/Bash)** | `./start.sh` | Web UI: `http://127.0.0.1:3000`<br>Backend API: `http://127.0.0.1:8000` |
| **Mid-Tier API (Windows)** | `midtier\run_midtier.bat` | REST API: `http://127.0.0.1:8000/api/v1/*`<br>Swagger: `http://127.0.0.1:8000/docs` |
| **Desktop Client (Windows)** | `desktop-client\run_desktop.bat` | Connects to `TAX_MIDTIER_URL` (`http://127.0.0.1:8000`) |
| **Standalone Windows `.exe`** | `desktop-client\build_windows_exe.bat` | Builds `desktop-client\dist\FintechDataLLC_TaxClient.exe` |

---

## 9. Architectural Notes & Tradeoffs

- **Shared Database, Dual DAL Modules:** `backend/db.py` and `midtier/database.py` duplicate core SQLite schema and query helpers so that `midtier/` remains fully standalone and deployable independently of the web backend. Any future schema evolution in `database/tables/tax_report.sql` should be synchronized across both modules (or extracted into a shared `common` package).
- **Upload URL Namespace Differences:** `backend/` stores uploaded attachments as `/api/uploads/<name>` while `midtier/` stores them as `/api/v1/uploads/<name>`. Both services write to the same `uploads/` directory, so cross-client viewing of attachments uploaded by the other service should account for the path prefix.
- **Reports Directory Default:** `AGENTS.md` and `DESIGN.md` reference saving Markdown reports in `/home/swarajmk/Documents/tax/`, while `backend/db.py` defaults `REPORTS_DIR` to `PROJECT_ROOT` unless `TAX_REPORTS_DIR` is explicitly set in the environment.
