# Revocable private asset preview

**Status:** Implemented in source. Staging verification is pending.  
**Data rule:** Synthetic fixtures only. Real patient files remain prohibited.

Private clinical files are no longer readable through browser Storage `SELECT` or signed URLs.

## Current boundary

- Annotation, quality review, and administrator review load previews from `/api/research/assets/[assetId]/content`.
- The route authenticates the current cookie session on every request.
- The route reads asset metadata with the caller's JWT, so `clinical_assets` RLS still decides who may see the row.
- The object download uses a server-only `SUPABASE_SERVICE_ROLE_KEY` after that authorization check.
- Responses use `Cache-Control: private, no-store`.
- Authenticated Storage `SELECT` policies on `jinox-clinical-assets` are removed, so a browser client cannot mint a signed URL.
- Removing project membership, assignment, or administrator access takes effect on the next preview request.

## Residual limitation

If `SUPABASE_SERVICE_ROLE_KEY` is absent, previews fail closed with HTTP 503. Staging must prove that a removed member cannot load the preview route and that direct Storage download or signed-URL creation is denied.

Until those staging tests pass, Gate C signed-URL controls remain unverified.
