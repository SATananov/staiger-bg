BEGIN;

ALTER FUNCTION public.admin_service_workspace(text,uuid,integer,jsonb)
 RENAME TO admin_service_workspace_location_base;

REVOKE ALL ON FUNCTION public.admin_service_workspace_location_base(text,uuid,integer,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.admin_service_workspace(
 p_action text,p_id uuid,p_version integer,p_data jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,public,auth AS $$
DECLARE
 result jsonb;
 loc text;
 o private.adm_service_orders%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL
  OR coalesce(auth.jwt()->>'aal','')<>'aal2'
  OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;

 IF p_action='create' THEN
  loc:=btrim(coalesce(p_data->>'location',''));
  IF length(loc)>500 THEN
   RAISE EXCEPTION 'Location too long' USING ERRCODE='22023';
  END IF;
  IF p_data->>'mode'='mobile' AND loc='' THEN
   RAISE EXCEPTION 'Mobile service location required' USING ERRCODE='22023';
  END IF;
  IF p_data->>'mode'='workshop' AND loc='' THEN
   loc:='Кърджали';
  END IF;
 END IF;

 result:=public.admin_service_workspace_location_base(p_action,p_id,p_version,p_data);

 IF p_action='create' THEN
  UPDATE private.adm_service_orders
   SET details=jsonb_set(details,'{location}',to_jsonb(loc),true)
   WHERE id=(result->>'id')::uuid
   RETURNING * INTO o;
  RETURN result||jsonb_build_object('details',o.details);
 END IF;

 RETURN result;
END $$;

REVOKE ALL ON FUNCTION public.admin_service_workspace(text,uuid,integer,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_service_workspace(text,uuid,integer,jsonb)
 TO authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;