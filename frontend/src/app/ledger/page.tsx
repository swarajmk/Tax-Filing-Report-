import type { Metadata } from "next";
import { LedgerWorkspace } from "@/components/LedgerWorkspace";

export const metadata: Metadata = {
  title: "SQLite Ledger",
  description:
    "Browse, filter, edit, and export FintechDataLLC SQLite tax purchase records to CSV and Excel.",
};

export default function LedgerPage() {
  return <LedgerWorkspace />;
}
