BEGIN;
DO $$ BEGIN
 IF to_regclass('private.adm_rental_documents') IS NULL OR to_regprocedure('public.admin_rental_document(text,uuid,uuid,integer,jsonb)') IS NULL THEN
  RAISE EXCEPTION 'Rental documents migration required';
 END IF;
END $$;
ALTER TABLE private.adm_rental_documents DROP CONSTRAINT adm_rental_documents_kind_check;
ALTER TABLE private.adm_rental_documents ADD CONSTRAINT adm_rental_documents_kind_check CHECK(kind IN ('contract','handover','return','extension','incident','transport','settlement','damage','downtime','replacement','accessories'));
CREATE OR REPLACE FUNCTION public.admin_rental_document(p_action text,p_quote_id uuid,p_id uuid,p_version integer,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE q private.adm_client_quotes%ROWTYPE; d private.adm_rental_documents%ROWTYPE;
 k text; f jsonb; item record; allowed text[]:=ARRAY['date','location','contact','meter','fuel','accessories','condition','notes','new_end','incident','route','carrier','clauses','payment','insurance','actual_units','extra_units','amount','replacement','from_time','to_time'];
BEGIN
 IF NOT private.adm_v40_customer_allowed() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_action='list' THEN
  SELECT * INTO q FROM private.adm_client_quotes WHERE id=p_quote_id AND state='final' AND snapshot->'machine'->>'kind'='rental';
  IF NOT FOUND THEN RAISE EXCEPTION 'Rental quotation unavailable' USING ERRCODE='P0002'; END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'number',number::text,'kind',kind,'state',state,'version',version) ORDER BY number DESC)
    FROM private.adm_rental_documents WHERE quote_id=q.id),'[]'::jsonb);
 END IF;
 IF p_action='create' THEN
  SELECT * INTO q FROM private.adm_client_quotes WHERE id=p_quote_id FOR SHARE;
  IF NOT FOUND OR q.state<>'final' OR q.snapshot->'machine'->>'kind' IS DISTINCT FROM 'rental' THEN
   RAISE EXCEPTION 'Final rental quotation required' USING ERRCODE='22023'; END IF;
  k:=p_data->>'kind';
  IF k IS NULL OR k NOT IN ('contract','handover','return','extension','incident','transport','settlement','damage','downtime','replacement','accessories') THEN RAISE EXCEPTION 'Invalid document type' USING ERRCODE='22023'; END IF;
  INSERT INTO private.adm_rental_documents(quote_id,kind,snapshot,created_by,updated_by)
   VALUES(q.id,k,jsonb_build_object('quote',jsonb_build_object('id',q.id,'number',q.number::text,'snapshot',q.snapshot,'terms',q.terms)),auth.uid(),auth.uid())
   RETURNING * INTO d;
 ELSE
  SELECT * INTO d FROM private.adm_rental_documents WHERE id=p_id FOR UPDATE;
  IF NOT FOUND OR d.quote_id IS DISTINCT FROM p_quote_id THEN RAISE EXCEPTION 'Document unavailable' USING ERRCODE='P0002'; END IF;
  IF p_action IN ('save','finalize') THEN
   IF d.state<>'draft' OR p_version IS NULL OR d.version<>p_version THEN RAISE EXCEPTION 'Document changed' USING ERRCODE='40001'; END IF;
   IF p_action='save' THEN
    f:=p_data->'fields';
    IF jsonb_typeof(f) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid fields' USING ERRCODE='22023'; END IF;
    FOR item IN SELECT * FROM jsonb_each(f) LOOP
     IF NOT item.key=ANY(allowed) OR jsonb_typeof(item.value)<>'string' OR length(item.value#>>'{}')>8000 THEN
      RAISE EXCEPTION 'Invalid field' USING ERRCODE='22023'; END IF;
    END LOOP;
    IF coalesce(f->>'date','')<>'' THEN
     IF f->>'date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE EXCEPTION 'Invalid date' USING ERRCODE='22023'; END IF;
     PERFORM (f->>'date')::date;
    END IF;
    IF coalesce(f->>'new_end','')<>'' THEN
     IF f->>'new_end' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$' THEN RAISE EXCEPTION 'Invalid end' USING ERRCODE='22023'; END IF;
     PERFORM (f->>'new_end')::timestamp;
    END IF;
    IF coalesce(f->>'actual_units','') !~ '^([0-9]{1,6}(\.[0-9]{1,3})?)?$' OR
       coalesce(f->>'extra_units','') !~ '^([0-9]{1,6}(\.[0-9]{1,3})?)?$' OR
       coalesce(f->>'amount','') !~ '^([0-9]{1,10}(\.[0-9]{1,2})?)?$' THEN
      RAISE EXCEPTION 'Invalid settlement values' USING ERRCODE='22023'; END IF;
    IF coalesce(f->>'from_time','')<>'' THEN
     IF f->>'from_time' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$' THEN RAISE EXCEPTION 'Invalid start' USING ERRCODE='22023'; END IF;
     PERFORM (f->>'from_time')::timestamp;
    END IF;
    IF coalesce(f->>'to_time','')<>'' THEN
     IF f->>'to_time' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$' THEN RAISE EXCEPTION 'Invalid end' USING ERRCODE='22023'; END IF;
     PERFORM (f->>'to_time')::timestamp;
    END IF;
    IF coalesce(f->>'from_time','')<>'' AND coalesce(f->>'to_time','')<>'' AND (f->>'to_time')::timestamp <= (f->>'from_time')::timestamp THEN
     RAISE EXCEPTION 'Invalid downtime interval' USING ERRCODE='22023'; END IF;
    UPDATE private.adm_rental_documents SET fields=f,version=version+1,updated_by=auth.uid(),updated_at=now() WHERE id=d.id RETURNING * INTO d;
   ELSE
    IF coalesce(d.fields->>'date','')='' OR
      (d.kind='contract' AND (coalesce(d.fields->>'clauses','')='' OR coalesce(d.snapshot#>>'{quote,terms,lessor_signer}','')='' OR coalesce(d.snapshot#>>'{quote,terms,lessee_signer}','')='')) OR
      (d.kind IN ('handover','return') AND coalesce(d.fields->>'condition','')='') OR
      (d.kind='extension' AND (coalesce(d.fields->>'new_end','')='' OR (d.fields->>'new_end')::timestamp <= nullif(d.snapshot#>>'{quote,terms,end}','')::timestamp)) OR
      (d.kind='incident' AND coalesce(d.fields->>'incident','')='') OR
      (d.kind='transport' AND coalesce(d.fields->>'route','')='') OR
      (d.kind='settlement' AND (coalesce(d.fields->>'actual_units','')='' OR coalesce(d.fields->>'amount','')='')) OR
      (d.kind='damage' AND coalesce(d.fields->>'condition','')='') OR
      (d.kind='downtime' AND (coalesce(d.fields->>'from_time','')='' OR coalesce(d.fields->>'to_time','')='' OR coalesce(d.fields->>'incident','')='')) OR
      (d.kind='replacement' AND coalesce(d.fields->>'replacement','')='') OR
      (d.kind='accessories' AND coalesce(d.fields->>'accessories','')='') THEN
       RAISE EXCEPTION 'Complete required fields first' USING ERRCODE='22023'; END IF;
    UPDATE private.adm_rental_documents SET state='final',version=version+1,updated_by=auth.uid(),updated_at=now(),finalized_at=now() WHERE id=d.id RETURNING * INTO d;
   END IF;
  ELSIF p_action IS DISTINCT FROM 'read' THEN RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023'; END IF;
 END IF;
 RETURN jsonb_build_object('id',d.id,'number',d.number::text,'quote_id',d.quote_id,'kind',d.kind,'state',d.state,'version',d.version,'snapshot',d.snapshot,'fields',d.fields);
END $$;
REVOKE ALL ON FUNCTION public.admin_rental_document(text,uuid,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_rental_document(text,uuid,uuid,integer,jsonb) TO authenticated;

CREATE FUNCTION public.admin_rental_connections(p_customer_id uuid,p_quote_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE cid uuid; result jsonb;
BEGIN
 IF NOT private.adm_v40_customer_allowed() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_quote_id IS NOT NULL AND p_customer_id IS NULL THEN
  SELECT customer_id INTO cid FROM private.adm_client_quotes WHERE id=p_quote_id;
  RETURN jsonb_build_object('customer_id',cid);
 ELSIF p_customer_id IS NOT NULL AND p_quote_id IS NULL THEN
  IF NOT EXISTS(SELECT 1 FROM private.adm_v40_customers WHERE id=p_customer_id) THEN RAISE EXCEPTION 'Customer unavailable' USING ERRCODE='P0002'; END IF;
  SELECT coalesce(jsonb_agg(x ORDER BY x->>'created_at' DESC),'[]'::jsonb) INTO result FROM (
   SELECT jsonb_build_object('id',id,'number',number::text,'state',state,'kind',snapshot#>>'{machine,kind}',
    'machine',snapshot#>>'{machine,title}','created_at',created_at) x
   FROM private.adm_client_quotes WHERE customer_id=p_customer_id ORDER BY created_at DESC LIMIT 100
  ) s;
  RETURN jsonb_build_object('quotes',result);
 END IF;
 RAISE EXCEPTION 'Specify one identifier' USING ERRCODE='22023';
END $$;
REVOKE ALL ON FUNCTION public.admin_rental_connections(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_rental_connections(uuid,uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
