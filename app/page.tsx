import Link from "next/link";
import { PrototypeDataNotice } from "@/components/prototype-data-notice";

const workspaces = [
  { number: "01", title: "Projects", description: "Define research scope, project ownership and access.", href: "/projects", action: "Manage projects", mark: "P" },
  { number: "02", title: "Data collection", description: "Register synthetic case metadata and structured observations; source-file upload is disabled.", href: "/data", action: "Open data intake", mark: "C", featured: true },
  { number: "03", title: "Datasets", description: "Organize dataset metadata, source items and curation decisions.", href: "/datasets", action: "Explore datasets", mark: "D" },
];

const operations = [
  { title: "Annotation tasks", description: "Assign synthetic structured records and capture versioned research labels.", href: "/annotate", mark: "A" },
  { title: "Quality assurance", description: "Independently review submissions and record append-only decisions.", href: "/quality", mark: "Q" },
  { title: "Curation & releases", description: "Apply inclusion decisions and export immutable synthetic dataset manifests.", href: "/releases", mark: "R" },
];

const researchTools = [
  { title: "Clinical tools", description: "Access clinician-entered assessment and research utilities.", href: "/clinical", state: "Workspace" },
  { title: "Environmental data", description: "Register sourced environmental measurements.", href: "/environment", state: "Data entry" },
  { title: "Genetics protocols", description: "Document research plans; individual prediction is disabled.", href: "/genetics", state: "Planning only" },
  { title: "Case records", description: "Review pseudonymous source records and observations.", href: "/twin", state: "Record viewer" },
];

const lifecycle = [
  { step: "01", title: "Collect", detail: "Synthetic structured records; clinical file intake remains disabled", state: "Synthetic metadata", href: "/data", action: "Open intake" },
  { step: "02", title: "Curate", detail: "Dataset metadata and item foundations", state: "Foundations", href: "/datasets", action: "Open datasets" },
  { step: "03", title: "Annotate", detail: "Assigned tasks, revisioned labels and submissions", state: "Operational for synthetic records", href: "/annotate", action: "Open tasks" },
  { step: "04", title: "Review", detail: "Independent reviewer decisions and separation checks", state: "Operational for synthetic records", href: "/quality", action: "Open QA" },
  { step: "05", title: "Deliver", detail: "Immutable metadata manifests and JSON export for synthetic datasets", state: "Operational for synthetic records", href: "/datasets", action: "View datasets" },
  { step: "06", title: "Develop", detail: "Model preparation only; no training execution", state: "Preparation only", href: "/training", action: "Open preparation" },
];

