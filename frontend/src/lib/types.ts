export interface TaxRecord {
  item_id: number;
  purchase_date: string;
  description: string;
  category: string;
  amount: number;
  card_used: string;
  url: string;
  pdf_image: string;
  created_at: string;
  updated_at: string;
}

export interface TaxRecordInput {
  purchase_date: string;
  description: string;
  category: string;
  amount: number;
  card_used: string;
  url: string;
  pdf_image: string;
}

export interface PaginatedRecordsResponse {
  items: TaxRecord[];
  total_count: number;
  filtered_amount: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface LedgerStats {
  total_entries: number;
  total_amount: number;
  avg_amount: number;
  min_date: string | null;
  max_date: string | null;
  linked_entries: number;
  unique_cards: string[];
  unique_categories: string[];
  category_options: string[];
  card_options: string[];
  db_path: string;
  reports_dir: string;
}

export interface PivotCategoryRow {
  category: string;
  count: number;
  total_amount: number;
  avg_amount: number;
  share_pct: number;
}

export interface PivotCardRow {
  card_used: string;
  count: number;
  total_amount: number;
  avg_amount: number;
  share_pct: number;
}

export interface PivotMonthRow {
  month: string;
  count: number;
  total_amount: number;
}

export interface PivotMatrixRow {
  category: string;
  cells: Record<string, number>;
  row_total: number;
  row_count: number;
}

export interface PivotAnalysisResponse {
  kpis: {
    total_entries: number;
    total_amount: number;
    avg_amount: number;
    max_amount: number;
    min_date: string | null;
    max_date: string | null;
    linked_entries: number;
    unique_categories: number;
    unique_cards: number;
  };
  by_category: PivotCategoryRow[];
  by_card: PivotCardRow[];
  by_month: PivotMonthRow[];
  matrix: {
    cards: string[];
    rows: PivotMatrixRow[];
    card_totals: Record<string, number>;
    grand_total: number;
  };
}

export interface GeneratedReport {
  filename: string;
  file_path: string;
  start_date: string;
  end_date: string;
  total_entries: number;
  total_amount: number;
  markdown: string;
}

export interface SavedReportMeta {
  filename: string;
  file_path: string;
  size_bytes: number;
  updated_at: string;
}
