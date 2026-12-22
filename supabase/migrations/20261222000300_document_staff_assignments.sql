BEGIN;
CREATE TABLE private.adm_rental_document_staff (
 document_id uuid PRIMARY KEY REFERENCES private.adm_rental_documents(id) ON DELETE CASCADE,
 assignments jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(assignments)='array')
);
ALTER TABLE private.adm_rental_document_staff ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.adm_rental_document_staff FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.admin_document_staff_directory()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=pg_catalog,private,public,auth AS $$
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2'
    OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 RETURN coalesce((
  SELECT jsonb_agg(jsonb_build_object('id',p.user_id,
   'name',coalesce(nullif(btrim(d.full_name),''),nullif(btrim(p.display_name),'')),
   'title',coalesce(d.job_title,'')) ORDER BY coalesce(d.full_name,p.display_name))
  FROM private.profiles p LEFT JOIN private.adm_v31_profile_details d ON d.user_id=p.user_id
  WHERE private.adm_v3_active_staff(p.user_id)
   AND (p.user_id=auth.uid() OR NOT private.is_super_admin_identity(p.user_id))
   AND coalesce(nullif(btrim(d.full_name),''),nullif(btrim(p.display_name),'')) IS NOT NULL
 ),'[]'::jsonb);
END $$;

CREATE FUNCTION public.admin_rental_document_staff(
 p_action text,p_quote_id uuid,p_id uuid,p_version integer,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,public,auth AS $$
DECLARE result jsonb; directory jsonb; incoming jsonb; a jsonb; person jsonb;
 saved jsonb:='[]'::jsonb; previous jsonb:='[]'::jsonb; role_name text; uid uuid; first_at text; last_at text;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2'
    OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 IF p_action='read' THEN
  result:=public.admin_rental_document('read',p_quote_id,p_id,NULL,NULL);
  RETURN result||jsonb_build_object('assignments',coalesce(
   (SELECT assignments FROM private.adm_rental_document_staff WHERE document_id=p_id),'[]'::jsonb));
 ELSIF p_action='finalize' THEN
  RETURN public.admin_rental_document('finalize',p_quote_id,p_id,p_version,NULL);
 ELSIF p_action IS DISTINCT FROM 'save' THEN
  RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023';
 END IF;
 incoming:=p_data->'assignments';
 IF jsonb_typeof(incoming) IS DISTINCT FROM 'array' OR jsonb_array_length(incoming)>100 THEN
  RAISE EXCEPTION 'Invalid assignments' USING ERRCODE='22023'; END IF;
 directory:=public.admin_document_staff_directory();
 SELECT assignments INTO previous FROM private.adm_rental_document_staff WHERE document_id=p_id;
 previous:=coalesce(previous,'[]'::jsonb);
 FOR a IN SELECT value FROM jsonb_array_elements(incoming) LOOP
  role_name:=a->>'role';
  IF role_name IS NULL OR role_name NOT IN ('prepared','handed','received','technician','inspector','approved','operator','transport') THEN
   RAISE EXCEPTION 'Invalid assignment role' USING ERRCODE='22023'; END IF;
  BEGIN uid:=(a->>'id')::uuid; EXCEPTION WHEN invalid_text_representation THEN
   RAISE EXCEPTION 'Invalid employee' USING ERRCODE='22023'; END;
  SELECT value INTO person FROM jsonb_array_elements(directory) WHERE value->>'id'=uid::text;
  IF NOT FOUND THEN
   SELECT value INTO person FROM jsonb_array_elements(previous)
    WHERE value->>'id'=uid::text AND value->>'role'=role_name LIMIT 1;
   IF NOT FOUND THEN RAISE EXCEPTION 'Employee unavailable' USING ERRCODE='22023'; END IF;
  END IF;
  first_at:=coalesce(a->>'start',''); last_at:=coalesce(a->>'end','');
  IF (first_at<>'' AND first_at !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$')
   OR (last_at<>'' AND last_at !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$')
   OR length(coalesce(a->>'shift',''))>80 THEN
   RAISE EXCEPTION 'Invalid assignment period' USING ERRCODE='22023'; END IF;
  IF first_at<>'' THEN PERFORM first_at::timestamp; END IF;
  IF last_at<>'' THEN PERFORM last_at::timestamp; END IF;
  IF first_at<>'' AND last_at<>'' AND last_at::timestamp<=first_at::timestamp THEN
   RAISE EXCEPTION 'Invalid assignment interval' USING ERRCODE='22023'; END IF;
  saved:=saved||jsonb_build_array(jsonb_build_object('role',role_name,'id',uid,
   'name',person->>'name','title',person->>'title','start',first_at,'end',last_at,
   'shift',coalesce(a->>'shift','')));
 END LOOP;
 result:=public.admin_rental_document('save',p_quote_id,p_id,p_version,
   jsonb_build_object('fields',p_data->'fields'));
 INSERT INTO private.adm_rental_document_staff(document_id,assignments) VALUES(p_id,saved)
 ON CONFLICT(document_id) DO UPDATE SET assignments=excluded.assignments;
 RETURN result||jsonb_build_object('assignments',saved);
END $$;
REVOKE ALL ON FUNCTION public.admin_document_staff_directory() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.admin_rental_document_staff(text,uuid,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_document_staff_directory() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_rental_document_staff(text,uuid,uuid,integer,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
