-- PostgreSQL grants EXECUTE on newly created functions to PUBLIC by default.
-- Remove that global default for functions created by postgres. Any RPC that
-- should be callable by an API role must receive an explicit function-level GRANT.

ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
