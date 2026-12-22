BEGIN;
CREATE OR REPLACE FUNCTION public.admin_quote_document_center(p_view text,p_search text,p_offset integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,public,auth AS $$
DECLARE result jsonb; term text:=lower(left(coalesce(p_search,''),200));
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2'
    OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 IF p_view IS NULL OR p_view NOT IN ('all','quotes','contracts','protocols','drafts')
    OR p_offset IS NULL OR p_offset<0 THEN
  RAISE EXCEPTION 'Invalid parameters' USING ERRCODE='22023';
 END IF;
 WITH matches AS (
  SELECT q.* FROM private.adm_client_quotes q
  WHERE (
   p_view IN ('all','quotes')
   OR (p_view='contracts' AND EXISTS(SELECT 1 FROM private.adm_rental_documents d WHERE d.quote_id=q.id AND d.kind='contract'))
   OR (p_view='protocols' AND EXISTS(SELECT 1 FROM private.adm_rental_documents d WHERE d.quote_id=q.id AND d.kind NOT IN ('contract','extension','settlement')))
   OR (p_view='drafts' AND (q.state='draft' OR EXISTS(SELECT 1 FROM private.adm_rental_documents d WHERE d.quote_id=q.id AND d.state='draft')))
  ) AND (term='' OR strpos(lower(concat_ws(' ',q.number::text,'OFF-'||lpad(q.number::text,6,'0'),
    q.snapshot#>>'{customer,legal_name}',q.snapshot#>>'{customer,name}',q.snapshot#>>'{machine,title}',q.snapshot#>>'{machine,code}')),term)>0
   OR EXISTS(SELECT 1 FROM private.adm_rental_documents d WHERE d.quote_id=q.id AND
    strpos(lower(concat_ws(' ',d.number::text,d.kind)),term)>0))
  ORDER BY q.updated_at DESC,q.id DESC LIMIT 51 OFFSET p_offset
 ), items AS (
  SELECT q.id,q.updated_at,jsonb_build_object(
   'id',q.id,'number',lpad(q.number::text,6,'0'),'state',q.state,
   'customer',coalesce(nullif(q.snapshot#>>'{customer,legal_name}',''),q.snapshot#>>'{customer,name}'),
   'machine',q.snapshot#>>'{machine,title}','code',q.snapshot#>>'{machine,code}',
   'total',q.terms->>'total','currency',q.terms->>'currency','valid_until',q.terms->>'valid_until',
   'photo_listing_id',q.snapshot#>>'{machine,photo_listing_id}','photo_asset_id',q.snapshot#>>'{machine,photo_asset_id}',
   'docs',coalesce((SELECT jsonb_agg(jsonb_build_object('id',d.id,'number',d.number::text,'kind',d.kind,'state',d.state)
     ORDER BY d.number DESC) FROM private.adm_rental_documents d WHERE d.quote_id=q.id),'[]'::jsonb)
  ) AS item FROM matches q
 ), ranked AS (SELECT *,row_number() OVER(ORDER BY updated_at DESC,id DESC) AS rn FROM items)
 SELECT jsonb_build_object('rows',coalesce(jsonb_agg(item ORDER BY rn) FILTER(WHERE rn<=50),'[]'::jsonb),
   'more',count(*)>50) INTO result FROM ranked;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.admin_quote_document_center(text,text,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_quote_document_center(text,text,integer) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
