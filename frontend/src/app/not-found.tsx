import Link from "next/link";

export default function NotFound() {
  return (
    <section className="hero-band">
      <div className="container" style={{ paddingBlock: "48px" }}>
        <p className="hero-eyebrow">Folio 404 · Missing Route</p>
        <h1 className="hero-title">
          Record not found in <em>folio.</em>
        </h1>
        <p className="hero-subtitle" style={{ marginBottom: 28 }}>
          The page you requested does not exist in the FintechDataLLC local tax workspace.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
          <Link href="/" className="btn-accent">
            <span>Return to Filing Studio</span>
          </Link>
          <Link href="/ledger" className="btn-ghost">
            <span>Open SQLite Ledger</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
