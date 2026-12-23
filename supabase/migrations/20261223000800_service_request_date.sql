BEGIN;
CREATE INDEX IF NOT EXISTS adm_service_requests_order_idx
 ON private.adm_service_requests(service_order_id) WHERE service_order_id IS NOT NULL;
CREATE FUNCTION public.admin_service_request_date(p_order_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,public,auth AS $$
DECLARE result text;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2'
  OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 SELECT payload->>'date' INTO result FROM private.adm_service_requests
  WHERE service_order_id=p_order_id ORDER BY created_at DESC LIMIT 1;
 IF result IS NULL OR result !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RETURN NULL; END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.admin_service_request_date(uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.admin_service_request_date(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
