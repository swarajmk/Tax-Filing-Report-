"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_ITEMS = [
  { href: "/", label: "Filing Studio" },
  { href: "/ledger", label: "SQLite Ledger" },
  { href: "/reports", label: "Tax Reports" },
];

export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand-mark" aria-label="FintechDataLLC Home">
          <span className="brand-dot" aria-hidden="true" />
          <span className="brand-name">FintechDataLLC</span>
          <span className="brand-tag">Tax Folio</span>
        </Link>

        <nav className="nav" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-link${active ? " is-active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="header-meta" aria-label="Local workspace storage">
          <span className="status-pill">
            <span className="status-led" aria-hidden="true" />
            Local SQLite
          </span>
        </div>
      </div>
    </header>
  );
}
