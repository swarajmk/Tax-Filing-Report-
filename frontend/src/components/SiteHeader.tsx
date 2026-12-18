"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Database, FileSpreadsheet, Layers, PieChart, Table2 } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Ledger & Drawer", icon: Table2 },
  { href: "/reports", label: "Tax Report", icon: FileSpreadsheet },
  { href: "/pivot", label: "Pivot Analysis", icon: PieChart },
];

export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand-mark" aria-label="FintechDataLLC Home">
          <span className="brand-icon-badge" aria-hidden="true">
            <Layers size={18} strokeWidth={2.2} />
          </span>
          <span className="brand-copy">
            <span className="brand-name">FintechDataLLC</span>
            <span className="brand-tag">Tax Command</span>
          </span>
        </Link>

        <nav className="nav" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-link${active ? " is-active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={17} strokeWidth={2} aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="header-meta" aria-label="Local SQLite status">
          <span className="status-pill">
            <Database size={14} strokeWidth={2} aria-hidden="true" />
            <span>SQLite · tax_report</span>
            <span className="status-led" aria-hidden="true" />
          </span>
        </div>
      </div>
    </header>
  );
}