function Status({ value }: { value: string }) {
  const tone = "border-neutral-200 bg-neutral-50 text-neutral-600";
  return <span className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-[10px] font-semibold ${tone}`}>{value}</span>;
}

export default function Home() {
  return (
    <main className="min-h-screen text-[#18212b]">
      <div className="jx-page">
        <header className="jx-page-header">
          <div className="max-w-3xl">
            <p className="jx-eyebrow">JINOX AI / DATA OPERATIONS</p>
            <h1 className="jx-heading">Oral and craniofacial data operations</h1>
            <p className="jx-subheading">A governed workspace for organizing research data, coordinating expert annotation and documenting quality decisions across the data lifecycle.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/projects" className="jx-button-secondary">Set up a project</Link>
            <Link href="/data" className="jx-button-primary">Collect data <span aria-hidden="true">→</span></Link>
          </div>
        </header>

        <PrototypeDataNotice className="mt-5" />

        <section className="mt-8" aria-labelledby="workspace-heading">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><p className="jx-eyebrow">01 / WORKSPACE</p><h2 id="workspace-heading" className="mt-1 text-xl font-semibold tracking-tight text-[#18212b]">Start with your research project</h2></div>
            <p className="text-xs text-[#71808a]">Choose the next step in your workflow.</p>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {workspaces.map((item) => <Link key={item.href} href={item.href} className={`group flex min-h-[190px] flex-col rounded-[4px] border p-5 transition hover:-translate-y-0.5 hover:border-[#9aadb6] hover:shadow-sm ${item.featured ? "border-[#9eb3bc] bg-white ring-1 ring-black/5" : "border-[#dce3e8] bg-white"}`}>
              <div className="flex items-center justify-between"><span className="grid size-9 place-items-center rounded-[3px] bg-[#eeeeee] text-xs font-bold text-[#111111]">{item.mark}</span><span className="font-mono text-[10px] tracking-wider text-[#91a0a9]">{item.number}</span></div>
              <h3 className="mt-5 text-base font-semibold tracking-tight text-[#18212b]">{item.title}</h3>
              <p className="mt-2 flex-1 text-sm leading-6 text-[#687582]">{item.description}</p>
              <span className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-[#111111] group-hover:text-[#333333]">{item.action} <span aria-hidden="true">→</span></span>
            </Link>)}
          </div>
        </section>

        <section className="mt-10" aria-labelledby="operations-heading">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="jx-eyebrow">02 / DATA OPERATIONS</p><h2 id="operations-heading" className="mt-1 text-xl font-semibold tracking-tight">Annotation and independent review</h2></div><span className="text-xs text-[#71808a]">Core operational workspaces</span></div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {operations.map((item) => <Link key={item.href} href={item.href} className="group flex min-h-[124px] items-start gap-4 rounded-[4px] border border-[#dce3e8] bg-white p-5 transition hover:border-[#9aadb6] hover:shadow-sm">
              <span className="grid size-9 shrink-0 place-items-center rounded-[3px] bg-[#eeeeee] text-xs font-bold text-[#111111]">{item.mark}</span>
              <span className="min-w-0"><span className="block text-sm font-semibold text-[#18212b]">{item.title}</span><span className="mt-1.5 block text-sm leading-5 text-[#687582]">{item.description}</span><span className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-[#111111] group-hover:text-[#333333]">Open workspace <span aria-hidden="true">→</span></span></span>
            </Link>)}
          </div>
        </section>

        <section className="mt-10" aria-labelledby="research-tools-heading">
          <div><p className="jx-eyebrow">03 / RESEARCH TOOLS</p><h2 id="research-tools-heading" className="mt-1 text-xl font-semibold tracking-tight">Specialist research workspaces</h2><p className="mt-1 text-sm text-[#71808a]">These tools support data entry and documentation; they do not imply connected AI inference or simulation.</p></div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {researchTools.map((item) => <Link key={item.href} href={item.href} className="group rounded-[4px] border border-[#dce3e8] bg-white p-4 transition hover:border-[#9aadb6] hover:shadow-sm">
              <span className="jx-status">{item.state}</span><h3 className="mt-3 text-sm font-semibold text-[#18212b]">{item.title}</h3><p className="mt-1.5 min-h-10 text-xs leading-5 text-[#687582]">{item.description}</p><span className="mt-3 inline-flex text-xs font-semibold text-[#111111] group-hover:text-[#333333]">Open tool →</span>
            </Link>)}
          </div>
        </section>

        <section className="mt-10" aria-labelledby="lifecycle-heading">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="jx-eyebrow">04 / PRODUCT LIFECYCLE</p><h2 id="lifecycle-heading" className="mt-1 text-xl font-semibold tracking-tight">From source data to model preparation</h2></div><p className="text-xs text-[#71808a]">Current implementation status</p></div>
          <div className="mt-4 overflow-hidden rounded-[4px] border border-[#dce3e8] bg-white">
            {lifecycle.map((item, index) => <div key={item.step} className={`flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:gap-5 sm:px-5 ${index > 0 ? "border-t border-[#edf1f3]" : ""}`}>
              <span className="font-mono text-[10px] tracking-wider text-[#91a0a9]">{item.step}</span><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-[#18212b]">{item.title}</p><p className="mt-0.5 text-xs text-[#71808a]">{item.detail}</p></div><Status value={item.state} />
              <Link href={item.href} className="inline-flex min-h-9 items-center text-xs font-semibold text-[#111111] hover:text-[#333333]">{item.action} <span className="ml-2" aria-hidden="true">↗</span></Link>
            </div>)}
          </div>
        </section>

        <section className="mt-8 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
          <div className="jx-panel p-5 sm:p-6"><p className="jx-eyebrow">GOVERNANCE BY DESIGN</p><h2 className="mt-2 text-base font-semibold tracking-tight">Research trust is part of the workflow.</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-[#687582]">Project permissions, documented consent or ethics basis, private source assets, review decisions and annotation provenance help keep research data controlled.</p><div className="mt-4 flex flex-wrap gap-2">{["Project-scoped access", "Private storage controls", "Review foundations", "Audit history"].map((item) => <span key={item} className="rounded-md border border-[#dce3e8] px-2.5 py-1.5 text-[10px] font-medium text-[#61717c]">{item}</span>)}</div></div>
          <div className="rounded-[4px] border border-[#dce3e8] bg-[#f1f1f1] p-5 sm:p-6"><p className="jx-eyebrow">TRANSPARENCY</p><h2 className="mt-2 text-base font-semibold tracking-tight">No invented activity metrics.</h2><p className="mt-2 text-sm leading-6 text-[#555555]">This overview currently provides navigation and workflow status. Live project counts, pending queues and team activity will appear when verified operational summaries are available.</p><Link href="/training" className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-[#111111] hover:text-[#333333]">View model preparation <span aria-hidden="true">→</span></Link></div>
        </section>
      </div>
    </main>
  );
}
