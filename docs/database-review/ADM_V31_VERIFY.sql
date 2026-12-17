-- Read-only checks after approved ADM-V3.1 migration. Run in separate SQL Editor queries if necessary.
SELECT COUNT(*)=1 AS exactly_one_super_admin,
 coalesce(bool_and(private.is_active_super_admin_identity(user_id)),false) AS super_admin_active
FROM private.super_admin_identity;

SELECT c.relname,c.relrowsecurity AS rls_enabled,
 has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') AS anon_access,
 has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE') AS staff_direct_access,
 has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE') AS service_direct_access
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='private' AND c.relname='adm_v31_profile_details';

SELECT p.proname,p.prosecdef AS security_definer,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
 has_function_privilege('service_role',p.oid,'EXECUTE') AS service_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN (
 'admin_v31_change_roles','admin_v31_set_suspended','admin_v31_invitation_list','admin_v31_invitation_pending_count',
 'admin_v31_profile_details','admin_v31_update_profile','admin_v31_audit_list','admin_v31_work_summary')
ORDER BY p.proname;
