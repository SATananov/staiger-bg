BEGIN;
CREATE TABLE private.adm_rental_reply_deliveries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 request_id uuid NOT NULL REFERENCES private.adm_rental_requests(id) ON DELETE CASCADE,
 channel text NOT NULL CHECK(channel IN ('email','whatsapp','viber')),
 snapshot jsonb NOT NULL,
 confirmed_by uuid NOT NULL,
 confirmed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON private.adm_rental_reply_deliveries(request_id,confirmed_at DESC);
ALTER TABLE private.adm_rental_reply_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.adm_rental_reply_deliveries FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.admin_rental_reply_delivery(p_action text,p_id uuid,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE d jsonb:=coalesce(p_data,'{}'::jsonb); ch text; subj text; msg text; a date; b date; result jsonb;
BEGIN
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
REVOKE ALL ON FUNCTION public.admin_rental_reply_delivery(text,uuid,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.admin_rental_reply_delivery(text,uuid,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
