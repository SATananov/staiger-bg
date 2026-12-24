BEGIN;
CREATE TABLE private.public_business_enquiries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 submission_id uuid NOT NULL UNIQUE,
 kind text NOT NULL CHECK(kind IN ('sales','transport')),
 listing_id uuid REFERENCES public.listings(id),
 payload jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE private.email_center_limits (
 bucket text NOT NULL, period_start timestamptz NOT NULL, hits integer NOT NULL,
 PRIMARY KEY(bucket,period_start)
);
CREATE TABLE private.email_center_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 kind text NOT NULL CHECK(kind IN ('rental','service','sales','transport')),
 request_id uuid NOT NULL,
 reference text NOT NULL,
 audience text NOT NULL CHECK(audience IN ('team','customer')),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','accepted','delivered','bounced','complained','failed')),
 attempts integer NOT NULL DEFAULT 0,
 first_attempt_at timestamptz,
 next_attempt_at timestamptz NOT NULL DEFAULT now(),
 lease_id uuid, lease_until timestamptz,
 provider_id text UNIQUE, accepted_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now(),
 error_code text,
 UNIQUE(kind,request_id,audience)
);
CREATE INDEX ON private.email_center_jobs(status,next_attempt_at);
CREATE TABLE private.email_center_events (
 provider_id text PRIMARY KEY, status text NOT NULL CHECK(status IN ('delivered','bounced','complained','failed')),
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.email_center_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.email_center_events FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE private.public_business_enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.email_center_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.email_center_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.public_business_enquiries,private.email_center_limits,private.email_center_jobs FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION private.email_center_enqueue() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public AS $$
DECLARE k text; ref text; mail text;
BEGIN
 IF TG_TABLE_NAME='adm_rental_requests' THEN k:='rental'; ref:='RRQ-';
 ELSIF TG_TABLE_NAME='adm_service_requests' THEN k:='service'; ref:='SRQ-';
 ELSE k:=NEW.kind; ref:=CASE WHEN k='sales' THEN 'SAQ-' ELSE 'TRQ-' END; END IF;
 ref:=ref||lpad(NEW.number::text,greatest(6,length(NEW.number::text)),'0');
 INSERT INTO private.email_center_jobs(kind,request_id,reference,audience) VALUES(k,NEW.id,ref,'team')
 ON CONFLICT(kind,request_id,audience) DO NOTHING;
 mail:=btrim(coalesce(NEW.payload->>'email',''));
 IF length(mail)<=254 AND mail ~ '^[^[:space:]@<>]+@[^[:space:]@<>]+\.[^[:space:]@<>]+$' THEN
  INSERT INTO private.email_center_jobs(kind,request_id,reference,audience) VALUES(k,NEW.id,ref,'customer')
  ON CONFLICT(kind,request_id,audience) DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER email_center_rental AFTER INSERT ON private.adm_rental_requests FOR EACH ROW EXECUTE FUNCTION private.email_center_enqueue();
CREATE TRIGGER email_center_service AFTER INSERT ON private.adm_service_requests FOR EACH ROW EXECUTE FUNCTION private.email_center_enqueue();
CREATE TRIGGER email_center_business AFTER INSERT ON private.public_business_enquiries FOR EACH ROW EXECUTE FUNCTION private.email_center_enqueue();

CREATE FUNCTION public.submit_business_enquiry(p_submission uuid,p_kind text,p_listing uuid,p_payload jsonb,p_bucket text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public AS $$
DECLARE n bigint; h integer; g integer; k text; lim integer; t timestamptz:=now();
BEGIN
 IF p_submission IS NULL OR p_kind IS NULL OR p_kind NOT IN ('sales','transport') OR
  p_bucket IS NULL OR p_bucket !~ '^[a-f0-9]{64}$' OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' THEN
  RAISE EXCEPTION 'Invalid enquiry' USING ERRCODE='22023'; END IF;
 FOR k,lim IN SELECT * FROM (VALUES ('name',160),('email',254),('phone',40),('locale',2),
  ('pickup',300),('delivery',300),('load',160),('weight',100),('dimensions',160),('date',10),('notes',4000)) f(key,maxlen) LOOP
  IF jsonb_typeof(p_payload->k) IS DISTINCT FROM 'string' OR length(p_payload->>k)>lim THEN
   RAISE EXCEPTION 'Invalid field' USING ERRCODE='22023'; END IF;
 END LOOP;
 IF p_payload->>'locale' NOT IN ('bg','en','el','sr') OR btrim(p_payload->>'name')='' OR
  (btrim(p_payload->>'email')='' AND btrim(p_payload->>'phone')='') OR
  (p_payload->>'email'<>'' AND p_payload->>'email' !~ '^[^[:space:]@<>]+@[^[:space:]@<>]+\.[^[:space:]@<>]+$') OR
  (p_payload->>'phone'<>'' AND (p_payload->>'phone' !~ '^[+0-9 ()\-.]+$' OR length(regexp_replace(p_payload->>'phone','[^0-9]','','g'))<6)) THEN
  RAISE EXCEPTION 'Invalid contact' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_submission::text,0));
 SELECT number INTO n FROM private.public_business_enquiries WHERE submission_id=p_submission;
 IF FOUND THEN RETURN (CASE WHEN p_kind='sales' THEN 'SAQ-' ELSE 'TRQ-' END)||lpad(n::text,greatest(6,length(n::text)),'0'); END IF;
 IF p_kind='sales' AND (p_listing IS NULL OR NOT EXISTS(
  SELECT 1 FROM public.listings l JOIN public.machines m ON m.id=l.machine_id
  WHERE l.id=p_listing AND l.kind='sale' AND l.review_status='approved' AND l.publication_status='published'
   AND l.deleted_at IS NULL AND m.review_status='approved' AND m.publication_status='published' AND m.deleted_at IS NULL)) THEN
  RAISE EXCEPTION 'Listing unavailable' USING ERRCODE='22023'; END IF;
 IF p_kind='transport' AND (p_listing IS NOT NULL OR btrim(p_payload->>'pickup')='' OR btrim(p_payload->>'delivery')='' OR btrim(p_payload->>'load')='') THEN
  RAISE EXCEPTION 'Route required' USING ERRCODE='22023'; END IF;
 INSERT INTO private.email_center_limits VALUES(p_bucket,date_trunc('hour',t),1)
 ON CONFLICT(bucket,period_start) DO UPDATE SET hits=email_center_limits.hits+1 RETURNING hits INTO h;
 INSERT INTO private.email_center_limits VALUES('global',date_trunc('minute',t),1)
 ON CONFLICT(bucket,period_start) DO UPDATE SET hits=email_center_limits.hits+1 RETURNING hits INTO g;
 IF h>10 OR g>120 THEN RAISE EXCEPTION 'Rate limited' USING ERRCODE='P0001'; END IF;
 DELETE FROM private.email_center_limits WHERE period_start<t-interval '2 days';
 INSERT INTO private.public_business_enquiries(submission_id,kind,listing_id,payload)
 VALUES(p_submission,p_kind,p_listing,p_payload) RETURNING number INTO n;
 RETURN (CASE WHEN p_kind='sales' THEN 'SAQ-' ELSE 'TRQ-' END)||lpad(n::text,greatest(6,length(n::text)),'0');
