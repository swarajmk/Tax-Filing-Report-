import type { Metadata } from "next";
import { ReportCompiler } from "@/components/ReportCompiler";

export const metadata: Metadata = {
  title: "Tax Reports (.md)",
  description:
    "Compile dated Markdown tax filing reports for FintechDataLLC with card summaries and bill/product links.",
};

export default function ReportsPage() {
  return <ReportCompiler />;
}
