"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Columns2,
  CreditCard,
  DollarSign,
  ExternalLink,
  FileImage,
  FileSpreadsheet,
  FileText,
  Hash,
  Link2,
  Maximize2,
  Minimize2,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  buildExportUrl,
  createRecord,
  deleteRecord,
  fetchCategories,
  fetchRecords,
  fetchStats,
  formatMoney,
  isImageLikeUrl,
  isPdfLikeUrl,
  updateRecord,
  uploadAttachment,
} from "@/lib/api";
import { usePageMotion } from "@/lib/motion";
import type { LedgerStats, PaginatedRecordsResponse, TaxRecord, TaxRecordInput } from "@/lib/types";
import {
  WallECompactor,
  type StagedTrashCube,
  type WallECompactorHandle,
} from "@/components/WallECompactor";

const FALLBACK_CATEGORIES = [
  "Rent",
  "Comcast",
  "PSEG",
  "Transportation",
  "Fuel",
  "Health insurance",
  "Meals",
  "NJ Gov",
  "Office purchase",
];

const FALLBACK_CARDS = [
  "Amex Business Gold ••4012",
  "Chase Ink Business ••8810",
  "Mercury Corporate ••1104",
  "Capital One Spark ••5529",
  "Brex Corporate ••2208",
  "Wire / ACH Bank Transfer",
];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function emptyDraft(defaultCategory: string, defaultCard: string): TaxRecordInput {
  return {
    purchase_date: todayIso(),
    description: "",
    category: defaultCategory,
    amount: 0,
    card_used: defaultCard,
    url: "",
    pdf_image: "",
  };
}

