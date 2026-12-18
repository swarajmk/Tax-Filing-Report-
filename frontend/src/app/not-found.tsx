import Link from "next/link";
import { ArrowLeft, PieChart } from "lucide-react";

export default function NotFound() {
  return (
    <section className="container workspace-top">
      <div className="card-sheet" style={{ maxWidth: 640, margin: "48px auto", padding: 36 }}>
        <p className="page-eyebrow">404 · Missing Route</p>
        <h1 className="page-title" style={{ marginBottom: 12 }}>
          Record not found in workspace.
        </h1>
        <p className="page-subtitle" style={{ marginBottom: 24 }}>
          The page you requested does not exist in the FintechDataLLC local tax application.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
          <Link href="/" className="btn-accent btn-sm">
            <span>
              <ArrowLeft size={16} aria-hidden="true" />
              Back to Ledger
            </span>
          </Link>
          <Link href="/pivot" className="btn-ghost btn-sm">
            <span>
              <PieChart size={16} aria-hidden="true" />
              Open Pivot Analysis
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}
