BEGIN;
CREATE FUNCTION public.admin_service_request_machines(p_id uuid,p_query text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,public,auth AS $$
DECLARE r private.adm_service_requests%ROWTYPE; q text; result jsonb;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2'
  OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO r FROM private.adm_service_requests WHERE id=p_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Request not found' USING ERRCODE='P0002'; END IF;
 q:=lower(regexp_replace(btrim(coalesce(p_query,'')), '[[:space:]]+', ' ', 'g'));
 IF length(q)>100 THEN RAISE EXCEPTION 'Invalid query' USING ERRCODE='22023'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.listing_code,x.id),'[]'::jsonb) INTO result
 FROM (
  SELECT l.id,l.listing_code,l.kind,coalesce(nullif(btrim(m.model),''),l.listing_code) AS model
  FROM public.listings l JOIN public.machines m ON m.id=l.machine_id
  WHERE l.deleted_at IS NULL AND l.review_status='approved' AND l.kind IN ('sale','rental')
   AND (
    (q='' AND (
      (r.payload->>'ownership'='sold' AND l.kind='sale' AND l.sale_status='sold')
      OR (r.payload->>'ownership'='rented' AND l.kind='rental')
    ))
    OR (q<>'' AND (
      strpos(lower(l.listing_code),q)>0
      OR strpos(lower(coalesce(m.model,'')),q)>0
    ) AND (
      r.payload->>'ownership'='personal'
      OR (r.payload->>'ownership'='sold' AND l.kind='sale')
      OR (r.payload->>'ownership'='rented' AND l.kind='rental')
    ))
   )
   AND (q<>'' OR lower(regexp_replace(btrim(coalesce(m.model,'')),'[[:space:]]+',' ','g'))
     =lower(regexp_replace(btrim(coalesce(r.payload->>'model','')),'[[:space:]]+',' ','g')))
  ORDER BY l.listing_code,l.id LIMIT 50
 ) x;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.admin_service_request_machines(uuid,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.admin_service_request_machines(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_service_requests(p_action text,p_id uuid,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,public,auth AS $$
DECLARE r private.adm_service_requests%ROWTYPE; o private.adm_service_orders%ROWTYPE;
 d jsonb:=coalesce(p_data,'{}'::jsonb); lid uuid; cid uuid; customer jsonb; customer_label text; l record; model text; code text;
 loc text; category text;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2'
  OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 IF p_action IS DISTINCT FROM 'convert' THEN
  RETURN public.admin_service_requests_linked_base(p_action,p_id,p_data);
 END IF;
 IF p_id IS NULL OR jsonb_typeof(d)<>'object' THEN
  RAISE EXCEPTION 'Invalid request' USING ERRCODE='22023'; END IF;
 SELECT * INTO r FROM private.adm_service_requests WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Request not found' USING ERRCODE='P0002'; END IF;
 IF r.status<>'new' THEN RAISE EXCEPTION 'Request already handled' USING ERRCODE='40001'; END IF;
 cid:=nullif(d->>'customer_id','')::uuid;
 customer_label:=r.payload->>'name';
 IF cid IS NOT NULL THEN
  customer:=public.admin_v40_customer_detail(cid);
  IF customer IS NULL OR customer->>'id' IS DISTINCT FROM cid::text
   OR coalesce((customer->>'archived')::boolean,false) THEN
   RAISE EXCEPTION 'Customer unavailable' USING ERRCODE='22023'; END IF;
  customer_label:=coalesce(nullif(customer->>'legal_name',''),customer->>'name');
 END IF;
 lid:=nullif(d->>'listing_id','')::uuid;
 model:=btrim(r.payload->>'model');
 code:=coalesce(nullif(btrim(d->>'machine_code'),''),r.payload->>'code','');
 IF lid IS NOT NULL THEN
  SELECT x.listing_code,coalesce(nullif(btrim(m.model),''),x.listing_code) AS model
   INTO l FROM public.listings x JOIN public.machines m ON m.id=x.machine_id
   WHERE x.id=lid AND x.deleted_at IS NULL AND x.review_status='approved' AND x.kind IN ('sale','rental');
  IF NOT FOUND THEN RAISE EXCEPTION 'Machine unavailable' USING ERRCODE='22023'; END IF;
  model:=l.model; code:=l.listing_code;
 END IF;
 IF coalesce(length(model),0) NOT BETWEEN 1 AND 160 OR length(code)>100
  OR coalesce(length(btrim(r.payload->>'name')),0) NOT BETWEEN 1 AND 160
  OR coalesce(length(btrim(r.payload->>'description')),0) NOT BETWEEN 1 AND 4000 THEN
  RAISE EXCEPTION 'Invalid request data' USING ERRCODE='22023'; END IF;
 loc:=CASE WHEN r.payload->>'mode'='mobile'
  THEN concat_ws(', ',nullif(r.payload->>'city',''),nullif(r.payload->>'address',''))
  ELSE 'Кърджали' END;
 category:=CASE r.payload->>'kind' WHEN 'maintenance' THEN 'maintenance'
  WHEN 'repair' THEN 'repair' WHEN 'diagnostics' THEN 'diagnostics'
  WHEN 'inspection' THEN 'inspection' ELSE 'other' END;
 INSERT INTO private.adm_service_orders(mode,ownership,customer_id,listing_id,customer_name,
  machine_name,machine_code,details,created_by)
 VALUES(r.payload->>'mode','customer',cid,lid,customer_label,model,code,
  jsonb_build_object('category',category,'location',loc,'planned_start','','planned_end','','actual_start','','actual_end','',
   'symptoms',r.payload->>'description','diagnosis','','work','','parts','','notes',
   concat_ws(' · ','SRQ-'||lpad(r.number::text,greatest(6,length(r.number::text)),'0'),
    CASE WHEN coalesce(r.payload->>'date','')<>'' THEN 'Желана дата: '||(r.payload->>'date') END),
   'contact',concat_ws(' · ',r.payload->>'name',nullif(r.payload->>'phone',''),nullif(r.payload->>'email',''))),
  auth.uid()) RETURNING * INTO o;
 INSERT INTO private.adm_service_events(order_id,action,actor) VALUES(o.id,'create',auth.uid());
 UPDATE private.adm_service_requests SET status='converted',handled_at=now(),
  handled_by=auth.uid(),service_order_id=o.id WHERE id=r.id;
 RETURN jsonb_build_object('order_id',o.id);
END $$;
REVOKE ALL ON FUNCTION public.admin_service_requests(text,uuid,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.admin_service_requests(text,uuid,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