export function LedgerDrawerWorkspace() {
  const scopeRef = usePageMotion([]);
  const walleRef = useRef<WallECompactorHandle | null>(null);

  // Table pagination, sorting & filtering (server-side for 10,000+ rows)
  const [data, setData] = useState<PaginatedRecordsResponse>({
    items: [],
    total_count: 0,
    filtered_amount: 0,
    page: 1,
    page_size: 25,
    total_pages: 1,
  });
  const [stats, setStats] = useState<LedgerStats | null>(null);
  const [dbCategories, setDbCategories] = useState<string[]>(FALLBACK_CATEGORIES);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortBy, setSortBy] = useState("item_id");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [cardFilter, setCardFilter] = useState("");
  const [loading, setLoading] = useState(true);

  // Side drawer state + adjustable width
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<"create" | "edit">("create");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [drawerWidthPct, setDrawerWidthPct] = useState(50);
  const [isDraggingWidth, setIsDraggingWidth] = useState(false);

  // Form state inside drawer
  const [draft, setDraft] = useState<TaxRecordInput>(() =>
    emptyDraft(FALLBACK_CATEGORIES[0], FALLBACK_CARDS[0]),
  );
  const [amountStr, setAmountStr] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [pendingTrash, setPendingTrash] = useState<StagedTrashCube[]>([]);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  // Debounce search so typing feels instant even at 10,000+ rows
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 180);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [recordsRes, statsRes, catNames] = await Promise.all([
        fetchRecords({
          page,
          page_size: pageSize,
          sort_by: sortBy,
          sort_dir: sortDir,
          search: debouncedSearch || undefined,
          category: categoryFilter || undefined,
          card_used: cardFilter || undefined,
        }),
        fetchStats(),
        fetchCategories(),
      ]);
      setData(recordsRes);
      setStats(statsRes);
      if (catNames.length > 0) setDbCategories(catNames);
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Could not load SQLite tax_report records",
      });
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, sortBy, sortDir, debouncedSearch, categoryFilter, cardFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Drag-to-resize handler for adjustable side drawer
  useEffect(() => {
    if (!isDraggingWidth) return;
    const onMove = (e: PointerEvent) => {
      const vw = window.innerWidth || 1440;
      const pct = Math.round(((vw - e.clientX) / vw) * 100);
      setDrawerWidthPct(Math.max(32, Math.min(94, pct)));
    };
    const onUp = () => setIsDraggingWidth(false);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [isDraggingWidth]);

  // Escape key closes drawer cleanly
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const categories = dbCategories.length > 0 ? dbCategories : stats?.category_options || FALLBACK_CATEGORIES;
  const cards = stats?.card_options?.length ? stats.card_options : FALLBACK_CARDS;

  function openCreateDrawer() {
    setDrawerMode("create");
    setEditingId(null);
    setDraft(emptyDraft(categories[0], cards[0]));
    setAmountStr("");
    setNotice(null);
    setDrawerOpen(true);
  }

  function openEditDrawer(row: TaxRecord) {
    setDrawerMode("edit");
    setEditingId(row.item_id);
    setDraft({
      purchase_date: row.purchase_date,
      description: row.description,
      category: row.category || categories[0],
      amount: row.amount,
      card_used: row.card_used || cards[0],
      url: row.url || "",
      pdf_image: row.pdf_image || "",
    });
    setAmountStr(row.amount ? String(row.amount) : "");
    setNotice(null);
    setDrawerOpen(true);
  }

  function toggleSort(column: string) {
    if (sortBy === column) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(column);
      setSortDir(column === "item_id" || column === "purchase_date" ? "desc" : "asc");
    }
    setPage(1);
  }

  function renderSortIcon(column: string) {
    if (sortBy !== column) return <ArrowUpDown size={13} aria-hidden="true" />;
    return sortDir === "asc" ? (
      <ArrowUp size={13} aria-hidden="true" />
    ) : (
      <ArrowDown size={13} aria-hidden="true" />
    );
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setNotice(null);
    try {
      const res = await uploadAttachment(file);
      setDraft((prev) => ({ ...prev, pdf_image: res.url }));
      setNotice({ kind: "success", text: `Uploaded ${file.name} to ${res.local_path}` });
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Upload failed",
      });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);

    if (!draft.purchase_date || !draft.description.trim()) {
      setNotice({ kind: "error", text: "Please provide both Date and Description." });
      return;
    }
    const parsedAmt = Number.parseFloat(amountStr || "0");
    if (Number.isNaN(parsedAmt) || parsedAmt < 0) {
      setNotice({ kind: "error", text: "Amount must be a valid non-negative number." });
      return;
    }

    setSaving(true);
    try {
      const payload: TaxRecordInput = {
        ...draft,
        amount: parsedAmt,
      };
      if (drawerMode === "create") {
        const created = await createRecord(payload);
        setNotice({
          kind: "success",
          text: `Added record #${created.item_id} to SQLite tax_report.`,
        });
      } else if (editingId !== null) {
        await updateRecord(editingId, payload);
        setNotice({
          kind: "success",
          text: `Updated record #${editingId} in SQLite tax_report.`,
        });
      }
      setDrawerOpen(false);
      await loadData();
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to save record",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteWithWallE(
    row: TaxRecord,
    triggerEl: HTMLElement | null,
  ) {
    if (deletingId !== null) return;
    setDeletingId(row.item_id);
    setNotice(null);

    const rowEl = triggerEl?.closest("tr") || triggerEl;
    const rect = rowEl?.getBoundingClientRect();

    const staged: StagedTrashCube = {
      itemId: row.item_id,
      label: row.description,
      amountText: formatMoney(row.amount),
      originRect: rect
        ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
        : null,
    };

    try {
      if (drawerOpen && editingId === row.item_id) {
        setDrawerOpen(false);
      }

      // WALL-E drives to the row, grabs & crushes it into a cube, and brings it back to bottom-left
      await (walleRef.current?.collectAndCrushRow(staged) || Promise.resolve());

      setPendingTrash((prev) =>
        prev.some((c) => c.itemId === staged.itemId) ? prev : [...prev, staged],
      );
      setNotice({
        kind: "success",
        text: `WALL-E compacted #${row.item_id} into a cube. Hover over WALL-E or the cube at bottom-left to confirm deletion or put it back.`,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Could not compact record",
      });
    } finally {
      setDeletingId(null);
    }
  }

  function handleRestoreFromWallE(itemIds: number[]) {
    const idSet = new Set(itemIds);
    setPendingTrash((prev) => prev.filter((c) => !idSet.has(c.itemId)));
    setNotice({
      kind: "success",
      text:
        itemIds.length === 1
          ? `Restored record #${itemIds[0]} back to the table.`
          : `Restored ${itemIds.length} records back to the table.`,
    });
  }

  async function handleConfirmPermanentDelete(itemIds: number[]) {
    setNotice(null);
    try {
      await Promise.all(itemIds.map((id) => deleteRecord(id)));
      const idSet = new Set(itemIds);
      setPendingTrash((prev) => prev.filter((c) => !idSet.has(c.itemId)));
      setNotice({
        kind: "success",
        text:
          itemIds.length === 1
            ? `EVE swooped in and permanently deleted record #${itemIds[0]}.`
            : `EVE swooped in and permanently deleted ${itemIds.length} records.`,
      });
      await loadData();
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to permanently delete record",
      });
    }
  }

  const stagedIds = new Set(pendingTrash.map((c) => c.itemId));
  const visibleItems = data.items.filter((row) => !stagedIds.has(row.item_id));

  const startIdx = data.total_count === 0 ? 0 : (data.page - 1) * data.page_size + 1;
  const endIdx = Math.min(data.page * data.page_size, data.total_count);

  const exportParams = {
    search: debouncedSearch || undefined,
    category: categoryFilter || undefined,
    card_used: cardFilter || undefined,
  };

  return (
    <div ref={scopeRef} className="container workspace-top">
      {/* Page Title & Actions */}
      <div className="page-title-bar" data-intro>
        <div>
          <p className="page-eyebrow">
            <Sparkles size={14} aria-hidden="true" />
            <span>FintechDataLLC · SQLite tax_report Ledger</span>
          </p>
          <h1 className="page-title">Purchase Directory &amp; Side Drawer</h1>
          <p className="page-subtitle">
            Built for 10,000+ SQLite rows with server-side pagination, instant filtering, and an
            adjustable slide-over editor.
          </p>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <a href={buildExportUrl("xlsx", exportParams)} className="btn-ghost">
            <span>
              <FileSpreadsheet size={17} aria-hidden="true" />
              Extract Excel (.xlsx)
            </span>
          </a>
          <button type="button" className="btn-accent" onClick={openCreateDrawer}>
            <span>
              <Plus size={18} aria-hidden="true" />
              Add new
            </span>
          </button>
        </div>
      </div>

      {/* Live KPI Telemetry */}
      <div className="kpi-grid" data-intro>
        <div className="kpi-card">
          <div>
            <span className="kpi-label">Total SQLite Records</span>
            <span className="kpi-value">
              {(stats?.total_entries ?? data.total_count).toLocaleString()}
            </span>
          </div>
          <span className="kpi-icon" aria-hidden="true">
            <Hash size={18} />
          </span>
        </div>

        <div className="kpi-card">
          <div>
            <span className="kpi-label">Filtered Spend Total</span>
            <span className="kpi-value">{formatMoney(data.filtered_amount)}</span>
          </div>
          <span className="kpi-icon" aria-hidden="true">
            <DollarSign size={18} />
          </span>
        </div>

        <div className="kpi-card">
          <div>
            <span className="kpi-label">Average Purchase</span>
            <span className="kpi-value">{formatMoney(stats?.avg_amount ?? 0)}</span>
          </div>
          <span className="kpi-icon" aria-hidden="true">
            <CreditCard size={18} />
          </span>
        </div>

        <div className="kpi-card">
          <div>
            <span className="kpi-label">Attached URLs &amp; Files</span>
            <span className="kpi-value">{(stats?.linked_entries ?? 0).toLocaleString()}</span>
          </div>
          <span className="kpi-icon" aria-hidden="true">
            <Paperclip size={18} />
          </span>
        </div>
      </div>

      {notice && (
        <div
          className={`notice-banner ${notice.kind === "success" ? "is-success" : "is-error"}`}
          role="status"
        >
          <span>{notice.text}</span>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notification"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Main 10,000-Row Table Panel */}
      <section className="data-panel" aria-label="Tax records directory" data-intro>
        <div className="panel-topbar">
          <div className="panel-heading-group">
            <h2 className="panel-heading">FintechDataLLC / Tax Records</h2>
            <p className="panel-subcount mono">
              {data.total_count.toLocaleString()} matching records · {formatMoney(data.filtered_amount)}
            </p>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <a href={buildExportUrl("csv", exportParams)} className="btn-ghost btn-sm">
              <span>
                <FileText size={15} aria-hidden="true" />
                CSV
              </span>
            </a>
            <button type="button" className="btn-accent btn-sm" onClick={openCreateDrawer}>
              <span>
                <Plus size={16} aria-hidden="true" />
                Add new
              </span>
            </button>
          </div>
        </div>

        {/* Search & Filter Row */}
        <div className="panel-controls">
          <div className="search-box">
            <Search size={17} className="search-box-icon" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search records"
              className="control-input"
              placeholder="Search ID, description, category, card, or URL..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <div className="filter-select-wrap">
            <select
              aria-label="Filter by category"
              className="control-select"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-select-wrap">
            <select
              aria-label="Filter by card used"
              className="control-select"
              value={cardFilter}
              onChange={(e) => {
                setCardFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Cards</option>
              {cards.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Desktop Table */}
        <div className="table-scroll desktop-table-only">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>
                  <button
                    type="button"
                    className={`sort-btn${sortBy === "item_id" ? " is-sorted" : ""}`}
                    onClick={() => toggleSort("item_id")}
                  >
                    <span>ID</span>
                    {renderSortIcon("item_id")}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className={`sort-btn${sortBy === "purchase_date" ? " is-sorted" : ""}`}
                    onClick={() => toggleSort("purchase_date")}
                  >
                    <span>Date</span>
                    {renderSortIcon("purchase_date")}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className={`sort-btn${sortBy === "description" ? " is-sorted" : ""}`}
                    onClick={() => toggleSort("description")}
                  >
                    <span>Description</span>
                    {renderSortIcon("description")}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className={`sort-btn${sortBy === "category" ? " is-sorted" : ""}`}
                    onClick={() => toggleSort("category")}
                  >
                    <span>Category</span>
                    {renderSortIcon("category")}
                  </button>
                </th>
                <th style={{ textAlign: "right" }}>
                  <button
                    type="button"
                    className={`sort-btn${sortBy === "amount" ? " is-sorted" : ""}`}
                    onClick={() => toggleSort("amount")}
                  >
                    <span>Amount</span>
                    {renderSortIcon("amount")}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className={`sort-btn${sortBy === "card_used" ? " is-sorted" : ""}`}
                    onClick={() => toggleSort("card_used")}
                  >
                    <span>Card Used</span>
                    {renderSortIcon("card_used")}
                  </button>
                </th>
                <th>URL / Proof</th>
                <th style={{ textAlign: "right" }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} style={{ padding: 34, color: "var(--muted)", textAlign: "center" }}>
                    Loading SQLite records...
                  </td>
                </tr>
              ) : visibleItems.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: 42, textAlign: "center", color: "var(--muted)" }}>
                    No records found. Click <strong>+ Add new</strong> to create your first tax entry.
                  </td>
                </tr>
              ) : (
                visibleItems.map((row) => {
                  const isSelected = drawerOpen && editingId === row.item_id;
                  return (
                    <tr
                      key={row.item_id}
                      className={isSelected ? "is-selected" : undefined}
                    >
                      <td>
                        <span className="id-badge">#{row.item_id}</span>
                      </td>
                      <td className="mono">{row.purchase_date}</td>
                      <td style={{ maxWidth: 320 }}>
                        <strong style={{ fontWeight: 600 }}>{row.description}</strong>
                      </td>
                      <td>
                        <span className="category-badge">{row.category}</span>
                      </td>
                      <td className="mono" style={{ textAlign: "right", fontWeight: 600 }}>
                        {formatMoney(row.amount)}
                      </td>
                      <td style={{ color: "var(--muted)" }}>{row.card_used || "Unspecified"}</td>
                      <td>
                        <div className="link-pills">
                          {row.url && (
                            <a
                              href={row.url}
                              target="_blank"
                              rel="noreferrer"
                              className="link-pill"
                            >
                              <ExternalLink size={12} aria-hidden="true" />
                              <span>URL</span>
                            </a>
                          )}
                          {row.pdf_image && (
                            <a
                              href={row.pdf_image}
                              target="_blank"
                              rel="noreferrer"
                              className="link-pill"
                            >
                              <FileImage size={12} aria-hidden="true" />
                              <span>{isPdfLikeUrl(row.pdf_image) ? "PDF" : "Image"}</span>
                            </a>
                          )}
                          {!row.url && !row.pdf_image && (
                            <span style={{ color: "var(--muted)", fontSize: "0.82rem" }}>None</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => openEditDrawer(row)}
                          >
                            <Pencil size={14} aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            className="icon-btn is-danger"
                            aria-label={`Delete record #${row.item_id}`}
                            disabled={deletingId === row.item_id}
                            onClick={(e) => handleDeleteWithWallE(row, e.currentTarget)}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards (390px) */}
        <div className="mobile-record-list">
          {visibleItems.length === 0 ? (
            <p style={{ margin: 12, color: "var(--muted)" }}>
              No records yet. Tap <strong>Add new</strong> to enter your first purchase.
            </p>
          ) : (
            visibleItems.map((row) => (
              <article key={row.item_id} className="mobile-record-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span className="id-badge">
                    #{row.item_id} · {row.purchase_date}
                  </span>
                  <strong className="mono">{formatMoney(row.amount)}</strong>
                </div>
                <div style={{ fontWeight: 600 }}>{row.description}</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                  <span className="category-badge">{row.category}</span>
                  <span style={{ fontSize: "0.84rem", color: "var(--muted)" }}>
                    {row.card_used || "Unspecified"}
                  </span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                  <div className="link-pills">
                    {row.url && (
                      <a href={row.url} target="_blank" rel="noreferrer" className="link-pill">
                        <ExternalLink size={12} /> URL
                      </a>
                    )}
                    {row.pdf_image && (
                      <a href={row.pdf_image} target="_blank" rel="noreferrer" className="link-pill">
                        <FileImage size={12} /> Proof
                      </a>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button type="button" className="icon-btn" onClick={() => openEditDrawer(row)}>
                      <Pencil size={14} /> Edit
                    </button>
                    <button
                      type="button"
                      className="icon-btn is-danger"
                      aria-label={`Delete record #${row.item_id}`}
                      onClick={(e) => handleDeleteWithWallE(row, e.currentTarget)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>

        {/* 10,000+ Rows Pagination Footer */}
        <div className="pagination-bar">
          <div className="pagination-left">
            <label htmlFor="rows-per-page">Rows</label>
            <select
              id="rows-per-page"
              className="rows-select"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
            <span className="mono">
              {startIdx.toLocaleString()} - {endIdx.toLocaleString()} of{" "}
              {data.total_count.toLocaleString()}
            </span>
          </div>

          <div className="pagination-right">
            <button
              type="button"
              className="page-btn"
              aria-label="First page"
              disabled={data.page <= 1}
              onClick={() => setPage(1)}
            >
              <ChevronsLeft size={16} />
            </button>
            <button
              type="button"
              className="page-btn"
              aria-label="Previous page"
              disabled={data.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={16} />
            </button>
            <span className="page-indicator">
              {data.page.toLocaleString()} / {data.total_pages.toLocaleString()}
            </span>
            <button
              type="button"
              className="page-btn"
              aria-label="Next page"
              disabled={data.page >= data.total_pages}
              onClick={() => setPage((p) => Math.min(data.total_pages, p + 1))}
            >
              <ChevronRight size={16} />
            </button>
            <button
              type="button"
              className="page-btn"
              aria-label="Last page"
              disabled={data.page >= data.total_pages}
              onClick={() => setPage(data.total_pages)}
            >
              <ChevronsRight size={16} />
            </button>
          </div>
        </div>
      </section>

      {/* Adjustable Side Drawer (Add & Edit Purchase Details) */}
      {drawerOpen && (
        <>
          <div
            className="drawer-backdrop"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside
            className="side-drawer"
            style={{ width: `${drawerWidthPct}vw` }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="side-drawer-title"
          >
            {/* Left Drag Handle */}
            <div
              className={`drawer-resize-handle${isDraggingWidth ? " is-dragging" : ""}`}
              onPointerDown={(e) => {
                e.preventDefault();
                setIsDraggingWidth(true);
              }}
              title="Drag to resize drawer width"
              aria-hidden="true"
            >
              <span className="drawer-resize-pill" />
            </div>

            <div className="drawer-header">
              <div className="drawer-header-top">
                <h2 id="side-drawer-title" className="drawer-title">
                  {drawerMode === "create" ? (
                    <>
                      <Plus size={20} color="#B887FF" aria-hidden="true" />
                      <span>New Purchase Entry</span>
                    </>
                  ) : (
                    <>
                      <Pencil size={18} color="#B887FF" aria-hidden="true" />
                      <span>Edit Entry #{editingId}</span>
                    </>
                  )}
                </h2>

                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close side drawer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Adjustable Width Bar (Compact / Standard / Maximize + Slider) */}
              <div className="drawer-width-bar">
                <span className="mono" style={{ fontSize: "0.78rem", color: "var(--muted)" }}>
                  Width {drawerWidthPct}%
                </span>
                <input
                  type="range"
                  aria-label="Adjust side drawer width"
                  min={32}
                  max={94}
                  value={drawerWidthPct}
                  onChange={(e) => setDrawerWidthPct(Number(e.target.value))}
                  className="drawer-width-slider"
                />
                <button
                  type="button"
                  className={`preset-pill${drawerWidthPct <= 40 ? " is-active" : ""}`}
                  onClick={() => setDrawerWidthPct(36)}
                >
                  <Minimize2 size={12} aria-hidden="true" />
                  <span>Compact</span>
                </button>
                <button
                  type="button"
                  className={`preset-pill${drawerWidthPct > 40 && drawerWidthPct < 75 ? " is-active" : ""}`}
                  onClick={() => setDrawerWidthPct(50)}
                >
                  <Columns2 size={12} aria-hidden="true" />
                  <span>Standard</span>
                </button>
                <button
                  type="button"
                  className={`preset-pill${drawerWidthPct >= 75 ? " is-active" : ""}`}
                  onClick={() => setDrawerWidthPct(90)}
                >
                  <Maximize2 size={12} aria-hidden="true" />
                  <span>Maximize</span>
                </button>
              </div>
            </div>

            <form
              id="drawer-record-form"
              className="drawer-body"
              onSubmit={handleSave}
              noValidate
            >
              <table className="drawer-spec-table">
                <tbody>
                  <tr>
                    <th scope="row">
                      <span className="drawer-th-inner">
                        <Hash size={15} aria-hidden="true" />
                        <span>ID</span>
                      </span>
                    </th>
                    <td>
                      <span className="id-badge">
                        {drawerMode === "create"
                          ? "Auto-generated by SQLite (INTEGER PRIMARY KEY)"
                          : `#${editingId}`}
                      </span>
                    </td>
                  </tr>

                  <tr>
                    <th scope="row">
                      <label htmlFor="drawer-date" className="drawer-th-inner">
                        <Calendar size={15} aria-hidden="true" />
                        <span>Date *</span>
                      </label>
                    </th>
                    <td>
                      <input
                        id="drawer-date"
                        type="date"
                        className="drawer-input mono"
                        value={draft.purchase_date}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, purchase_date: e.target.value }))
                        }
                        required
                      />
                    </td>
                  </tr>

                  <tr>
                    <th scope="row">
                      <label htmlFor="drawer-desc" className="drawer-th-inner">
                        <FileText size={15} aria-hidden="true" />
                        <span>Description *</span>
                      </label>
                    </th>
                    <td>
                      <textarea
                        id="drawer-desc"
                        className="drawer-textarea"
                        placeholder="e.g. Mac Studio M4 Workstation · Apple Business Invoice #9912"
                        value={draft.description}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, description: e.target.value }))
                        }
                        required
                      />
                    </td>
                  </tr>

                  <tr>
                    <th scope="row">
                      <label htmlFor="drawer-category" className="drawer-th-inner">
                        <Tag size={15} aria-hidden="true" />
                        <span>Category</span>
                      </label>
                    </th>
                    <td>
                      <select
                        id="drawer-category"
                        className="drawer-select"
                        value={draft.category}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, category: e.target.value }))
                        }
                      >
                        {categories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>

                  <tr>
                    <th scope="row">
                      <label htmlFor="drawer-amount" className="drawer-th-inner">
                        <DollarSign size={15} aria-hidden="true" />
                        <span>Amount (USD)</span>
                      </label>
                    </th>
                    <td>
                      <input
                        id="drawer-amount"
                        type="number"
                        min="0"
                        step="0.01"
                        className="drawer-input mono"
                        placeholder="0.00"
                        value={amountStr}
                        onChange={(e) => setAmountStr(e.target.value)}
                      />
                    </td>
                  </tr>

                  <tr>
                    <th scope="row">
                      <label htmlFor="drawer-card" className="drawer-th-inner">
                        <CreditCard size={15} aria-hidden="true" />
                        <span>Card Used</span>
                      </label>
                    </th>
                    <td>
                      <select
                        id="drawer-card"
                        className="drawer-select"
                        value={draft.card_used}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, card_used: e.target.value }))
                        }
                      >
                        {cards.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>

                  <tr>
                    <th scope="row">
                      <label htmlFor="drawer-url" className="drawer-th-inner">
                        <Link2 size={15} aria-hidden="true" />
                        <span>URL</span>
                      </label>
                    </th>
                    <td>
                      <div style={{ display: "flex", gap: 8 }}>
                        <input
                          id="drawer-url"
                          type="url"
                          className="drawer-input"
                          placeholder="https://vendor.example.com/order/..."
                          value={draft.url}
                          onChange={(e) =>
                            setDraft((prev) => ({ ...prev, url: e.target.value }))
                          }
                        />
                        {draft.url && (
                          <a
                            href={draft.url}
                            target="_blank"
                            rel="noreferrer"
                            className="icon-btn"
                            title="Open URL"
                          >
                            <ExternalLink size={16} />
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>

                  <tr>
                    <th scope="row">
                      <label htmlFor="drawer-pdf-image" className="drawer-th-inner">
                        <FileImage size={15} aria-hidden="true" />
                        <span>PDF / Image</span>
                      </label>
                    </th>
                    <td>
                      <div className="upload-zone">
                        <input
                          id="drawer-pdf-image"
                          type="text"
                          className="drawer-input mono"
                          placeholder="Upload a receipt PDF/image below or paste file URL"
                          value={draft.pdf_image}
                          onChange={(e) =>
                            setDraft((prev) => ({ ...prev, pdf_image: e.target.value }))
                          }
                        />
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                          <label className="btn-ghost btn-sm" style={{ cursor: "pointer" }}>
                            <span>
                              <Upload size={15} aria-hidden="true" />
                              {uploading ? "Uploading..." : "Upload PDF / Image"}
                            </span>
                            <input
                              type="file"
                              accept="image/*,.pdf"
                              className="upload-input-sr"
                              onChange={handleFileUpload}
                            />
                          </label>
                          {draft.pdf_image && (
                            <button
                              type="button"
                              className="chip-btn"
                              onClick={() => setDraft((prev) => ({ ...prev, pdf_image: "" }))}
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        {isImageLikeUrl(draft.pdf_image) && (
                          <img
                            src={draft.pdf_image}
                            alt="Uploaded receipt preview"
                            className="upload-preview-thumb"
                          />
                        )}
                        {isPdfLikeUrl(draft.pdf_image) && (
                          <a
                            href={draft.pdf_image}
                            target="_blank"
                            rel="noreferrer"
                            className="link-pill"
                            style={{ alignSelf: "flex-start" }}
                          >
                            <FileText size={14} /> Open Attached PDF
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </form>

            <div className="drawer-footer">
              <div>
                {drawerMode === "edit" && editingId !== null && (
                  <button
                    type="button"
                    className="btn-danger btn-sm"
                    onClick={(e) => {
                      const targetRow = data.items.find((r) => r.item_id === editingId);
                      if (targetRow) handleDeleteWithWallE(targetRow, e.currentTarget);
                    }}
                  >
                    <span>
                      <Trash2 size={15} aria-hidden="true" />
                      Delete
                    </span>
                  </button>
                )}
              </div>

              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => setDrawerOpen(false)}
                >
                  <span>Cancel</span>
                </button>
                <button
                  type="submit"
                  form="drawer-record-form"
                  className="btn-accent btn-sm"
                  disabled={saving}
                >
                  <span>
                    <Check size={16} aria-hidden="true" />
                    {saving
                      ? "Saving..."
                      : drawerMode === "create"
                        ? "Save Entry"
                        : "Save Changes"}
                  </span>
                </button>
              </div>
            </div>
          </aside>
        </>
      )}

      {/* Miniature Interactive WALL-E (Bottom-Left) + EVE Compactor */}
      <WallECompactor
        ref={walleRef}
        pendingCubes={pendingTrash}
        onRestore={handleRestoreFromWallE}
        onConfirmDelete={handleConfirmPermanentDelete}
      />
    </div>
  );
}
