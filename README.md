# FintechDataLLC — Mid-Tier REST Service & Windows Thick Client

Decoupled two-tier architecture sharing the local SQLite database (`data/fintechdata_tax.db`):

1. **`midtier/`** — Standalone Python FastAPI Mid-Tier Service exposing versioned `/api/v1/*` endpoints (Swagger docs at `/docs`):
   - `POST /api/v1/records` (Add), `PUT /api/v1/records/{item_id}` (Update), `DELETE /api/v1/records/{item_id}` (Delete)
   - `GET /api/v1/records` & `POST /api/v1/records/query` (Read All & Read by Input Filters with server-side pagination & sorting)
   - `GET /api/v1/records/all` & `GET /api/v1/records/{item_id}`
   - `POST /api/v1/records/import-csv` (Bulk CSV import)
   - `GET /api/v1/pivot/category` & `GET /api/v1/pivot/export-csv` (Category consolidation & Pivot CSV export)
   - `GET /api/v1/categories`, `POST /api/v1/uploads`
2. **`desktop-client/`** — Standalone PyQt6 **Windows Thick Client** communicating strictly over HTTP REST with `midtier/`:
   - High-capacity paginated Data Grid (`10 / 25 / 50 / 100 / 250` rows/page, header sorting, jump-to-page)
   - Resizable Side Drawer (`QSplitter` drag handle + Compact / Standard / Wide presets) for Add & Edit
   - **Import CSV** button (native Windows file picker → `POST /api/v1/records/import-csv`)
   - **Consolidate by Category** button displaying the pivoted Category table + Category × Card cross-tab before exporting via **Export Pivoted Data to CSV**

## Running on Windows

1. Start the Mid-Tier API:
   ```bat
   midtier\run_midtier.bat
   ```
2. Start the Windows Desktop Client:
   ```bat
   desktop-client\run_desktop.bat
   ```
3. Optional — build a standalone single-file `.exe`:
   ```bat
   desktop-client\build_windows_exe.bat
   ```
   Output: `desktop-client\dist\FintechDataLLC_TaxClient.exe`

## Running on Linux (Dev / Testing)

```bash
# Terminal 1: Mid-Tier API
./backend/.venv/bin/python midtier/run_midtier.py --host 127.0.0.1 --port 8000

# Terminal 2: Desktop Thick Client
python3 desktop-client/main.py --api-url http://127.0.0.1:8000
```
