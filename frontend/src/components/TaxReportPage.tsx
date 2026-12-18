"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  Download,
  ExternalLink,
  FileImage,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Sparkles,
  Table2,
} from "lucide-react";
import {
  buildExportUrl,
  fetchRecords,
  fetchReportContent,
  fetchReports,
  fetchStats,
  formatMoney,
  generateReport,
  isPdfLikeUrl,
} from "@/lib/api";
import { usePageMotion } from "@/lib/motion";
import type {
  GeneratedReport,
  LedgerStats,
  SavedReportMeta,
  TaxRecord,
} from "@/lib/types";

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const tokenRegex = /(\[[^\]]+\]\([^)]+\)|`[^`]+`|\*\*[^*]+\*\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) parts.push(text.slice(lastIndex, match.index));
    const token = match[0];
    if (token.startsWith("[")) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        const [, label, rawHref] = linkMatch;
        const href = rawHref.startsWith("./uploads/")
          ? `/api/uploads/${rawHref.slice("./uploads/".length)}`
          : rawHref;
        parts.push(
          <a key={match.index} href={href} target="_blank" rel="noreferrer" className="inline-link">
            {label}
          </a>,
        );
      } else {
        parts.push(token);
      }
    } else if (token.startsWith("`")) {
      parts.push(
        <code key={match.index} className="mono" style={{ fontSize: "0.9em" }}>
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**")) {
      parts.push(<strong key={match.index}>{token.slice(2, -2)}</strong>);
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  return parts;
}

