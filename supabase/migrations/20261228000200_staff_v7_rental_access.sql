-- STAIGER BG: individual rental request restrictions V7.
BEGIN;
CREATE TABLE private.staff_v7_rental_access (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 denied text[] NOT NULL DEFAULT '{}', version integer NOT NULL DEFAULT 0 CHECK(version>=0),
 updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid
);
ALTER TABLE private.staff_v7_rental_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v7_rental_access FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE private.staff_v7_rental_access_log (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, target uuid NOT NULL, actor uuid NOT NULL,
 before_denied text[] NOT NULL, after_denied text[] NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.staff_v7_rental_access_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v7_rental_access_log FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v7_rental_allowed(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth AS $$
 SELECT auth.uid() IS NOT NULL AND coalesce(auth.jwt()->>'aal','')='aal2'
 AND p_key=ANY(ARRAY['rentals.requests.read','rentals.requests.manage','rentals.requests.reply']::text[])
 AND (private.user_has_role(auth.uid(),'owner') OR NOT EXISTS (
 SELECT 1 FROM private.staff_v7_rental_access a WHERE a.user_id=auth.uid()
 AND (p_key=ANY(a.denied) OR 'rentals.requests.read'=ANY(a.denied))))
$$;
REVOKE ALL ON FUNCTION private.staff_v7_rental_allowed(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v7_rental_assert(p_key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private AS $$
BEGIN
 IF private.staff_v7_rental_allowed(p_key) IS NOT TRUE THEN
 RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
END $$;
REVOKE ALL ON FUNCTION private.staff_v7_rental_assert(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.staff_v7_rental_check(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private AS $$
 SELECT coalesce(private.staff_v7_rental_allowed(p_key),false)
$$;
REVOKE ALL ON FUNCTION public.staff_v7_rental_check(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v7_rental_check(text) TO authenticated;
DO $check$ BEGIN
 IF to_regprocedure('public.admin_rental_requests(text,uuid,jsonb)') IS NULL OR
 (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('public.admin_rental_requests(text,uuid,jsonb)')) IS DISTINCT FROM '0e7b250dcc930ff37d26f1daf938cf46' THEN
 RAISE EXCEPTION 'Unexpected definition for public.admin_rental_requests(text,uuid,jsonb); review migration before applying'; END IF;
END $check$;
DO $check$ BEGIN
 IF to_regprocedure('public.admin_rental_request_reply(text,uuid,jsonb)') IS NULL OR
 (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('public.admin_rental_request_reply(text,uuid,jsonb)')) IS DISTINCT FROM '6a198a90c80b8c46198941544b6b60b0' THEN
 RAISE EXCEPTION 'Unexpected definition for public.admin_rental_request_reply(text,uuid,jsonb); review migration before applying'; END IF;
END $check$;
DO $check$ BEGIN
 IF to_regprocedure('public.admin_rental_reply_delivery(text,uuid,jsonb)') IS NULL OR
 (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('public.admin_rental_reply_delivery(text,uuid,jsonb)')) IS DISTINCT FROM '5c53c61baf61dac6d015e09716d6a5eb' THEN
 RAISE EXCEPTION 'Unexpected definition for public.admin_rental_reply_delivery(text,uuid,jsonb); review migration before applying'; END IF;
END $check$;
CREATE OR REPLACE FUNCTION public.admin_rental_requests(p_action text,p_id uuid,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE r private.adm_rental_requests%ROWTYPE; result jsonb; q jsonb; customer uuid; reason text;
BEGIN
 PERFORM private.staff_v7_rental_assert('rentals.requests.'||CASE WHEN p_action IN ('quote','reject') THEN 'manage' ELSE 'read' END);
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
  SELECT to_jsonb(x) INTO result FROM (SELECT rr.*,l.listing_code,m.model FROM private.adm_rental_requests rr JOIN public.listings l ON l.id=rr.listing_id JOIN public.machines m ON m.id=l.machine_id WHERE rr.id=p_id) x;
  RETURN result;
 END IF;
 IF p_action='list' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC),'[]'::jsonb) INTO result FROM
   (SELECT rr.*,l.listing_code,m.model FROM private.adm_rental_requests rr
    JOIN public.listings l ON l.id=rr.listing_id JOIN public.machines m ON m.id=l.machine_id
    WHERE coalesce(p_data->>'status','new')='all' OR rr.status=coalesce(p_data->>'status','new')
    ORDER BY rr.created_at DESC,rr.id LIMIT 100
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
CREATE OR REPLACE FUNCTION public.admin_rental_request_reply(p_action text,p_id uuid,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE draft private.adm_rental_request_replies%ROWTYPE;
 d jsonb:=coalesce(p_data,'{}'::jsonb); a date; b date; email_text text; phone_text text; subject_text text; body text; language_text text;
BEGIN
 PERFORM private.staff_v7_rental_assert('rentals.requests.'||CASE WHEN p_action='save' THEN 'reply' ELSE 'read' END);
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_id IS NULL OR NOT EXISTS(SELECT 1 FROM private.adm_rental_requests WHERE id=p_id) THEN
  RAISE EXCEPTION 'Request not found' USING ERRCODE='P0002'; END IF;
 IF p_action='read' THEN
  SELECT * INTO draft FROM private.adm_rental_request_replies WHERE request_id=p_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN to_jsonb(draft);
 END IF;
 IF p_action IS DISTINCT FROM 'save' OR jsonb_typeof(d) IS DISTINCT FROM 'object' THEN
  RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023'; END IF;
 IF coalesce(d->>'start','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  OR coalesce(d->>'end','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
  RAISE EXCEPTION 'Invalid dates' USING ERRCODE='22023'; END IF;
 a:=(d->>'start')::date; b:=(d->>'end')::date;
 IF b<a OR to_char(a,'YYYY-MM-DD')<>d->>'start' OR to_char(b,'YYYY-MM-DD')<>d->>'end' THEN
  RAISE EXCEPTION 'Invalid period' USING ERRCODE='22023'; END IF;
 email_text:=btrim(coalesce(d->>'email','')); phone_text:=btrim(coalesce(d->>'phone',''));
 subject_text:=btrim(coalesce(d->>'subject','')); body:=btrim(coalesce(d->>'message',''));
 language_text:=coalesce(d->>'language','bg');
 IF language_text NOT IN ('bg','en','el','sr') OR length(email_text)>254 OR length(phone_text)>40 OR length(subject_text) NOT BETWEEN 1 AND 200
  OR length(body) NOT BETWEEN 1 AND 4000 OR (email_text<>'' AND email_text !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') THEN
  RAISE EXCEPTION 'Invalid draft' USING ERRCODE='22023'; END IF;
 INSERT INTO private.adm_rental_request_replies(request_id,proposed_start,proposed_end,email,phone,subject,message,language,updated_by)
 VALUES(p_id,a,b,email_text,phone_text,subject_text,body,language_text,auth.uid())
 ON CONFLICT(request_id) DO UPDATE SET proposed_start=excluded.proposed_start,proposed_end=excluded.proposed_end,
  email=excluded.email,phone=excluded.phone,subject=excluded.subject,message=excluded.message,language=excluded.language,
  updated_by=excluded.updated_by,updated_at=now();
 RETURN jsonb_build_object('ok',true);
END $$;
CREATE OR REPLACE FUNCTION public.admin_rental_reply_delivery(p_action text,p_id uuid,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE d jsonb:=coalesce(p_data,'{}'::jsonb); ch text; subj text; msg text; a date; b date; result jsonb;
BEGIN
 PERFORM private.staff_v7_rental_assert('rentals.requests.'||CASE WHEN p_action IN ('delete-draft','confirm') THEN 'reply' ELSE 'read' END);
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_action='summary' THEN
  SELECT coalesce(jsonb_object_agg(t.request_id,t.state),'{}'::jsonb) INTO result FROM (
   SELECT r.id AS request_id,CASE WHEN EXISTS(SELECT 1 FROM private.adm_rental_request_replies q WHERE q.request_id=r.id)
    THEN 'draft' ELSE 'sent' END AS state FROM private.adm_rental_requests r
   WHERE r.id IN (SELECT value::uuid FROM jsonb_array_elements_text(coalesce(d->'ids','[]'::jsonb)))
   AND (EXISTS(SELECT 1 FROM private.adm_rental_reply_deliveries s WHERE s.request_id=r.id)
     OR EXISTS(SELECT 1 FROM private.adm_rental_request_replies q WHERE q.request_id=r.id))
  ) t;
  RETURN result;
 END IF;
 IF p_id IS NULL OR NOT EXISTS(SELECT 1 FROM private.adm_rental_requests WHERE id=p_id) THEN
  RAISE EXCEPTION 'Request not found' USING ERRCODE='P0002'; END IF;
 IF p_action='read' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.confirmed_at DESC),'[]'::jsonb) INTO result
  FROM (SELECT * FROM private.adm_rental_reply_deliveries WHERE request_id=p_id ORDER BY confirmed_at DESC LIMIT 50) t;
  RETURN result;
 END IF;
 IF p_action='delete-draft' THEN
  DELETE FROM private.adm_rental_request_replies WHERE request_id=p_id;
  RETURN '{"ok":true}'::jsonb;
 END IF;
 IF p_action IS DISTINCT FROM 'confirm' THEN RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023'; END IF;
 ch:=d->>'channel'; subj:=btrim(coalesce(d->>'subject','')); msg:=btrim(coalesce(d->>'message',''));
 IF ch NOT IN ('email','whatsapp','viber') OR ch IS NULL OR length(subj) NOT BETWEEN 1 AND 200 OR length(msg) NOT BETWEEN 1 AND 4000
 OR coalesce(d->>'language','') NOT IN ('bg','en','el','sr')
 OR coalesce(d->>'start','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR coalesce(d->>'end','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
 OR length(coalesce(d->>'email',''))>254 OR length(coalesce(d->>'phone',''))>40 THEN
  RAISE EXCEPTION 'Invalid reply' USING ERRCODE='22023'; END IF;
 a:=(d->>'start')::date; b:=(d->>'end')::date;
 IF b<a OR to_char(a,'YYYY-MM-DD')<>d->>'start' OR to_char(b,'YYYY-MM-DD')<>d->>'end' THEN
  RAISE EXCEPTION 'Invalid period' USING ERRCODE='22023'; END IF;
 INSERT INTO private.adm_rental_reply_deliveries(request_id,channel,snapshot,confirmed_by)
 VALUES(p_id,ch,jsonb_build_object('start',a,'end',b,'email',d->>'email','phone',d->>'phone',
  'subject',subj,'message',msg,'language',d->>'language'),auth.uid());
 DELETE FROM private.adm_rental_request_replies WHERE request_id=p_id AND message=msg AND subject=subj
  AND proposed_start=a AND proposed_end=b AND language=d->>'language'
  AND coalesce(email,'')=coalesce(d->>'email','') AND coalesce(phone,'')=coalesce(d->>'phone','');
 RETURN '{"ok":true}'::jsonb;
END $$;
CREATE FUNCTION public.staff_v7_rental_get(p_target uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE r private.staff_v7_rental_access%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.profiles WHERE user_id=p_target) THEN
  RAISE EXCEPTION 'Unknown profile' USING ERRCODE='22023'; END IF;
 IF private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RETURN jsonb_build_object('protected',true,'denied','[]'::jsonb,'version',0); END IF;
 SELECT * INTO r FROM private.staff_v7_rental_access WHERE user_id=p_target;
 RETURN jsonb_build_object('protected',false,'denied',coalesce(to_jsonb(r.denied),'[]'::jsonb),'version',coalesce(r.version,0));
END $$;
REVOKE ALL ON FUNCTION public.staff_v7_rental_get(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v7_rental_get(uuid) TO authenticated;
CREATE FUNCTION public.staff_v7_rental_save(p_target uuid,p_version integer,p_denied text[]) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE old_denied text[]; old_version integer;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM private.profiles WHERE user_id=p_target FOR UPDATE;
 IF NOT FOUND OR private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RAISE EXCEPTION 'Protected or unknown profile' USING ERRCODE='42501'; END IF;
 IF p_denied IS NULL OR cardinality(p_denied)>3 OR array_position(p_denied,NULL) IS NOT NULL
 OR NOT p_denied <@ ARRAY['rentals.requests.read','rentals.requests.manage','rentals.requests.reply']::text[] THEN RAISE EXCEPTION 'Invalid permissions' USING ERRCODE='22023'; END IF;
 SELECT denied,version INTO old_denied,old_version FROM private.staff_v7_rental_access WHERE user_id=p_target;
 old_denied:=coalesce(old_denied,ARRAY[]::text[]); old_version:=coalesce(old_version,0);
 IF p_version IS DISTINCT FROM old_version OR old_version>=2147483646 THEN
  RAISE EXCEPTION 'Version conflict' USING ERRCODE='40001'; END IF;
 INSERT INTO private.staff_v7_rental_access(user_id,denied,version,updated_by) VALUES(p_target,p_denied,old_version+1,auth.uid())
 ON CONFLICT(user_id) DO UPDATE SET denied=excluded.denied,version=excluded.version,updated_by=excluded.updated_by,updated_at=now();
 INSERT INTO private.staff_v7_rental_access_log(target,actor,before_denied,after_denied) VALUES(p_target,auth.uid(),old_denied,p_denied);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.staff_v7_rental_save(uuid,integer,text[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v7_rental_save(uuid,integer,text[]) TO authenticated;
COMMIT;
