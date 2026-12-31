\set ON_ERROR_STOP on
-- Run only through scripts/test-site-navigation-postgres.ps1 in a fresh cluster.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA private;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('test.uid',true),'')::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('aal',current_setting('test.aal',true))
$$;
CREATE FUNCTION public.phase06_current_staff_roles() RETURNS text[] LANGUAGE sql STABLE AS $$
 SELECT string_to_array(current_setting('test.roles',true),',')
$$;
-- Simulates the permission decision made by the existing v6 helper.
CREATE FUNCTION private.staff_v6_site_assert(p_key text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
 IF current_setting('test.active',true) IS DISTINCT FROM 'yes'
 OR current_setting('test.permission',true) IS DISTINCT FROM 'allow' THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
END $$;
\ir ../migrations/20261226003000_site_navigation.sql
\ir ../migrations/20261231000200_site_navigation_internal_links.sql

CREATE FUNCTION pg_temp.expect_error(stmt text, expected text, state text DEFAULT 'P0001')
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN
  EXECUTE stmt;
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM=expected AND SQLSTATE=state THEN RETURN; END IF;
  RAISE EXCEPTION 'Unexpected error: % [%]',SQLERRM,SQLSTATE;
 END;
 RAISE EXCEPTION 'Expected error: %',expected;
END $$;
CREATE FUNCTION pg_temp.payload() RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_object_agg(zone,jsonb_build_array(
  jsonb_build_object('id','internal','target','internal','url','/nova-stranica',
   'labels',jsonb_build_object('bg','BG','en','EN','el','EL','sr','SR')),
  jsonb_build_object('id','external','target','custom','url','https://example.com/path',
   'labels',jsonb_build_object('bg','BG','en','EN','el','EL','sr','SR'))
 )) FROM unnest(ARRAY['header','footer','quick']) zone
$$;
SET ROLE authenticated;
SELECT set_config('test.uid','00000000-0000-0000-0000-000000000001',false),
 set_config('test.aal','aal2',false),set_config('test.roles','admin',false),
 set_config('test.active','yes',false),set_config('test.permission','allow',false);
DO $$
DECLARE result jsonb; payload jsonb:=pg_temp.payload(); bad jsonb; path text; loc text; url text; v integer:=2;
BEGIN
 result:=public.site_navigation_admin('save',payload,0);
 IF (result->>'version')::int<>1 OR result->'draft'<>payload THEN RAISE EXCEPTION 'save failed'; END IF;
 result:=public.site_navigation_admin('publish',NULL,1);
 IF (result->>'publishedVersion')::int<>1 OR result->'published'<>payload THEN RAISE EXCEPTION 'publish failed'; END IF;
 result:=public.site_navigation_admin('use_published',NULL,1);
 IF (result->>'version')::int<>2 OR result->'draft'<>payload THEN RAISE EXCEPTION 'restore failed'; END IF;
 PERFORM pg_temp.expect_error($q$SELECT public.site_navigation_admin('publish',NULL,1)$q$,'Version conflict','40001');
 FOREACH path IN ARRAY ARRAY['//evil.example','/bg/page','/admin','/a?x=1','/a--b','https://example.com'] LOOP
  bad:=jsonb_set(payload,'{header,0,url}',to_jsonb(path));
  PERFORM pg_temp.expect_error(format('SELECT public.site_navigation_admin(%L,%L::jsonb,2)','save',bad),'Invalid internal path');
 END LOOP;
 bad:=jsonb_set(payload,'{header,1,url}','"javascript:alert(1)"');
 PERFORM pg_temp.expect_error(format('SELECT public.site_navigation_admin(%L,%L::jsonb,2)','save',bad),'Invalid URL');
 FOREACH loc IN ARRAY ARRAY['bg','en','el','sr'] LOOP
  bad:=payload #- ARRAY['header','0','labels',loc];
  PERFORM pg_temp.expect_error(format('SELECT public.site_navigation_admin(%L,%L::jsonb,%s)','save',bad,v),'Invalid label');
 END LOOP;
 FOREACH url IN ARRAY ARRAY['https://example.com/path','mailto:office@example.com','tel:+359123456'] LOOP
  bad:=jsonb_set(payload,'{header,1,url}',to_jsonb(url));
  result:=public.site_navigation_admin('save',bad,v);
  v:=v+1;
  IF (result->>'version')::int<>v THEN RAISE EXCEPTION 'External URL save failed'; END IF;
 END LOOP;
 PERFORM set_config('test.aal','aal1',false);
 PERFORM pg_temp.expect_error($q$SELECT public.site_navigation_admin('read',NULL,NULL)$q$,'Access denied');
 PERFORM set_config('test.aal','aal2',false);
 PERFORM set_config('test.active','no',false);
 PERFORM pg_temp.expect_error($q$SELECT public.site_navigation_admin('read',NULL,NULL)$q$,'Access denied','42501');
 PERFORM set_config('test.active','yes',false);
 PERFORM set_config('test.permission','deny',false);
 PERFORM pg_temp.expect_error($q$SELECT public.site_navigation_admin('read',NULL,NULL)$q$,'Access denied','42501');
 PERFORM set_config('test.permission','allow',false);
 PERFORM set_config('test.roles','editor',false);
 PERFORM pg_temp.expect_error($q$SELECT public.site_navigation_admin('publish',NULL,2)$q$,'Access denied');
 PERFORM set_config('test.uid','',false);
 PERFORM pg_temp.expect_error($q$SELECT public.site_navigation_admin('read',NULL,NULL)$q$,'Access denied');
END $$;
RESET ROLE;
DO $$ BEGIN
 IF has_function_privilege('anon','public.site_navigation_admin(text,jsonb,integer)','EXECUTE') THEN
  RAISE EXCEPTION 'Unexpected anonymous execute grant';
 END IF;
END $$;
\echo 'PASS: save, publish, use_published, version conflict, URL validation, authorization and grants'
