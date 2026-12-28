-- Application tables are not PUBLIC resources. Remove inherited grants left by
-- legacy migrations while preserving the explicit authenticated grants below.
revoke all on all tables in schema public from public, anon;
revoke all on all sequences in schema public from public, anon;
