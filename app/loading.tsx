export default function Loading() {
  return (
    <main aria-busy="true" aria-live="polite" className="min-h-screen">
      <div className="jx-page">
        <div className="jx-page-header">
          <div className="w-full max-w-3xl animate-pulse">
            <div className="h-3 w-36 rounded bg-neutral-200" />
            <div className="mt-4 h-10 w-3/4 rounded bg-neutral-200" />
            <div className="mt-3 h-4 w-full max-w-xl rounded bg-neutral-100" />
            <div className="mt-2 h-4 w-2/3 max-w-lg rounded bg-neutral-100" />
          </div>
          <span className="sr-only">Loading workspace</span>
        </div>
        <div className="mt-8 grid gap-3 md:grid-cols-3" aria-hidden="true">
          {[0, 1, 2].map((item) => (
            <div key={item} className="jx-panel min-h-44 animate-pulse p-5">
              <div className="size-9 rounded bg-neutral-200" />
              <div className="mt-6 h-4 w-2/3 rounded bg-neutral-200" />
              <div className="mt-3 h-3 w-full rounded bg-neutral-100" />
              <div className="mt-2 h-3 w-4/5 rounded bg-neutral-100" />
            </div>
          ))}
        </div>
        <div className="mt-8 jx-panel animate-pulse p-5" aria-hidden="true">
          <div className="h-4 w-48 rounded bg-neutral-200" />
          <div className="mt-5 space-y-4">
            {[0, 1, 2].map((item) => <div key={item} className="h-10 rounded bg-neutral-100" />)}
          </div>
        </div>
      </div>
    </main>
  );
}
