-- Ensure audited research records can only be created through their atomic RPCs.
revoke insert on public.research_projects from authenticated;
revoke insert on public.research_datasets from authenticated;
revoke insert on public.research_experiments from authenticated;
revoke insert on public.research_consents from authenticated;
