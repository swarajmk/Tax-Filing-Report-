import type { Metadata } from "next";
import { TaxReportPage } from "@/components/TaxReportPage";

export const metadata: Metadata = {
  title: "Tax Report",
  description:
    "Extract FintechDataLLC corporate tax reports as formatted Excel (.xlsx), CSV, and Markdown (.md) files.",
};

export default function ReportsPage() {
  return <TaxReportPage />;
}