function MarkdownDocument({ markdown }: { markdown: string }) {
  const lines = markdown.split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith("# ")) {
      blocks.push(<h1 key={i}>{line.slice(2)}</h1>);
      i += 1;
      continue;
    }
    if (line.startsWith("## ")) {
      blocks.push(<h2 key={i}>{line.slice(3)}</h2>);
      i += 1;
      continue;
    }
    if (line.startsWith("### ")) {
      blocks.push(<h3 key={i}>{line.slice(4)}</h3>);
      i += 1;
      continue;
    }
    if (line.startsWith("|")) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].startsWith("|")) {
        tableLines.push(lines[i]);
        i += 1;
      }
      if (tableLines.length >= 2) {
        const parseRow = (rowLine: string) =>
          rowLine
            .slice(1, -1)
            .split("|")
            .map((cell) => cell.trim());
        const headers = parseRow(tableLines[0]);
        const bodyRows = tableLines.slice(2).map(parseRow);
        blocks.push(
          <table key={`tbl-${i}`}>
            <thead>
              <tr>
                {headers.map((h, idx) => (
                  <th key={idx}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((cells, rIdx) => (
                <tr key={rIdx}>
                  {cells.map((cell, cIdx) => (
                    <td key={cIdx}>{renderInlineMarkdown(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>,
        );
      }
      continue;
    }
    if (line.startsWith("- ")) {
      const listItems: string[] = [];
      while (i < lines.length && lines[i].startsWith("- ")) {
        listItems.push(lines[i].slice(2));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} style={{ paddingLeft: 20, marginBlock: "10px 16px" }}>
          {listItems.map((item, idx) => (
            <li key={idx} style={{ marginBottom: 6 }}>
              {renderInlineMarkdown(item)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }
    if (line.trim()) {
      blocks.push(
        <p key={i} style={{ marginBlock: "8px" }}>
          {renderInlineMarkdown(line)}
        </p>,
      );
    }
    i += 1;
  }

  return <div className="md-rendered">{blocks}</div>;
}

export function TaxReportPage() {
  const scopeRef = usePageMotion([]);
  const year = new Date().getFullYear();

  const [startDate, setStartDate] = useState(`${year}-01-01`);
  const [endDate, setEndDate] = useState(`${year}-12-31`);
  const [category, setCategory] = useState("");
  const [cardUsed, setCardUsed] = useState("");
  const [reportTitle, setReportTitle] = useState("");
  const [extraNotes, setExtraNotes] = useState("");

  const [stats, setStats] = useState<LedgerStats | null>(null);
  const [previewRows, setPreviewRows] = useState<TaxRecord[]>([]);
  const [previewTotal, setPreviewTotal] = useState(0);
  const [previewCount, setPreviewCount] = useState(0);
  const [savedReports, setSavedReports] = useState<SavedReportMeta[]>([]);
  const [activeReport, setActiveReport] = useState<GeneratedReport | null>(null);
  const [viewMode, setViewMode] = useState<"rendered" | "raw">("rendered");
  const [compiling, setCompiling] = useState(false);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const loadReportData = useCallback(async () => {
    try {
      const [statsRes, recordsRes, reportsRes] = await Promise.all([
        fetchStats(),
        fetchRecords({
          page: 1,
          page_size: 50,
          sort_by: "purchase_date",
          sort_dir: "asc",
          start_date: startDate || undefined,
          end_date: endDate || undefined,
          category: category || undefined,
          card_used: cardUsed || undefined,
        }),
        fetchReports(),
      ]);
      setStats(statsRes);
      setPreviewRows(recordsRes.items);
      setPreviewTotal(recordsRes.filtered_amount);
      setPreviewCount(recordsRes.total_count);
      setSavedReports(reportsRes);
    } catch {
      // handled cleanly
    }
  }, [startDate, endDate, category, cardUsed]);

  useEffect(() => {
    loadReportData();
  }, [loadReportData]);

  function applyQuarter(q: 1 | 2 | 3 | 4 | "full") {
    if (q === "full") {
      setStartDate(`${year}-01-01`);
      setEndDate(`${year}-12-31`);
      return;
    }
    const ranges: Record<1 | 2 | 3 | 4, [string, string]> = {
      1: [`${year}-01-01`, `${year}-03-31`],
      2: [`${year}-04-01`, `${year}-06-30`],
      3: [`${year}-07-01`, `${year}-09-30`],
      4: [`${year}-10-01`, `${year}-12-31`],
    };
    setStartDate(ranges[q][0]);
    setEndDate(ranges[q][1]);
  }

  async function handleCompileMd(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setCompiling(true);
    try {
      const res = await generateReport({
        start_date: startDate,
        end_date: endDate,
        category: category || undefined,
        card_used: cardUsed || undefined,
        report_title: reportTitle,
        extra_notes: extraNotes,
      });
      setActiveReport(res);
      setNotice({
        kind: "success",
        text: `Compiled ${res.filename} to ${res.file_path}`,
      });
      await loadReportData();
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to compile Markdown report",
      });
    } finally {
      setCompiling(false);
    }
  }

  async function handleOpenSaved(filename: string) {
    setNotice(null);
    try {
      const data = await fetchReportContent(filename);
      setActiveReport({
        filename: data.filename,
        file_path: data.file_path,
        start_date: startDate,
        end_date: endDate,
        total_entries: previewCount,
        total_amount: previewTotal,
        markdown: data.markdown,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Could not open report",
      });
    }
  }

  const exportParams = {
    start_date: startDate || undefined,
    end_date: endDate || undefined,
    category: category || undefined,
    card_used: cardUsed || undefined,
  };

  return (
    <div ref={scopeRef} className="container workspace-top">
      <div className="page-title-bar" data-intro>
        <div>
          <p className="page-eyebrow">
            <FileSpreadsheet size={14} aria-hidden="true" />
            <span>Page 2 · Corporate Tax Report &amp; Excel Extraction</span>
          </p>
          <h1 className="page-title">Tax Report Generator</h1>
          <p className="page-subtitle">
            Filter any filing period and extract a formatted Excel (.xlsx) workbook, CSV file, or
            dated Markdown (.md) report saved directly in your tax folder.
          </p>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <a href={buildExportUrl("xlsx", exportParams)} className="btn-accent">
            <span>
              <FileSpreadsheet size={18} aria-hidden="true" />
              Extract Tax Report (.xlsx)
            </span>
          </a>
          <a href={buildExportUrl("csv", exportParams)} className="btn-ghost">
            <span>
              <Download size={16} aria-hidden="true" />
              Export CSV
            </span>
          </a>
        </div>
      </div>

      {notice && (
        <div
          className={`notice-banner ${notice.kind === "success" ? "is-success" : "is-error"}`}
          role="status"
        >
          <span>{notice.text}</span>
        </div>
      )}

      <div className="split-grid" data-intro>
        {/* Left: Scope Controls & Markdown Compiler */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <form className="card-sheet" onSubmit={handleCompileMd}>
            <div className="card-header">
              <h2 className="card-title">
                <Calendar size={18} color="#B887FF" aria-hidden="true" />
                <span>Report Date Range &amp; Scope</span>
              </h2>
              <span className="mono" style={{ fontSize: "0.82rem", color: "var(--accent-bright)" }}>
                {previewCount.toLocaleString()} rows · {formatMoney(previewTotal)}
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div className="chip-row" aria-label="Quarter presets">
                <button type="button" className="chip-btn" onClick={() => applyQuarter(1)}>
                  Q1 {year}
                </button>
                <button type="button" className="chip-btn" onClick={() => applyQuarter(2)}>
                  Q2 {year}
                </button>
                <button type="button" className="chip-btn" onClick={() => applyQuarter(3)}>
                  Q3 {year}
                </button>
                <button type="button" className="chip-btn" onClick={() => applyQuarter(4)}>
                  Q4 {year}
                </button>
                <button type="button" className="chip-btn" onClick={() => applyQuarter("full")}>
                  Full Year {year}
                </button>
              </div>

              <div className="two-col-grid">
                <div>
                  <label htmlFor="rep-start" className="kpi-label">
                    Start Date
                  </label>
                  <input
                    id="rep-start"
                    type="date"
                    className="control-input mono"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="rep-end" className="kpi-label">
                    End Date
                  </label>
                  <input
                    id="rep-end"
                    type="date"
                    className="control-input mono"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="two-col-grid">
                <div>
                  <label htmlFor="rep-cat" className="kpi-label">
                    Category Scope
                  </label>
                  <select
                    id="rep-cat"
                    className="control-select"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    <option value="">All Categories</option>
                    {(stats?.category_options || []).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="rep-card" className="kpi-label">
                    Card Scope
                  </label>
                  <select
                    id="rep-card"
                    className="control-select"
                    value={cardUsed}
                    onChange={(e) => setCardUsed(e.target.value)}
                  >
                    <option value="">All Cards</option>
                    {(stats?.card_options || []).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="rep-title" className="kpi-label">
                  Report Heading (optional)
                </label>
                <input
                  id="rep-title"
                  type="text"
                  className="control-input"
                  placeholder={`FintechDataLLC Tax Report (${startDate} to ${endDate})`}
                  value={reportTitle}
                  onChange={(e) => setReportTitle(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="rep-notes" className="kpi-label">
                  CPA Notes (optional)
                </label>
                <textarea
                  id="rep-notes"
                  className="drawer-textarea"
                  placeholder="Optional notes included in the generated .md filing report..."
                  value={extraNotes}
                  onChange={(e) => setExtraNotes(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                <button type="submit" className="btn-accent btn-sm" disabled={compiling}>
                  <span>
                    <Sparkles size={15} aria-hidden="true" />
                    {compiling ? "Compiling .md..." : "Save .MD Report to Folder"}
                  </span>
                </button>
                <a href={buildExportUrl("xlsx", exportParams)} className="btn-ghost btn-sm">
                  <span>
                    <FileSpreadsheet size={15} aria-hidden="true" />
                    Extract Excel (.xlsx)
                  </span>
                </a>
              </div>
            </div>
          </form>

          {/* Saved .MD Archive */}
          <div className="card-sheet">
            <div className="card-header">
              <h2 className="card-title">
                <FolderOpen size={18} color="#B887FF" aria-hidden="true" />
                <span>Saved .MD Reports in Tax Folder</span>
              </h2>
            </div>

            {savedReports.length === 0 ? (
              <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.92rem" }}>
                No compiled .md files saved yet. Click <strong>Save .MD Report to Folder</strong>{" "}
                above.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {savedReports.map((r) => (
                  <div
                    key={r.filename}
                    className="pivot-item"
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      marginBottom: 0,
                    }}
                  >
                    <div>
                      <div className="mono" style={{ fontSize: "0.84rem", fontWeight: 500 }}>
                        {r.filename}
                      </div>
                      <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>
                        {(r.size_bytes / 1024).toFixed(1)} KB · {r.updated_at.slice(0, 10)}
                      </div>
                    </div>
                    <div className="link-pills">
                      <button
                        type="button"
                        className="chip-btn"
                        onClick={() => handleOpenSaved(r.filename)}
                      >
                        Preview
                      </button>
                      <a
                        href={`/api/reports/${encodeURIComponent(r.filename)}?download=1`}
                        className="link-pill"
                      >
                        Download
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Live Itemized Tax Report Table + Markdown Preview */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <section className="data-panel">
            <div className="panel-topbar">
              <div className="panel-heading-group">
                <h2 className="panel-heading" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <Table2 size={18} color="#B887FF" aria-hidden="true" />
                  <span>Scoped Itemized Tax Report</span>
                </h2>
                <p className="panel-subcount mono">
                  Showing {previewRows.length} of {previewCount.toLocaleString()} matching records ·
                  Total {formatMoney(previewTotal)}
                </p>
              </div>
            </div>

            <div className="table-scroll">
              <table className="ledger-table" style={{ minWidth: 680 }}>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Date</th>
                    <th>Description</th>
                    <th>Category</th>
                    <th style={{ textAlign: "right" }}>Amount</th>
                    <th>Links</th>
                  </tr>
                </thead>
                <tbody>
                  {previewRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: 28, textAlign: "center", color: "var(--muted)" }}>
                        No records in selected date range.
                      </td>
                    </tr>
                  ) : (
                    previewRows.map((row) => (
                      <tr key={row.item_id}>
                        <td className="id-badge">#{row.item_id}</td>
                        <td className="mono">{row.purchase_date}</td>
                        <td>{row.description}</td>
                        <td>
                          <span className="category-badge">{row.category}</span>
                        </td>
                        <td className="mono" style={{ textAlign: "right", fontWeight: 600 }}>
                          {formatMoney(row.amount)}
                        </td>
                        <td>
                          <div className="link-pills">
                            {row.url && (
                              <a href={row.url} target="_blank" rel="noreferrer" className="link-pill">
                                <ExternalLink size={12} /> URL
                              </a>
                            )}
                            {row.pdf_image && (
                              <a href={row.pdf_image} target="_blank" rel="noreferrer" className="link-pill">
                                <FileImage size={12} /> {isPdfLikeUrl(row.pdf_image) ? "PDF" : "Img"}
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {activeReport && (
            <section className="card-sheet">
              <div className="card-header">
                <div>
                  <h2 className="card-title">
                    <FileText size={18} color="#B887FF" aria-hidden="true" />
                    <span>{activeReport.filename}</span>
                  </h2>
                  <p className="mono" style={{ margin: "4px 0 0", fontSize: "0.76rem", color: "var(--muted)" }}>
                    {activeReport.file_path}
                  </p>
                </div>
                <div className="link-pills">
                  <button
                    type="button"
                    className="chip-btn"
                    onClick={() => setViewMode(viewMode === "rendered" ? "raw" : "rendered")}
                  >
                    {viewMode === "rendered" ? "Raw .md" : "Formatted"}
                  </button>
                  <a
                    href={`/api/reports/${encodeURIComponent(activeReport.filename)}?download=1`}
                    className="link-pill"
                  >
                    Download .md
                  </a>
                </div>
              </div>

              {viewMode === "rendered" ? (
                <MarkdownDocument markdown={activeReport.markdown} />
              ) : (
                <pre className="md-raw-pre">{activeReport.markdown}</pre>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
