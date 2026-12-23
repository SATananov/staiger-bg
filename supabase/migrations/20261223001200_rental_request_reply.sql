BEGIN;
CREATE TABLE private.adm_rental_request_replies (
 request_id uuid PRIMARY KEY REFERENCES private.adm_rental_requests(id) ON DELETE CASCADE,
 proposed_start date NOT NULL, proposed_end date NOT NULL,
 email text NOT NULL DEFAULT '', phone text NOT NULL DEFAULT '',
 subject text NOT NULL, message text NOT NULL,
 updated_by uuid NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(proposed_end>=proposed_start)
);
ALTER TABLE private.adm_rental_request_replies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.adm_rental_request_replies FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.admin_rental_request_reply(p_action text,p_id uuid,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE draft private.adm_rental_request_replies%ROWTYPE;
 d jsonb:=coalesce(p_data,'{}'::jsonb); a date; b date; email_text text; phone_text text; subject_text text; body text;
BEGIN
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
 IF length(email_text)>254 OR length(phone_text)>40 OR length(subject_text) NOT BETWEEN 1 AND 200
  OR length(body) NOT BETWEEN 1 AND 4000 OR (email_text<>'' AND email_text !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') THEN
  RAISE EXCEPTION 'Invalid draft' USING ERRCODE='22023'; END IF;
 INSERT INTO private.adm_rental_request_replies(request_id,proposed_start,proposed_end,email,phone,subject,message,updated_by)
 VALUES(p_id,a,b,email_text,phone_text,subject_text,body,auth.uid())
 ON CONFLICT(request_id) DO UPDATE SET proposed_start=excluded.proposed_start,proposed_end=excluded.proposed_end,
  email=excluded.email,phone=excluded.phone,subject=excluded.subject,message=excluded.message,
  updated_by=excluded.updated_by,updated_at=now();
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.admin_rental_request_reply(text,uuid,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.admin_rental_request_reply(text,uuid,jsonb) TO authenticated;
COMMIT;
