import Link from "next/link";

export default function NotFound() {
  return (
    <main className="jx-page">
      <div className="jx-empty">
        <h1 className="jx-heading">Page not found</h1>
        <p className="jx-subheading mx-auto">The address may be wrong, or the page may have moved.</p>
        <Link href="/" className="jx-button-primary mt-6">Go to overview</Link>
      </div>
    </main>
  );
}
