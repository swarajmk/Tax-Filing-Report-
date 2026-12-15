"use client";

import { useCallback, useEffect, useState } from "react";
import {
  buildExportUrl,
  fetchReportContent,
  fetchReports,
  fetchStats,
  formatMoney,
  generateReport,
} from "@/lib/api";
import { usePageMotion } from "@/lib/motion";
import type { GeneratedReport, LedgerStats, SavedReportMeta } from "@/lib/types";

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const tokenRegex = /(\[[^\]]+\]\([^)]+\)|`[^`]+`|\*\*[^*]+\*\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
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

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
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
        <ul key={`ul-${i}`} style={{ paddingLeft: 22, marginBlock: "10px 18px" }}>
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
        <p key={i} style={{ marginBlock: "10px" }}>
          {renderInlineMarkdown(line)}
        </p>,
      );
    }
    i += 1;
  }

  return <div className="md-rendered">{blocks}</div>;
}

export function ReportCompiler() {
  const scopeRef = usePageMotion([]);

  const year = new Date().getFullYear();
  const [startDate, setStartDate] = useState(`${year}-01-01`);
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));
  const [reportTitle, setReportTitle] = useState("");
  const [extraNotes, setExtraNotes] = useState("");
  const [stats, setStats] = useState<LedgerStats | null>(null);
  const [reports, setReports] = useState<SavedReportMeta[]>([]);
  const [activeReport, setActiveReport] = useState<GeneratedReport | null>(null);
  const [viewMode, setViewMode] = useState<"rendered" | "raw">("rendered");
  const [compiling, setCompiling] = useState(false);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const loadArchive = useCallback(async () => {
    try {
      const [statsRes, reportsList] = await Promise.all([fetchStats(), fetchReports()]);
      setStats(statsRes);
      setReports(reportsList);
      if (statsRes.min_date && statsRes.max_date) {
        setStartDate((prev) => prev || statsRes.min_date || `${year}-01-01`);
      }
    } catch {
      // handled cleanly
    }
  }, [year]);

  useEffect(() => {
    loadArchive();
  }, [loadArchive]);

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

  async function handleCompile(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    if (!startDate || !endDate) {
      setNotice({ kind: "error", text: "Please select both start date and end date." });
      return;
    }

    setCompiling(true);
    try {
      const compiled = await generateReport({
        start_date: startDate,
        end_date: endDate,
        report_title: reportTitle,
        extra_notes: extraNotes,
      });
      setActiveReport(compiled);
      setNotice({
        kind: "success",
        text: `Compiled ${compiled.filename} into ${compiled.file_path}`,
      });
      await loadArchive();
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
        total_entries: 0,
        total_amount: 0,
        markdown: data.markdown,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Could not read report file",
      });
    }
  }

  return (
    <div ref={scopeRef}>
      <section className="hero-band">
        <div className="container hero-grid">
          <div data-intro>
            <p className="hero-eyebrow">Markdown Report Compiler · Tax Folder Output</p>
            <h1 className="hero-title">
              Tax filing <em>dossier.</em>
            </h1>
            <p className="hero-subtitle">
              Choose any date range to compile a complete Markdown (.md) report saved directly in
              your tax folder, including card totals, category breakdowns, and every bill and
              product link.
            </p>
          </div>

          <div className="hero-aside" data-intro>
            <div className="telemetry-strip">
              <div className="telemetry-cell">
                <span className="telemetry-label">DB Entries</span>
                <span className="telemetry-value">{stats ? stats.total_entries : 0}</span>
              </div>
              <div className="telemetry-cell">
                <span className="telemetry-label">DB Total</span>
                <span className="telemetry-value">
                  {stats ? formatMoney(stats.total_amount) : "$0.00"}
                </span>
              </div>
              <div className="telemetry-cell">
                <span className="telemetry-label">Saved .MD Files</span>
                <span className="telemetry-value">{reports.length}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section-block">
        <div className="container report-layout">
          {/* Left: Date Range Compiler Form & Saved Archive */}
          <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
            <form className="folio-sheet" onSubmit={handleCompile} data-intro>
              <div className="sheet-header">
                <h2 className="sheet-title">Compile .MD Report</h2>
                <p className="sheet-note">Writes directly to tax folder</p>
              </div>

              {notice && (
                <div
                  className={`notice-banner ${notice.kind === "success" ? "is-success" : "is-error"}`}
                  role="status"
                  style={{ marginBottom: 24 }}
                >
                  <span>{notice.text}</span>
                </div>
              )}

              <div className="form-stack">
                <div className="chip-row" aria-label="Quick date range presets">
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

                <div className="form-row-2">
                  <div className="field">
                    <label htmlFor="report-start" className="field-label">
                      Start Date *
                    </label>
                    <input
                      id="report-start"
                      type="date"
                      className="input-control mono"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="report-end" className="field-label">
                      End Date *
                    </label>
                    <input
                      id="report-end"
                      type="date"
                      className="input-control mono"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="report-title" className="field-label">
                    Report Heading (optional)
                  </label>
                  <input
                    id="report-title"
                    type="text"
                    className="input-control"
                    placeholder={`FintechDataLLC Tax Filing Report (${startDate} to ${endDate})`}
                    value={reportTitle}
                    onChange={(e) => setReportTitle(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label htmlFor="report-notes" className="field-label">
                    CPA / Filing Notes (optional)
                  </label>
                  <textarea
                    id="report-notes"
                    className="textarea-control"
                    placeholder="Add context for your tax preparer or quarterly filing memo..."
                    value={extraNotes}
                    onChange={(e) => setExtraNotes(e.target.value)}
                  />
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
                  <button type="submit" className="btn-accent" disabled={compiling}>
                    <span>{compiling ? "Compiling .md..." : "Generate .MD Report"}</span>
                  </button>
                  <a
                    href={buildExportUrl("csv", { start_date: startDate, end_date: endDate })}
                    className="btn-ghost btn-sm"
                  >
                    <span>Range CSV</span>
                  </a>
                  <a
                    href={buildExportUrl("xlsx", { start_date: startDate, end_date: endDate })}
                    className="btn-ghost btn-sm"
                  >
                    <span>Range Excel (.xlsx)</span>
                  </a>
                </div>
              </div>
            </form>

            {/* Saved Reports Archive */}
            <div className="folio-sheet" data-reveal>
              <div className="sheet-header" style={{ marginBottom: 20 }}>
                <h2 className="sheet-title" style={{ fontSize: "1.65rem" }}>
                  Saved .MD Files in Tax Folder
                </h2>
              </div>
              {reports.length === 0 ? (
                <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.95rem" }}>
                  No compiled .md tax reports saved yet. Generate your first report above.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {reports.map((r) => (
                    <div
                      key={r.filename}
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                        padding: "14px 16px",
                        border: "1px solid var(--line)",
                        borderRadius: "var(--radius)",
                        background: "var(--ground)",
                      }}
                    >
                      <div>
                        <div className="mono" style={{ fontSize: "0.88rem", fontWeight: 500 }}>
                          {r.filename}
                        </div>
                        <div style={{ fontSize: "0.82rem", color: "var(--muted)" }}>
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
                          Download .md
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Markdown Preview */}
          <div className="md-preview-box" data-intro>
            <div className="sheet-header" style={{ marginBottom: 22 }}>
              <div>
                <h2 className="sheet-title" style={{ fontSize: "1.75rem" }}>
                  {activeReport ? activeReport.filename : "Markdown Report Preview"}
                </h2>
                {activeReport && (
                  <p className="mono" style={{ margin: "6px 0 0", fontSize: "0.8rem", color: "var(--muted)" }}>
                    Saved at: {activeReport.file_path}
                  </p>
                )}
              </div>

              {activeReport && (
                <div className="link-pills">
                  <button
                    type="button"
                    className="chip-btn"
                    onClick={() => setViewMode(viewMode === "rendered" ? "raw" : "rendered")}
                  >
                    {viewMode === "rendered" ? "View Raw .md" : "View Formatted"}
                  </button>
                  <a
                    href={`/api/reports/${encodeURIComponent(activeReport.filename)}?download=1`}
                    className="link-pill"
                  >
                    Download .md
                  </a>
                </div>
              )}
            </div>

            {!activeReport ? (
              <p style={{ margin: 0, color: "var(--muted)" }}>
                Select a date range and click <strong>Generate .MD Report</strong> to write a
                summarized Markdown report with all bill and product links directly into your tax
                folder.
              </p>
            ) : viewMode === "rendered" ? (
              <MarkdownDocument markdown={activeReport.markdown} />
            ) : (
              <pre className="md-raw-pre">{activeReport.markdown}</pre>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