END $$;

CREATE FUNCTION public.public_business_listing(p_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT jsonb_build_object('code',l.listing_code) FROM public.listings l JOIN public.machines m ON m.id=l.machine_id
 WHERE l.id=p_id AND l.kind='sale' AND l.review_status='approved' AND l.publication_status='published'
  AND l.deleted_at IS NULL AND m.review_status='approved' AND m.publication_status='published' AND m.deleted_at IS NULL
$$;

CREATE FUNCTION public.email_center_claim() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public AS $$
DECLARE j private.email_center_jobs%ROWTYPE; data jsonb; outbox jsonb:='[]'; lease uuid;
BEGIN
 UPDATE private.email_center_jobs SET status='failed',error_code='retry_window_expired',lease_id=NULL,lease_until=NULL,updated_at=now()
 WHERE status IN ('pending','processing') AND (first_attempt_at<now()-interval '23 hours' OR attempts>=8)
  AND (lease_until IS NULL OR lease_until<now());
 FOR j IN SELECT * FROM private.email_center_jobs
  WHERE (status='pending' AND next_attempt_at<=now()) OR (status='processing' AND lease_until<now())
  ORDER BY next_attempt_at,id LIMIT 5 FOR UPDATE SKIP LOCKED LOOP
  lease:=gen_random_uuid();
  UPDATE private.email_center_jobs SET status='processing',attempts=attempts+1,
   first_attempt_at=coalesce(first_attempt_at,now()),lease_id=lease,lease_until=now()+interval '3 minutes',updated_at=now()
   WHERE id=j.id;
  IF j.kind='rental' THEN
   SELECT r.payload||jsonb_build_object('listingCode',l.listing_code,'model',m.model) INTO data
   FROM private.adm_rental_requests r JOIN public.listings l ON l.id=r.listing_id
   JOIN public.machines m ON m.id=l.machine_id WHERE r.id=j.request_id;
  ELSIF j.kind='service' THEN
   SELECT payload INTO data FROM private.adm_service_requests WHERE id=j.request_id;
  ELSE
   SELECT r.payload||jsonb_build_object('listingCode',l.listing_code,'model',m.model) INTO data
   FROM private.public_business_enquiries r LEFT JOIN public.listings l ON l.id=r.listing_id
   LEFT JOIN public.machines m ON m.id=l.machine_id WHERE r.id=j.request_id;
  END IF;
  outbox:=outbox||jsonb_build_array(jsonb_build_object('id',j.id,'lease',lease,'kind',j.kind,
   'reference',j.reference,'audience',j.audience,'payload',data,'attempt',j.attempts+1));
 END LOOP;
 RETURN outbox;
END $$;

CREATE FUNCTION public.email_center_finish(p_id uuid,p_lease uuid,p_provider text,p_error text,p_retry boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public AS $$
DECLARE event_status text;
BEGIN
 IF p_provider IS NOT NULL THEN
  PERFORM pg_advisory_xact_lock(hashtextextended(p_provider,1));
  SELECT status INTO event_status FROM private.email_center_events WHERE provider_id=p_provider;
 END IF;
 UPDATE private.email_center_jobs SET
  status=CASE WHEN p_provider IS NOT NULL THEN coalesce(event_status,'accepted') WHEN p_retry THEN 'pending' ELSE 'failed' END,
  provider_id=p_provider,accepted_at=CASE WHEN p_provider IS NOT NULL THEN now() END,
  error_code=left(p_error,80),next_attempt_at=now()+make_interval(mins=>least(60, power(2,least(attempts,6))::integer)),
  lease_id=NULL,lease_until=NULL,updated_at=now()
 WHERE id=p_id AND lease_id=p_lease AND status='processing';
 RETURN FOUND;
END $$;
CREATE FUNCTION public.email_center_event(p_provider text,p_status text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public AS $$
BEGIN
 IF p_provider IS NULL OR length(p_provider) NOT BETWEEN 1 AND 200 OR
  p_status IS NULL OR p_status NOT IN ('delivered','bounced','complained','failed') THEN RETURN false; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_provider,1));
 INSERT INTO private.email_center_events(provider_id,status) VALUES(p_provider,p_status)
 ON CONFLICT(provider_id) DO UPDATE SET status=CASE
  WHEN email_center_events.status='complained' OR excluded.status='complained' THEN 'complained'
  WHEN email_center_events.status='bounced' OR excluded.status='bounced' THEN 'bounced'
  WHEN email_center_events.status='delivered' OR excluded.status='delivered' THEN 'delivered'
  ELSE 'failed' END,updated_at=now();
 UPDATE private.email_center_jobs SET status=(SELECT status FROM private.email_center_events WHERE provider_id=p_provider),updated_at=now()
 WHERE provider_id=p_provider;
 RETURN true;
END $$;

CREATE FUNCTION public.admin_email_center() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object(
  'jobs',coalesce((SELECT jsonb_agg(to_jsonb(j) ORDER BY j.updated_at DESC) FROM
   (SELECT id,kind,reference,audience,status,attempts,updated_at,error_code,
    (status='failed' AND provider_id IS NULL AND (first_attempt_at IS NULL OR first_attempt_at>=now()-interval '23 hours')) AS can_retry
    FROM private.email_center_jobs ORDER BY updated_at DESC LIMIT 100) j),'[]'::jsonb),
  'enquiries',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.created_at DESC) FROM
   (SELECT b.id,b.number,b.kind,b.payload,b.created_at,b.listing_id,l.listing_code
    FROM private.public_business_enquiries b LEFT JOIN public.listings l ON l.id=b.listing_id
    ORDER BY b.created_at DESC LIMIT 100) e),'[]'::jsonb)
 ) INTO result;
 RETURN result;
END $$;
CREATE FUNCTION public.admin_email_center_retry(p_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 UPDATE private.email_center_jobs SET status='pending',attempts=0,next_attempt_at=now(),error_code=NULL,updated_at=now()
 WHERE id=p_id AND status='failed' AND provider_id IS NULL AND
  (first_attempt_at IS NULL OR first_attempt_at>=now()-interval '23 hours');
 RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION private.email_center_enqueue() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.submit_business_enquiry(uuid,text,uuid,jsonb,text),
 public.email_center_claim(),public.email_center_finish(uuid,uuid,text,text,boolean),
 public.email_center_event(text,text),public.public_business_listing(uuid),public.admin_email_center(),public.admin_email_center_retry(uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.submit_business_enquiry(uuid,text,uuid,jsonb,text),
 public.email_center_claim(),public.email_center_finish(uuid,uuid,text,text,boolean),
 public.email_center_event(text,text),public.public_business_listing(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_email_center(),public.admin_email_center_retry(uuid) TO authenticated;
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
NOTIFY pgrst,'reload schema';
COMMIT;
