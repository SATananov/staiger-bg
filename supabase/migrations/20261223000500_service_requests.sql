BEGIN;

CREATE TABLE private.adm_service_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 submission_id uuid NOT NULL UNIQUE,
 status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','converted','rejected')),
 payload jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 handled_at timestamptz,
 handled_by uuid,
 service_order_id uuid REFERENCES private.adm_service_orders(id),
 rejection_reason text
);
CREATE INDEX adm_service_requests_pending ON private.adm_service_requests(status,created_at DESC);
CREATE TABLE private.adm_service_request_limits (
 bucket text NOT NULL,
 period_start timestamptz NOT NULL,
 hits integer NOT NULL,
 PRIMARY KEY(bucket,period_start)
);
ALTER TABLE private.adm_service_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.adm_service_request_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.adm_service_requests,private.adm_service_request_limits FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.submit_service_request(p_submission uuid,p_payload jsonb,p_bucket text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,public AS $$
DECLARE n bigint; h integer; g integer; k text; lim integer; t timestamptz:=now();
BEGIN
 IF p_submission IS NULL OR p_bucket IS NULL OR p_bucket !~ '^[a-f0-9]{64}$'
  OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
  OR p_payload->>'kind' NOT IN ('maintenance','repair','diagnostics','inspection','other')
  OR p_payload->>'kind' IS NULL
  OR p_payload->>'ownership' NOT IN ('sold','rented','personal')
  OR p_payload->>'ownership' IS NULL
  OR p_payload->>'mode' NOT IN ('workshop','mobile')
  OR p_payload->>'mode' IS NULL THEN
  RAISE EXCEPTION 'Invalid request' USING ERRCODE='22023';
 END IF;
 FOR k,lim IN SELECT * FROM (VALUES
  ('model',160),('code',100),('description',4000),('name',160),
  ('phone',40),('email',254),('city',100),('address',300),('date',10)
 ) AS fields(key,maxlen) LOOP
  IF jsonb_typeof(p_payload->k) IS DISTINCT FROM 'string'
   OR length(p_payload->>k)>lim THEN
   RAISE EXCEPTION 'Invalid field' USING ERRCODE='22023';
  END IF;
 END LOOP;
 IF btrim(p_payload->>'model')='' OR btrim(p_payload->>'name')=''
  OR btrim(p_payload->>'description')=''
  OR (btrim(p_payload->>'phone')='' AND btrim(p_payload->>'email')='')
  OR (p_payload->>'mode'='mobile' AND btrim(p_payload->>'city')='') THEN
  RAISE EXCEPTION 'Required field' USING ERRCODE='22023';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_submission::text,0));
 SELECT number INTO n FROM private.adm_service_requests WHERE submission_id=p_submission;
 IF FOUND THEN RETURN 'SRQ-'||lpad(n::text,greatest(6,length(n::text)),'0'); END IF;
 INSERT INTO private.adm_service_request_limits(bucket,period_start,hits)
 VALUES(p_bucket,date_trunc('hour',t),1)
 ON CONFLICT(bucket,period_start) DO UPDATE SET hits=adm_service_request_limits.hits+1
 RETURNING hits INTO h;
 INSERT INTO private.adm_service_request_limits(bucket,period_start,hits)
 VALUES('global',date_trunc('minute',t),1)
 ON CONFLICT(bucket,period_start) DO UPDATE SET hits=adm_service_request_limits.hits+1
 RETURNING hits INTO g;
 IF h>10 OR g>120 THEN RAISE EXCEPTION 'Rate limited' USING ERRCODE='P0001'; END IF;
 DELETE FROM private.adm_service_request_limits WHERE period_start<t-interval '2 days';
 INSERT INTO private.adm_service_requests(submission_id,payload) VALUES(p_submission,
  jsonb_build_object('kind',p_payload->>'kind','ownership',p_payload->>'ownership',
   'mode',p_payload->>'mode','model',p_payload->>'model','code',p_payload->>'code',
   'description',p_payload->>'description','name',p_payload->>'name','phone',p_payload->>'phone',
   'email',p_payload->>'email','city',p_payload->>'city','address',p_payload->>'address','date',p_payload->>'date'))
 RETURNING number INTO n;
 RETURN 'SRQ-'||lpad(n::text,greatest(6,length(n::text)),'0');
