BEGIN;
DO $$ BEGIN
 IF to_regprocedure('private.user_has_role(uuid,public.user_role)') IS NULL OR to_regclass('private.audit_events') IS NULL THEN
  RAISE EXCEPTION 'Staff roles and audit foundations required';
 END IF;
END $$;
CREATE TABLE private.adm_site_pages (
 id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
 slug text PRIMARY KEY CHECK(slug IN ('about','service','transport','projects')),
 draft jsonb, published jsonb, version integer NOT NULL DEFAULT 0 CHECK(version>=0),
 updated_by uuid, updated_at timestamptz NOT NULL DEFAULT now(),
 published_by uuid, published_at timestamptz
);
ALTER TABLE private.adm_site_pages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.adm_site_pages FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO private.adm_site_pages(slug) VALUES ('about'),('service'),('transport'),('projects');

CREATE FUNCTION private.adm_site_content_valid(p jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE loc text; page jsonb; section jsonb;
BEGIN
 IF jsonb_typeof(p) IS DISTINCT FROM 'object' THEN RETURN false; END IF;
 FOREACH loc IN ARRAY ARRAY['bg','en','el','sr'] LOOP
  page:=p->loc;
  IF jsonb_typeof(page) IS DISTINCT FROM 'object' OR
     jsonb_typeof(page->'title') IS DISTINCT FROM 'string' OR
     jsonb_typeof(page->'lead') IS DISTINCT FROM 'string' OR
     length(btrim(coalesce(page->>'title',''))) NOT BETWEEN 1 AND 160 OR
     length(btrim(coalesce(page->>'lead',''))) NOT BETWEEN 1 AND 1200 OR
     jsonb_typeof(page->'sections') IS DISTINCT FROM 'array' THEN RETURN false; END IF;
  IF jsonb_array_length(page->'sections')<>3 THEN RETURN false; END IF;
  FOR section IN SELECT value FROM jsonb_array_elements(page->'sections') LOOP
   IF jsonb_typeof(section) IS DISTINCT FROM 'object' OR
      jsonb_typeof(section->'heading') IS DISTINCT FROM 'string' OR
      jsonb_typeof(section->'body') IS DISTINCT FROM 'string' OR
      length(btrim(coalesce(section->>'heading',''))) NOT BETWEEN 1 AND 160 OR
      length(btrim(coalesce(section->>'body',''))) NOT BETWEEN 1 AND 3000 THEN RETURN false; END IF;
  END LOOP;
 END LOOP;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION private.adm_site_content_valid(jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.admin_site_page(p_action text,p_slug text,p_version integer,p_content jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE r private.adm_site_pages%ROWTYPE; can_edit boolean; can_publish boolean;
BEGIN
 can_publish:=private.user_has_role(auth.uid(),'owner') IS TRUE OR private.user_has_role(auth.uid(),'admin') IS TRUE;
 can_edit:=can_publish OR private.user_has_role(auth.uid(),'editor') IS TRUE;
 IF auth.uid() IS NULL OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2' OR NOT can_edit THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_slug IS NULL OR p_slug NOT IN ('about','service','transport','projects') THEN
  RAISE EXCEPTION 'Invalid page' USING ERRCODE='22023'; END IF;
 IF p_action='read' THEN
  SELECT * INTO r FROM private.adm_site_pages WHERE slug=p_slug;
 ELSE
  IF p_action IS NULL OR p_action NOT IN ('save','publish') THEN RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023'; END IF;
  IF p_action='publish' AND NOT can_publish THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
  SELECT * INTO r FROM private.adm_site_pages WHERE slug=p_slug FOR UPDATE;
  IF NOT FOUND OR p_version IS NULL OR r.version<>p_version THEN
   RAISE EXCEPTION 'Page changed' USING ERRCODE='40001'; END IF;
  IF p_action='save' THEN
   IF NOT private.adm_site_content_valid(p_content) THEN RAISE EXCEPTION 'Invalid content' USING ERRCODE='22023'; END IF;
   UPDATE private.adm_site_pages SET draft=p_content,version=version+1,updated_by=auth.uid(),updated_at=now()
    WHERE slug=p_slug RETURNING * INTO r;
  ELSE
   IF NOT private.adm_site_content_valid(r.draft) THEN RAISE EXCEPTION 'Save a valid draft first' USING ERRCODE='22023'; END IF;
   UPDATE private.adm_site_pages SET published=draft,version=version+1,published_by=auth.uid(),published_at=now(),
    updated_by=auth.uid(),updated_at=now() WHERE slug=p_slug RETURNING * INTO r;
  END IF;
  INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id,metadata)
   VALUES(auth.uid(),CASE WHEN p_action='save' THEN 'site_page_draft_saved' ELSE 'site_page_published' END,
    'private.adm_site_pages',r.id,jsonb_build_object('slug',p_slug,'version',r.version));
 END IF;
 IF r.slug IS NULL THEN RAISE EXCEPTION 'Page unavailable' USING ERRCODE='P0002'; END IF;
 RETURN jsonb_build_object('slug',r.slug,'draft',r.draft,'published',r.published,'version',r.version,
  'published_at',r.published_at,'can_publish',can_publish);
END $$;
REVOKE ALL ON FUNCTION public.admin_site_page(text,text,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_site_page(text,text,integer,jsonb) TO authenticated;

CREATE FUNCTION public.published_site_page(p_slug text,p_locale text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private AS $$
 SELECT published->p_locale FROM private.adm_site_pages
 WHERE slug=p_slug AND p_locale IN ('bg','en','el','sr') AND published IS NOT NULL
$$;
REVOKE ALL ON FUNCTION public.published_site_page(text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.published_site_page(text,text) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
