export interface Purchase {
  id: number;
  date: string;
  item_number: string;
  bill_of_purchase: string;
  vendor: string;
  category: string;
  amount: number;
  currency: string;
  card_used: string;
  product_image_or_url: string;
  product_link: string;
  bill_link: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface PurchaseInput {
  date: string;
  item_number: string;
  bill_of_purchase: string;
  vendor: string;
  category: string;
  amount: number;
  currency: string;
  card_used: string;
  product_image_or_url: string;
  product_link: string;
  bill_link: string;
  notes: string;
}

export interface LedgerStats {
  total_entries: number;
  total_amount: number;
  unique_cards: string[];
  unique_categories: string[];
  min_date: string | null;
  max_date: string | null;
  linked_entries: number;
  db_path: string;
  reports_dir: string;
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