END $$;
REVOKE ALL ON FUNCTION public.submit_service_request(uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.submit_service_request(uuid,jsonb,text) TO service_role;

CREATE FUNCTION public.admin_service_requests(p_action text,p_id uuid,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,public,auth AS $$
DECLARE r private.adm_service_requests%ROWTYPE; result jsonb; total bigint; d jsonb; reason text;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2'
  OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 IF p_action='summary' THEN
  SELECT count(*) INTO total FROM private.adm_service_requests WHERE status='new';
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC,x.id),'[]'::jsonb) INTO result
  FROM (SELECT id,number,created_at,payload->>'kind' AS kind FROM private.adm_service_requests
   WHERE status='new' ORDER BY created_at DESC,id LIMIT 5) x;
  RETURN jsonb_build_object('count',total,'recent',result);
 ELSIF p_action='list' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC,x.id),'[]'::jsonb) INTO result
  FROM (SELECT id,number,status,created_at,payload->>'kind' AS kind,
    payload->>'name' AS name,payload->>'model' AS model
   FROM private.adm_service_requests
   WHERE coalesce(p_data->>'status','new')='all' OR status=coalesce(p_data->>'status','new')
   ORDER BY created_at DESC,id LIMIT 50 OFFSET greatest(0,least(100000,coalesce((p_data->>'offset')::integer,0)))) x;
  RETURN result;
 END IF;
 IF p_action IS NULL OR p_action NOT IN ('read','convert','reject') OR p_id IS NULL THEN
  RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023';
 END IF;
 SELECT * INTO r FROM private.adm_service_requests WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Request not found' USING ERRCODE='P0002'; END IF;
 IF p_action='read' THEN RETURN to_jsonb(r)-'submission_id'; END IF;
 IF r.status<>'new' THEN RAISE EXCEPTION 'Request already handled' USING ERRCODE='40001'; END IF;
 IF p_action='reject' THEN
  reason:=btrim(coalesce(p_data->>'reason',''));
  IF length(reason) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Reason required' USING ERRCODE='22023'; END IF;
  UPDATE private.adm_service_requests SET status='rejected',handled_at=now(),
   handled_by=auth.uid(),rejection_reason=reason WHERE id=r.id;
 ELSE
  d:=coalesce(p_data,'{}'::jsonb)||jsonb_build_object(
   'symptoms',r.payload->>'description','mode',r.payload->>'mode',
   'location',concat_ws(', ',nullif(r.payload->>'city',''),nullif(r.payload->>'address','')),
   'ownership','customer','machine_name',r.payload->>'model',
   'machine_code',coalesce(nullif(r.payload->>'code',''),nullif(p_data->>'machine_code','')));
  result:=public.admin_service_workspace('create',NULL,NULL,d);
  UPDATE private.adm_service_orders SET details=details||jsonb_build_object(
   'category',r.payload->>'kind',
   'contact',concat_ws(' · ',r.payload->>'name',nullif(r.payload->>'phone',''),nullif(r.payload->>'email','')),
   'notes',concat_ws(' · ','SRQ-'||lpad(r.number::text,greatest(6,length(r.number::text)),'0'),
    CASE WHEN r.payload->>'date'<>'' THEN 'Желана дата: '||(r.payload->>'date') END))
   WHERE id=(result->>'id')::uuid;
  UPDATE private.adm_service_requests SET status='converted',handled_at=now(),
   handled_by=auth.uid(),service_order_id=(result->>'id')::uuid WHERE id=r.id;
  RETURN jsonb_build_object('order_id',result->>'id');
 END IF;
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.admin_service_requests(text,uuid,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.admin_service_requests(text,uuid,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
