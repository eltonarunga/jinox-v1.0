-- Fail closed: no client upload may enter the final clinical asset bucket until
-- an actual malware and modality-specific de-identification pipeline is deployed.
-- Existing read/review policies are unchanged; no objects are deleted.
drop policy if exists "case owners can upload private clinical files" on storage.objects;
