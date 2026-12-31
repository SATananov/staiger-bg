\set ON_ERROR_STOP on
-- Fresh isolated PostgreSQL cluster only.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA private;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT '00000000-0000-0000-0000-000000000001'::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{"aal":"aal2"}'::jsonb $$;
CREATE FUNCTION public.staff_photo_only_current() RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION private.user_has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE FUNCTION private.staff_v20_pages_assert(text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN RETURN; END $$;
\ir ../migrations/20261230000400_custom_site_pages.sql
\ir ../migrations/20261230000500_custom_page_templates.sql
\ir ../migrations/20261231000300_custom_page_image_descriptions.sql
CREATE FUNCTION pg_temp.content() RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_build_object(
 'cover','/images/example.webp','template','gallery',
 'texts',(SELECT jsonb_object_agg(l,jsonb_build_object('title',l,'lead','','body','')) FROM unnest(ARRAY['bg','en','el','sr']) l),
 'imageDescriptions',jsonb_build_object('/images/example.webp',jsonb_build_object('decorative',false,
  'alt',(SELECT jsonb_object_agg(l,'Description '||l) FROM unnest(ARRAY['bg','en','el','sr']) l)),
  '/images/decoration.webp',jsonb_build_object('decorative',true,'alt','{"bg":"","en":"","el":"","sr":""}'::jsonb)),
 'blocks',jsonb_build_array(jsonb_build_object('id','00000000-0000-0000-0000-000000000002',
  'kind','gallery','visible',true,'images',jsonb_build_array('/images/decoration.webp'),'url','',
  'texts',(SELECT jsonb_object_agg(l,jsonb_build_object('title','','lead','','body','')) FROM unnest(ARRAY['bg','en','el','sr']) l)))
 )
$$;
DO $$
DECLARE c jsonb:=pg_temp.content(); r jsonb; l text;
BEGIN
 IF private.custom_page_content_ok(c-'imageDescriptions',true) THEN RAISE EXCEPTION 'Missing descriptions accepted'; END IF;
 IF private.custom_page_content_ok(jsonb_set(c,'{imageDescriptions,/images/example.webp,alt,en}','""'),true) THEN
  RAISE EXCEPTION 'Missing translation accepted'; END IF;
 IF private.custom_page_content_ok(jsonb_set(c,'{imageDescriptions,/images/example.webp,decorative}','"bad"'),false) THEN
  RAISE EXCEPTION 'Invalid metadata accepted'; END IF;
 r:=public.custom_page_admin('create','test-page',c,0);
 c:=jsonb_set(c,'{imageDescriptions,/images/example.webp,alt,en}','"Edited English"');
 r:=public.custom_page_admin('save','test-page',c,1);
 IF r->'draft' IS DISTINCT FROM c THEN RAISE EXCEPTION 'Draft metadata lost'; END IF;
 r:=public.custom_page_admin('publish','test-page',NULL,2);
 IF r->'published' IS DISTINCT FROM c THEN RAISE EXCEPTION 'Published metadata lost'; END IF;
 r:=public.custom_page_public('test-page');
 FOREACH l IN ARRAY ARRAY['bg','en','el','sr'] LOOP
  IF r->'imageDescriptions'->'/images/example.webp'->'alt'->>l IS DISTINCT FROM
   (c->'imageDescriptions'->'/images/example.webp'->'alt'->>l) THEN RAISE EXCEPTION 'Missing alt %',l; END IF;
 END LOOP;
 IF r->'imageDescriptions'->'/images/decoration.webp'->>'decorative'<>'true' THEN RAISE EXCEPTION 'Decoration lost'; END IF;
END $$;
\echo 'PASS: edited alt and decorative metadata survive create, save, publish and public read'
