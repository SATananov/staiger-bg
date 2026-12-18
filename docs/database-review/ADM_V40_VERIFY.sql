-- Read-only structural verification. Run in Supabase SQL Editor after review and migration.
SELECT c.relname,c.relrowsecurity AS rls_enabled,
 has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS anon_access,
 has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS staff_direct_access,
 has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS service_direct_access
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='private' AND c.relname='adm_v40_customers';

SELECT p.proname,p.prosecdef AS security_definer,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
 has_function_privilege('service_role',p.oid,'EXECUTE') AS service_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN ('admin_v40_customer_list','admin_v40_customer_detail','admin_v40_customer_assignees',
 'admin_v40_customer_save','admin_v40_customer_archive','admin_v40_customer_history')
ORDER BY p.proname;

SELECT
 to_regclass('private.adm_v40_customer_registration_unique') IS NOT NULL AS duplicate_guard_ready,
 to_regclass('private.adm_v40_customers_number_seq') IS NOT NULL AS numbering_ready,
 (SELECT count(*)=6 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN
 ('admin_v40_customer_list','admin_v40_customer_detail','admin_v40_customer_assignees','admin_v40_customer_save','admin_v40_customer_archive','admin_v40_customer_history')) AS six_rpc_ready,
 (SELECT count(*)=3 AND coalesce(bool_and(NOT has_function_privilege('anon',p.oid,'EXECUTE') AND
 NOT has_function_privilege('authenticated',p.oid,'EXECUTE') AND NOT has_function_privilege('service_role',p.oid,'EXECUTE')),false)
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='private' AND p.proname IN
 ('adm_v40_customer_allowed','adm_v40_assignee_label','adm_v40_check_customer')) AS private_helpers_protected;
