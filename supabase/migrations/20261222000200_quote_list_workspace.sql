BEGIN;
CREATE OR REPLACE FUNCTION public.admin_client_quote_list_workspace()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,public,auth AS $$
DECLARE result jsonb;
BEGIN
 IF private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 SELECT COALESCE(jsonb_agg(item ORDER BY updated_at DESC,id DESC),'[]'::jsonb)
 INTO result
 FROM (
  SELECT q.id,q.updated_at,jsonb_build_object(
   'id',q.id,'number',lpad(q.number::text,6,'0'),'state',q.state,'updated_at',q.updated_at,
   'customer',COALESCE(NULLIF(q.snapshot#>>'{customer,legal_name}',''),q.snapshot#>>'{customer,name}'),
   'machine',q.snapshot#>>'{machine,title}','code',q.snapshot#>>'{machine,code}',
   'kind',q.snapshot#>>'{machine,kind}',
   'total',q.terms->>'total','currency',q.terms->>'currency',
   'valid_until',q.terms->>'valid_until',
   'photo_listing_id',q.snapshot#>>'{machine,photo_listing_id}',
   'photo_asset_id',q.snapshot#>>'{machine,photo_asset_id}'
  ) AS item
  FROM private.adm_client_quotes q
  ORDER BY q.updated_at DESC,q.id DESC LIMIT 100
 ) recent;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.admin_client_quote_list_workspace() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_client_quote_list_workspace() TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
