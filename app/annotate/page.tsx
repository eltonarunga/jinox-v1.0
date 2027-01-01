"use client";

import Image from "next/image";
import { PrototypeDataNotice } from "@/components/prototype-data-notice";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Dataset = { id: string; name: string; modality: string; project_id: string; status: string; source_type: string; consent_basis: string };
type Asset = { id: string; case_id: string; modality: string; original_filename: string; storage_path: string; status: string; uploaded_at: string };
type Item = { id: string; dataset_id: string; clinical_asset_id: string | null; source_kind: string; structured_payload: Record<string, string> | null; status: string; assigned_to: string | null; created_at: string };
type Member = { user_id: string; role: "owner" | "principal_investigator" | "researcher" | "reviewer" | "viewer" };
type Annotation = { id: string; dataset_item_id: string; annotator_id: string; labels: Record<string, unknown>; notes: string; status: string; revision: number; updated_at: string };

const field = "jx-field";
const button = "jx-button-primary";
const secondary = "jx-button-secondary";
const panel = "jx-panel p-5";

function label(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

export default function AnnotatePage() {
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);
  const [userId, setUserId] = useState("");
  const [userRole, setUserRole] = useState<Member["role"] | null>(null);
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [datasetId, setDatasetId] = useState("");
  const [assets, setAssets] = useState<Asset[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [selectedItemId, setSelectedItemId] = useState("");
  const [signedUrl, setSignedUrl] = useState("");
  const [labelValue, setLabelValue] = useState("unreviewed");
  const [finding, setFinding] = useState("");
  const [notes, setNotes] = useState("");
  const [memberUserId, setMemberUserId] = useState("");
  const [memberRole, setMemberRole] = useState<"researcher" | "reviewer" | "viewer">("researcher");
  const [syntheticRecordCode, setSyntheticRecordCode] = useState("");
  const [syntheticCategory, setSyntheticCategory] = useState("caries");
  const [syntheticScenarioCode, setSyntheticScenarioCode] = useState("SYN-CARIES-01");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async (preferredDatasetId?: string) => {
    if (!supabase || !userId) return;
    setError("");
    const [datasetResult, assetResult] = await Promise.all([
      supabase.from("research_datasets").select("id,name,modality,project_id,status,source_type,consent_basis").order("created_at", { ascending: false }),
      supabase.from("clinical_assets").select("id,case_id,modality,original_filename,storage_path,status,uploaded_at").order("uploaded_at", { ascending: false }),
    ]);
    if (datasetResult.error) { setError("Could not load datasets. Check project membership."); return; }
    if (assetResult.error) { setError("Could not load authorized source assets."); return; }

    const nextDatasets = (datasetResult.data ?? []) as Dataset[];
    const nextAssets = (assetResult.data ?? []) as Asset[];
    const nextDatasetId = preferredDatasetId && nextDatasets.some((item) => item.id === preferredDatasetId)
      ? preferredDatasetId
      : datasetId && nextDatasets.some((item) => item.id === datasetId)
        ? datasetId
        : nextDatasets[0]?.id ?? "";
    const activeDataset = nextDatasets.find((item) => item.id === nextDatasetId);
    setDatasets(nextDatasets);
    setAssets(nextAssets);
    setDatasetId(nextDatasetId);

    let nextItems: Item[] = [];
    let nextMembers: Member[] = [];
    if (nextDatasetId && activeDataset) {
      const [itemResult, memberResult] = await Promise.all([
        supabase.from("dataset_items").select("id,dataset_id,clinical_asset_id,source_kind,structured_payload,status,assigned_to,created_at").eq("dataset_id", nextDatasetId).order("created_at", { ascending: false }),
        supabase.from("research_project_members").select("user_id,role").eq("project_id", activeDataset.project_id),
      ]);
      if (itemResult.error) { setError("Could not load dataset tasks."); return; }
      if (memberResult.error) { setError("Could not load project workforce permissions."); return; }
      nextItems = (itemResult.data ?? []) as Item[];
      nextMembers = (memberResult.data ?? []) as Member[];
    }
    setItems(nextItems);
    setMembers(nextMembers);
    setUserRole(nextMembers.find((member) => member.user_id === userId)?.role ?? null);

    const itemIds = nextItems.map((item) => item.id);
    if (itemIds.length) {
      const { data, error: annotationError } = await supabase.from("dataset_annotations")
        .select("id,dataset_item_id,annotator_id,labels,notes,status,revision,updated_at")
        .in("dataset_item_id", itemIds).order("updated_at", { ascending: false });
      if (annotationError) { setError("Could not load permitted annotation records."); return; }
      setAnnotations((data ?? []) as Annotation[]);
    } else {
      setAnnotations([]);
    }
    setSelectedItemId((current) => current && nextItems.some((item) => item.id === current)
      ? current
      : nextItems[0]?.id ?? "");
  }, [supabase, userId, datasetId]);

  useEffect(() => {
    let active = true;
    async function initialize() {
      if (!supabase) { setError("Supabase is not configured."); return; }
      const { data, error: authError } = await supabase.auth.getUser();
      if (!active) return;
      if (authError || !data.user) { setError("Sign in to access the annotation workspace."); return; }
      setUserId(data.user.id);
    }
    void initialize();
    return () => { active = false; };
  }, [supabase]);

  useEffect(() => { if (userId) void refresh(); }, [userId, refresh]);

  const selectedItem = items.find((item) => item.id === selectedItemId);
  const selectedAsset = assets.find((asset) => asset.id === selectedItem?.clinical_asset_id);
  const canManage = userRole === "owner" || userRole === "principal_investigator";
  const canAnnotate = userRole === "researcher" && selectedItem?.assigned_to === userId;
  const latestOwnAnnotation = annotations
    .filter((annotation) => annotation.dataset_item_id === selectedItemId && annotation.annotator_id === userId && annotation.status !== "superseded")
    .sort((a, b) => b.revision - a.revision)[0];
  const currentDraft = annotations
    .filter((annotation) => annotation.dataset_item_id === selectedItemId && annotation.annotator_id === userId && annotation.status === "draft")
    .sort((a, b) => b.revision - a.revision)[0];
  const annotationForEditing = currentDraft ?? latestOwnAnnotation;
  const counts = {
    queued: items.filter((item) => item.status === "queued").length,
    inProgress: items.filter((item) => item.status === "in_progress").length,
    submitted: items.filter((item) => item.status === "submitted").length,
    accepted: items.filter((item) => item.status === "accepted").length,
  };

  useEffect(() => {
    let active = true;
    async function loadPreview() {
      setSignedUrl("");
      if (!supabase || !selectedAsset?.storage_path) return;
      const { data, error: urlError } = await supabase.storage.from("jinox-clinical-assets").createSignedUrl(selectedAsset.storage_path, 300);
      if (active && !urlError && data?.signedUrl) setSignedUrl(data.signedUrl);
    }
    void loadPreview();
    return () => { active = false; };
  }, [supabase, selectedAsset?.storage_path]);

  useEffect(() => {
    setLabelValue(typeof annotationForEditing?.labels?.label === "string" ? annotationForEditing.labels.label : "unreviewed");
    setFinding(typeof annotationForEditing?.labels?.finding === "string" ? annotationForEditing.labels.finding : "");
    setNotes(annotationForEditing?.notes ?? "");
  }, [selectedItemId, annotationForEditing?.id, annotationForEditing?.labels?.label, annotationForEditing?.labels?.finding, annotationForEditing?.notes]);

  async function addAsset(assetId: string) {
    if (!supabase || !datasetId || !userId || !canManage) return;
    const asset = assets.find((item) => item.id === assetId);
    if (!asset || asset.status !== "approved") { setError("Only approved assets can enter an annotation dataset."); return; }
    setBusy(true); setError(""); setNotice("");
    const { error: insertError } = await supabase.from("dataset_items").insert({ dataset_id: datasetId, clinical_asset_id: assetId, added_by: userId });
    setBusy(false);
    if (insertError) { setError(insertError.code === "23505" ? "This asset is already in the selected dataset." : "The approved asset could not be added."); return; }
    setNotice("Approved asset added to the unassigned task queue.");
    await refresh(datasetId);
  }

  async function addSyntheticItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !canManage || !datasetId) return;
    const recordCode = syntheticRecordCode.trim().toUpperCase();
    if (!/^SYN-[A-Z0-9]{4,16}$/.test(recordCode)) { setError("Use a synthetic record code such as SYN-0001."); return; }
    setBusy(true); setError(""); setNotice("");
    const { error: createError } = await supabase.rpc("create_synthetic_dataset_item", {
      p_dataset_id: datasetId, p_record_code: recordCode, p_category: syntheticCategory, p_scenario_code: syntheticScenarioCode,
    });
    setBusy(false);
    if (createError) { setError(createError.message.includes("duplicate key") ? "That synthetic record code already exists in this dataset." : "Could not create the synthetic annotation task. Confirm this is a synthetic dataset and you manage its project."); return; }
    setSyntheticRecordCode("");
    setNotice("Synthetic structured record added to the annotation queue.");
    await refresh(datasetId);
  }

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !canManage || userRole !== "owner") return;
    const normalizedId = memberUserId.trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(normalizedId)) {
      setError("Enter a valid existing Supabase Auth user UUID.");
      return;
    }
    const activeDataset = datasets.find((item) => item.id === datasetId);
    if (!activeDataset) return;
    setBusy(true); setError(""); setNotice("");
    const { error: memberError } = await supabase.from("research_project_members").insert({
      project_id: activeDataset.project_id, user_id: normalizedId, role: memberRole,
    });
    setBusy(false);
    if (memberError) { setError(memberError.code === "23505" ? "That user is already a project member." : "Could not add this project member. Confirm the user exists and you own the project."); return; }
    setMemberUserId("");
    setNotice("Project membership added. The user can now access only the project resources allowed by their role.");
    await refresh(datasetId);
  }

  async function assignItem(itemId: string, assigneeId: string) {
    if (!supabase || !canManage) return;
    setBusy(true); setError(""); setNotice("");
    const { error: assignmentError } = await supabase.from("dataset_items")
      .update({ assigned_to: assigneeId || null }).eq("id", itemId);
    setBusy(false);
    if (assignmentError) { setError("Task assignment failed. Select a researcher who is a member of this project."); return; }
    setNotice(assigneeId ? "Task assigned to the selected researcher." : "Task returned to the unassigned queue.");
    await refresh(datasetId);
  }

  async function saveAnnotation(submit: boolean) {
    if (!supabase || !selectedItemId || !canAnnotate) { setError("Only the researcher assigned to this task can save its annotation."); return; }
    setBusy(true); setError(""); setNotice("");
    const { error: saveError } = await supabase.rpc("save_dataset_annotation", {
      p_dataset_item_id: selectedItemId,
      p_labels: { label: labelValue, finding },
      p_notes: notes,
      p_submit: submit,
    });
    setBusy(false);
    if (saveError) { setError("The annotation could not be saved. Refresh the task and verify that it is still assigned to you."); return; }
    setNotice(submit ? "Annotation submitted. The task is now awaiting independent review." : "Draft saved.");
    await refresh(datasetId);
  }

  const includedIds = new Set(items.map((item) => item.clinical_asset_id));
  const eligibleAssets = canManage
    ? assets.filter((asset) => asset.status === "approved" && !includedIds.has(asset.id))
    : [];

  return (
    <main className="min-h-screen text-neutral-900">
      <div className="jx-page max-w-[1500px]">
        <header className="jx-page-header">
          <div className="max-w-3xl">
            <p className="jx-eyebrow">DATA OPERATIONS / ANNOTATION</p>
            <h1 className="jx-heading">Annotation workspace</h1>
            <p className="jx-subheading">Prepare annotation tasks, assign researchers, and capture structured labels. Independent review takes place in the Quality Assurance workspace.</p>
          </div>
          <Link href="/quality" className={secondary + " shrink-0"}>
            Open quality assurance <span className="ml-2" aria-hidden="true">→</span>
          </Link>
        </header>
        <PrototypeDataNotice className="mt-5" />
        {error && <div role="alert" aria-live="assertive" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
        {notice && <div role="status" aria-live="polite" className="jx-notice mb-4">{notice}</div>}

        <section aria-label="Annotation workflow summary" className="mb-5 mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Queue", items.filter((item) => item.status === "queued").length],
            ["In progress", counts.inProgress],
            ["Awaiting QA", counts.submitted],
            ["Accepted", counts.accepted],
          ].map(([title, value]) => <div key={title} className="jx-panel p-4"><p className="text-xs font-semibold uppercase tracking-wide text-[#71808a]">{title}</p><p className="mt-2 text-2xl font-semibold tabular-nums text-[#18212b]">{value}</p></div>)}
        </section>

        <section className="jx-panel mt-5 p-5">
          <label className="block max-w-xl text-sm font-semibold">Active dataset
            <select className={field} value={datasetId} onChange={(event) => { setDatasetId(event.target.value); void refresh(event.target.value); }}>
              <option value="">Select a dataset</option>
              {datasets.map((dataset) => <option key={dataset.id} value={dataset.id}>{dataset.name} · {label(dataset.modality)}</option>)}
            </select>
          </label>
          {userRole && <p className="mt-2 text-xs text-neutral-500">Project role: {label(userRole)}</p>}
        </section>

        {canManage && userRole === "owner" && datasets.some((dataset) => dataset.id === datasetId) && (
          <section className="mt-5 grid gap-4 lg:grid-cols-[1fr_1fr]">
            <form onSubmit={addMember} className={panel}>
              <h2 className="font-semibold">Project workforce</h2>
              <p className="mt-1 text-sm text-neutral-500">Add an existing Supabase Auth user to this project. Invitations and email lookup are not yet implemented.</p>
              <label className="mt-3 block text-sm font-medium">User UUID<input className={field} value={memberUserId} onChange={(event) => setMemberUserId(event.target.value)} placeholder="00000000-0000-4000-8000-000000000000" /></label>
              <label className="mt-3 block text-sm font-medium">Project role
                <select className={field} value={memberRole} onChange={(event) => setMemberRole(event.target.value as typeof memberRole)}>
                  <option value="researcher">Researcher / annotator</option><option value="reviewer">Independent reviewer</option><option value="viewer">Viewer</option>
                </select>
              </label>
              <button className={button + " mt-4"} type="submit" disabled={busy}>Add project member</button>
              <div className="mt-4 border-t border-neutral-100 pt-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Current project members</p>
                <ul className="mt-2 space-y-1 text-xs text-neutral-600">
                  {members.map((member) => <li key={member.user_id} className="flex flex-wrap justify-between gap-2"><span className="font-mono">{member.user_id}</span><span>{label(member.role)}</span></li>)}
                </ul>
              </div>
            </form>
            {datasets.find((dataset) => dataset.id === datasetId)?.source_type === "synthetic" && datasets.find((dataset) => dataset.id === datasetId)?.consent_basis === "synthetic_data" && (
              <form onSubmit={addSyntheticItem} className={panel}>
                <h2 className="font-semibold">Add synthetic structured record</h2>
                <p className="mt-1 text-sm text-neutral-500">Create a controlled metadata-only task. No file or patient information is accepted here.</p>
                <label className="mt-3 block text-sm font-medium">Synthetic record code<input className={field} value={syntheticRecordCode} onChange={(event) => setSyntheticRecordCode(event.target.value)} placeholder="SYN-0001" maxLength={20} required /></label>
                <label className="mt-3 block text-sm font-medium">Category<select className={field} value={syntheticCategory} onChange={(event) => setSyntheticCategory(event.target.value)}><option value="caries">Caries</option><option value="periodontal">Periodontal</option><option value="fluorosis">Fluorosis</option><option value="oral_mucosa">Oral mucosa</option><option value="occlusion">Occlusion</option><option value="other">Other</option></select></label>
                <label className="mt-3 block text-sm font-medium">Scenario code<input className={field} value={syntheticScenarioCode} onChange={(event) => setSyntheticScenarioCode(event.target.value.toUpperCase())} maxLength={44} pattern="SYN-[A-Z0-9-]{3,40}" required /></label>
                <button className={button + " mt-4"} type="submit" disabled={busy}>Create annotation task</button>
              </form>
            )}
            <section className={panel}>
              <h2 className="font-semibold">Approved assets ready for curation</h2>
              <p className="mt-1 text-sm text-neutral-500">Only approved assets can be added to this dataset. Pending, rejected, and quarantined files stay outside annotation operations.</p>
              <div className="mt-3 space-y-2">
                {eligibleAssets.map((asset) => <div key={asset.id} className="flex items-center justify-between gap-3 rounded-lg border border-neutral-100 p-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{asset.original_filename}</p><p className="text-xs text-neutral-500">{label(asset.modality)}</p></div><button type="button" className={secondary} disabled={busy || !datasetId} onClick={() => void addAsset(asset.id)}>Add to dataset</button></div>)}
                {!eligibleAssets.length && <p className="text-sm text-neutral-500">No approved unassigned assets are available in this workspace.</p>}
              </div>
            </section>
          </section>
        )}

        <section aria-label="Annotation task workspace" className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(280px,340px)_minmax(0,1fr)]">
          <aside className="jx-panel p-4 lg:sticky lg:top-6">
            <div className="flex items-center justify-between gap-3"><div><p className="jx-eyebrow">WORK QUEUE</p><h2 className="mt-1 font-semibold text-[#18212b]">Task queue</h2></div><button type="button" className={secondary} onClick={() => void refresh(datasetId)}>Refresh</button></div>
            <div className="mt-3 max-h-[65vh] space-y-2 overflow-y-auto pr-1">
              {items.map((item) => {
                const asset = assets.find((candidate) => candidate.id === item.clinical_asset_id);
                const assignee = members.find((member) => member.user_id === item.assigned_to);
                return <button key={item.id} type="button" onClick={() => setSelectedItemId(item.id)} className={`w-full rounded-lg border p-3 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#527887] ${selectedItemId === item.id ? "border-[#315f70] bg-[#edf4f5] ring-1 ring-[#315f70]/10" : "border-[#dce3e8] hover:bg-[#f7f9fa]"}`}>
                  <span className="block truncate text-sm font-medium">{item.source_kind === "synthetic_structured" ? item.structured_payload?.record_code ?? "Synthetic record" : asset?.original_filename ?? "Authorized source asset"}</span>
                  <span className="mt-1 block text-xs text-neutral-500">{label(item.status)} · {assignee ? `Assigned: ${assignee.user_id.slice(0, 8)}…` : "Unassigned"}</span>
                </button>;
              })}
              {!items.length && <div className="jx-empty px-3 py-6"><p className="text-sm font-semibold text-[#18212b]">No annotation tasks available</p><p className="mt-2 text-xs leading-5 text-neutral-600">{canManage ? "Add an approved asset or create a synthetic structured record to create the first task." : "Tasks assigned to your account will appear here when available."}</p></div>}
            </div>
          </aside>

          <section className="jx-panel min-w-0 p-5 sm:p-6">
            {!selectedItem ? <div className="jx-empty flex min-h-64 flex-col items-center justify-center"><p className="font-semibold text-[#18212b]">Select an authorized task</p><p className="mt-2 max-w-sm text-sm leading-6 text-neutral-500">Choose a task from the queue to inspect its authorized source record and annotation history.</p></div> : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><p className="text-xs uppercase tracking-wider text-neutral-500">{selectedItem.source_kind === "synthetic_structured" ? "Synthetic structured record" : "Source asset"}</p><h2 className="mt-1 break-words text-lg font-semibold">{selectedItem.source_kind === "synthetic_structured" ? selectedItem.structured_payload?.record_code : selectedAsset?.original_filename}</h2><p className="mt-1 text-sm text-neutral-500">{selectedItem.source_kind === "synthetic_structured" ? `${label(selectedItem.structured_payload?.category ?? "other")} · ${selectedItem.structured_payload?.scenario_code}` : `${label(selectedAsset?.modality ?? "other")} · ${label(selectedAsset?.status ?? "unknown")}`}</p></div>
                  <span className="jx-status">{label(selectedItem.status)}</span>
                </div>

                {canManage && <div className="max-w-lg">
                  <label className="block text-sm font-medium">Assign to project researcher
                    <select className={field} value={selectedItem.assigned_to ?? ""} disabled={busy || selectedItem.status !== "queued"} onChange={(event) => void assignItem(selectedItem.id, event.target.value)}>
                      <option value="">Unassigned</option>
                      {members.filter((member) => member.role === "researcher").map((member) => <option key={member.user_id} value={member.user_id}>{member.user_id}</option>)}
                    </select>
                  </label>
                  {selectedItem.status !== "queued" && <p className="mt-1 text-xs text-neutral-500">Assignment is locked after work begins. A separately audited reassignment workflow is not yet available.</p>}
                </div>}

                {selectedItem.source_kind === "synthetic_structured" ? <div className="rounded-lg border border-dashed border-neutral-200 bg-neutral-50 p-5"><p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Synthetic source payload</p><dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3"><div><dt className="text-xs text-neutral-500">Record code</dt><dd className="mt-1 font-mono">{selectedItem.structured_payload?.record_code}</dd></div><div><dt className="text-xs text-neutral-500">Category</dt><dd className="mt-1">{label(selectedItem.structured_payload?.category ?? "other")}</dd></div><div><dt className="text-xs text-neutral-500">Scenario</dt><dd className="mt-1 font-mono">{selectedItem.structured_payload?.scenario_code}</dd></div></dl><p className="mt-3 text-xs text-neutral-500">This record contains controlled synthetic metadata only; it is not a patient record or clinical conclusion.</p></div> : signedUrl ? <div className="relative mt-2 h-[min(65vh,680px)] min-h-[320px] overflow-hidden rounded-lg border border-[#dce3e8] bg-[#f4f7f8] p-2"><Image src={signedUrl} alt="Authorized private source asset preview" fill unoptimized sizes="(max-width: 1280px) 100vw, 60vw" className="object-contain" /></div> : <div className="jx-empty flex min-h-48 items-center justify-center p-6 text-sm text-neutral-500">Preview is unavailable for this file type or your role cannot access its private object.</div>}
                {selectedItem.source_kind === "clinical_asset" && <p className="text-xs leading-5 text-[#71808a]">SOURCE EVIDENCE · Signed preview URLs expire after five minutes. The source file remains private.</p>}

                {canAnnotate ? <form className="space-y-4 border-t border-neutral-100 pt-5" onSubmit={(event) => { event.preventDefault(); void saveAnnotation(false); }}>
                  <div><p className="text-xs font-bold uppercase tracking-wider text-neutral-500">Annotation schema · oral-health-v1</p><h2 className="mt-1 text-lg font-semibold">Annotate assigned item</h2><p className="mt-1 text-sm text-neutral-500">Record a research label and uncertainty; this is not an automated clinical conclusion.</p></div>
                  <label className="block text-sm font-medium">Primary label<select className={field} value={labelValue} onChange={(event) => setLabelValue(event.target.value)}><option value="unreviewed">Unreviewed / uncertain</option><option value="caries_present">Caries present</option><option value="caries_absent">Caries absent</option><option value="fluorosis_present">Fluorosis present</option><option value="fluorosis_absent">Fluorosis absent</option><option value="periodontal_findings">Periodontal findings</option><option value="oral_mucosal_finding">Oral mucosal finding</option><option value="not_assessable">Not assessable</option><option value="other">Other</option></select></label>
                  <label className="block text-sm font-medium">Structured finding<textarea className={field} rows={4} maxLength={3000} value={finding} onChange={(event) => setFinding(event.target.value)} placeholder="Describe visible findings, region, uncertainty, or annotation rationale." /></label>
                  <label className="block text-sm font-medium">Annotator notes<textarea className={field} rows={3} maxLength={5000} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Optional context; do not include direct identifiers." /></label>
                  {annotationForEditing && <p className="rounded-lg bg-neutral-50 p-3 text-xs text-neutral-600">{currentDraft ? "Draft revision" : "Previous submitted revision"}: {annotationForEditing.revision}. Use this as context when responding to a change request.</p>}
                  <div className="flex flex-wrap gap-2"><button className={button} type="submit" disabled={busy}>{busy ? "Saving…" : "Save draft"}</button><button className={secondary} type="button" disabled={busy} onClick={() => void saveAnnotation(true)}>Submit for independent review</button></div>
                </form> : selectedItem.status === "submitted" ? <div className="border-t border-neutral-100 pt-5">
                  <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4">
                    <p className="text-sm font-semibold">Submitted for independent review</p>
                    <p className="mt-1 text-sm leading-5 text-neutral-600">This annotation is awaiting a reviewer decision. Reviewers and project leads should use the dedicated Quality Assurance workspace to inspect the submission and record the outcome.</p>
                    <Link href="/quality" className="mt-3 inline-flex min-h-10 items-center rounded-lg bg-neutral-900 px-3 py-2 text-xs font-semibold text-white hover:bg-neutral-700">Go to quality assurance <span className="ml-2" aria-hidden="true">→</span></Link>
                  </div>
                </div> : <div className="border-t border-neutral-100 pt-4"><p className="text-sm font-medium">{canManage ? "Task management view" : userRole === "reviewer" ? "No submitted annotation is awaiting review on this item." : "This item is not assigned to your annotator account."}</p><p className="mt-1 text-xs leading-5 text-neutral-500">Drafts, submissions, and review decisions are governed by project membership and database policies.</p></div>}
              </div>
            )}
          </section>
        </section>
      </div>
    </main>
  );
}
