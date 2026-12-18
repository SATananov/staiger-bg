-- Read-only verification after migration. No customer data is returned.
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
WHERE n.nspname='public' AND p.proname IN ('admin_v40_customer_save_international','admin_v40_customer_list_international','admin_v40_customer_duplicates')
ORDER BY p.proname;

SELECT
 (SELECT count(*)=6 AND bool_and(is_nullable='NO') FROM information_schema.columns WHERE table_schema='private' AND table_name='adm_v40_customers' AND column_name IN ('postal_code','preferred_language','preferred_currency','relationship','contact_channel','interests')) AS preferences_ready,
 EXISTS(SELECT 1 FROM pg_index i WHERE i.indexrelid=to_regclass('private.adm_v40_hf01_country_registration_unique') AND i.indisunique AND i.indisvalid) AS normalized_duplicate_guard_ready,
 (SELECT count(*)=3 AND coalesce(bool_and(p.prosecdef AND has_function_privilege('authenticated',p.oid,'EXECUTE') AND
 NOT has_function_privilege('anon',p.oid,'EXECUTE') AND NOT has_function_privilege('service_role',p.oid,'EXECUTE')),false)
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN
 ('admin_v40_customer_save_international','admin_v40_customer_list_international','admin_v40_customer_duplicates')) AS guarded_rpc_ready,
 (SELECT count(*)=1 AND coalesce(bool_and(NOT has_function_privilege('anon',p.oid,'EXECUTE') AND
 NOT has_function_privilege('authenticated',p.oid,'EXECUTE') AND NOT has_function_privilege('service_role',p.oid,'EXECUTE')),false)
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='private' AND p.proname='adm_v40_hf01_country_key') AS country_helper_protected,
 to_regprocedure('public.admin_v40_customer_save(uuid,integer,jsonb,uuid)') IS NOT NULL AND
 to_regprocedure('public.admin_v40_customer_detail(uuid)') IS NOT NULL AND
 to_regprocedure('public.admin_v40_customer_archive(uuid,integer,boolean)') IS NOT NULL AS existing_registry_ready;
