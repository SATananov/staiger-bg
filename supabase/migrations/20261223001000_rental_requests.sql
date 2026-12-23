BEGIN;
CREATE TABLE private.adm_rental_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 submission_id uuid NOT NULL UNIQUE,
 listing_id uuid NOT NULL REFERENCES public.listings(id),
 payload jsonb NOT NULL,
 status text NOT NULL DEFAULT 'new' CHECK(status IN ('new','quoted','rejected')),
 quote_id uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 handled_at timestamptz, handled_by uuid, rejection_reason text
);
CREATE INDEX ON private.adm_rental_requests(status,created_at DESC);
CREATE TABLE private.adm_rental_request_limits (
 bucket text NOT NULL, period_start timestamptz NOT NULL, hits integer NOT NULL,
 PRIMARY KEY(bucket,period_start)
);
ALTER TABLE private.adm_rental_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.adm_rental_request_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.adm_rental_requests,private.adm_rental_request_limits FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.submit_rental_request(p_submission uuid,p_payload jsonb,p_bucket text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public AS $$
DECLARE n bigint; h integer; g integer; k text; lim integer; listing uuid; a date; b date; t timestamptz:=now();
BEGIN
 IF p_submission IS NULL OR p_bucket IS NULL OR p_bucket !~ '^[a-f0-9]{64}$'
  OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' THEN
  RAISE EXCEPTION 'Invalid request' USING ERRCODE='22023'; END IF;
 FOR k,lim IN SELECT * FROM (VALUES ('listingId',36),('start',10),('end',10),('name',160),
  ('phone',40),('email',254),('city',100),('address',300),('notes',4000),('locale',2)) AS f(key,maxlen) LOOP
  IF jsonb_typeof(p_payload->k) IS DISTINCT FROM 'string' OR length(p_payload->>k)>lim THEN
   RAISE EXCEPTION 'Invalid field' USING ERRCODE='22023'; END IF;
 END LOOP;
 IF jsonb_typeof(p_payload->'transport') IS DISTINCT FROM 'boolean'
  OR jsonb_typeof(p_payload->'operator') IS DISTINCT FROM 'boolean'
  OR p_payload->>'locale' NOT IN ('bg','en','el','sr')
  OR p_payload->>'listingId' !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
  OR p_payload->>'start' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  OR p_payload->>'end' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  OR btrim(p_payload->>'name')='' OR btrim(p_payload->>'city')=''
  OR (btrim(p_payload->>'phone')='' AND btrim(p_payload->>'email')='')
  OR (p_payload->>'transport'='true' AND btrim(p_payload->>'address')='') THEN
  RAISE EXCEPTION 'Invalid fields' USING ERRCODE='22023'; END IF;
 IF (p_payload->>'email'<>'' AND p_payload->>'email' !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
  OR (p_payload->>'phone'<>'' AND (p_payload->>'phone' !~ '^[+0-9 ()\-.]+$' OR
   length(regexp_replace(p_payload->>'phone','[^0-9]','','g'))<6)) THEN
  RAISE EXCEPTION 'Invalid contact' USING ERRCODE='22023'; END IF;
 listing:=(p_payload->>'listingId')::uuid; a:=(p_payload->>'start')::date; b:=(p_payload->>'end')::date;
 IF to_char(a,'YYYY-MM-DD')<>p_payload->>'start' OR to_char(b,'YYYY-MM-DD')<>p_payload->>'end'
  OR b<a OR a<(now() AT TIME ZONE 'Europe/Sofia')::date THEN
  RAISE EXCEPTION 'Invalid period' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_submission::text,0));
 SELECT number INTO n FROM private.adm_rental_requests WHERE submission_id=p_submission;
 IF FOUND THEN RETURN 'RRQ-'||lpad(n::text,greatest(6,length(n::text)),'0'); END IF;
 IF NOT EXISTS(SELECT 1 FROM public.listings l JOIN public.machines m ON m.id=l.machine_id
  WHERE l.id=listing AND l.kind='rental' AND l.review_status='approved'
   AND l.publication_status='published' AND l.deleted_at IS NULL
   AND m.review_status='approved' AND m.publication_status='published' AND m.deleted_at IS NULL) THEN
  RAISE EXCEPTION 'Listing unavailable' USING ERRCODE='22023'; END IF;
 INSERT INTO private.adm_rental_request_limits VALUES(p_bucket,date_trunc('hour',t),1)
 ON CONFLICT(bucket,period_start) DO UPDATE SET hits=adm_rental_request_limits.hits+1 RETURNING hits INTO h;
 INSERT INTO private.adm_rental_request_limits VALUES('global',date_trunc('minute',t),1)
 ON CONFLICT(bucket,period_start) DO UPDATE SET hits=adm_rental_request_limits.hits+1 RETURNING hits INTO g;
 IF h>10 OR g>120 THEN RAISE EXCEPTION 'Rate limited' USING ERRCODE='P0001'; END IF;
 DELETE FROM private.adm_rental_request_limits WHERE period_start<t-interval '2 days';
 INSERT INTO private.adm_rental_requests(submission_id,listing_id,payload)
 VALUES(p_submission,listing,p_payload-'listingId') RETURNING number INTO n;
 RETURN 'RRQ-'||lpad(n::text,greatest(6,length(n::text)),'0');
