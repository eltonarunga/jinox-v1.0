-- Remove legacy permissive policies left behind by the initial research MVP.
-- PostgreSQL permissive policies are OR-combined: adding owner-only policies
-- does not narrow an older FOR ALL policy unless the older policy is dropped.
drop policy if exists research_members_read_project
  on public.research_project_members;
drop policy if exists research_members_manage_project
  on public.research_project_members;

-- The intended policies from 20261028205400_annotation_assignment_access.sql
-- remain authoritative:
--   * members can read their own membership; project managers can inspect the roster
--   * only project owners can add, change, or remove memberships
