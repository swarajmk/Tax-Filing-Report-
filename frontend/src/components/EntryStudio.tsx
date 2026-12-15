"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import {
  buildExportUrl,
  createPurchase,
  fetchPurchases,
  fetchStats,
  formatMoney,
  isImageLikeUrl,
  uploadAttachment,
} from "@/lib/api";
import { prefersReducedMotion, usePageMotion } from "@/lib/motion";
import type { LedgerStats, Purchase, PurchaseInput } from "@/lib/types";

const CARD_SUGGESTIONS = [
  "Amex Business Gold ••4012",
  "Chase Ink Business ••8810",
  "Mercury Corporate ••1104",
  "Capital One Spark ••5529",
];

const CATEGORY_OPTIONS = [
  "General Business Expense",
  "Computer Hardware",
  "Software & SaaS",
  "Cloud Infrastructure",
  "Office & Supplies",
  "Professional Services",
  "Travel & Meals",
  "Marketing & Data",
];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

const INITIAL_FORM = (): PurchaseInput => ({
  date: todayIso(),
  item_number: "",
  bill_of_purchase: "",
  vendor: "",
  category: "General Business Expense",
  amount: 0,
  currency: "USD",
  card_used: "",
  product_image_or_url: "",
  product_link: "",
  bill_link: "",
  notes: "",
});

