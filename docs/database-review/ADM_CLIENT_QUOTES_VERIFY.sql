SELECT c.relrowsecurity AS rls_enabled,
 has_table_privilege('authenticated',c.oid,'SELECT') AS direct_staff_access,
 has_function_privilege('anon','public.admin_client_quote(text,uuid,integer,jsonb)','EXECUTE') AS anon_execute,
 has_function_privilege('authenticated','public.admin_client_quote(text,uuid,integer,jsonb)','EXECUTE') AS authenticated_execute,
 p.prosecdef AS security_definer,
 EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='private.adm_v40_customers'::regclass
   AND tgname='adm_quote_customer_cleanup' AND NOT tgisinternal) AS customer_cleanup
FROM pg_class c CROSS JOIN pg_proc p
WHERE c.oid='private.adm_client_quotes'::regclass
 AND p.oid='public.admin_client_quote(text,uuid,integer,jsonb)'::regprocedure;
