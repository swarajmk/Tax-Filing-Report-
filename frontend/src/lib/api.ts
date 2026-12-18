import type {
  GeneratedReport,
  LedgerStats,
  PaginatedRecordsResponse,
  PivotAnalysisResponse,
  SavedReportMeta,
  TaxRecord,
  TaxRecordInput,
} from "./types";

async function parseJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) detail = String(data.detail);
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export async function fetchCategories(): Promise<string[]> {
  const res = await fetch("/api/categories", { cache: "no-store" });
  const data = await parseJson<{ names: string[] }>(res);
  return data.names;
}

export async function fetchStats(params?: {
  start_date?: string;
  end_date?: string;
}): Promise<LedgerStats> {
  const qs = new URLSearchParams();
  if (params?.start_date) qs.set("start_date", params.start_date);
  if (params?.end_date) qs.set("end_date", params.end_date);
  const query = qs.toString();
  const res = await fetch(`/api/stats${query ? `?${query}` : ""}`, { cache: "no-store" });
  return parseJson<LedgerStats>(res);
}

export async function fetchRecords(params?: {
  page?: number;
  page_size?: number;
  sort_by?: string;
  sort_dir?: "asc" | "desc";
  start_date?: string;
  end_date?: string;
  search?: string;
  category?: string;
  card_used?: string;
}): Promise<PaginatedRecordsResponse> {
  const qs = new URLSearchParams();
  if (params?.page) qs.set("page", String(params.page));
  if (params?.page_size) qs.set("page_size", String(params.page_size));
  if (params?.sort_by) qs.set("sort_by", params.sort_by);
  if (params?.sort_dir) qs.set("sort_dir", params.sort_dir);
  if (params?.start_date) qs.set("start_date", params.start_date);
  if (params?.end_date) qs.set("end_date", params.end_date);
  if (params?.search) qs.set("search", params.search);
  if (params?.category) qs.set("category", params.category);
  if (params?.card_used) qs.set("card_used", params.card_used);
  const query = qs.toString();
  const res = await fetch(`/api/records${query ? `?${query}` : ""}`, { cache: "no-store" });
  return parseJson<PaginatedRecordsResponse>(res);
}

export async function createRecord(payload: TaxRecordInput): Promise<TaxRecord> {
  const res = await fetch("/api/records", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ item: TaxRecord }>(res);
  return data.item;
}

export async function updateRecord(
  item_id: number,
  payload: Partial<TaxRecordInput>,
): Promise<TaxRecord> {
  const res = await fetch(`/api/records/${item_id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ item: TaxRecord }>(res);
  return data.item;
}

export async function deleteRecord(item_id: number): Promise<void> {
  const res = await fetch(`/api/records/${item_id}`, { method: "DELETE" });
  await parseJson<{ deleted: boolean }>(res);
}

export async function fetchPivot(params?: {
  start_date?: string;
  end_date?: string;
  category?: string;
  card_used?: string;
}): Promise<PivotAnalysisResponse> {
  const qs = new URLSearchParams();
  if (params?.start_date) qs.set("start_date", params.start_date);
  if (params?.end_date) qs.set("end_date", params.end_date);
  if (params?.category) qs.set("category", params.category);
  if (params?.card_used) qs.set("card_used", params.card_used);
  const query = qs.toString();
  const res = await fetch(`/api/pivot${query ? `?${query}` : ""}`, { cache: "no-store" });
  return parseJson<PivotAnalysisResponse>(res);
}

export async function uploadAttachment(file: File): Promise<{
  filename: string;
  url: string;
  local_path: string;
}> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/upload", { method: "POST", body: form });
  return parseJson<{ filename: string; url: string; local_path: string }>(res);
}

export async function generateReport(payload: {
  start_date: string;
  end_date: string;
  category?: string;
  card_used?: string;
  report_title?: string;
  extra_notes?: string;
}): Promise<GeneratedReport> {
  const res = await fetch("/api/reports/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson<GeneratedReport>(res);
}

export async function fetchReports(): Promise<SavedReportMeta[]> {
  const res = await fetch("/api/reports", { cache: "no-store" });
  const data = await parseJson<{ reports: SavedReportMeta[] }>(res);
  return data.reports;
}

export async function fetchReportContent(filename: string): Promise<{
  filename: string;
  file_path: string;
  markdown: string;
}> {
  const res = await fetch(`/api/reports/${encodeURIComponent(filename)}`, { cache: "no-store" });
  return parseJson<{ filename: string; file_path: string; markdown: string }>(res);
}

export function buildExportUrl(
  kind: "csv" | "xlsx" | "pivot-xlsx",
  params?: {
    start_date?: string;
    end_date?: string;
    search?: string;
    category?: string;
    card_used?: string;
  },
): string {
  const qs = new URLSearchParams();
  if (params?.start_date) qs.set("start_date", params.start_date);
  if (params?.end_date) qs.set("end_date", params.end_date);
  if (params?.search) qs.set("search", params.search);
  if (params?.category) qs.set("category", params.category);
  if (params?.card_used) qs.set("card_used", params.card_used);
  const query = qs.toString();
  return `/api/export/${kind}${query ? `?${query}` : ""}`;
}

export function isImageLikeUrl(value: string): boolean {
  const v = (value || "").trim().toLowerCase();
  if (!v) return false;
  if (v.startsWith("/api/uploads/")) return !v.endsWith(".pdf");
  return /\.(png|jpe?g|webp|gif|svg)(\?.*)?$/.test(v) || v.startsWith("data:image/");
}

export function isPdfLikeUrl(value: string): boolean {
  return (value || "").trim().toLowerCase().endsWith(".pdf");
}

export function formatMoney(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount || 0);
}
