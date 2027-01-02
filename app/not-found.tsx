import Link from "next/link";

export default function NotFound() {
  return (
    <main className="min-h-screen">
      <div className="jx-page">
        <section className="mx-auto mt-12 max-w-xl jx-panel p-6 sm:p-8">
          <p className="jx-eyebrow">404 / PAGE NOT FOUND</p>
          <h1 className="jx-heading !text-3xl">This page is unavailable.</h1>
          <p className="mt-3 text-sm leading-6 text-neutral-600">
            The address may be incorrect, or the page may have moved. Check the link or return to the JinoX workspace.
          </p>
          <Link href="/" className="jx-button-primary mt-6">Return to overview</Link>
        </section>
      </div>
    </main>
  );
}
