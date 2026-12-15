import type {
  GeneratedReport,
  LedgerStats,
  Purchase,
  PurchaseInput,
  SavedReportMeta,
} from "./types";

async function parseJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) detail = String(data.detail);
    } catch {
      // ignore non-json error bodies
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export async function fetchStats(params?: {
  start_date?: string;
  end_date?: string;
}): Promise<LedgerStats> {
  const qs = new URLSearchParams();
  if (params?.start_date) qs.set("start_date", params.start_date);
  if (params?.end_date) qs.set("end_date", params.end_date);
  const query = qs.toString();
  const res = await fetch(`/api/stats${query ? `?${query}` : ""}`, {
    cache: "no-store",
  });
  return parseJson<LedgerStats>(res);
}

export async function fetchPurchases(params?: {
  start_date?: string;
  end_date?: string;
  search?: string;
  card_used?: string;
}): Promise<{ items: Purchase[]; count: number }> {
  const qs = new URLSearchParams();
  if (params?.start_date) qs.set("start_date", params.start_date);
  if (params?.end_date) qs.set("end_date", params.end_date);
  if (params?.search) qs.set("search", params.search);
  if (params?.card_used) qs.set("card_used", params.card_used);
  const query = qs.toString();
  const res = await fetch(`/api/purchases${query ? `?${query}` : ""}`, {
    cache: "no-store",
  });
  return parseJson<{ items: Purchase[]; count: number }>(res);
}

export async function createPurchase(payload: PurchaseInput): Promise<Purchase> {
  const res = await fetch("/api/purchases", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ item: Purchase }>(res);
  return data.item;
}

export async function updatePurchase(
  id: number,
  payload: Partial<PurchaseInput>,
): Promise<Purchase> {
  const res = await fetch(`/api/purchases/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ item: Purchase }>(res);
  return data.item;
}

export async function deletePurchase(id: number): Promise<void> {
  const res = await fetch(`/api/purchases/${id}`, {
    method: "DELETE",
  });
  await parseJson<{ deleted: boolean }>(res);
}

export async function uploadAttachment(file: File): Promise<{
  filename: string;
  url: string;
  local_path: string;
}> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/upload", {
    method: "POST",
    body: form,
  });
  return parseJson<{ filename: string; url: string; local_path: string }>(res);
}

export async function generateReport(payload: {
  start_date: string;
  end_date: string;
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
  const res = await fetch(`/api/reports/${encodeURIComponent(filename)}`, {
    cache: "no-store",
  });
  return parseJson<{ filename: string; file_path: string; markdown: string }>(res);
}

export function buildExportUrl(
  kind: "csv" | "xlsx",
  params?: { start_date?: string; end_date?: string; search?: string },
): string {
  const qs = new URLSearchParams();
  if (params?.start_date) qs.set("start_date", params.start_date);
  if (params?.end_date) qs.set("end_date", params.end_date);
  if (params?.search) qs.set("search", params.search);
  const query = qs.toString();
  return `/api/export/${kind}${query ? `?${query}` : ""}`;
}

export function isImageLikeUrl(value: string): boolean {
  const v = (value || "").trim().toLowerCase();
  if (!v) return false;
  if (v.startsWith("/api/uploads/")) {
    return !v.endsWith(".pdf");
  }
  return /\.(png|jpe?g|webp|gif|svg)(\?.*)?$/.test(v) || v.startsWith("data:image/");
}

export function formatMoney(amount: number, currency = "USD"): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount || 0);
  } catch {
    return `$${Number(amount || 0).toFixed(2)}`;
  }
}
