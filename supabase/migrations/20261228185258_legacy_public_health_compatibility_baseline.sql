-- Minimal locked compatibility relations required by historical cleanup migrations.
-- No sample rows are seeded and no client role receives access.
create table if not exists public.counties (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  fluoride_ppm numeric,
  risk_tier text,
  screened_count integer,
  referral_rate text,
  source text
);
create table if not exists public.dataset_snapshots (
  id uuid primary key default gen_random_uuid(),
  record_count integer not null default 0,
  counties_covered integer not null default 0,
  modalities text[] not null default '{}'::text[],
  license text,
  captured_at timestamptz not null default now()
);
create table if not exists public.model_versions (
  id uuid primary key default gen_random_uuid(),
  version text not null,
  auc numeric,
  min_subgroup_auc numeric,
  sensitivity numeric,
  specificity numeric
);
alter table public.counties enable row level security;
alter table public.dataset_snapshots enable row level security;
alter table public.model_versions enable row level security;
revoke all on public.counties, public.dataset_snapshots, public.model_versions from public, anon, authenticated;
