SELECT c.relrowsecurity AS rls_enabled,
 has_table_privilege('authenticated',c.oid,'SELECT') AS direct_staff_access,
 has_function_privilege('anon','public.admin_offer_commercial_revision(uuid,text,integer,jsonb)','EXECUTE') AS anon_execute,
 has_function_privilege('authenticated','public.admin_offer_commercial_revision(uuid,text,integer,jsonb)','EXECUTE') AS authenticated_execute,
 p.prosecdef AS security_definer
FROM pg_class c CROSS JOIN pg_proc p
WHERE c.oid='private.adm_offer_revisions'::regclass
 AND p.oid='public.admin_offer_commercial_revision(uuid,text,integer,jsonb)'::regprocedure;
