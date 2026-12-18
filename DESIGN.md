# DESIGN.md — FintechDataLLC Tax & Pivot Command Center

## Phase 0: Brief
- **Subject:** FintechDataLLC — high-capacity local corporate tax workstation built for **10,000+ SQLite rows**, featuring a resizable side-drawer CRUD ledger, dated Tax Report exporter (Excel `.xlsx`, `.md`, `.csv`), and Compressed Pivot Analysis summary.
- **Audience:** FintechDataLLC operator & CPA/tax preparer.
- **Job:** Fast, uncluttered browsing and editing across thousands of rows via an adjustable slide-over drawer, paired with one-click Excel/Markdown tax reporting and pivot summaries.
- **Stack:**
  - **Frontend:** Next.js 15 (App Router, TypeScript), `lucide-react` icons, GSAP + Lenis single-clock motion, CSS custom property tokens.
  - **Backend:** Python 3.14 FastAPI + SQLite (`tax_report` table with indexes) + OpenPyXL multi-sheet Excel generator + Markdown report compiler.

## Phase 1: Concept Card
```text
Idea:        An obsidian-and-electric-violet financial cockpit where 10,000+ SQLite tax rows stay effortless via an adjustable side drawer, watched over by a miniature WALL-E compactor that crushes deleted rows into neat cubes.
Metaphor:    Precision dark-glass fintech clearing desk + mechanical archival compactor.
Signature:   (1) Draggable adjustable side drawer (Compact / Standard / Maximize) over a 10k-row paginated table; (2) Textured miniature WALL-E docked at bottom-left that tracks the cursor, waves & says "Wall-E!" on click, drives directly to deleted rows to crush and bring the compacted cube back to bottom-left, and reveals a hover confirm prompt ("Do you really want to delete it?") where restoring puts the row back and confirming triggers EVE to swoop in, take the cube, and fly away.
Emotion:     Luminous, crisp, responsive, playful only on deletion, zero spreadsheet drudgery.
Motion verb: Glide like dark glass; compact like a mechanical press.
Screenshot:  The Ledger workspace in obsidian & electric violet with the adjustable 50% side drawer open on the right and miniature WALL-E watching the pointer from the bottom-right dock.
```

## Phase 2: Art Direction System (Purple & Black UI)

### Palette
- `--ground`: `#09080D` (Deep obsidian black canvas)
- `--surface`: `#12101B` (Primary elevated card/table panel)
- `--surface-elevated`: `#1B1729` (Hover rows, drawer sheet, active pills)
- `--surface-input`: `#141120` (Crisp input wells)
- `--ink`: `#F6F4FF` (Primary bright alabaster-lavender text; >15:1 contrast on ground)
- `--muted`: `#A49DC2` (Luminous muted lavender-gray; WCAG AA >6.2:1 on surface)
- `--line`: `#2D2644` (Structural violet-slate border)
- `--line-bright`: `#4A3D73` (Hover / focus hairline highlight)
- `--accent`: `#9B5CFF` (Vibrant electric purple primary action)
- `--accent-bright`: `#B685FF` (Radiant hover & luminous icon accent)
- `--accent-glow`: `rgba(155, 92, 255, 0.28)` (Tactile hover/focus halo)
- `--magenta`: `#E056FD` (Secondary energetic highlight for badges & active accents)
- `--success`: `#2ED573` (Emerald active/saved indicator)
- `--warning`: `#F5A623` (WALL-E amber-gold chassis & warning accent)
- `--danger`: `#FF4D6D` (Crimson delete action)

### Typography
- **Display & Headings:** `Plus Jakarta Sans` (or `IBM Plex Sans` + `Instrument Serif` accent) — crisp modern fintech clarity with tight negative tracking `-0.025em`.
- **Body & Table Cells:** `IBM Plex Sans` at `16px–17px` readable scale (`1.5` leading) with `tabular-nums` on every currency, ID, and date column.
- **Codes / IDs / Amounts:** `IBM Plex Mono` for `#item_id`, dates, URLs, and SQL references.

### Three-Page Navigation Architecture
1. `/` — **Purchase Ledger & Side Drawer**: Paginated 10k-row SQLite table (`ID`, `Date`, `Description`, `Category`, `Amount`, `Card Used`, `Links / Proof`, `Actions`) + search/filter/sort + adjustable right-hand side drawer (`Compact 36%`, `Standard 50%`, `Maximize 92%`, plus smooth drag handle) for adding/editing entries + miniature **WALL-E** interactive compactor.
2. `/reports` — **Tax Report**: Date-range & category/card scoped corporate tax report with one-click **Extract Excel (`.xlsx`)**, **Compile Markdown (`.md`)** into `/home/swarajmk/Documents/tax/`, and **Export CSV**.
3. `/pivot` — **Pivot Analysis (Compressed Tax Report)**: Compressed executive summary featuring Category × Card Used cross-tab matrix, Category share bars, Monthly spend timeline, KPI highlights, and one-click **Extract Pivot Excel (`.xlsx`)** workbook.

### Database Schema (`tax_report`)
```sql
CREATE TABLE IF NOT EXISTS tax_report (
    item_id INTEGER PRIMARY KEY AUTOINCREMENT,
    purchase_date TEXT NOT NULL DEFAULT (date('now')),
    description TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'General Business Expense',
    amount REAL NOT NULL DEFAULT 0.0,
    card_used TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    pdf_image TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
```
