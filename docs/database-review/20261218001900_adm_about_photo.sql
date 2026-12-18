BEGIN;
CREATE TABLE private.adm_about_photos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 slot text NOT NULL UNIQUE CHECK(slot IN ('office','service','transport')),
 draft_key text, published_key text, version integer NOT NULL DEFAULT 0,
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.adm_about_photos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.adm_about_photos FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO private.adm_about_photos(slot) VALUES('office'),('service'),('transport');
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 VALUES('site-about','site-about',false,2097152,ARRAY['image/webp'])
 ON CONFLICT(id) DO NOTHING;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='site-about' AND public=false) THEN
  RAISE EXCEPTION 'site-about bucket must be private'; END IF;
END $$;
CREATE FUNCTION public.admin_about_photo(p_action text,p_slot text,p_version integer,p_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE r private.adm_about_photos%ROWTYPE; publisher boolean; editor boolean;
BEGIN
 publisher:=private.user_has_role(auth.uid(),'owner') IS TRUE OR private.user_has_role(auth.uid(),'admin') IS TRUE;
 editor:=publisher OR private.user_has_role(auth.uid(),'editor') IS TRUE;
 IF auth.uid() IS NULL OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2' OR NOT editor THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_slot IS NULL OR p_slot NOT IN ('office','service','transport') THEN
  RAISE EXCEPTION 'Invalid slot' USING ERRCODE='22023'; END IF;
 IF p_action='read' THEN SELECT * INTO r FROM private.adm_about_photos WHERE slot=p_slot;
 ELSE
  IF p_action IS NULL OR p_action NOT IN ('save','publish','remove') OR
    (p_action IN ('publish','remove') AND NOT publisher) THEN
   RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
  SELECT * INTO r FROM private.adm_about_photos WHERE slot=p_slot FOR UPDATE;
  IF p_version IS NULL OR r.version<>p_version THEN RAISE EXCEPTION 'Page changed' USING ERRCODE='40001'; END IF;
  IF p_action='save' THEN
   IF p_key IS NULL OR p_key !~ '^about/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$' THEN
    RAISE EXCEPTION 'Invalid key' USING ERRCODE='22023'; END IF;
   UPDATE private.adm_about_photos SET draft_key=p_key,version=version+1,updated_at=now() WHERE slot=p_slot RETURNING * INTO r;
  ELSIF p_action='publish' THEN
   IF r.draft_key IS NULL THEN RAISE EXCEPTION 'No draft' USING ERRCODE='22023'; END IF;
   UPDATE private.adm_about_photos SET published_key=draft_key,version=version+1,updated_at=now() WHERE slot=p_slot RETURNING * INTO r;
  ELSE
   UPDATE private.adm_about_photos SET draft_key=NULL,published_key=NULL,version=version+1,updated_at=now() WHERE slot=p_slot RETURNING * INTO r;
  END IF;
  INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id,metadata)
   VALUES(auth.uid(),'about_photo_'||p_action,'private.adm_about_photos',r.id,jsonb_build_object('slot',p_slot,'version',r.version));
 END IF;
 RETURN jsonb_build_object('draft',r.draft_key IS NOT NULL,'published',r.published_key IS NOT NULL,
  'version',r.version,'can_publish',publisher);
END $$;
REVOKE ALL ON FUNCTION public.admin_about_photo(text,text,integer,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_about_photo(text,text,integer,text) TO authenticated;
CREATE FUNCTION public.admin_about_photo_key(p_slot text,p_variant text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE result text;
BEGIN
 IF auth.uid() IS NULL OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2' OR
  NOT (private.user_has_role(auth.uid(),'owner') IS TRUE OR private.user_has_role(auth.uid(),'admin') IS TRUE OR private.user_has_role(auth.uid(),'editor') IS TRUE) THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_variant NOT IN ('draft','published') OR p_variant IS NULL THEN RETURN NULL; END IF;
 SELECT CASE WHEN p_variant='draft' THEN draft_key ELSE published_key END INTO result
 FROM private.adm_about_photos WHERE slot=p_slot;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.admin_about_photo_key(text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_about_photo_key(text,text) TO authenticated;
CREATE FUNCTION public.published_about_photo(p_slot text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private AS $$
 SELECT published_key FROM private.adm_about_photos WHERE slot=p_slot
$$;
REVOKE ALL ON FUNCTION public.published_about_photo(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.published_about_photo(text) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
