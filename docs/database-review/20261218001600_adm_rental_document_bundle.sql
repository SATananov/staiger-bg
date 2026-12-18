BEGIN;
DO $$ BEGIN
 IF to_regprocedure('public.admin_rental_document(text,uuid,uuid,integer,jsonb)') IS NULL THEN
  RAISE EXCEPTION 'Rental document suite migration required';
 END IF;
END $$;
CREATE TABLE private.adm_rental_bundles (
 quote_id uuid NOT NULL REFERENCES private.adm_client_quotes(id) ON DELETE CASCADE,
 request_id uuid NOT NULL,
 created_by uuid NOT NULL,
 kinds text[] NOT NULL,
 document_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(quote_id,request_id)
);
ALTER TABLE private.adm_rental_bundles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.adm_rental_bundles FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.admin_rental_bundle(p_quote_id uuid,p_request_id uuid,p_kinds text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE b private.adm_rental_bundles%ROWTYPE; k text; d jsonb; ids jsonb:='[]'::jsonb; inserted integer;
BEGIN
 IF NOT private.adm_v40_customer_allowed() OR auth.uid() IS NULL THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_quote_id IS NULL OR p_request_id IS NULL OR p_kinds IS NULL OR
    cardinality(p_kinds) NOT BETWEEN 1 AND 11 OR
    EXISTS(SELECT 1 FROM unnest(p_kinds) v WHERE v IS NULL OR v NOT IN
      ('contract','handover','return','extension','incident','transport','settlement','damage','downtime','replacement','accessories')) OR
    (SELECT count(DISTINCT v) FROM unnest(p_kinds) v)<>cardinality(p_kinds) THEN
  RAISE EXCEPTION 'Invalid document selection' USING ERRCODE='22023'; END IF;
 INSERT INTO private.adm_rental_bundles(quote_id,request_id,created_by,kinds)
 VALUES(p_quote_id,p_request_id,auth.uid(),p_kinds) ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS inserted=ROW_COUNT;
 SELECT * INTO b FROM private.adm_rental_bundles WHERE quote_id=p_quote_id AND request_id=p_request_id FOR UPDATE;
 IF b.created_by IS DISTINCT FROM auth.uid() OR b.kinds IS DISTINCT FROM p_kinds THEN
  RAISE EXCEPTION 'Request conflict' USING ERRCODE='40001'; END IF;
 IF inserted=0 THEN RETURN b.document_ids; END IF;
 FOREACH k IN ARRAY p_kinds LOOP
  d:=public.admin_rental_document('create',p_quote_id,NULL,NULL,jsonb_build_object('kind',k));
  UPDATE private.adm_rental_documents SET fields=jsonb_build_object('date',(now() AT TIME ZONE 'Europe/Sofia')::date::text)
   WHERE id=(d->>'id')::uuid AND quote_id=p_quote_id AND state='draft';
  ids:=ids||jsonb_build_array(d->>'id');
 END LOOP;
 UPDATE private.adm_rental_bundles SET document_ids=ids WHERE quote_id=p_quote_id AND request_id=p_request_id;
 RETURN ids;
END $$;
REVOKE ALL ON FUNCTION public.admin_rental_bundle(uuid,uuid,text[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_rental_bundle(uuid,uuid,text[]) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
