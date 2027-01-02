# Quarantine intake foundation

**Status:** Foundation only. Clinical file uploads remain disabled.  
**Data rule:** Synthetic fixtures only.

This document describes the first server-side inspection contract. It does not claim that malware scanning, DICOM de-identification, or archive inspection is operational.

## Current boundary

- Browser extension and MIME checks remain advisory.
- `lib/intake/file-inspection.ts` checks size, declared extension, and complete content signatures for supported synthetic fixtures.
- Unrecognized signatures and unsupported extensions are rejected.
- A successful signature check returns `quarantine`, never `promote`.
- Archives and PDF files are rejected until isolated inspection exists.
- Malware scanning stays disabled unless `JINOX_MALWARE_SCAN_ENABLED=true` and `JINOX_MALWARE_SCAN_URL` are both set.
- `inspectionPipelineReady()` remains false. No signed URL or dataset eligibility is granted from this foundation.
- Migration `20261229223000_create_private_quarantine_bucket.sql` creates private bucket `jinox-quarantine-assets` with no authenticated Storage policies.
- `POST /api/research/intake/quarantine` stays disabled unless `JINOX_QUARANTINE_INTAKE_ENABLED=true`. When enabled, it inspects bytes, stores accepted fixtures only in quarantine, and never promotes them.

## Required later work

- Isolated scanner worker with timeout, retry, and fail-closed outage behavior.
- Modality-aware DICOM validation and metadata de-identification.
- Burned-in identifier review.
- Promotion only after inspection, scan, and review succeed.

Until those controls exist, keep `JINOX_QUARANTINE_INTAKE_ENABLED=false` and do not accept real patient files.
