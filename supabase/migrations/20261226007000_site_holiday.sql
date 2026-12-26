BEGIN;
CREATE TABLE private.site_holiday_control (
 id boolean PRIMARY KEY DEFAULT true CHECK(id),
 version integer NOT NULL DEFAULT 0 CHECK(version>=0),
 content jsonb NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.site_holiday_control ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.site_holiday_control FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO private.site_holiday_control(id,content) VALUES(true,$holiday${"enabled": true, "snow": true, "santa": true, "fireworks": true, "start": "2026-12-24", "end": "2027-01-10", "greeting": {"bg": "Весела Коледа и щастлива Нова 2027 година!", "en": "Merry Christmas and a Happy New Year 2027!", "el": "Καλά Χριστούγεννα και ευτυχισμένο το 2027!", "sr": "Srećan Božić i Nova 2027. godina!"}, "message": {"bg": "Екипът на STAIGER BG ви пожелава здраве и успешна нова година.", "en": "The STAIGER BG team wishes you health and a successful new year.", "el": "Η ομάδα της STAIGER BG σας εύχεται υγεία και μια επιτυχημένη νέα χρονιά.", "sr": "Tim STAIGER BG želi vam zdravlje i uspešnu novu godinu."}}$holiday$::jsonb);
CREATE FUNCTION public.site_holiday_public() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private AS $$
 SELECT content FROM private.site_holiday_control WHERE id=true
$$;
CREATE FUNCTION public.admin_site_holiday(p_action text,p_version integer,p_content jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE roles jsonb; r private.site_holiday_control%ROWTYPE; k text; l text; d date; e date; v text;
BEGIN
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
 IF coalesce(p_content->>'start','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR coalesce(p_content->>'end','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE EXCEPTION 'Invalid dates'; END IF;
 d:=(p_content->>'start')::date; e:=(p_content->>'end')::date;
 IF d>e THEN RAISE EXCEPTION 'Invalid period'; END IF;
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
REVOKE ALL ON FUNCTION public.site_holiday_public(),public.admin_site_holiday(text,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.site_holiday_public() TO anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_site_holiday(text,integer,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
