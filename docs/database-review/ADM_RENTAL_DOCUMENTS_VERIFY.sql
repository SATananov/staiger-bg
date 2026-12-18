SELECT
 (SELECT relrowsecurity FROM pg_class WHERE oid='private.adm_rental_documents'::regclass) AS rls_enabled,
 has_table_privilege('authenticated','private.adm_rental_documents','SELECT') AS direct_staff_access,
 has_function_privilege('anon','public.admin_rental_document(text,uuid,uuid,integer,jsonb)','EXECUTE') AS anon_execute,
 has_function_privilege('authenticated','public.admin_rental_document(text,uuid,uuid,integer,jsonb)','EXECUTE') AS authenticated_execute,
 (SELECT prosecdef FROM pg_proc WHERE oid='public.admin_rental_document(text,uuid,uuid,integer,jsonb)'::regprocedure) AS security_definer,
 EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='private.adm_rental_documents'::regclass AND contype='f' AND confdeltype='c') AS quote_cleanup;
