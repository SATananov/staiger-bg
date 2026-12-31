-- Preserve the existing authorization and version checks. Existing records remain scheduled.
BEGIN;
CREATE OR REPLACE FUNCTION public.admin_site_holiday(p_action text,p_version integer,p_content jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE roles jsonb; r private.site_holiday_control%ROWTYPE; k text; l text; d date; e date; v text;
BEGIN
 PERFORM private.staff_v6_site_assert('site.holiday.'||CASE WHEN p_action='read' THEN 'read' ELSE 'publish' END);
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 roles:=to_jsonb(public.phase06_current_staff_roles());
 IF NOT (coalesce(roles ? 'owner',false) OR coalesce(roles ? 'admin',false) OR coalesce(roles ? 'editor',false)) THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO r FROM private.site_holiday_control WHERE id=true;
 IF p_action='read' THEN RETURN jsonb_build_object('version',r.version,'content',r.content); END IF;
 IF p_action IS DISTINCT FROM 'save' OR NOT (coalesce(roles ? 'owner',false) OR coalesce(roles ? 'admin',false)) THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_content) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid content'; END IF;
 FOREACH k IN ARRAY ARRAY['enabled','snow','santa','fireworks'] LOOP
  IF jsonb_typeof(p_content->k) IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid setting'; END IF;
 END LOOP;
 IF p_content ? 'noEndDate' AND jsonb_typeof(p_content->'noEndDate') IS DISTINCT FROM 'boolean' THEN
  RAISE EXCEPTION 'Invalid setting'; END IF;
 IF jsonb_typeof(p_content->'end') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Invalid dates'; END IF;
 IF coalesce(p_content->>'start','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE EXCEPTION 'Invalid dates'; END IF;
 d:=(p_content->>'start')::date;
 IF coalesce(p_content->>'end','')='' AND coalesce((p_content->>'noEndDate')::boolean,false) THEN
  e:=NULL;
 ELSE
  IF coalesce(p_content->>'end','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE EXCEPTION 'Invalid dates'; END IF;
  e:=(p_content->>'end')::date;
 END IF;
 IF NOT coalesce((p_content->>'noEndDate')::boolean,false) AND (e IS NULL OR d>e) THEN RAISE EXCEPTION 'Invalid period'; END IF;
 FOREACH k IN ARRAY ARRAY['greeting','message'] LOOP
  FOREACH l IN ARRAY ARRAY['bg','en','el','sr'] LOOP
   v:=p_content->k->>l;
   IF jsonb_typeof(p_content->k->l) IS DISTINCT FROM 'string' OR length(btrim(v)) NOT BETWEEN 1 AND 250 THEN RAISE EXCEPTION 'Invalid greeting'; END IF;
  END LOOP;
 END LOOP;
 UPDATE private.site_holiday_control SET content=p_content,version=version+1,updated_at=now() WHERE id=true AND version=p_version;
 IF NOT FOUND THEN RAISE EXCEPTION 'Version conflict' USING ERRCODE='40001'; END IF;
 RETURN jsonb_build_object('saved',true);
END $$;
NOTIFY pgrst, 'reload schema';
COMMIT;
