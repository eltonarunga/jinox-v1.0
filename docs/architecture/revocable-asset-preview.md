# Revocable private asset preview

**Status:** Implemented in source. Staging verification is pending.  
**Data rule:** Synthetic fixtures only. Real patient files remain prohibited.

Private clinical files are no longer previewed through browser-issued five-minute signed URLs.

## Current boundary

- Annotation, quality review, and administrator review load previews from `/api/research/assets/[assetId]/content`.
- The route authenticates the current cookie session on every request.
- The route reads asset metadata and downloads the object with the caller's JWT, so existing RLS and Storage policies still apply.
- Responses use `Cache-Control: private, no-store`.
- Removing project membership, assignment, or administrator access takes effect on the next preview request.
- The application no longer mints signed URLs for these screens.

## Residual limitation

A caller who still has Storage `SELECT` can mint a signed URL with the Supabase client until that privilege is removed. Immediate revocation therefore depends on both this proxy and the remaining Storage policies. Do not treat signed-URL expiry as the access-control boundary.

Until staging tests prove post-revocation denial, Gate C signed-URL controls remain unverified.
