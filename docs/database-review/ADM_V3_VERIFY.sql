-- Read-only post-install checks. Run only on the approved target after both ADM-V3 scripts.
-- This verifies schema/ACL presence, not the live application behavior.
SELECT enumlabel AS role FROM pg_enum WHERE enumtypid='public.user_role'::regtype ORDER BY enumsortorder;
SELECT count(*)=1 AS exactly_one_protected_identity,
       coalesce(bool_and(private.is_active_super_admin_identity(user_id)),false) AS protected_identity_active
FROM private.super_admin_identity;

SELECT c.relname, c.relrowsecurity AS rls_enabled,
       has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') AS anon_has_any_direct_access,
       has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE') AS authenticated_has_any_direct_access,
       has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE') AS service_has_any_direct_access
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='private' AND c.relname IN ('adm_v3_staff_presence','adm_v3_visitor_presence','adm_v3_register')
ORDER BY c.relname;

SELECT p.proname, p.prosecdef AS security_definer,
       has_function_privilege('anon',p.oid,'execute') AS anon_execute,
       has_function_privilege('authenticated',p.oid,'execute') AS authenticated_execute,
       has_function_privilege('service_role',p.oid,'execute') AS service_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN (
 'admin_v3_staff_list','admin_v3_staff_heartbeat','admin_v3_activity_summary',
 'admin_v3_visitor_heartbeat','admin_v3_register_list','admin_v3_registry_assignees',
 'admin_v3_register_create','admin_v3_register_update')
ORDER BY p.proname;
