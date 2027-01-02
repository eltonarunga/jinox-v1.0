-- Private quarantine bucket for inspected synthetic fixtures.
-- Ordinary authenticated users receive no Storage policies on this bucket.
-- Promotion into jinox-clinical-assets remains disabled.

insert into storage.buckets (id, name, public, file_size_limit)
values ('jinox-quarantine-assets', 'jinox-quarantine-assets', false, 10485760)
on conflict (id) do update
set public = false,
    file_size_limit = 10485760;
