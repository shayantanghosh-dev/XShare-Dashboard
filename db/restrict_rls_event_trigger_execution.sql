-- Restrict direct invocation of the database's RLS-enabling event trigger.
-- Run only if this function exists in the target project.
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
