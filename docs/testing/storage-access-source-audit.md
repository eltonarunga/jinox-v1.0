# Storage access and asset-integrity source audit

**Date:** 2026-12-27  
**Reviewed main commit:** `61996e698e8fcd5092dd204259e3efca960300cd`  
**Scope:** Tracked application source, migrations, and staging-test definitions only.  
**Environment:** GitHub source review; no Supabase project was queried and no storage object was read, written, or deleted.

## Executive finding

The clinical asset bucket is configured as private in the tracked migrations, and the upload path is constrained by owner/case prefixes, consent state, size limits, and a MIME allowlist. The asset metadata table also has a trigger that prevents authenticated clients from changing review state or rewriting the asset's metadata after registration.

However, the original Storage-object UPDATE and DELETE policies remain in the tracked migration chain after the later asset-intake hardening. The later migration replaces the upload INSERT policy and removes UPDATE privileges from `public.clinical_assets`; it does not drop the Storage-object UPDATE or DELETE policies.

This creates a source-level integrity gap: an authenticated owner can still update or delete a Storage object under their own case path, even after an asset has been registered or approved. The frontend uses `upsert: false`, but client behaviour is not an authorization boundary. Replacing the object can make the stored bytes diverge from the metadata, checksum, review decision, and any later dataset lineage. Deleting the object can leave a metadata row and review history pointing to a missing file.

Treat this as a tracked-source finding pending confirmation against the actual staging schema and effective Storage policies. Do not infer that the deployed project has exactly this policy state.

## Source evidence

| Area | Tracked source | Finding |
|---|---|---|
| Bucket privacy | `20261027003000_multimodal_data_intake.sql` | Creates/updates `jinox-clinical-assets` with `public = false` and a 100 MiB bucket limit. |
| Initial Storage permissions | `20261027003000_multimodal_data_intake.sql` | Creates owner-scoped SELECT, INSERT, UPDATE, and DELETE policies on `storage.objects`. |
| Upload policy hardening | `20261105000000_asset_intake_governance.sql` | Replaces the INSERT policy with owner/case path, open-case, consent, MIME metadata, and size checks. |
| Metadata hardening | `20261105000000_asset_intake_governance.sql` | Removes authenticated UPDATE on `clinical_assets`; the trigger enforces owner, pending-review state, generated path, modality/MIME, byte-size and object-metadata consistency. |
| Review workflow | `20261106000000_asset_review_workflow.sql` | Adds an admin-only review RPC and append-only review history; approved/rejected/quarantined assets have a review row protected by an `ON DELETE RESTRICT` foreign key. |
| Admin preview | `20261106000000_asset_review_workflow.sql`, `app/admin/assets-review/page.tsx` | Admin preview uses a five-minute signed URL. The admin Storage SELECT policy is scoped to this private bucket. |
| Normal upload client | `app/data/page.tsx` | Uses `upload(..., { upsert: false })`; on registration/import failure it deletes the pending metadata row where applicable, then removes the object. |
| Existing integration coverage | `tests/integration/research-access.test.mjs` | Tests approved asset reads and metadata review protections. |
| Storage integrity regression tests | `tests/integration/storage-integrity.test.mjs` (PR #181) | Adds strict-staging tests for registered-object overwrite/delete denial, unrelated-user denial, and cleanup of an unregistered orphan upload. The tests are wired into the manual staging workflow but have not been executed against staging; the current broad owner policies are expected to fail the registered-object negative tests until a reviewed forward-only migration is applied. |

## Required remediation

The new test file establishes the required behavior but does not remediate the policy. It must remain a failing release gate until the forward-only policy correction is reviewed and verified in disposable staging.

Prepare a forward-only migration after reviewing the actual staging Storage policies and grants:

1. Drop the legacy owner UPDATE policy on `storage.objects` for `jinox-clinical-assets`. No current application upload flow requires object replacement; normal upload uses `upsert: false`.
2. Replace the owner DELETE policy with a cleanup-only rule: allow deletion only for an object under the caller's own open, consent-eligible case path when no `clinical_assets` row references that bucket/path. This preserves cleanup of orphaned uploads and the existing client rollback sequence, while preventing deletion of registered assets.
3. Preserve the private bucket, owner/case scoping, approved-asset project access, and administrator review access. Do not weaken the SELECT policy.
4. Confirm effective grants and all permissive policies on `storage.objects`; removing one policy is insufficient if another permissive policy grants the same operation.
5. Add disposable-staging integration tests proving: an owner cannot overwrite a registered asset; an owner cannot delete a registered asset; an owner can remove an unregistered orphan created by a failed metadata registration; an unrelated user cannot update/delete; authorized approved-asset readers can still create short-lived signed URLs; and URL expiry behaves as documented.
6. Run the strict staging workflow with dedicated synthetic users and disposable object fixtures. Record test counts and skipped tests. Do not mark Gate C verified from ordinary CI or source inspection.

The cleanup-only DELETE rule must be tested with the actual deployed schema and policy evaluation semantics before it is merged. The application currently deletes a pending metadata row before removing its object when structured import fails; this order should remain explicit in the regression test.

## Existing limitations that remain

- `validateUpload` runs in the browser. Extension and size checks are useful UX validation, not a server-side content-security boundary.
- Supabase bucket MIME restrictions and Storage object `mimetype` metadata are allowlists over client-supplied metadata, not binary signature verification.
- No malware scanning, safe archive inspection, DICOM metadata de-identification, or image-pixel redaction is implemented by the reviewed workflow.
- A human asset-review decision does not establish that file inspection or de-identification occurred.
- Five-minute signed URLs limit exposure duration but are bearer links until expiry; expiry/revocation behaviour still needs staging verification.
- No real-patient-data readiness is established.

## Gate mapping

- **JX-004 / Gate A and C:** effective Storage policies, object path isolation, overwrite/delete denial, signed URL access and expiry require strict staging tests.
- **JX-005 / Gate C:** server-side byte inspection, malware scanning, archive handling and medical-image de-identification remain unimplemented.
- **JX-016:** controlled dataset export remains blocked on storage integrity, file inspection, governance, and staging authorization.

## Safety and change control

This audit proposes no remote database operation. Do not apply a migration, alter Storage policies, or inspect production data based on this source-only finding. First obtain a sanitized staging schema, applied migration history, Storage policy/grant inventory, and a disposable staging fixture plan. Generate the migration with the project's Supabase CLI in the local repository environment; do not invent a migration timestamp or edit historical migrations.
