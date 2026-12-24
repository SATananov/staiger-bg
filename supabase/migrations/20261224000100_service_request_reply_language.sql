BEGIN;
ALTER TABLE private.adm_service_request_replies ADD COLUMN language text CHECK(language IN ('bg','en','el','sr'));
CREATE OR REPLACE FUNCTION public.submit_service_request(p_submission uuid,p_payload jsonb,p_bucket text)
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
  ('phone',40),('email',254),('city',100),('address',300),('date',10),('replyLanguage',2)
 ) AS fields(key,maxlen) LOOP
  IF jsonb_typeof(p_payload->k) IS DISTINCT FROM 'string'
   OR length(p_payload->>k)>lim THEN
   RAISE EXCEPTION 'Invalid field' USING ERRCODE='22023';
  END IF;
 END LOOP;
 IF p_payload->>'replyLanguage' NOT IN ('bg','en','el','sr') THEN
  RAISE EXCEPTION 'Invalid reply language' USING ERRCODE='22023';
 END IF;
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
   'email',p_payload->>'email','city',p_payload->>'city','address',p_payload->>'address','date',p_payload->>'date',
   'replyLanguage',p_payload->>'replyLanguage'))
 RETURNING number INTO n;
 RETURN 'SRQ-'||lpad(n::text,greatest(6,length(n::text)),'0');
END $$;
REVOKE ALL ON FUNCTION public.submit_service_request(uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.submit_service_request(uuid,jsonb,text) TO service_role;
CREATE OR REPLACE FUNCTION public.admin_service_request_reply(p_action text,p_order_id uuid,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,public,auth AS $$
DECLARE r private.adm_service_requests%ROWTYPE; draft private.adm_service_request_replies%ROWTYPE;
 d jsonb:=coalesce(p_data,'{}'::jsonb); day_text text; time_text text; mail text; phone text;
 subject_text text; body text; language_text text; proposed date;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('read','save') OR p_order_id IS NULL THEN
  RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023'; END IF;
 SELECT * INTO r FROM private.adm_service_requests WHERE service_order_id=p_order_id
  ORDER BY created_at DESC LIMIT 1;
 IF NOT FOUND THEN
  IF p_action='read' THEN RETURN NULL; END IF;
  RAISE EXCEPTION 'Request not found' USING ERRCODE='P0002'; END IF;
 IF p_action='read' THEN
  SELECT * INTO draft FROM private.adm_service_request_replies WHERE order_id=p_order_id;
  RETURN jsonb_build_object('name',r.payload->>'name','requested_date',r.payload->>'date',
   'email',coalesce(draft.email,r.payload->>'email',''),
   'phone',coalesce(draft.phone,r.payload->>'phone',''),
   'language',coalesce(draft.language,r.payload->>'replyLanguage','bg'),
   'draft',CASE WHEN draft.order_id IS NULL THEN NULL ELSE to_jsonb(draft) END);
 END IF;
 IF jsonb_typeof(d)<>'object' THEN RAISE EXCEPTION 'Invalid data' USING ERRCODE='22023'; END IF;
 day_text:=coalesce(d->>'date',''); time_text:=coalesce(d->>'time','');
 mail:=btrim(coalesce(d->>'email','')); phone:=btrim(coalesce(d->>'phone',''));
 subject_text:=btrim(coalesce(d->>'subject','')); body:=btrim(coalesce(d->>'message',''));
 language_text:=coalesce(d->>'language','bg');
 IF language_text NOT IN ('bg','en','el','sr') OR day_text !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  OR (time_text<>'' AND time_text !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
  OR length(mail)>254 OR length(phone)>40
  OR length(subject_text) NOT BETWEEN 1 AND 200 OR length(body) NOT BETWEEN 1 AND 4000 THEN
  RAISE EXCEPTION 'Invalid draft' USING ERRCODE='22023'; END IF;
 proposed:=day_text::date;
 IF to_char(proposed,'YYYY-MM-DD')<>day_text THEN RAISE EXCEPTION 'Invalid date' USING ERRCODE='22023'; END IF;
 INSERT INTO private.adm_service_request_replies(order_id,proposed_date,proposed_time,email,phone,subject,message,language,updated_by)
 VALUES(p_order_id,proposed,time_text,mail,phone,subject_text,body,language_text,auth.uid())
 ON CONFLICT(order_id) DO UPDATE SET proposed_date=excluded.proposed_date,proposed_time=excluded.proposed_time,
  email=excluded.email,phone=excluded.phone,subject=excluded.subject,message=excluded.message,language=excluded.language,
  updated_by=excluded.updated_by,updated_at=now();
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.admin_service_request_reply(text,uuid,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.admin_service_request_reply(text,uuid,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
