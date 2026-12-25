"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";

type Asset = {
  id: string;
  case_id: string;
  owner_id: string;
  modality: string;
  original_filename: string;
  content_type: string;
  byte_size: number;
  storage_path: string;
  status: string;
  uploaded_at: string;
};
type Review = {
  id: string;
  asset_id: string;
  reviewer_id: string;
  decision: string;
  reason: string;
  created_at: string;
};
type Decision = "approve" | "reject" | "quarantine";

const supabase = getSupabaseBrowserClient();
const modalities = [
  "intraoral_photo",
  "panoramic_xray",
  "periapical_xray",
  "bitewing_xray",
  "cbct",
  "intraoral_scan",
  "clinical_record",
  "environmental_dataset",
  "other",
];

function humanSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function label(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

export default function AssetReviewPage() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [role, setRole] = useState<string | null>(null);
  const [actorId, setActorId] = useState("");
  const [filter, setFilter] = useState("all");
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      if (!supabase) throw new Error("Supabase is not configured.");
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || !auth.user) throw new Error("Sign in with an administrator account.");
      const { data: own, error: roleError } = await supabase
        .from("profiles").select("role").eq("id", auth.user.id).single();
      if (roleError) throw roleError;
      setRole(own.role);
      setActorId(auth.user.id);
      if (own.role !== "admin") {
        setAssets([]);
        setReviews([]);
        return;
      }
      const [assetResult, reviewResult] = await Promise.all([
        supabase.from("clinical_assets")
          .select("id,case_id,owner_id,modality,original_filename,content_type,byte_size,storage_path,status,uploaded_at")
          .eq("status", "pending_review")
          .order("uploaded_at", { ascending: false })
          .limit(100),
        supabase.from("clinical_asset_reviews")
          .select("id,asset_id,reviewer_id,decision,reason,created_at")
          .order("created_at", { ascending: false })
          .limit(25),
      ]);
      if (assetResult.error) throw assetResult.error;
      if (reviewResult.error) throw reviewResult.error;
      setAssets((assetResult.data ?? []) as Asset[]);
      setReviews((reviewResult.data ?? []) as Review[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load asset review queue.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function createPreview(asset: Asset) {
    if (!supabase) return;
    setError("");
    const { data, error: previewError } = await supabase.storage
      .from("jinox-clinical-assets")
      .createSignedUrl(asset.storage_path, 300);
    if (previewError || !data?.signedUrl) {
      setError(previewError?.message ?? "A temporary preview link could not be created.");
      return;
    }
    setPreviewUrls((current) => ({ ...current, [asset.id]: data.signedUrl }));
  }

  async function submitDecision(asset: Asset, decision: Decision) {
    if (!supabase) return;
    const reason = (reasons[asset.id] ?? "").trim();
    if (decision !== "approve" && !reason) {
      setError("A reason is required for rejection or quarantine.");
      return;
    }
    const actionLabel = decision === "approve" ? "approve" : decision === "reject" ? "reject" : "quarantine";
    if (!window.confirm(`Confirm you want to ${actionLabel} this asset? This decision cannot be changed in the review queue.`)) return;
    setBusyId(asset.id);
    setError("");
    setNotice("");
    const { error: reviewError } = await supabase.rpc("review_clinical_asset", {
      p_asset_id: asset.id,
      p_decision: decision,
      p_reason: reason,
    });
    if (reviewError) {
      setError(reviewError.message);
    } else {
      setNotice(`${asset.original_filename}: ${label(decision)} decision recorded.`);
      setReasons((current) => ({ ...current, [asset.id]: "" }));
      setPreviewUrls((current) => {
        const next = { ...current };
        delete next[asset.id];
        return next;
      });
      await load();
    }
    setBusyId("");
  }

  const visibleAssets = filter === "all" ? assets : assets.filter((asset) => asset.modality === filter);

  if (loading) {
    return <main className="jx-page grid min-h-[60vh] place-items-center text-sm text-slate-500">Loading asset review queue…</main>;
  }

  if (role !== "admin" && !error) {
    return <main className="jx-page max-w-3xl">
      <p className="jx-eyebrow">Collection governance</p><h1 className="jx-heading">Administrator access required</h1>
      <p className="jx-subheading">Asset review is restricted to global administrators. Project annotation reviewer access does not grant permission to approve uploaded assets.</p>
      <Link href="/admin" className="jx-button-secondary mt-5">Back to administration</Link>
    </main>;
  }

  return (
    <main className="min-h-screen text-[#18212b]"><div className="jx-page max-w-6xl">

        <header className="jx-page-header">
          <div>
            <Link href="/admin" className="text-sm font-semibold text-slate-700 hover:text-black">← Administration</Link>
            <p className="jx-eyebrow mt-3">Collection governance</p>
            <h1 className="jx-heading mt-2">Asset review queue</h1>
            <p className="jx-subheading mt-2 max-w-2xl">Review pending uploads before they can be added to annotation datasets. Every decision is recorded in an append-only audit history.</p>
          </div>
          <button type="button" onClick={() => void load()} className="jx-button-secondary">Refresh queue</button>
        </header>

        <div className="jx-notice mt-5 border-amber-200 bg-amber-50 text-amber-950" role="note">
          This queue does not perform malware scanning, binary content verification, archive inspection, DICOM tag de-identification or image-pixel redaction. A human approval decision is not a substitute for those controls. Do not approve files until the project’s data-governance requirements have been met.
        </div>
        {error && <p role="alert" className="jx-notice mt-4 border-red-200 bg-red-50 text-red-800">{error}</p>}
        {notice && <p role="status" className="jx-notice mt-4 border-emerald-200 bg-emerald-50 text-emerald-900">{notice}</p>}

        <section className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="jx-eyebrow">Collection intake</p><h2 className="jx-panel-heading mt-1">Pending uploads</h2><p className="mt-1 text-sm text-slate-500">{assets.length} pending item(s) · showing up to 100</p></div>
            <label className="text-sm font-medium">Modality
              <select value={filter} onChange={(event) => setFilter(event.target.value)} className="jx-field ml-2 mt-2 min-h-10 max-w-56 py-2">
                <option value="all">All modalities</option>
                {modalities.map((modality) => <option key={modality} value={modality}>{label(modality)}</option>)}
              </select>
            </label>
          </div>
          {visibleAssets.length === 0 ? (
            <div className="jx-empty mt-4">
              <h3 className="font-semibold">No pending uploads</h3>
              <p className="mt-2 text-sm text-slate-500">New uploads that pass intake registration will appear here.</p>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {visibleAssets.map((asset) => (
                <article key={asset.id} className="jx-panel p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="break-all font-semibold">{asset.original_filename}</h3>
                      <p className="mt-1 text-sm text-slate-500">{label(asset.modality)} · {asset.content_type} · {humanSize(asset.byte_size)}</p>
                      <p className="mt-1 break-all text-xs text-slate-400">Asset {asset.id} · Case {asset.case_id} · Uploaded {new Date(asset.uploaded_at).toLocaleString()}</p>
                    </div>
                    <span className="jx-status">Pending review</span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <button type="button" onClick={() => void createPreview(asset)} className="jx-button-secondary">Generate 5-minute file link</button>
                    {previewUrls[asset.id] && <a href={previewUrls[asset.id]} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold underline">Open private file</a>}
                    <span className="text-xs text-slate-500">Uploader: {asset.owner_id}</span>
                    {asset.owner_id === actorId && <span className="text-xs font-medium text-amber-800">You uploaded this item; another administrator must review it.</span>}
                  </div>

                  <label className="mt-4 block text-sm font-medium">Review rationale
                    <span className="mt-1 block text-xs font-normal text-slate-500">Record an operational reason only. Do not include patient names, identifiers or other sensitive clinical details.</span>
                    <textarea value={reasons[asset.id] ?? ""} onChange={(event) => setReasons((current) => ({ ...current, [asset.id]: event.target.value }))} maxLength={2000} rows={2} className="jx-field mt-2 w-full py-3" placeholder="Required for rejection or quarantine; optional for approval." />
                  </label>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" disabled={busyId === asset.id || asset.owner_id === actorId} onClick={() => void submitDecision(asset, "approve")} className="jx-button-primary disabled:cursor-not-allowed disabled:opacity-50">Approve</button>
                    <button type="button" disabled={busyId === asset.id || asset.owner_id === actorId} onClick={() => void submitDecision(asset, "reject")} className="jx-button-secondary disabled:cursor-not-allowed disabled:opacity-50">Reject</button>
                    <button type="button" disabled={busyId === asset.id || asset.owner_id === actorId} onClick={() => void submitDecision(asset, "quarantine")} className="jx-button-secondary border-amber-400 text-amber-900 disabled:cursor-not-allowed disabled:opacity-50">Quarantine</button>
                    {busyId === asset.id && <span role="status" className="self-center text-xs text-slate-500">Recording decision…</span>}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="jx-panel mt-10 overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4">
            <p className="jx-eyebrow">Audit trail</p><h2 className="jx-panel-heading mt-1">Recent review history</h2>
            <p className="mt-1 text-sm text-slate-500">Latest 25 decisions; records cannot be edited or deleted through the application.</p>
          </div>
          {reviews.length ? <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Decision</th><th className="px-5 py-3">Asset</th><th className="px-5 py-3">Reviewer</th><th className="px-5 py-3">Rationale</th><th className="px-5 py-3">Date</th></tr></thead>
            <tbody>{reviews.map((review) => <tr key={review.id} className="border-t border-slate-100 align-top">
              <td className="px-5 py-4 font-medium">{label(review.decision)}</td>
              <td className="px-5 py-4 font-mono text-xs">{review.asset_id}</td>
              <td className="px-5 py-4 font-mono text-xs">{review.reviewer_id}</td>
              <td className="max-w-sm whitespace-pre-wrap px-5 py-4 text-slate-600">{review.reason || "—"}</td>
              <td className="px-5 py-4 text-slate-500">{new Date(review.created_at).toLocaleString()}</td>
            </tr>)}</tbody>
          </table></div> : <div className="jx-empty m-4"><p>No asset review decisions have been recorded yet.</p></div>}
        </section>
      </div>
    </div></main>
  );
}
