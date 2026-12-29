"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PrototypeDataNotice } from "@/components/prototype-data-notice";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Dataset = { id: string; name: string; project_id: string; source_type: string; consent_basis: string; status: string };
type Member = { project_id: string; user_id: string; role: "owner" | "principal_investigator" | "researcher" | "reviewer" | "viewer" };
type Item = { id: string; dataset_id: string; status: string; source_kind: string; structured_payload: Record<string, string> | null };
type Curation = { id: string; dataset_item_id: string; decision: string; rationale: string; created_at: string };
type Release = { id: string; dataset_id: string; release_number: number; record_count: number; manifest: Record<string, unknown>; manifest_sha256: string; created_at: string };

const field = "jx-field";
const primary = "jx-button-primary";
const secondary = "jx-button-secondary";
const pretty = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (part) => part.toUpperCase());

export default function ReleasesPage() {
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);
  const [userId, setUserId] = useState("");
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [curations, setCurations] = useState<Curation[]>([]);
  const [releases, setReleases] = useState<Release[]>([]);
  const [datasetId, setDatasetId] = useState("");
  const [rationales, setRationales] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async (preferredId?: string) => {
    if (!supabase) { setError("Supabase is not configured."); setLoading(false); return; }
    setLoading(true); setError("");
    try {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || !auth.user) throw new Error("Sign in to access dataset governance.");
      setUserId(auth.user.id);
      const { data: datasetRows, error: datasetError } = await supabase.from("research_datasets")
        .select("id,name,project_id,source_type,consent_basis,status").order("created_at", { ascending: false });
      if (datasetError) throw new Error("Could not load datasets available to your account.");
      const nextDatasets = (datasetRows ?? []) as Dataset[];
      const nextId = preferredId && nextDatasets.some((row) => row.id === preferredId)
        ? preferredId
        : datasetId && nextDatasets.some((row) => row.id === datasetId)
          ? datasetId
          : nextDatasets[0]?.id ?? "";
      setDatasets(nextDatasets); setDatasetId(nextId);
      if (!nextDatasets.length) { setMembers([]); setItems([]); setCurations([]); setReleases([]); return; }
      const projectIds = [...new Set(nextDatasets.map((row) => row.project_id))];
      const { data: memberRows, error: memberError } = await supabase.from("research_project_members")
        .select("project_id,user_id,role").in("project_id", projectIds);
      if (memberError) throw new Error("Could not load project roles.");
      const nextMembers = (memberRows ?? []) as Member[];
      setMembers(nextMembers);
      const selectedDataset = nextDatasets.find((row) => row.id === nextId);
      if (!selectedDataset) { setItems([]); setCurations([]); setReleases([]); return; }
      const [itemResult, releaseResult] = await Promise.all([
        supabase.from("dataset_items").select("id,dataset_id,status,source_kind,structured_payload")
          .eq("dataset_id", nextId).order("created_at", { ascending: false }),
        supabase.from("dataset_releases").select("id,dataset_id,release_number,record_count,manifest,manifest_sha256,created_at")
          .eq("dataset_id", nextId).order("release_number", { ascending: false }),
      ]);
      if (itemResult.error) throw new Error("Could not load dataset items.");
      if (releaseResult.error) throw new Error("Could not load release manifests. The governance migration may not yet be applied.");
      const nextItems = (itemResult.data ?? []) as Item[];
      setItems(nextItems); setReleases((releaseResult.data ?? []) as Release[]);
      const itemIds = nextItems.map((row) => row.id);
      if (!itemIds.length) { setCurations([]); return; }
      const { data: curationRows, error: curationError } = await supabase.from("dataset_item_curation_events")
        .select("id,dataset_item_id,decision,rationale,created_at").in("dataset_item_id", itemIds)
        .order("created_at", { ascending: false });
      if (curationError) throw new Error("Could not load curation history.");
      setCurations((curationRows ?? []) as Curation[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Dataset governance could not be loaded.");
    } finally { setLoading(false); }
  }, [supabase, datasetId]);

  useEffect(() => { void load(); }, [load]);

  const selectedDataset = datasets.find((row) => row.id === datasetId);
  const role = members.find((row) => row.project_id === selectedDataset?.project_id && row.user_id === userId)?.role;
  const canManage = role === "owner" || role === "principal_investigator";
  const canCurate = canManage || role === "reviewer";
  const latestCuration = (itemId: string) => curations.find((row) => row.dataset_item_id === itemId);

  async function curate(item: Item, decision: "include" | "exclude" | "remediation_required") {
    if (!supabase || !canCurate) return;
    const rationale = (rationales[item.id] ?? "").trim();
    if (decision !== "include" && rationale.length < 3) { setError("Add a short rationale for exclusion or remediation."); return; }
    setBusy(item.id); setError(""); setNotice("");
    const { error: rpcError } = await supabase.rpc("curate_dataset_item", {
      p_dataset_item_id: item.id, p_decision: decision, p_rationale: rationale,
    });
    setBusy("");
    if (rpcError) { setError("The curation decision was not recorded. Only accepted items with an independent QA decision can be included."); return; }
    setRationales((current) => ({ ...current, [item.id]: "" }));
    setNotice("Curation decision recorded in the append-only governance history.");
    await load(datasetId);
  }

  async function createRelease() {
    if (!supabase || !canManage || !selectedDataset) return;
    setBusy("release"); setError(""); setNotice("");
    const { data, error: rpcError } = await supabase.rpc("create_dataset_release", { p_dataset_id: datasetId });
    setBusy("");
    if (rpcError) { setError("Release could not be created. Confirm rights, accepted annotations, independent reviews and curation decisions."); return; }
    setNotice(`Release ${data?.release_number ?? ""} created. Its immutable manifest is ready to export.`);
    await load(datasetId);
  }

  function downloadManifest(release: Release) {
    const body = JSON.stringify(release.manifest, null, 2);
    const blob = new Blob([body], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `jinox-dataset-${release.dataset_id}-release-${release.release_number}.json`;
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    URL.revokeObjectURL(url);
  }

  if (loading) return <main className="min-h-screen"><div className="jx-page">Loading dataset governance…</div></main>;

  return <main className="min-h-screen text-neutral-900"><div className="jx-page max-w-[1440px]">
    <header className="jx-page-header"><div><p className="jx-eyebrow">DATA OPERATIONS / GOVERNANCE</p><h1 className="jx-heading">Curation and dataset releases</h1><p className="jx-subheading">Review independently accepted annotations, record inclusion decisions and export immutable metadata manifests. Synthetic records are supported; source-file release remains gated.</p></div><Link href="/annotate" className={secondary}>Open annotation workspace</Link></header>
    <PrototypeDataNotice className="mt-5" />
    {error && <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice && <p role="status" className="jx-notice mt-5">{notice}</p>}
    <section className="jx-panel mt-6 p-5"><label className="block max-w-xl text-sm font-medium">Active dataset<select className={field} value={datasetId} onChange={(event) => { setDatasetId(event.target.value); void load(event.target.value); }}><option value="">Select a dataset</option>{datasets.map((dataset) => <option key={dataset.id} value={dataset.id}>{dataset.name}</option>)}</select></label>
      {selectedDataset && <p className="mt-2 text-xs text-neutral-500">Project role: {pretty(role ?? "no membership")} · {pretty(selectedDataset.source_type)} · Rights basis: {pretty(selectedDataset.consent_basis)}</p>}
    </section>
    {!datasets.length ? <div className="jx-empty mt-6"><p className="font-semibold">No datasets available</p><p className="mt-2 text-sm text-neutral-500">Create a research project and register a synthetic dataset first.</p><Link href="/projects" className={primary + " mt-4"}>Open projects</Link></div> : <div className="mt-6 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
      <section className="jx-panel min-w-0 p-5"><div className="flex items-center justify-between gap-3"><div><p className="jx-eyebrow">ITEM GOVERNANCE</p><h2 className="mt-1 text-lg font-semibold">Curation queue</h2></div><span className="jx-status">{items.length} items</span></div>
        {!items.length ? <div className="jx-empty mt-5"><p className="font-semibold">No items to curate</p><p className="mt-2 text-sm text-neutral-500">Add synthetic records in the annotation workspace, then complete annotation and independent QA.</p></div> : <div className="mt-4 space-y-3">{items.map((item) => {
          const latest = latestCuration(item.id);
          return <article key={item.id} className="rounded-lg border border-neutral-200 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{item.source_kind === "synthetic_structured" ? item.structured_payload?.record_code : "Approved clinical asset"}</h3><p className="mt-1 text-xs text-neutral-500">{pretty(item.status)} · {item.source_kind === "synthetic_structured" ? pretty(item.structured_payload?.category ?? "other") : "File-backed item"}</p></div><span className="jx-status">{latest ? pretty(latest.decision) : "Not curated"}</span></div>
            {latest?.rationale && <p className="mt-2 text-sm text-neutral-600">{latest.rationale}</p>}
            {canCurate && <div className="mt-3 border-t border-neutral-100 pt-3"><label className="block text-xs font-medium text-neutral-600">Rationale for exclusion or remediation<textarea className={field} rows={2} maxLength={5000} value={rationales[item.id] ?? ""} onChange={(event) => setRationales((current) => ({ ...current, [item.id]: event.target.value }))} placeholder="Required when excluding or requesting remediation." /></label><div className="mt-3 flex flex-wrap gap-2"><button type="button" className={primary} disabled={busy === item.id || item.status !== "accepted"} onClick={() => void curate(item, "include")}>Include in release</button><button type="button" className={secondary} disabled={busy === item.id} onClick={() => void curate(item, "exclude")}>Exclude</button><button type="button" className={secondary} disabled={busy === item.id} onClick={() => void curate(item, "remediation_required")}>Needs remediation</button></div></div>}
          </article>;
        })}</div>}
      </section>
      <aside className="space-y-5"><section className="jx-panel p-5"><p className="jx-eyebrow">CONTROLLED RELEASE</p><h2 className="mt-1 text-lg font-semibold">Create immutable manifest</h2><p className="mt-2 text-sm leading-6 text-neutral-600">A release includes only accepted annotations with independent QA and a latest inclusion decision. For this MVP, metadata-only export is enabled for synthetic datasets with a synthetic-data rights basis.</p><button type="button" className={primary + " mt-4 w-full"} disabled={!canManage || selectedDataset?.source_type !== "synthetic" || selectedDataset?.consent_basis !== "synthetic_data" || busy === "release"} onClick={() => void createRelease()}>{busy === "release" ? "Creating release…" : "Create synthetic dataset release"}</button>{!canManage && <p className="mt-2 text-xs text-neutral-500">Project owner or principal investigator permission is required.</p>}</section>
        <section className="jx-panel p-5"><p className="jx-eyebrow">RELEASE HISTORY</p><h2 className="mt-1 text-lg font-semibold">Immutable manifests</h2>{!releases.length ? <p className="mt-3 text-sm text-neutral-500">No releases have been created.</p> : <ul className="mt-3 space-y-3">{releases.map((release) => <li key={release.id} className="rounded-lg border border-neutral-200 p-3"><div className="flex items-center justify-between gap-2"><p className="font-semibold">Release {release.release_number}</p><span className="text-xs text-neutral-500">{release.record_count} records</span></div><p className="mt-2 break-all font-mono text-[10px] text-neutral-500">SHA-256 {release.manifest_sha256}</p><p className="mt-1 text-xs text-neutral-500">{new Date(release.created_at).toLocaleString()}</p><button type="button" className={secondary + " mt-3 w-full"} onClick={() => downloadManifest(release)}>Download manifest JSON</button></li>)}</ul>}</section></aside>
    </div>}
  </div></main>;
}
