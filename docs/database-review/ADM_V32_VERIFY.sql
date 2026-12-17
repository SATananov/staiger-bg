-- Read-only. Expect 5 rows: definer true; anon false; authenticated true; service false.
SELECT p.proname,p.prosecdef AS security_definer,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
 has_function_privilege('service_role',p.oid,'EXECUTE') AS service_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN ('admin_v32_dossier','admin_v32_save_avatar','admin_v32_dossier_history','admin_v32_company_settings','admin_v32_save_company')
ORDER BY p.proname;
-- Expect 2 rows: RLS true; all direct access false.
SELECT c.relname,c.relrowsecurity AS rls_enabled,
 has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') AS anon_access,
 has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE') AS staff_direct_access,
 has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE') AS service_direct_access
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='private' AND c.relname IN ('adm_v32_staff_avatar','adm_v32_company_settings')
ORDER BY c.relname;
