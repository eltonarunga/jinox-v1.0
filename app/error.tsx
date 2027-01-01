"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="jx-page">
      <div role="alert" className="jx-empty">
        <h1 className="jx-heading">This page could not load</h1>
        <p className="jx-subheading mx-auto">Try again. If you were saving or submitting work, check that it was recorded before repeating the action.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={reset} className="jx-button-primary">Try again</button>
          <Link href="/" className="jx-button-secondary">Go to overview</Link>
        </div>
      </div>
    </main>
  );
}
