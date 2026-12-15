# DESIGN.md — FintechDataLLC Local Tax & Expense Folio

## Phase 0: Brief
- **Subject:** FintechDataLLC — local corporate purchase ledger, receipt/product link archive, SQLite database, CSV/Excel exporter, and automated Markdown (`.md`) tax report compiler.
- **Audience:** FintechDataLLC operator (daily/quarterly entry) and CPA / tax preparer (consuming `.md`, `.csv`, and `.xlsx` reports).
- **Job:** Make entering tax purchase records calm, spacious, and uncrowded with larger legible typography, while guaranteeing every bill and product link is preserved in SQLite, CSV/Excel exports, and generated `.md` tax reports in `/home/swarajmk/Documents/tax/`.
- **Stack:**
  - **Frontend:** Next.js (App Router, TypeScript) + GSAP + Lenis smooth scroll + plain CSS design tokens (`--ground`, `--ink`, etc.). Chosen per user requirement and `web-design-skill` default for dynamic app workflows.
  - **Backend:** Python (FastAPI / Uvicorn) + built-in `sqlite3`, `csv`, and `openpyxl` (for native `.xlsx` Excel workbooks with clickable `=HYPERLINK` / cell hyperlinks alongside `.csv` and `.md`).

## Phase 1: Concept Card
```text
Idea:        A calm archival financial folio where entering tax purchases feels like composing on cotton rag paper, and compiling a date range stamps a verified Markdown dossier directly into your tax folder.
Metaphor:    Physical archival accounting folio + notary audit stamp + Swiss tabular numerals.
Signature:   The Audit Stamp & Live Proof Folio — live preview of product image/URL and bill links as you type, followed by a tactile press-and-settle commit into the SQLite ledger and live .md report compiler.
Emotion:     Unhurried clarity, spacious calm, and executive financial precision.
Motion verb: Settle like heavy rag paper; press like an audit stamp.
Screenshot:  The Filing Studio asymmetric view: generous 18-20px open inputs on warm cotton vellum (#F5F2EB) paired with the live vermilion-stamped Audit Proof Card on the right.
```

### Genericness Test
- *Would a generic model land here?* Generic tax apps default to cramped 13px dark/SaaS tables, purple-blue gradients, or tiny 3-column card grids.
- *What we changed:* Warm archival cotton paper (`#F5F2EB`), deep carbon ink (`#141413`), vermilion audit-stamp accent (`#B83B24`), oversized `18px–20px` roomy form fields with generous vertical/horizontal breathing space, and a live visual proof & link verification card.

## Phase 2: Art Direction System

### Palette
- `--ground`: `#F5F2EB` (Warm archival paper)
- `--surface`: `#EDE9DF` (Recessed folio card / input well)
- `--surface-elevated`: `#FAF8F4` (Crisp input focus & elevated sheet)
- `--ink`: `#141413` (Archival carbon ink)
- `--muted`: `#59564E` (Graphite pencil secondary metadata; WCAG AA > 6.5:1 on ground)
- `--line`: `#CFC8BA` (Hairline ledger ruling)
- `--accent`: `#B83B24` (Audit-stamp vermilion; white `#FAF8F4` on `#B83B24` passes AA >= 5.3:1)
- `--curtain`: `#141413` (Page transition / reveal wipe)

### Typography
- **Display / Editorial Titles:** `Instrument Serif` (Google Font via `next/font/google`) — tight negative tracking (`-0.025em`), leading `0.98`, fluid `clamp(2.5rem, 4.8vw, 4.5rem)`.
- **Body, Labels & Spacious Inputs:** `IBM Plex Sans` (Google Font via `next/font/google`) — `18px` (`1.125rem`) body base, `1.55` leading, native `tabular-nums` for ledger figures; inputs at `18px–19px` (`1.125rem–1.1875rem`) with `16px 20px` padding.
- **Technical & Ledger Codes:** `IBM Plex Mono` (or `IBM Plex Sans` tabular mono for item numbers, card suffixes, SQLite columns, and file paths) — `14px` to `15px`.

### Grid & Rhythm
- 12-column editorial grid, `max-width: 1440px`, outer margin `clamp(20px, 4vw, 64px)`, gutter `clamp(20px, 2.5vw, 36px)`.
- **Shape:** Sharp architectural `2px` radius on sheets/inputs; `999px` pill only on the circular audit stamp seal and status dots.
- **Motion Language:** Single GSAP ticker clock + Lenis smooth scroll (`duration: 1.15`, `ease: expo.out`). Primary buttons use an ink/vermilion curtain fill wipe; nav links draw a hairline rule; rows settle upward `16px -> 0` with `0.04s` stagger; idle state gently rotates the circular FintechDataLLC archival registration ring (`0.08 deg/frame` via `gsap.ticker`, paused offscreen, disabled under `prefers-reduced-motion`).

### Section Composition Plan
```text
[ HEADER ]  FintechDataLLC · Tax Folio 2026      [Filing Studio] [SQLite Ledger] [Tax Reports]   (Status: SQLite Ready)
──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
[ HERO ]    Quiet masthead (8 cols): "Corporate Tax Folio" + subtitle
            Live Ledger Telemetry (4 cols): Total Recorded · Entries in DB · Active Folder Path
──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
[ STUDIO ]  Left (7 cols): Spacious Purchase Entry Form (2-column roomy grid, 28px gaps, 18px inputs)
              [Date]                   [Item Number]
              [Bill of Purchase / Description]
              [Amount ($)]             [Card Used]             [Category]
              [Product Image Upload OR Product URL]
              [Bill / Receipt Upload OR Bill Link URL]
              [Vendor]                 [Notes (optional)]
              [ Commit Entry to SQLite ] (curtain-wipe CTA)
            Right (5 cols): Sticky Live Audit Proof Card (renders uploaded image / URL preview, clickable bill & product link pills, live SQLite row preview)
──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
[ LEDGER ]  Recent Tabular Entries preview + link to full `/ledger` SQLite workstation (CSV + Excel .xlsx export)
──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
[ REPORT ]  Quick Date-Range Markdown Compiler + link to `/reports` archive
```
