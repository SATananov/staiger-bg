-- Run each SELECT separately in SQL Editor. No data or credentials exposed.
-- Expect 4 rows: security_definer true, anon false, authenticated true, service false.
SELECT p.proname,p.prosecdef AS security_definer,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
 has_function_privilege('service_role',p.oid,'EXECUTE') AS service_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN ('admin_v33_dossier_history','admin_v33_company_settings','admin_v33_save_company','admin_v33_save_company_logo')
ORDER BY p.proname;
-- Expect two rows, RLS true and all direct access false.
SELECT c.relname,c.relrowsecurity AS rls_enabled,
 has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') AS anon_access,
 has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE') AS staff_direct_access,
 has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE') AS service_direct_access
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='private' AND c.relname IN ('adm_v32_staff_avatar','adm_v32_company_settings')
ORDER BY c.relname;
-- Expect 4 columns. Does not read the business values or logo bytes.
SELECT column_name,data_type FROM information_schema.columns
WHERE table_schema='private' AND table_name='adm_v32_company_settings'
 AND column_name IN ('eik','vat_number','representative','logo_base64')
ORDER BY column_name;
