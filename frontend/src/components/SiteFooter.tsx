import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div className="footer-brand">
          <p className="footer-title">FintechDataLLC · Local Tax &amp; Expense Folio</p>
          <p className="footer-sub">
            SQLite tabular database, CSV &amp; Excel exports, and compiled Markdown reports stored locally in your tax workspace.
          </p>
        </div>
        <div className="footer-links">
          <Link href="/" className="utility-link">
            Filing Studio
          </Link>
          <Link href="/ledger" className="utility-link">
            SQLite Ledger
          </Link>
          <Link href="/reports" className="utility-link">
            Markdown Reports
          </Link>
        </div>
      </div>
    </footer>
  );
}
