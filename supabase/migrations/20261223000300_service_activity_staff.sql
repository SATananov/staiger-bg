BEGIN;
ALTER FUNCTION public.admin_service_workspace(text,uuid,integer,jsonb)
 RENAME TO admin_service_workspace_activity_base;
REVOKE ALL ON FUNCTION public.admin_service_workspace_activity_base(text,uuid,integer,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.admin_service_workspace(p_action text,p_id uuid,p_version integer,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,public,auth AS $$
DECLARE
 result jsonb; incoming jsonb; cleaned jsonb; item jsonb; person jsonb;
 directory jsonb; tid text; oid uuid; n bigint;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2'
  OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 incoming:=p_data->'checklist';
 IF p_action IN ('create','save') AND incoming IS NOT NULL THEN
  IF jsonb_typeof(incoming)<>'array' OR jsonb_array_length(incoming)>50 THEN
   RAISE EXCEPTION 'Invalid checklist' USING ERRCODE='22023';
  END IF;
  directory:=public.admin_document_staff_directory();
  cleaned:='[]'::jsonb;
  FOR item IN SELECT value FROM jsonb_array_elements(incoming) LOOP
   tid:=coalesce(item->>'technician_id',''); person:=NULL;
   IF tid<>'' THEN
    IF tid !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
     RAISE EXCEPTION 'Invalid technician' USING ERRCODE='22023'; END IF;
    SELECT value INTO person FROM jsonb_array_elements(directory) WHERE value->>'id'=tid LIMIT 1;
    IF person IS NULL AND p_action='save' THEN
     SELECT x INTO person FROM private.adm_service_orders s,
      LATERAL jsonb_array_elements(s.checklist) x
      WHERE s.id=p_id AND x->>'technician_id'=tid LIMIT 1;
     IF person IS NOT NULL THEN person:=jsonb_build_object('name',person->>'technician_name'); END IF;
    END IF;
    IF person IS NULL OR coalesce(person->>'name','')='' THEN
     RAISE EXCEPTION 'Technician unavailable' USING ERRCODE='22023'; END IF;
   END IF;
   cleaned:=cleaned||jsonb_build_array(jsonb_build_object('technician_id',tid,'technician_name',coalesce(person->>'name','')));
  END LOOP;
 END IF;
 IF p_action='complete' THEN
  IF EXISTS(SELECT 1 FROM private.adm_service_orders s,LATERAL jsonb_array_elements(s.checklist) x
   WHERE s.id=p_id AND (
    coalesce(x->>'technician_id','')=''
    OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(s.technicians) t WHERE t->>'id'=x->>'technician_id')
    OR EXISTS(SELECT 1 FROM private.adm_test_employees e WHERE e.id::text=x->>'technician_id')
   )) THEN
   RAISE EXCEPTION 'Activity technician required' USING ERRCODE='23514';
  END IF;
 END IF;
 result:=public.admin_service_workspace_activity_base(p_action,p_id,p_version,p_data);
 IF p_action IN ('create','save') AND incoming IS NOT NULL THEN
  oid:=(result->>'id')::uuid;
  IF EXISTS(SELECT 1 FROM private.adm_service_orders s, LATERAL jsonb_array_elements(cleaned) x
   WHERE s.id=oid AND coalesce(x->>'technician_id','')<>''
    AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(s.technicians) t WHERE t->>'id'=x->>'technician_id')) THEN
   RAISE EXCEPTION 'Technician must belong to order team' USING ERRCODE='22023';
  END IF;
  SELECT coalesce(jsonb_agg(x.value || coalesce(cleaned->(x.ordinality::integer-1),'{}'::jsonb)
   ORDER BY x.ordinality),'[]'::jsonb) INTO incoming
   FROM private.adm_service_orders s,LATERAL jsonb_array_elements(s.checklist) WITH ORDINALITY x(value,ordinality)
   WHERE s.id=oid;
  UPDATE private.adm_service_orders SET checklist=incoming WHERE id=oid;
  result:=result||jsonb_build_object('checklist',incoming);
 END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.admin_service_workspace(text,uuid,integer,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_service_workspace(text,uuid,integer,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;