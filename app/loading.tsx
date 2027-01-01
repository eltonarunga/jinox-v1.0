export default function Loading() {
  return (
    <main className="jx-page" aria-busy="true">
      <p role="status" className="sr-only">Loading page</p>
      <div aria-hidden="true" className="animate-pulse motion-reduce:animate-none">
        <div className="jx-page-header">
          <div className="w-full max-w-md space-y-3">
            <div className="h-10 w-2/3 rounded-[3px] bg-neutral-200" />
            <div className="h-4 w-full rounded-[3px] bg-neutral-200" />
          </div>
        </div>
        <div className="jx-panel mt-6 space-y-4 p-5">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="h-8 rounded-[3px] bg-neutral-100" />
          ))}
        </div>
      </div>
    </main>
  );
}
