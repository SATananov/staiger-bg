SELECT
 (SELECT relrowsecurity FROM pg_class WHERE oid='private.adm_v40_customers'::regclass) AS rls_enabled,
 has_table_privilege('authenticated','private.adm_v40_customers','SELECT') AS direct_staff_access,
 has_function_privilege('authenticated','public.admin_v40_customer_save_names(uuid,integer,jsonb,uuid,jsonb,jsonb)','EXECUTE') AS save_allowed,
 has_function_privilege('anon','public.admin_v40_customer_save_names(uuid,integer,jsonb,uuid,jsonb,jsonb)','EXECUTE') AS anon_save,
 has_function_privilege('authenticated','private.adm_v40_valid_customer_names(jsonb)','EXECUTE') AS helper_access,
 EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='private' AND table_name='adm_v40_customers' AND column_name='localized_names') AS names_ready;
