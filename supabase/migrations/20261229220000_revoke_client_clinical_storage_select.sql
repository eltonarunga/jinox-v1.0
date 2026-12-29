-- Stop authenticated clients from reading clinical Storage objects directly.
-- Direct SELECT is what allows a browser to mint a signed URL that remains
-- valid after membership or assignment is removed. Previews must go through
-- the re-authorized application route, which downloads with a server-only key.

drop policy if exists "case owners can read private clinical files" on storage.objects;
drop policy if exists "project collaborators can read assigned private clinical files" on storage.objects;
drop policy if exists "admins can read private clinical files for review" on storage.objects;
