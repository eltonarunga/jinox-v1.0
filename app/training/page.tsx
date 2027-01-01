import Link from "next/link";

export default function TrainingPreparationPage() {
  return (
    <main className="min-h-screen text-[#111111]">
      <div className="jx-page max-w-5xl">
        <header className="jx-page-header">
          <div><p className="jx-eyebrow">RESEARCH WORKFLOW / MODEL DEVELOPMENT</p><h1 className="jx-heading">Training preparation</h1><p className="jx-subheading">Review dataset readiness and prepare research materials for external model development workflows.</p></div>
          <span className="jx-status">Preparation only</span>
        </header>
        <section className="jx-panel mt-6 p-5 sm:p-6">
          <p className="jx-eyebrow">CURRENT CAPABILITY</p>
          <h2 className="mt-2 text-lg font-semibold">Dataset preparation workspace</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#666666]">This area documents the hand-off point between governed dataset operations and future model development. It does not currently launch training or evaluate models.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-[#e5e5e5] bg-[#f7f7f7] p-4"><p className="text-xs font-semibold uppercase tracking-wide text-[#666666]">Training execution</p><p className="mt-2 text-sm font-semibold">Not connected</p><p className="mt-1 text-xs leading-5 text-[#666666]">No model jobs are started from this workspace.</p></div>
            <div className="rounded-lg border border-[#e5e5e5] bg-[#f7f7f7] p-4"><p className="text-xs font-semibold uppercase tracking-wide text-[#666666]">Model registry</p><p className="mt-2 text-sm font-semibold">Not connected</p><p className="mt-1 text-xs leading-5 text-[#666666]">No model versions, metrics or results are recorded here.</p></div>
          </div>
        </section>
        <section className="mt-6"><p className="jx-eyebrow">UPSTREAM WORKFLOWS</p><h2 className="mt-1 text-lg font-semibold">Prepare the research data first</h2><div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Link href="/datasets" className="jx-panel group p-5 transition hover:border-[#999999]"><h3 className="text-sm font-semibold">Review datasets <span className="text-[#111111]">→</span></h3><p className="mt-1 text-sm text-[#666666]">Inspect dataset metadata, curation decisions and release records.</p></Link>
          <Link href="/quality" className="jx-panel group p-5 transition hover:border-[#999999]"><h3 className="text-sm font-semibold">Review annotation quality <span className="text-[#111111]">→</span></h3><p className="mt-1 text-sm text-[#666666]">Complete independent review before downstream research use.</p></Link>
        </div></section>
      </div>
    </main>
  );
}
