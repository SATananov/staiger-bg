BEGIN;
CREATE TABLE private.custom_site_pages (
 slug text PRIMARY KEY,
 draft jsonb NOT NULL,
 published jsonb,
 version integer NOT NULL CHECK(version>0),
 published_version integer,
 updated_at timestamptz NOT NULL DEFAULT now(),
 updated_by uuid NOT NULL
);
ALTER TABLE private.custom_site_pages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.custom_site_pages FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION private.custom_page_slug_ok(s text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT coalesce(s ~ '^[a-z][a-z0-9-]{1,63}$' AND s !~ '--|-$'
 AND s <> ALL(ARRAY['home','rentals','sales','service','transport','projects','about','contacts','enquiry','legal','admin','api','custom','new','mobile-service']),false)
$$;
CREATE FUNCTION private.custom_page_content_ok(c jsonb, publishing boolean) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE l text; t jsonb; cover text;
BEGIN
 IF jsonb_typeof(c) IS DISTINCT FROM 'object' OR jsonb_typeof(c->'cover') IS DISTINCT FROM 'string'
 OR jsonb_typeof(c->'texts') IS DISTINCT FROM 'object' THEN RETURN false; END IF;
 cover:=c->>'cover';
 IF length(cover)>300 OR NOT (cover='' OR
 (cover ~ '^/images/[a-zA-Z0-9/_.,-]+[.](webp|png|jpg|jpeg)$' AND position('..' in cover)=0)
 OR cover ~ '^upload:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') THEN RETURN false; END IF;
 FOREACH l IN ARRAY ARRAY['bg','en','el','sr'] LOOP
  t:=c->'texts'->l;
  IF jsonb_typeof(t->'title') IS DISTINCT FROM 'string' OR jsonb_typeof(t->'lead') IS DISTINCT FROM 'string'
   OR jsonb_typeof(t->'body') IS DISTINCT FROM 'string' THEN RETURN false; END IF;
  IF length(t->>'title')>100 OR length(t->>'lead')>500 OR length(t->>'body')>30000
   OR (publishing AND length(btrim(t->>'title'))=0) THEN RETURN false; END IF;
 END LOOP;
 RETURN true;
END $$;
CREATE FUNCTION private.custom_page_json(r private.custom_site_pages) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('slug',r.slug,'draft',r.draft,'published',r.published,
 'version',r.version,'publishedVersion',r.published_version)
$$;
REVOKE ALL ON FUNCTION private.custom_page_slug_ok(text), private.custom_page_content_ok(jsonb,boolean),
 private.custom_page_json(private.custom_site_pages) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.custom_page_admin(p_action text,p_slug text,p_content jsonb,p_version integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth AS $$
DECLARE r private.custom_site_pages; result jsonb;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2'
 OR public.staff_photo_only_current() IS NOT FALSE
 OR NOT (private.user_has_role(auth.uid(),'owner') OR private.user_has_role(auth.uid(),'admin') OR private.user_has_role(auth.uid(),'editor'))
 THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 PERFORM private.staff_v20_pages_assert('pages.read');
 IF p_action IN ('create','save') THEN PERFORM private.staff_v20_pages_assert('pages.edit');
 ELSIF p_action='publish' THEN
  PERFORM private.staff_v20_pages_assert('pages.publish');
  IF NOT (private.user_has_role(auth.uid(),'owner') OR private.user_has_role(auth.uid(),'admin')) THEN
   RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 ELSIF p_action NOT IN ('read','list') OR p_action IS NULL THEN
  RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023'; END IF;
 IF p_action='list' THEN
  PERFORM private.staff_v20_pages_assert('pages.edit');
  SELECT coalesce(jsonb_agg(private.custom_page_json(p) ORDER BY p.updated_at DESC),'[]'::jsonb)
   INTO result FROM private.custom_site_pages p;
  RETURN result;
 END IF;
 IF NOT private.custom_page_slug_ok(p_slug) THEN RAISE EXCEPTION 'Invalid slug' USING ERRCODE='22023'; END IF;
 IF p_action='create' THEN
  IF NOT private.custom_page_content_ok(p_content,false) THEN RAISE EXCEPTION 'Invalid content' USING ERRCODE='22023'; END IF;
  INSERT INTO private.custom_site_pages(slug,draft,version,updated_by)
   VALUES(p_slug,p_content,1,auth.uid()) RETURNING * INTO r;
 ELSE
  SELECT * INTO r FROM private.custom_site_pages WHERE slug=p_slug FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Not found' USING ERRCODE='P0002'; END IF;
  IF p_action='read' THEN RETURN private.custom_page_json(r); END IF;
  IF p_version IS DISTINCT FROM r.version OR r.version>=2147483646 THEN
   RAISE EXCEPTION 'Version conflict' USING ERRCODE='40001'; END IF;
  IF p_action='save' THEN
   IF NOT private.custom_page_content_ok(p_content,false) THEN RAISE EXCEPTION 'Invalid content' USING ERRCODE='22023'; END IF;
   UPDATE private.custom_site_pages SET draft=p_content,version=version+1,updated_at=now(),updated_by=auth.uid()
    WHERE slug=p_slug RETURNING * INTO r;
  ELSIF p_action='publish' THEN
   IF NOT private.custom_page_content_ok(r.draft,true) THEN RAISE EXCEPTION 'Invalid content' USING ERRCODE='22023'; END IF;
   UPDATE private.custom_site_pages SET published=draft,published_version=version,updated_at=now(),updated_by=auth.uid()
    WHERE slug=p_slug RETURNING * INTO r;
  END IF;
 END IF;
 RETURN private.custom_page_json(r);
END $$;
REVOKE ALL ON FUNCTION public.custom_page_admin(text,text,jsonb,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.custom_page_admin(text,text,jsonb,integer) TO authenticated;

CREATE FUNCTION public.custom_page_public(p_slug text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private AS $$
 SELECT published FROM private.custom_site_pages WHERE slug=p_slug AND private.custom_page_slug_ok(p_slug)
$$;
REVOKE ALL ON FUNCTION public.custom_page_public(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.custom_page_public(text) TO anon,authenticated;
COMMIT;
