"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  buildExportUrl,
  deletePurchase,
  fetchPurchases,
  fetchStats,
  formatMoney,
  isImageLikeUrl,
  updatePurchase,
} from "@/lib/api";
import { usePageMotion } from "@/lib/motion";
import type { LedgerStats, Purchase } from "@/lib/types";

export function LedgerWorkspace() {
  const scopeRef = usePageMotion([]);

  const [items, setItems] = useState<Purchase[]>([]);
  const [stats, setStats] = useState<LedgerStats | null>(null);
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [cardFilter, setCardFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Purchase | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const loadLedger = useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, statsRes] = await Promise.all([
        fetchPurchases({
          search: search || undefined,
          start_date: startDate || undefined,
          end_date: endDate || undefined,
          card_used: cardFilter || undefined,
        }),
        fetchStats({
          start_date: startDate || undefined,
          end_date: endDate || undefined,
        }),
      ]);
      setItems(listRes.items);
      setStats(statsRes);
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to load SQLite ledger",
      });
    } finally {
      setLoading(false);
    }
  }, [search, startDate, endDate, cardFilter]);

  useEffect(() => {
    loadLedger();
  }, [loadLedger]);

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);
    setNotice(null);
    try {
      await updatePurchase(editing.id, {
        date: editing.date,
        item_number: editing.item_number,
        bill_of_purchase: editing.bill_of_purchase,
        vendor: editing.vendor,
        category: editing.category,
        amount: Number(editing.amount || 0),
        card_used: editing.card_used,
        product_image_or_url: editing.product_image_or_url,
        product_link: editing.product_link,
        bill_link: editing.bill_link,
        notes: editing.notes,
      });
      setEditing(null);
      setNotice({ kind: "success", text: `Updated SQLite entry #${editing.id}.` });
      await loadLedger();
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to update record",
      });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(id: number, itemNumber: string) {
    setNotice(null);
    try {
      await deletePurchase(id);
      setNotice({ kind: "success", text: `Deleted entry ${itemNumber} from SQLite.` });
      await loadLedger();
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Could not delete entry",
      });
    }
  }

  const filteredTotal = items.reduce((acc, r) => acc + Number(r.amount || 0), 0);

  return (
    <div ref={scopeRef}>
      <section className="hero-band">
        <div className="container hero-grid">
          <div data-intro>
            <p className="hero-eyebrow">SQLite Tabular Database · Export &amp; Audit</p>
            <h1 className="hero-title">
              Tabular <em>ledger.</em>
            </h1>
            <p className="hero-subtitle">
              Inspect every column stored in your local SQLite table, verify attached bill and
              product links, and export directly to CSV or Excel (.xlsx) with clickable hyperlinks.
            </p>
          </div>

          <div className="hero-aside" data-intro>
            <div className="telemetry-strip">
              <div className="telemetry-cell">
                <span className="telemetry-label">Filtered Rows</span>
                <span className="telemetry-value">{items.length}</span>
              </div>
              <div className="telemetry-cell">
                <span className="telemetry-label">Filtered Total</span>
                <span className="telemetry-value">{formatMoney(filteredTotal)}</span>
              </div>
              <div className="telemetry-cell">
                <span className="telemetry-label">Cards Used</span>
                <span className="telemetry-value">{stats ? stats.unique_cards.length : 0}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section-block">
        <div className="container">
          {notice && (
            <div
              className={`notice-banner ${notice.kind === "success" ? "is-success" : "is-error"}`}
              role="status"
              style={{ marginBottom: 24 }}
            >
              <span>{notice.text}</span>
            </div>
          )}

          {/* Filter & Export Toolbar */}
          <div className="toolbar-bar" data-intro>
            <div className="toolbar-group" style={{ flex: 1.5 }}>
              <label htmlFor="ledger-search" className="toolbar-label">
                Search item, bill, vendor, card
              </label>
              <input
                id="ledger-search"
                type="search"
                className="toolbar-input"
                placeholder="Search SQLite rows..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="toolbar-group">
              <label htmlFor="ledger-start" className="toolbar-label">
                From Date
              </label>
              <input
                id="ledger-start"
                type="date"
                className="toolbar-input mono"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>

            <div className="toolbar-group">
              <label htmlFor="ledger-end" className="toolbar-label">
                To Date
              </label>
              <input
                id="ledger-end"
                type="date"
                className="toolbar-input mono"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>

            <div className="toolbar-group">
              <label htmlFor="ledger-card" className="toolbar-label">
                Card Filter
              </label>
              <select
                id="ledger-card"
                className="toolbar-input"
                value={cardFilter}
                onChange={(e) => setCardFilter(e.target.value)}
              >
                <option value="">All cards</option>
                {(stats?.unique_cards || []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="toolbar-actions">
              <a
                href={buildExportUrl("csv", {
                  start_date: startDate || undefined,
                  end_date: endDate || undefined,
                  search: search || undefined,
                })}
                className="btn-primary btn-sm"
              >
                <span>Export CSV</span>
              </a>
              <a
                href={buildExportUrl("xlsx", {
                  start_date: startDate || undefined,
                  end_date: endDate || undefined,
                  search: search || undefined,
                })}
                className="btn-accent btn-sm"
              >
                <span>Export Excel (.xlsx)</span>
              </a>
              <Link href="/" className="btn-ghost btn-sm">
                <span>Add Entry</span>
              </Link>
            </div>
          </div>

          {/* Desktop SQLite Tabular Table */}
          {loading ? (
            <div className="folio-sheet" style={{ padding: 32 }}>
              <p style={{ margin: 0, color: "var(--muted)" }}>Loading SQLite rows...</p>
            </div>
          ) : items.length === 0 ? (
            <div className="folio-sheet" style={{ padding: 36 }}>
              <p style={{ margin: "0 0 16px", color: "var(--muted)" }}>
                No SQLite entries match the current filter.
              </p>
              <Link href="/" className="btn-primary btn-sm">
                <span>Record a Purchase</span>
              </Link>
            </div>
          ) : (
            <>
              <div className="table-wrap desktop-table-only">
                <table className="ledger-table">
                  <thead>
                    <tr>
                      <th>Proof</th>
                      <th>Date</th>
                      <th>Item Number</th>
                      <th>Bill of Purchase</th>
                      <th>Card Used</th>
                      <th>Amount</th>
                      <th>Linked URLs / Files</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((row) => {
                      const prodHref = row.product_link || row.product_image_or_url;
                      const showThumb = isImageLikeUrl(row.product_image_or_url);
                      return (
                        <tr key={row.id}>
                          <td>
                            {showThumb ? (
                              <img
                                src={row.product_image_or_url}
                                alt={`Product ${row.item_number}`}
                                className="row-thumb"
                              />
                            ) : (
                              <div
                                className="row-thumb"
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  fontSize: "0.72rem",
                                  color: "var(--muted)",
                                }}
                              >
                                Item
                              </div>
                            )}
                          </td>
                          <td className="mono">{row.date}</td>
                          <td className="mono">{row.item_number}</td>
                          <td>
                            <strong>{row.bill_of_purchase}</strong>
                            <div style={{ fontSize: "0.84rem", color: "var(--muted)" }}>
                              {[row.vendor, row.category].filter(Boolean).join(" · ")}
                            </div>
                          </td>
                          <td>{row.card_used}</td>
                          <td className="tabular">{formatMoney(row.amount, row.currency)}</td>
                          <td>
                            <div className="link-pills">
                              {row.bill_link && (
                                <a
                                  href={row.bill_link}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="link-pill"
                                >
                                  Open Bill
                                </a>
                              )}
                              {prodHref && (
                                <a
                                  href={prodHref}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="link-pill"
                                >
                                  Open Product
                                </a>
                              )}
                              {!row.bill_link && !prodHref && (
                                <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
                                  None
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <div className="link-pills">
                              <button
                                type="button"
                                className="chip-btn"
                                onClick={() => setEditing({ ...row })}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="chip-btn"
                                onClick={() => handleDelete(row.id, row.item_number)}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mobile-ledger-list">
                {items.map((row) => {
                  const prodHref = row.product_link || row.product_image_or_url;
                  return (
                    <article key={row.id} className="mobile-ledger-card">
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                        <span className="mono">{row.date}</span>
                        <strong className="tabular">{formatMoney(row.amount, row.currency)}</strong>
                      </div>
                      <div>
                        <div className="mono" style={{ fontSize: "0.82rem", color: "var(--muted)" }}>
                          {row.item_number}
                        </div>
                        <strong>{row.bill_of_purchase}</strong>
                        <div style={{ fontSize: "0.86rem", color: "var(--muted)" }}>
                          {row.card_used}
                        </div>
                      </div>
                      <div className="link-pills">
                        {row.bill_link && (
                          <a href={row.bill_link} target="_blank" rel="noreferrer" className="link-pill">
                            Open Bill
                          </a>
                        )}
                        {prodHref && (
                          <a href={prodHref} target="_blank" rel="noreferrer" className="link-pill">
                            Open Product
                          </a>
                        )}
                        <button
                          type="button"
                          className="chip-btn"
                          onClick={() => setEditing({ ...row })}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="chip-btn"
                          onClick={() => handleDelete(row.id, row.item_number)}
                        >
                          Delete
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </section>

      {/* Edit Modal */}
      {editing && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="edit-modal-title">
          <div className="modal-panel">
            <div className="sheet-header">
              <h2 id="edit-modal-title" className="sheet-title">
                Edit Record #{editing.id}
              </h2>
              <button type="button" className="chip-btn" onClick={() => setEditing(null)}>
                Close
              </button>
            </div>

            <form className="form-stack" onSubmit={handleSaveEdit}>
              <div className="form-row-2">
                <div className="field">
                  <label htmlFor="edit-date" className="field-label">
                    Date
                  </label>
                  <input
                    id="edit-date"
                    type="date"
                    className="input-control mono"
                    value={editing.date}
                    onChange={(e) => setEditing({ ...editing, date: e.target.value })}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="edit-item" className="field-label">
                    Item Number
                  </label>
                  <input
                    id="edit-item"
                    type="text"
                    className="input-control mono"
                    value={editing.item_number}
                    onChange={(e) => setEditing({ ...editing, item_number: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="edit-bill" className="field-label">
                  Bill of Purchase
                </label>
                <input
                  id="edit-bill"
                  type="text"
                  className="input-control"
                  value={editing.bill_of_purchase}
                  onChange={(e) => setEditing({ ...editing, bill_of_purchase: e.target.value })}
                  required
                />
              </div>

              <div className="form-row-2">
                <div className="field">
                  <label htmlFor="edit-amount" className="field-label">
                    Amount (USD)
                  </label>
                  <input
                    id="edit-amount"
                    type="number"
                    min="0"
                    step="0.01"
                    className="input-control mono"
                    value={editing.amount}
                    onChange={(e) =>
                      setEditing({ ...editing, amount: Number.parseFloat(e.target.value) || 0 })
                    }
                  />
                </div>
                <div className="field">
                  <label htmlFor="edit-card" className="field-label">
                    Card Used
                  </label>
                  <input
                    id="edit-card"
                    type="text"
                    className="input-control"
                    value={editing.card_used}
                    onChange={(e) => setEditing({ ...editing, card_used: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="edit-bill-link" className="field-label">
                  Bill Link / File Path
                </label>
                <input
                  id="edit-bill-link"
                  type="text"
                  className="input-control"
                  value={editing.bill_link}
                  onChange={(e) => setEditing({ ...editing, bill_link: e.target.value })}
                />
              </div>

              <div className="field">
                <label htmlFor="edit-product-media" className="field-label">
                  Product Image or URL
                </label>
                <input
                  id="edit-product-media"
                  type="text"
                  className="input-control"
                  value={editing.product_image_or_url}
                  onChange={(e) =>
                    setEditing({ ...editing, product_image_or_url: e.target.value })
                  }
                />
              </div>

              <div className="field">
                <label htmlFor="edit-product-link" className="field-label">
                  Product Reference URL
                </label>
                <input
                  id="edit-product-link"
                  type="text"
                  className="input-control"
                  value={editing.product_link}
                  onChange={(e) => setEditing({ ...editing, product_link: e.target.value })}
                />
              </div>

              <div style={{ display: "flex", gap: 14, justifyContent: "flex-end" }}>
                <button type="button" className="btn-ghost btn-sm" onClick={() => setEditing(null)}>
                  <span>Cancel</span>
                </button>
                <button type="submit" className="btn-accent btn-sm" disabled={savingEdit}>
                  <span>{savingEdit ? "Saving..." : "Save Changes"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