export function EntryStudio() {
  const scopeRef = usePageMotion([]);
  const stampRef = useRef<HTMLSpanElement | null>(null);

  const [form, setForm] = useState<PurchaseInput>(INITIAL_FORM);
  const [amountText, setAmountText] = useState<string>("");
  const [recent, setRecent] = useState<Purchase[]>([]);
  const [stats, setStats] = useState<LedgerStats | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingField, setUploadingField] = useState<"product" | "bill" | null>(null);
  const [committedStamp, setCommittedStamp] = useState(false);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const loadWorkspaceData = useCallback(async () => {
    try {
      const [statsRes, listRes] = await Promise.all([fetchStats(), fetchPurchases()]);
      setStats(statsRes);
      setRecent(listRes.items.slice(0, 5));
    } catch {
      // Initial empty or offline backend handled gracefully
    }
  }, []);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  function updateField<K extends keyof PurchaseInput>(key: K, value: PurchaseInput[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setCommittedStamp(false);
  }

  async function handleFileUpload(
    event: React.ChangeEvent<HTMLInputElement>,
    target: "product" | "bill",
  ) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingField(target);
    setNotice(null);
    try {
      const res = await uploadAttachment(file);
      if (target === "product") {
        setForm((prev) => ({ ...prev, product_image_or_url: res.url }));
      } else {
        setForm((prev) => ({ ...prev, bill_link: res.url }));
      }
      setNotice({
        kind: "success",
        text: `Attached ${file.name} locally at ${res.local_path}`,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Upload failed",
      });
    } finally {
      setUploadingField(null);
      event.target.value = "";
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setNotice(null);

    if (!form.date || !form.item_number.trim() || !form.bill_of_purchase.trim() || !form.card_used.trim()) {
      setNotice({
        kind: "error",
        text: "Please complete Date, Item Number, Bill of Purchase, and Card Used.",
      });
      return;
    }

    const parsedAmount = Number.parseFloat(amountText || "0");
    if (Number.isNaN(parsedAmount) || parsedAmount < 0) {
      setNotice({
        kind: "error",
        text: "Amount must be zero or a positive dollar figure.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const created = await createPurchase({
        ...form,
        amount: parsedAmount,
      });

      setCommittedStamp(true);
      if (stampRef.current && !prefersReducedMotion()) {
        gsap.fromTo(
          stampRef.current,
          { scale: 1.25, opacity: 0.4 },
          { scale: 1, opacity: 1, duration: 0.42, ease: "back.out(2)" },
        );
      }

      setNotice({
        kind: "success",
        text: `Saved entry #${created.id} (${created.item_number}) into SQLite.`,
      });

      setForm({
        ...INITIAL_FORM(),
        date: form.date,
        card_used: form.card_used,
      });
      setAmountText("");
      await loadWorkspaceData();
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Could not save purchase",
      });
    } finally {
      setSubmitting(false);
    }
  }

  const previewImageSrc = isImageLikeUrl(form.product_image_or_url)
    ? form.product_image_or_url
    : "";
  const effectiveProductLink =
    form.product_link.trim() ||
    (form.product_image_or_url.trim().startsWith("http")
      ? form.product_image_or_url.trim()
      : form.product_image_or_url.trim());
  const previewAmount = Number.parseFloat(amountText || "0") || 0;

  return (
    <div ref={scopeRef}>
      {/* Hero Masthead */}
      <section className="hero-band">
        <div className="container hero-grid">
          <div data-intro>
            <p className="hero-eyebrow">FintechDataLLC · Local Tax Filing Dossier</p>
            <h1 className="hero-title">
              Corporate purchase ledger, <em>unhurried.</em>
            </h1>
            <p className="hero-subtitle">
              Record bills, item numbers, cards used, and product links with generous room to type.
              Every entry saves directly to your local SQLite table and compiles into CSV, Excel,
              and Markdown tax reports.
            </p>
          </div>

          <div className="hero-aside" data-intro>
            <div className="seal-wrap">
              <svg
                className="seal-svg"
                viewBox="0 0 100 100"
                aria-hidden="true"
                data-seal-ring
              >
                <defs>
                  <path
                    id="sealCirclePath"
                    d="M 50, 50 m -36, 0 a 36,36 0 1,1 72,0 a 36,36 0 1,1 -72,0"
                  />
                </defs>
                <circle
                  cx="50"
                  cy="50"
                  r="45"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle cx="50" cy="50" r="24" fill="none" stroke="currentColor" strokeWidth="1" />
                <text fontSize="7.4" letterSpacing="2.1" fill="currentColor">
                  <textPath href="#sealCirclePath">
                    FINTECHDATALLC · SQLITE TAX FOLIO ·
                  </textPath>
                </text>
              </svg>
              <div>
                <p className="hero-eyebrow" style={{ marginBottom: 4 }}>
                  Workspace Database
                </p>
                <p className="mono" style={{ margin: 0, fontSize: "0.86rem" }}>
                  data/fintechdata_tax.db
                </p>
              </div>
            </div>

            <div className="telemetry-strip" aria-label="Ledger summary">
              <div className="telemetry-cell">
                <span className="telemetry-label">Entries</span>
                <span className="telemetry-value">{stats ? stats.total_entries : "0"}</span>
              </div>
              <div className="telemetry-cell">
                <span className="telemetry-label">Total Logged</span>
                <span className="telemetry-value">
                  {stats ? formatMoney(stats.total_amount) : "$0.00"}
                </span>
              </div>
              <div className="telemetry-cell">
                <span className="telemetry-label">Linked Proofs</span>
                <span className="telemetry-value">{stats ? stats.linked_entries : "0"}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Entry Studio */}
      <section className="studio-section">
        <div className="container studio-grid">
          <form className="folio-sheet" onSubmit={handleSubmit} data-intro noValidate>
            <div className="sheet-header">
              <h2 className="sheet-title">New Purchase Entry</h2>
              <p className="sheet-note">Spacious ledger form · Saves to SQLite</p>
            </div>

            {notice && (
              <div
                className={`notice-banner ${notice.kind === "success" ? "is-success" : "is-error"}`}
                role="status"
                style={{ marginBottom: 28 }}
              >
                <span>{notice.text}</span>
                {notice.kind === "success" && (
                  <Link href="/ledger" className="inline-link">
                    Open SQLite Ledger
                  </Link>
                )}
              </div>
            )}

            <div className="form-stack">
              {/* Row 1: Date & Item Number */}
              <div className="form-row-2">
                <div className="field">
                  <div className="field-head">
                    <label htmlFor="entry-date" className="field-label">
                      Purchase Date *
                    </label>
                    <button
                      type="button"
                      className="chip-btn"
                      onClick={() => updateField("date", todayIso())}
                    >
                      Today
                    </button>
                  </div>
                  <input
                    id="entry-date"
                    name="date"
                    type="date"
                    className="input-control mono"
                    value={form.date}
                    onChange={(e) => updateField("date", e.target.value)}
                    required
                  />
                </div>

                <div className="field">
                  <div className="field-head">
                    <label htmlFor="entry-item-number" className="field-label">
                      Item Number *
                    </label>
                    <span className="field-hint">SKU, invoice line, or asset ID</span>
                  </div>
                  <input
                    id="entry-item-number"
                    name="item_number"
                    type="text"
                    className="input-control mono"
                    placeholder="e.g. FD-2026-042"
                    value={form.item_number}
                    onChange={(e) => updateField("item_number", e.target.value)}
                    required
                  />
                </div>
              </div>

              {/* Row 2: Bill of Purchase */}
              <div className="field">
                <div className="field-head">
                  <label htmlFor="entry-bill" className="field-label">
                    Bill of Purchase *
                  </label>
                  <span className="field-hint">Clear description or invoice title for tax filing</span>
                </div>
                <input
                  id="entry-bill"
                  name="bill_of_purchase"
                  type="text"
                  className="input-control"
                  placeholder="e.g. Mac Studio M4 Workstation · Invoice #9912"
                  value={form.bill_of_purchase}
                  onChange={(e) => updateField("bill_of_purchase", e.target.value)}
                  required
                />
              </div>

              {/* Row 3: Amount, Vendor, Category */}
              <div className="form-row-3">
                <div className="field">
                  <div className="field-head">
                    <label htmlFor="entry-amount" className="field-label">
                      Amount (USD)
                    </label>
                    <span className="field-hint">Total paid</span>
                  </div>
                  <input
                    id="entry-amount"
                    name="amount"
                    type="number"
                    min="0"
                    step="0.01"
                    className="input-control mono"
                    placeholder="0.00"
                    value={amountText}
                    onChange={(e) => {
                      setAmountText(e.target.value);
                      setCommittedStamp(false);
                    }}
                  />
                </div>

                <div className="field">
                  <div className="field-head">
                    <label htmlFor="entry-vendor" className="field-label">
                      Vendor
                    </label>
                    <span className="field-hint">Merchant name</span>
                  </div>
                  <input
                    id="entry-vendor"
                    name="vendor"
                    type="text"
                    className="input-control"
                    placeholder="e.g. Apple Business, AWS"
                    value={form.vendor}
                    onChange={(e) => updateField("vendor", e.target.value)}
                  />
                </div>

                <div className="field">
                  <div className="field-head">
                    <label htmlFor="entry-category" className="field-label">
                      Tax Category
                    </label>
                  </div>
                  <select
                    id="entry-category"
                    name="category"
                    className="select-control"
                    value={form.category}
                    onChange={(e) => updateField("category", e.target.value)}
                  >
                    {CATEGORY_OPTIONS.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 4: Card Used */}
              <div className="field">
                <div className="field-head">
                  <label htmlFor="entry-card" className="field-label">
                    Card Used *
                  </label>
                  <span className="field-hint">Corporate card or account</span>
                </div>
                <input
                  id="entry-card"
                  name="card_used"
                  type="text"
                  className="input-control"
                  placeholder="e.g. Amex Business Gold ••4012"
                  value={form.card_used}
                  onChange={(e) => updateField("card_used", e.target.value)}
                  required
                />
                <div className="chip-row" aria-label="Quick card presets">
                  {CARD_SUGGESTIONS.map((card) => (
                    <button
                      key={card}
                      type="button"
                      className="chip-btn"
                      onClick={() => updateField("card_used", card)}
                    >
                      {card}
                    </button>
                  ))}
                </div>
              </div>

              {/* Row 5: Product Image or URL */}
              <div className="field">
                <div className="field-head">
                  <label htmlFor="entry-product-media" className="field-label">
                    Product Image or URL
                  </label>
                  <span className="field-hint">Paste an image/product URL or upload a local photo</span>
                </div>
                <div className="media-well">
                  <input
                    id="entry-product-media"
                    name="product_image_or_url"
                    type="text"
                    className="input-control"
                    placeholder="https://store.example.com/item or upload an image below"
                    value={form.product_image_or_url}
                    onChange={(e) => updateField("product_image_or_url", e.target.value)}
                  />
                  <div className="media-actions">
                    <label className="upload-label">
                      <span>
                        {uploadingField === "product"
                          ? "Uploading image..."
                          : "Upload Product Image"}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="upload-input-sr"
                        onChange={(e) => handleFileUpload(e, "product")}
                      />
                    </label>
                    {form.product_image_or_url && (
                      <button
                        type="button"
                        className="chip-btn"
                        onClick={() => updateField("product_image_or_url", "")}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Row 6: Optional Explicit Bill Link + Product Reference Link */}
              <div className="form-row-2">
                <div className="field">
                  <div className="field-head">
                    <label htmlFor="entry-bill-link" className="field-label">
                      Bill / Receipt Link or Upload
                    </label>
                    <span className="field-hint">Linked in .md &amp; Excel</span>
                  </div>
                  <div className="media-well">
                    <input
                      id="entry-bill-link"
                      name="bill_link"
                      type="text"
                      className="input-control"
                      placeholder="https://billing.vendor.com/... or upload PDF/image"
                      value={form.bill_link}
                      onChange={(e) => updateField("bill_link", e.target.value)}
                    />
                    <div className="media-actions">
                      <label className="upload-label">
                        <span>
                          {uploadingField === "bill"
                            ? "Uploading receipt..."
                            : "Upload Bill PDF / Photo"}
                        </span>
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          className="upload-input-sr"
                          onChange={(e) => handleFileUpload(e, "bill")}
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <div className="field">
                  <div className="field-head">
                    <label htmlFor="entry-product-link" className="field-label">
                      Product Reference URL
                    </label>
                    <span className="field-hint">Optional store/order page link</span>
                  </div>
                  <input
                    id="entry-product-link"
                    name="product_link"
                    type="url"
                    className="input-control"
                    placeholder="https://amazon.com/dp/... (optional if URL above)"
                    value={form.product_link}
                    onChange={(e) => updateField("product_link", e.target.value)}
                  />
                  <label
                    htmlFor="entry-notes"
                    className="field-label"
                    style={{ marginTop: 12 }}
                  >
                    Audit Notes
                  </label>
                  <textarea
                    id="entry-notes"
                    name="notes"
                    className="textarea-control"
                    placeholder="Business purpose, warranty ref, or tax preparer note..."
                    value={form.notes}
                    onChange={(e) => updateField("notes", e.target.value)}
                  />
                </div>
              </div>

              {/* Submit */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center" }}>
                <button type="submit" className="btn-accent" disabled={submitting}>
                  <span>{submitting ? "Saving to SQLite..." : "Save Entry to SQLite Ledger"}</span>
                </button>
                <Link href="/reports" className="btn-ghost">
                  <span>Compile .md Tax Report</span>
                </Link>
              </div>
            </div>
          </form>

          {/* Sticky Live Proof Card */}
          <aside className="proof-card" aria-label="Live audit proof preview" data-intro>
            <div className="proof-top">
              <span className="proof-kicker">Live Audit Proof</span>
              <span
                ref={stampRef}
                className={`proof-stamp${committedStamp ? " is-committed" : ""}`}
              >
                {committedStamp ? "Stamped · Saved" : "Draft Folio"}
              </span>
            </div>

            <div className="proof-media-box">
              {previewImageSrc ? (
                <img src={previewImageSrc} alt="Product proof preview" />
              ) : (
                <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.92rem" }}>
                  Product image or URL preview appears here when attached.
                </p>
              )}
            </div>

            <dl className="proof-meta-list">
              <div className="proof-meta-row">
                <dt>Date</dt>
                <dd className="mono">{form.date || "Not set"}</dd>
              </div>
              <div className="proof-meta-row">
                <dt>Item Number</dt>
                <dd className="mono">{form.item_number || "Pending"}</dd>
              </div>
              <div className="proof-meta-row">
                <dt>Bill of Purchase</dt>
                <dd>{form.bill_of_purchase || "Pending"}</dd>
              </div>
              <div className="proof-meta-row">
                <dt>Amount</dt>
                <dd className="tabular">{formatMoney(previewAmount)}</dd>
              </div>
              <div className="proof-meta-row">
                <dt>Card Used</dt>
                <dd>{form.card_used || "Pending"}</dd>
              </div>
            </dl>

            <div className="proof-links-box">
              <span className="proof-kicker">Links Carried to .MD &amp; Excel</span>
              {form.bill_link ? (
                <a
                  href={form.bill_link}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-link"
                >
                  Bill link: {form.bill_link}
                </a>
              ) : (
                <span style={{ color: "var(--muted)", fontSize: "0.88rem" }}>
                  No bill link attached yet.
                </span>
              )}
              {effectiveProductLink ? (
                <a
                  href={effectiveProductLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-link"
                >
                  Product link: {effectiveProductLink}
                </a>
              ) : (
                <span style={{ color: "var(--muted)", fontSize: "0.88rem" }}>
                  No product link attached yet.
                </span>
              )}
            </div>
          </aside>
        </div>
      </section>

      {/* Recent SQLite Entries & Quick Exports */}
      <section className="section-block" data-reveal>
        <div className="container">
          <div className="section-head">
            <div>
              <h2 className="section-title">Recent SQLite Entries</h2>
              <p className="section-sub">
                Latest tabular records stored in your local database with clickable proof links.
              </p>
            </div>
            <div className="toolbar-actions">
              <a href={buildExportUrl("csv")} className="btn-ghost btn-sm">
                <span>Export CSV</span>
              </a>
              <a href={buildExportUrl("xlsx")} className="btn-ghost btn-sm">
                <span>Export Excel (.xlsx)</span>
              </a>
              <Link href="/ledger" className="btn-primary btn-sm">
                <span>Open Full Ledger</span>
              </Link>
            </div>
          </div>

          {recent.length === 0 ? (
            <div className="folio-sheet" style={{ padding: "32px" }}>
              <p style={{ margin: 0, color: "var(--muted)" }}>
                Your SQLite ledger is ready. Add your first FintechDataLLC purchase above to see
                tabular rows, CSV/Excel exports, and dated Markdown tax reports.
              </p>
            </div>
          ) : (
            <>
              <div className="table-wrap desktop-table-only">
                <table className="ledger-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Item No.</th>
                      <th>Bill of Purchase</th>
                      <th>Card Used</th>
                      <th>Amount</th>
                      <th>Proof &amp; Links</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recent.map((row) => {
                      const prodHref = row.product_link || row.product_image_or_url;
                      return (
                        <tr key={row.id}>
                          <td className="mono">{row.date}</td>
                          <td className="mono">{row.item_number}</td>
                          <td>
                            <strong>{row.bill_of_purchase}</strong>
                            {row.vendor && (
                              <div style={{ fontSize: "0.85rem", color: "var(--muted)" }}>
                                {row.vendor} · {row.category}
                              </div>
                            )}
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
                                  Bill
                                </a>
                              )}
                              {prodHref && (
                                <a
                                  href={prodHref}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="link-pill"
                                >
                                  Product
                                </a>
                              )}
                              {!row.bill_link && !prodHref && (
                                <span style={{ color: "var(--muted)", fontSize: "0.86rem" }}>
                                  No links
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mobile-ledger-list">
                {recent.map((row) => {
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
                      </div>
                      <div style={{ fontSize: "0.9rem", color: "var(--muted)" }}>
                        Card: {row.card_used}
                      </div>
                      <div className="link-pills">
                        {row.bill_link && (
                          <a href={row.bill_link} target="_blank" rel="noreferrer" className="link-pill">
                            Bill Link
                          </a>
                        )}
                        {prodHref && (
                          <a href={prodHref} target="_blank" rel="noreferrer" className="link-pill">
                            Product Link
                          </a>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
