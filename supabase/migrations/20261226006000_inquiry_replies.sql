BEGIN;
CREATE TABLE private.business_enquiry_replies (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 request_token uuid UNIQUE,
 enquiry_id uuid NOT NULL REFERENCES private.public_business_enquiries(id),
 author_id uuid NOT NULL,
 recipient text NOT NULL,
 subject text NOT NULL DEFAULT '' CHECK(length(subject)<=200),
 body text NOT NULL DEFAULT '' CHECK(length(body)<=12000),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','pending','processing','accepted','delivered','bounced','complained','failed')),
 version integer NOT NULL DEFAULT 0,
 attempts integer NOT NULL DEFAULT 0,
 first_attempt_at timestamptz, next_attempt_at timestamptz NOT NULL DEFAULT now(),
 lease_id uuid, lease_until timestamptz, provider_id text UNIQUE, error_code text,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ON private.business_enquiry_replies(enquiry_id) WHERE status='draft';
CREATE INDEX ON private.business_enquiry_replies(status,next_attempt_at);
ALTER TABLE private.business_enquiry_replies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.business_enquiry_replies FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.admin_business_replies(p_action text,p_enquiry uuid,p_id uuid,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE result jsonb; mail text; subj text; msg text; v integer; token uuid; target private.business_enquiry_replies%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_action='read' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC,x.id DESC),'[]'::jsonb) INTO result FROM (
   SELECT r.id,r.subject,r.body,r.recipient,r.status,r.version,r.created_at,r.updated_at,r.error_code,coalesce(u.email,'') AS author_email,
    coalesce(e.status,r.status) AS delivery_status
   FROM private.business_enquiry_replies r LEFT JOIN private.email_center_events e ON e.provider_id=r.provider_id LEFT JOIN auth.users u ON u.id=r.author_id
   WHERE r.enquiry_id=p_enquiry
  ) x;
  RETURN result;
 END IF;
 IF p_action NOT IN ('save','send') THEN RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023'; END IF;
 SELECT btrim(coalesce(payload->>'email','')) INTO mail FROM private.public_business_enquiries WHERE id=p_enquiry FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Not found' USING ERRCODE='P0002'; END IF;
 IF length(mail)>254 OR mail !~ '^[^[:space:]@<>(),;:]+@[^[:space:]@<>(),;:]+\.[^[:space:]@<>(),;:]+$' THEN
  RAISE EXCEPTION 'Invalid recipient' USING ERRCODE='22023'; END IF;
 subj:=btrim(coalesce(p_data->>'subject','')); msg:=btrim(coalesce(p_data->>'body',''));
 IF length(subj)>200 OR length(msg)>12000 OR subj ~ E'[\r\n]' OR
  (p_action='send' AND (subj='' OR msg='')) THEN RAISE EXCEPTION 'Invalid message' USING ERRCODE='22023'; END IF;
 IF p_id IS NULL THEN
  IF coalesce(p_data->>'token','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
   RAISE EXCEPTION 'Invalid token' USING ERRCODE='22023'; END IF;
  token:=(p_data->>'token')::uuid;
  SELECT * INTO target FROM private.business_enquiry_replies WHERE request_token=token;
  IF FOUND THEN
   IF target.enquiry_id<>p_enquiry OR target.author_id<>auth.uid() THEN RAISE EXCEPTION 'Invalid token' USING ERRCODE='42501'; END IF;
   RETURN jsonb_build_object('id',target.id);
  END IF;
  IF EXISTS(SELECT 1 FROM private.business_enquiry_replies WHERE enquiry_id=p_enquiry AND status='draft') THEN
   RAISE EXCEPTION 'Draft already exists' USING ERRCODE='40001'; END IF;
  INSERT INTO private.business_enquiry_replies(request_token,enquiry_id,author_id,recipient,subject,body,status)
   VALUES(token,p_enquiry,auth.uid(),mail,subj,msg,CASE WHEN p_action='send' THEN 'pending' ELSE 'draft' END)
   RETURNING id INTO p_id;
 ELSE
  IF coalesce(p_data->>'version','') !~ '^[0-9]{1,9}$' THEN RAISE EXCEPTION 'Invalid version' USING ERRCODE='22023'; END IF;
  v:=(p_data->>'version')::integer;
  SELECT * INTO target FROM private.business_enquiry_replies WHERE id=p_id AND enquiry_id=p_enquiry FOR UPDATE;
  IF NOT FOUND OR target.status<>'draft' OR target.version<>v THEN RAISE EXCEPTION 'Version conflict' USING ERRCODE='40001'; END IF;
  UPDATE private.business_enquiry_replies SET subject=subj,body=msg,recipient=mail,
   status=CASE WHEN p_action='send' THEN 'pending' ELSE 'draft' END,
   version=version+1,updated_at=now() WHERE id=p_id;
 END IF;
 RETURN jsonb_build_object('id',p_id);
END $$;

CREATE FUNCTION public.inquiry_reply_claim() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public AS $$
DECLARE r private.business_enquiry_replies%ROWTYPE; result jsonb:='[]'; lease uuid;
BEGIN
 UPDATE private.business_enquiry_replies SET status='failed',error_code='retry_window_expired',
  lease_id=NULL,lease_until=NULL,updated_at=now()
 WHERE status IN ('pending','processing') AND (first_attempt_at<now()-interval '23 hours' OR attempts>=8)
  AND (lease_until IS NULL OR lease_until<now());
 FOR r IN SELECT * FROM private.business_enquiry_replies
  WHERE (status='pending' AND next_attempt_at<=now()) OR (status='processing' AND lease_until<now())
  ORDER BY created_at,id LIMIT 5 FOR UPDATE SKIP LOCKED LOOP
  lease:=gen_random_uuid();
  UPDATE private.business_enquiry_replies SET status='processing',attempts=attempts+1,
   first_attempt_at=coalesce(first_attempt_at,now()),lease_id=lease,lease_until=now()+interval '3 minutes',updated_at=now()
   WHERE id=r.id;
  result:=result||jsonb_build_array(jsonb_build_object('id',r.id,'lease',lease,'recipient',r.recipient,'subject',r.subject,'body',r.body));
 END LOOP;
 RETURN result;
END $$;

CREATE FUNCTION public.inquiry_reply_finish(p_id uuid,p_lease uuid,p_provider text,p_error text,p_retry boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public AS $$
DECLARE event_status text;
BEGIN
 IF p_provider IS NOT NULL THEN
  PERFORM pg_advisory_xact_lock(hashtextextended(p_provider,1));
  SELECT status INTO event_status FROM private.email_center_events WHERE provider_id=p_provider;
 END IF;
 UPDATE private.business_enquiry_replies SET
  status=CASE WHEN p_provider IS NOT NULL THEN coalesce(event_status,'accepted') WHEN p_retry THEN 'pending' ELSE 'failed' END,
  provider_id=p_provider,error_code=left(p_error,80),lease_id=NULL,lease_until=NULL,
  next_attempt_at=now()+make_interval(mins=>least(60,power(2,least(attempts,6))::integer)),updated_at=now()
 WHERE id=p_id AND lease_id=p_lease AND status='processing';
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.admin_business_replies(text,uuid,uuid,jsonb),
 public.inquiry_reply_claim(),public.inquiry_reply_finish(uuid,uuid,text,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_business_replies(text,uuid,uuid,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.inquiry_reply_claim(),public.inquiry_reply_finish(uuid,uuid,text,text,boolean) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
