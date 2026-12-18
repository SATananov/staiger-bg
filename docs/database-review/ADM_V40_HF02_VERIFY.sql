-- Read-only verification after HF02 migration.
SELECT c.relrowsecurity AS rls_enabled,
 has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') AS anon_access,
 has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE') AS staff_direct_access,
 has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE') AS service_direct_access,
 EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=c.oid AND attname='region' AND NOT attisdropped) AS region_ready
FROM pg_class c WHERE c.oid='private.adm_v40_customers'::regclass;

SELECT p.proname,p.prosecdef AS security_definer,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
 has_function_privilege('service_role',p.oid,'EXECUTE') AS service_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN ('admin_v40_customer_save_reference','admin_v40_customer_delete')
ORDER BY p.proname;
