"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Calendar,
  CreditCard,
  DollarSign,
  FileSpreadsheet,
  Grid3X3,
  Hash,
  PieChart,
  Tag,
  TrendingUp,
} from "lucide-react";
import { buildExportUrl, fetchPivot, fetchStats, formatMoney } from "@/lib/api";
import { usePageMotion } from "@/lib/motion";
import type { LedgerStats, PivotAnalysisResponse } from "@/lib/types";

export function PivotAnalysisPage() {
  const scopeRef = usePageMotion([]);
  const year = new Date().getFullYear();

  const [startDate, setStartDate] = useState(`${year}-01-01`);
  const [endDate, setEndDate] = useState(`${year}-12-31`);
  const [category, setCategory] = useState("");
  const [cardUsed, setCardUsed] = useState("");

  const [stats, setStats] = useState<LedgerStats | null>(null);
  const [pivot, setPivot] = useState<PivotAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadPivot = useCallback(async () => {
    setLoading(true);
    try {
      const [pivotRes, statsRes] = await Promise.all([
        fetchPivot({
          start_date: startDate || undefined,
          end_date: endDate || undefined,
          category: category || undefined,
          card_used: cardUsed || undefined,
        }),
        fetchStats(),
      ]);
      setPivot(pivotRes);
      setStats(statsRes);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, category, cardUsed]);

  useEffect(() => {
    loadPivot();
  }, [loadPivot]);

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

  const exportParams = {
    start_date: startDate || undefined,
    end_date: endDate || undefined,
    category: category || undefined,
    card_used: cardUsed || undefined,
  };

  const maxMonthAmount =
    pivot && pivot.by_month.length > 0
      ? Math.max(...pivot.by_month.map((m) => m.total_amount), 1)
      : 1;

  return (
    <div ref={scopeRef} className="container workspace-top">
      <div className="page-title-bar" data-intro>
        <div>
          <p className="page-eyebrow">
            <PieChart size={14} aria-hidden="true" />
            <span>Page 3 · Compressed Tax Report (Pivot Analysis)</span>
          </p>
          <h1 className="page-title">Pivot Analysis &amp; Executive Summary</h1>
          <p className="page-subtitle">
            Compressed tax summary aggregated directly in SQLite across categories, cards, and
            months, ready to extract as a multi-sheet Excel (.xlsx) pivot workbook.
          </p>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <a href={buildExportUrl("pivot-xlsx", exportParams)} className="btn-accent">
            <span>
              <FileSpreadsheet size={18} aria-hidden="true" />
              Extract Pivot Excel (.xlsx)
            </span>
          </a>
        </div>
      </div>

      {/* Scope Bar */}
      <div className="card-sheet" style={{ marginBottom: 20 }} data-intro>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: 14,
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, flex: 1 }}>
            <div style={{ minWidth: 165 }}>
              <label htmlFor="piv-start" className="kpi-label">
                Start Date
              </label>
              <input
                id="piv-start"
                type="date"
                className="control-input mono"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div style={{ minWidth: 165 }}>
              <label htmlFor="piv-end" className="kpi-label">
                End Date
              </label>
              <input
                id="piv-end"
                type="date"
                className="control-input mono"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
            <div style={{ minWidth: 190 }}>
              <label htmlFor="piv-cat" className="kpi-label">
                Category Filter
              </label>
              <select
                id="piv-cat"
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
            <div style={{ minWidth: 190 }}>
              <label htmlFor="piv-card" className="kpi-label">
                Card Filter
              </label>
              <select
                id="piv-card"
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

          <div className="chip-row" aria-label="Period presets">
            <button type="button" className="chip-btn" onClick={() => applyQuarter(1)}>
              Q1
            </button>
            <button type="button" className="chip-btn" onClick={() => applyQuarter(2)}>
              Q2
            </button>
            <button type="button" className="chip-btn" onClick={() => applyQuarter(3)}>
              Q3
            </button>
            <button type="button" className="chip-btn" onClick={() => applyQuarter(4)}>
              Q4
            </button>
            <button type="button" className="chip-btn" onClick={() => applyQuarter("full")}>
              Full Year
            </button>
          </div>
        </div>
      </div>

      {/* Compressed KPI Strip */}
      <div className="kpi-grid" data-intro>
        <div className="kpi-card">
          <div>
            <span className="kpi-label">Total Claimable Spend</span>
            <span className="kpi-value">{formatMoney(pivot?.kpis.total_amount ?? 0)}</span>
          </div>
          <span className="kpi-icon" aria-hidden="true">
            <DollarSign size={18} />
          </span>
        </div>

        <div className="kpi-card">
          <div>
            <span className="kpi-label">Total Transactions</span>
            <span className="kpi-value">
              {(pivot?.kpis.total_entries ?? 0).toLocaleString()}
            </span>
          </div>
          <span className="kpi-icon" aria-hidden="true">
            <Hash size={18} />
          </span>
        </div>

        <div className="kpi-card">
          <div>
            <span className="kpi-label">Average Transaction</span>
            <span className="kpi-value">{formatMoney(pivot?.kpis.avg_amount ?? 0)}</span>
          </div>
          <span className="kpi-icon" aria-hidden="true">
            <TrendingUp size={18} />
          </span>
        </div>

        <div className="kpi-card">
          <div>
            <span className="kpi-label">Largest Single Expense</span>
            <span className="kpi-value">{formatMoney(pivot?.kpis.max_amount ?? 0)}</span>
          </div>
          <span className="kpi-icon" aria-hidden="true">
            <BarChart3 size={18} />
          </span>
        </div>
      </div>

      {/* Category & Card Side-by-Side Summaries */}
      <div className="two-col-grid" style={{ marginBottom: 22 }} data-intro>
        <section className="card-sheet">
          <div className="card-header">
            <h2 className="card-title">
              <Tag size={18} color="#B887FF" aria-hidden="true" />
              <span>Summary by Category</span>
            </h2>
            <span className="mono" style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
              {pivot?.by_category.length ?? 0} categories
            </span>
          </div>

          {loading ? (
            <p style={{ color: "var(--muted)" }}>Aggregating pivot...</p>
          ) : !pivot || pivot.by_category.length === 0 ? (
            <p style={{ color: "var(--muted)" }}>No entries found for this period.</p>
          ) : (
            pivot.by_category.map((row) => (
              <div key={row.category} className="pivot-item">
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                  <strong>{row.category}</strong>
                  <strong className="mono">{formatMoney(row.total_amount)}</strong>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: "0.82rem",
                    color: "var(--muted)",
                    marginTop: 3,
                  }}
                >
                  <span>
                    {row.count.toLocaleString()} txns · Avg {formatMoney(row.avg_amount)}
                  </span>
                  <span className="mono">{row.share_pct.toFixed(1)}%</span>
                </div>
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${Math.max(row.share_pct, 2)}%` }} />
                </div>
              </div>
            ))
          )}
        </section>

        <section className="card-sheet">
          <div className="card-header">
            <h2 className="card-title">
              <CreditCard size={18} color="#E056FD" aria-hidden="true" />
              <span>Summary by Card Used</span>
            </h2>
            <span className="mono" style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
              {pivot?.by_card.length ?? 0} cards
            </span>
          </div>

          {loading ? (
            <p style={{ color: "var(--muted)" }}>Aggregating cards...</p>
          ) : !pivot || pivot.by_card.length === 0 ? (
            <p style={{ color: "var(--muted)" }}>No card activity in this period.</p>
          ) : (
            pivot.by_card.map((row) => (
              <div key={row.card_used} className="pivot-item">
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                  <strong>{row.card_used}</strong>
                  <strong className="mono">{formatMoney(row.total_amount)}</strong>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: "0.82rem",
                    color: "var(--muted)",
                    marginTop: 3,
                  }}
                >
                  <span>
                    {row.count.toLocaleString()} txns · Avg {formatMoney(row.avg_amount)}
                  </span>
                  <span className="mono">{row.share_pct.toFixed(1)}%</span>
                </div>
                <div className="bar-track">
                  <div
                    className="bar-fill is-card"
                    style={{ width: `${Math.max(row.share_pct, 2)}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </section>
      </div>

      {/* Category x Card Cross-Tab Pivot Matrix */}
      <section className="data-panel" style={{ marginBottom: 22 }} data-reveal>
        <div className="panel-topbar">
          <div className="panel-heading-group">
            <h2 className="panel-heading" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <Grid3X3 size={18} color="#B887FF" aria-hidden="true" />
              <span>Category × Card Used Pivot Matrix</span>
            </h2>
            <p className="panel-subcount">
              Exact compressed cross-tab exported to Sheet 2 of the Excel pivot workbook.
            </p>
          </div>
          <a href={buildExportUrl("pivot-xlsx", exportParams)} className="btn-ghost btn-sm">
            <span>
              <FileSpreadsheet size={15} aria-hidden="true" />
              Download Matrix (.xlsx)
            </span>
          </a>
        </div>

        <div className="table-scroll">
          <table className="ledger-table" style={{ minWidth: 680 }}>
            <thead>
              <tr>
                <th>Category</th>
                {(pivot?.matrix.cards || []).map((card) => (
                  <th key={card} style={{ textAlign: "right" }}>
                    {card}
                  </th>
                ))}
                <th style={{ textAlign: "right", color: "var(--accent-bright)" }}>Row Total</th>
                <th style={{ textAlign: "right" }}>Txns</th>
              </tr>
            </thead>
            <tbody>
              {!pivot || pivot.matrix.rows.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ padding: 28, textAlign: "center", color: "var(--muted)" }}>
                    Add purchase records to populate the Category × Card matrix.
                  </td>
                </tr>
              ) : (
                <>
                  {pivot.matrix.rows.map((mrow) => (
                    <tr key={mrow.category}>
                      <td>
                        <span className="category-badge">{mrow.category}</span>
                      </td>
                      {pivot.matrix.cards.map((card) => {
                        const val = mrow.cells[card] || 0;
                        return (
                          <td
                            key={card}
                            className="mono"
                            style={{
                              textAlign: "right",
                              color: val > 0 ? "var(--ink)" : "var(--muted)",
                            }}
                          >
                            {val > 0 ? formatMoney(val) : "-"}
                          </td>
                        );
                      })}
                      <td
                        className="mono"
                        style={{ textAlign: "right", fontWeight: 700, color: "var(--accent-bright)" }}
                      >
                        {formatMoney(mrow.row_total)}
                      </td>
                      <td className="mono" style={{ textAlign: "right", color: "var(--muted)" }}>
                        {mrow.row_count.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                  <tr style={{ background: "rgba(155, 92, 255, 0.14)" }}>
                    <td>
                      <strong>GRAND TOTAL</strong>
                    </td>
                    {pivot.matrix.cards.map((card) => (
                      <td key={card} className="mono" style={{ textAlign: "right", fontWeight: 700 }}>
                        {formatMoney(pivot.matrix.card_totals[card] || 0)}
                      </td>
                    ))}
                    <td
                      className="mono"
                      style={{ textAlign: "right", fontWeight: 700, color: "#ffffff" }}
                    >
                      {formatMoney(pivot.matrix.grand_total)}
                    </td>
                    <td className="mono" style={{ textAlign: "right", fontWeight: 700 }}>
                      {pivot.kpis.total_entries.toLocaleString()}
                    </td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Monthly Spend Compression */}
      <section className="card-sheet" data-reveal>
        <div className="card-header">
          <h2 className="card-title">
            <Calendar size={18} color="#B887FF" aria-hidden="true" />
            <span>Monthly Spend Compression</span>
          </h2>
          <span className="mono" style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
            {pivot?.by_month.length ?? 0} active months
          </span>
        </div>

        {!pivot || pivot.by_month.length === 0 ? (
          <p style={{ margin: 0, color: "var(--muted)" }}>No monthly data in this range.</p>
        ) : (
          <div className="two-col-grid">
            {pivot.by_month.map((m) => {
              const pct = (m.total_amount / maxMonthAmount) * 100;
              return (
                <div key={m.month} className="pivot-item" style={{ marginBottom: 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                    <span className="mono" style={{ fontWeight: 600 }}>
                      {m.month}
                    </span>
                    <strong className="mono">{formatMoney(m.total_amount)}</strong>
                  </div>
                  <div style={{ fontSize: "0.8rem", color: "var(--muted)", marginTop: 2 }}>
                    {m.count.toLocaleString()} transactions
                  </div>
                  <div className="bar-track">
                    <div className="bar-fill" style={{ width: `${Math.max(pct, 3)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