END $$;
REVOKE ALL ON FUNCTION public.submit_rental_request(uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.submit_rental_request(uuid,jsonb,text) TO service_role;

CREATE FUNCTION public.admin_rental_requests(p_action text,p_id uuid,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE r private.adm_rental_requests%ROWTYPE; result jsonb; q jsonb; customer uuid; reason text;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_action='summary' THEN
  RETURN jsonb_build_object('count',(SELECT count(*) FROM private.adm_rental_requests WHERE status='new'));
 END IF;
 IF p_action='quote_context' THEN
  SELECT to_jsonb(x) INTO result FROM (SELECT payload,number,listing_id FROM private.adm_rental_requests WHERE quote_id=p_id LIMIT 1) x;
  RETURN result;
 END IF;
 IF p_action='read' THEN
  SELECT to_jsonb(x) INTO result FROM (SELECT r.*,l.listing_code,m.model FROM private.adm_rental_requests r JOIN public.listings l ON l.id=r.listing_id JOIN public.machines m ON m.id=l.machine_id WHERE r.id=p_id) x;
  RETURN result;
 END IF;
 IF p_action='list' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC),'[]'::jsonb) INTO result FROM
   (SELECT r.*,l.listing_code,m.model FROM private.adm_rental_requests r
    JOIN public.listings l ON l.id=r.listing_id JOIN public.machines m ON m.id=l.machine_id
    WHERE coalesce(p_data->>'status','new')='all' OR r.status=coalesce(p_data->>'status','new')
    ORDER BY r.created_at DESC,r.id LIMIT 100
    OFFSET CASE WHEN coalesce(p_data->>'offset','') ~ '^[0-9]{1,6}$'
      THEN least((p_data->>'offset')::integer,100000) ELSE 0 END) x;
  RETURN result;
 END IF;
 SELECT * INTO r FROM private.adm_rental_requests WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Request not found' USING ERRCODE='P0002'; END IF;
 IF p_action NOT IN ('quote','reject') OR r.status<>'new' THEN
  RAISE EXCEPTION 'Already handled' USING ERRCODE='40001'; END IF;
 IF p_action='reject' THEN
  reason:=btrim(coalesce(p_data->>'reason',''));
  IF length(reason) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Reason required' USING ERRCODE='22023'; END IF;
  UPDATE private.adm_rental_requests SET status='rejected',rejection_reason=reason,handled_at=now(),handled_by=auth.uid() WHERE id=p_id;
  RETURN jsonb_build_object('ok',true);
 END IF;
 IF coalesce(p_data->>'customer_id','') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
  OR coalesce(p_data->>'language','') NOT IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') THEN
  RAISE EXCEPTION 'Invalid quote' USING ERRCODE='22023'; END IF;
 customer:=(p_data->>'customer_id')::uuid;
 q:=public.admin_client_quote_rental('create',NULL,NULL,jsonb_build_object(
  'customer_id',customer,'listing_id',r.listing_id,'language',p_data->>'language'));
 IF coalesce(q->>'id','') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' THEN
  RAISE EXCEPTION 'Quote creation failed' USING ERRCODE='22023'; END IF;
 UPDATE private.adm_rental_requests SET status='quoted',quote_id=(q->>'id')::uuid,handled_at=now(),handled_by=auth.uid() WHERE id=p_id;
 RETURN jsonb_build_object('quote_id',q->>'id');
END $$;
REVOKE ALL ON FUNCTION public.admin_rental_requests(text,uuid,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.admin_rental_requests(text,uuid,jsonb) TO authenticated;
COMMIT;
