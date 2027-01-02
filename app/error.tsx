"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("JinoX workspace rendering error", error);
  }, [error]);

  return (
    <main className="min-h-screen">
      <div className="jx-page">
        <section className="mx-auto mt-12 max-w-xl jx-panel p-6 sm:p-8" role="alert">
          <p className="jx-eyebrow">WORKSPACE / ERROR</p>
          <h1 className="jx-heading !text-3xl">This page could not be loaded.</h1>
          <p className="mt-3 text-sm leading-6 text-neutral-600">
            Something interrupted this view. Your saved research data has not been changed by this screen.
            Try loading the page again.
          </p>
          {error.digest && (
            <p className="mt-4 font-mono text-xs text-neutral-500">
              Reference: {error.digest}
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={reset} className="jx-button-primary">
              Try again
            </button>
            <Link href="/" className="jx-button-secondary">Return to overview</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
