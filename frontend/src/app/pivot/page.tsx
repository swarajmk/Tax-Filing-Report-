import type { Metadata } from "next";
import { PivotAnalysisPage } from "@/components/PivotAnalysisPage";

export const metadata: Metadata = {
  title: "Pivot Analysis",
  description:
    "Compressed tax report (Pivot Analysis) summarizing FintechDataLLC expenses by category, payment card, and month with Excel extraction.",
};

export default function PivotPage() {
  return <PivotAnalysisPage />;
}
