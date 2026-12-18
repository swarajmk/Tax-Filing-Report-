import Link from "next/link";
import { FileSpreadsheet, PieChart, Table2 } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div className="footer-brand">
          <p className="footer-title">FintechDataLLC · Local Tax &amp; Pivot Workspace</p>
          <p className="footer-sub">
            Engineered for 10,000+ SQLite rows with adjustable side-drawer editing, Excel (.xlsx)
            extraction, and compressed Pivot Analysis.
          </p>
        </div>
        <div className="footer-links">
          <Link href="/" className="utility-link">
            <Table2 size={15} aria-hidden="true" />
            <span>Ledger</span>
          </Link>
          <Link href="/reports" className="utility-link">
            <FileSpreadsheet size={15} aria-hidden="true" />
            <span>Tax Report</span>
          </Link>
          <Link href="/pivot" className="utility-link">
            <PieChart size={15} aria-hidden="true" />
            <span>Pivot Analysis</span>
          </Link>
        </div>
      </div>
    </footer>
  );
}
