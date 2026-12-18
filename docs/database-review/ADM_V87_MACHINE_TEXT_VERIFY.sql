SELECT
 to_regclass('private.adm_v87_machine_revisions') IS NOT NULL AS revisions_ready,
 (SELECT relrowsecurity FROM pg_class WHERE oid='private.adm_v87_machine_revisions'::regclass) AS rls_enabled,
 has_table_privilege('authenticated','private.adm_v87_machine_revisions','SELECT') AS direct_staff_access,
 has_function_privilege('authenticated','public.admin_v87_machine_text_revision(uuid,text,integer,jsonb)','EXECUTE') AS staff_rpc,
 has_function_privilege('anon','public.admin_v87_machine_text_revision(uuid,text,integer,jsonb)','EXECUTE') AS anon_rpc,
 has_function_privilege('service_role','public.admin_v87_machine_text_revision(uuid,text,integer,jsonb)','EXECUTE') AS service_rpc;
