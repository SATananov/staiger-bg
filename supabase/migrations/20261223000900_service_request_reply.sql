BEGIN;
CREATE TABLE private.adm_service_request_replies (
 order_id uuid PRIMARY KEY REFERENCES private.adm_service_orders(id),
 proposed_date date NOT NULL,
 proposed_time text NOT NULL DEFAULT '',
 email text NOT NULL DEFAULT '',
 phone text NOT NULL DEFAULT '',
 subject text NOT NULL,
 message text NOT NULL,
 updated_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.adm_service_request_replies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.adm_service_request_replies FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.admin_service_request_reply(p_action text,p_order_id uuid,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,public,auth AS $$
DECLARE r private.adm_service_requests%ROWTYPE; draft private.adm_service_request_replies%ROWTYPE;
 d jsonb:=coalesce(p_data,'{}'::jsonb); day_text text; time_text text; mail text; phone text;
 subject_text text; body text; proposed date;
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
   'draft',CASE WHEN draft.order_id IS NULL THEN NULL ELSE to_jsonb(draft) END);
 END IF;
 IF jsonb_typeof(d)<>'object' THEN RAISE EXCEPTION 'Invalid data' USING ERRCODE='22023'; END IF;
 day_text:=coalesce(d->>'date',''); time_text:=coalesce(d->>'time','');
 mail:=btrim(coalesce(d->>'email','')); phone:=btrim(coalesce(d->>'phone',''));
 subject_text:=btrim(coalesce(d->>'subject','')); body:=btrim(coalesce(d->>'message',''));
 IF day_text !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  OR (time_text<>'' AND time_text !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
  OR length(mail)>254 OR length(phone)>40
  OR length(subject_text) NOT BETWEEN 1 AND 200 OR length(body) NOT BETWEEN 1 AND 4000 THEN
  RAISE EXCEPTION 'Invalid draft' USING ERRCODE='22023'; END IF;
 proposed:=day_text::date;
 IF to_char(proposed,'YYYY-MM-DD')<>day_text THEN RAISE EXCEPTION 'Invalid date' USING ERRCODE='22023'; END IF;
 INSERT INTO private.adm_service_request_replies(order_id,proposed_date,proposed_time,email,phone,subject,message,updated_by)
 VALUES(p_order_id,proposed,time_text,mail,phone,subject_text,body,auth.uid())
 ON CONFLICT(order_id) DO UPDATE SET proposed_date=excluded.proposed_date,proposed_time=excluded.proposed_time,
  email=excluded.email,phone=excluded.phone,subject=excluded.subject,message=excluded.message,
  updated_by=excluded.updated_by,updated_at=now();
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.admin_service_request_reply(text,uuid,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.admin_service_request_reply(text,uuid,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
