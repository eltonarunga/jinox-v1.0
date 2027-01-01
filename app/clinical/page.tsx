import Link from "next/link";

const tools = [
  { number: "01", title: "Clinical assessments", description: "Record clinician-entered impressions for pseudonymous cases. This is a documentation workflow, not an AI diagnostic engine.", href: "/diagnostics", status: "Human-entered" },
  { number: "02", title: "Environmental data", description: "Register fluoride and related sample measurements with source references.", href: "/environment", status: "Data entry" },
  { number: "03", title: "Genetics protocols", description: "Document study populations, evidence and ethics status. Individual genetic prediction is disabled.", href: "/genetics", status: "Planning only" },
  { number: "04", title: "Case records", description: "Review pseudonymous case metadata, uploaded asset inventory and dated observations.", href: "/twin", status: "Record viewer" },
];

export default function ToolsPage() {
  return (
    <main className="min-h-screen text-[#111111]">
      <div className="jx-page max-w-6xl">
        <header className="jx-page-header">
          <div><p className="jx-eyebrow">JINOX AI / RESEARCH TOOLS</p><h1 className="jx-heading">Specialist research workspaces</h1><p className="jx-subheading">Supporting workflows for clinical documentation, environmental measurements and research protocol management alongside the core data lifecycle.</p></div>
        </header>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {tools.map((tool) => <Link key={tool.href} href={tool.href} className="group rounded-xl border border-[#e5e5e5] bg-white p-5 transition hover:border-[#999999] hover:shadow-sm">
            <div className="flex items-center justify-between gap-3"><span className="font-mono text-[10px] text-[#91a0a9]">{tool.number}</span><span className="jx-status">{tool.status}</span></div>
            <h2 className="mt-4 text-base font-semibold text-[#111111]">{tool.title} <span className="text-[#111111]">→</span></h2>
            <p className="mt-2 text-sm leading-6 text-[#666666]">{tool.description}</p>
          </Link>)}
        </div>
        <section className="jx-panel mt-6 flex flex-wrap items-center justify-between gap-4 p-5">
          <div><p className="jx-eyebrow">PLATFORM ADMINISTRATION</p><h2 className="mt-1 text-sm font-semibold">Account and access management</h2><p className="mt-1 text-xs text-[#666666]">Administrator access is required to manage user roles.</p></div>
          <Link href="/admin" className="jx-button-secondary">Open administration <span aria-hidden="true">→</span></Link>
        </section>
      </div>
    </main>
  );
}
