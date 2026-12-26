BEGIN;
DO $$ BEGIN
 IF to_regprocedure('private.user_has_role(uuid,public.user_role)') IS NULL THEN
  RAISE EXCEPTION 'Staff role foundation required';
 END IF;
END $$;
CREATE TABLE private.site_home_hero (
 id boolean PRIMARY KEY DEFAULT true CHECK(id),
 version integer NOT NULL DEFAULT 0 CHECK(version>=0),
 draft jsonb, published jsonb, published_version integer,
 updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO private.site_home_hero(id) VALUES(true);
CREATE TABLE private.site_home_hero_history (
 version integer PRIMARY KEY CHECK(version>0),
 content jsonb NOT NULL,
 published_at timestamptz NOT NULL DEFAULT now(),
 actor_id uuid NOT NULL
);
ALTER TABLE private.site_home_hero ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.site_home_hero_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.site_home_hero,private.site_home_hero_history FROM PUBLIC,anon,authenticated,service_role;

INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 VALUES('site-hero','site-hero',false,5242880,ARRAY['image/webp'])
 ON CONFLICT(id) DO NOTHING;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='site-hero' AND public=false) THEN
  RAISE EXCEPTION 'site-hero bucket must be private';
 END IF;
END $$;

CREATE FUNCTION private.site_hero_valid(p jsonb) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE s text; l text; f text; slide jsonb; txt jsonb; k text; v text;
BEGIN
 IF jsonb_typeof(p->'slides') IS DISTINCT FROM 'object' THEN RETURN false; END IF;
 IF (SELECT count(*) FROM jsonb_object_keys(p->'slides'))<>5 THEN RETURN false; END IF;
 FOREACH s IN ARRAY ARRAY['rentals','sales','service','transport','projects'] LOOP
  slide:=p->'slides'->s;
  IF jsonb_typeof(slide) IS DISTINCT FROM 'object' OR NOT (slide ? 'imageKey') THEN RETURN false; END IF;
  k:=slide->>'imageKey';
  IF k IS NOT NULL THEN
   IF k !~ '^hero/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.]webp$'
     OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='site-hero' AND name=k) THEN RETURN false; END IF;
  END IF;
  FOREACH l IN ARRAY ARRAY['bg','en','el','sr'] LOOP
   txt:=slide->'text'->l;
   IF jsonb_typeof(txt) IS DISTINCT FROM 'object' THEN RETURN false; END IF;
   FOREACH f IN ARRAY ARRAY['kicker','title','description','primary','secondary'] LOOP
    v:=txt->>f;
    IF jsonb_typeof(txt->f) IS DISTINCT FROM 'string' OR
      length(btrim(coalesce(v,''))) NOT BETWEEN 1 AND (CASE WHEN f='description' THEN 1200 ELSE 160 END)
      THEN RETURN false; END IF;
   END LOOP;
  END LOOP;
 END LOOP;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION private.site_hero_valid(jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.site_hero_admin(p_action text,p_version integer,p_content jsonb,p_restore integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE r private.site_home_hero%ROWTYPE; publisher boolean; editor boolean; restored jsonb; hist jsonb;
BEGIN
 publisher:=private.user_has_role(auth.uid(),'owner') IS TRUE OR private.user_has_role(auth.uid(),'admin') IS TRUE;
 editor:=publisher OR private.user_has_role(auth.uid(),'editor') IS TRUE;
 IF auth.uid() IS NULL OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2' OR NOT editor THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_action='read' THEN
  SELECT * INTO r FROM private.site_home_hero WHERE id=true;
 ELSE
  IF p_action IS NULL OR p_action NOT IN ('save','publish','restore') OR
    (p_action IN ('publish','restore') AND NOT publisher) THEN
   RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
  SELECT * INTO r FROM private.site_home_hero WHERE id=true FOR UPDATE;
  IF NOT FOUND OR p_version IS NULL OR p_version<>r.version OR r.version>=2147483646 THEN
   RAISE EXCEPTION 'Version conflict' USING ERRCODE='40001'; END IF;
  IF p_action='save' THEN
   IF NOT private.site_hero_valid(p_content) THEN RAISE EXCEPTION 'Invalid content' USING ERRCODE='22023'; END IF;
   UPDATE private.site_home_hero SET draft=p_content,version=version+1,updated_at=now() WHERE id=true RETURNING * INTO r;
  ELSIF p_action='publish' THEN
   IF NOT private.site_hero_valid(r.draft) THEN RAISE EXCEPTION 'Draft required' USING ERRCODE='22023'; END IF;
   UPDATE private.site_home_hero SET published=draft,version=version+1,published_version=version+1,updated_at=now()
    WHERE id=true RETURNING * INTO r;
   INSERT INTO private.site_home_hero_history(version,content,actor_id) VALUES(r.version,r.published,auth.uid());
  ELSE
   SELECT content INTO restored FROM private.site_home_hero_history WHERE version=p_restore;
   IF restored IS NULL OR NOT private.site_hero_valid(restored) THEN RAISE EXCEPTION 'Version unavailable' USING ERRCODE='22023'; END IF;
   UPDATE private.site_home_hero SET draft=restored,version=version+1,updated_at=now() WHERE id=true RETURNING * INTO r;
  END IF;
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('version',h.version,'publishedAt',h.published_at,'content',h.content)
  ORDER BY h.version DESC),'[]'::jsonb) INTO hist
 FROM (SELECT * FROM private.site_home_hero_history ORDER BY version DESC LIMIT 50) h;
 RETURN jsonb_build_object('version',r.version,'draft',r.draft,'published',r.published,
  'publishedVersion',r.published_version,'history',hist);
END $$;
REVOKE ALL ON FUNCTION public.site_hero_admin(text,integer,jsonb,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.site_hero_admin(text,integer,jsonb,integer) TO authenticated;

CREATE FUNCTION public.site_hero_public() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT CASE WHEN published IS NULL THEN NULL ELSE jsonb_build_object('content',published,'version',published_version) END
 FROM private.site_home_hero WHERE id=true
$$;
REVOKE ALL ON FUNCTION public.site_hero_public() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.site_hero_public() TO anon,authenticated;
COMMIT;
