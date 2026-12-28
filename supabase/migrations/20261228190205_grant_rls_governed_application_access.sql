-- Restore the minimum table privileges required by the RLS-governed application.
-- RLS remains the row-level authorization boundary. No anon privileges are added.
grant usage on schema public to authenticated;

grant select, insert, update on public.research_projects to authenticated;
grant select, insert, update, delete on public.research_project_members to authenticated;
grant select, insert, update on public.research_datasets to authenticated;
grant select, insert, update on public.research_experiments to authenticated;
grant select, insert, update on public.research_consents to authenticated;
grant select on public.research_audit_logs to authenticated;

grant select, insert, update on public.clinical_cases to authenticated;
grant select, insert on public.clinical_assets to authenticated;
grant select, insert, update, delete on public.clinical_observations to authenticated;
grant select, insert, update, delete on public.environmental_measurements to authenticated;
grant select, insert, update, delete on public.clinical_assessments to authenticated;
grant select, insert, update, delete on public.genetic_risk_studies to authenticated;

grant select, insert, update on public.dataset_items to authenticated;
grant select, insert, update on public.dataset_annotations to authenticated;
grant select on public.annotation_reviews to authenticated;
grant select on public.clinical_asset_reviews to authenticated;
grant select on public.dataset_item_curation_events to authenticated;
grant select on public.dataset_releases to authenticated;
grant select, update on public.profiles to authenticated;

drop policy if exists "owners can delete own assets" on public.clinical_assets;
drop policy if exists "case owners can delete own cases" on public.clinical_cases;
revoke delete on public.clinical_assets, public.clinical_cases from authenticated;
revoke update, delete on public.clinical_assets from authenticated;
