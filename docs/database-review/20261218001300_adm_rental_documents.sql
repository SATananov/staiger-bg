BEGIN;
DO $$ BEGIN
 IF to_regclass('private.adm_client_quotes') IS NULL OR to_regprocedure('private.adm_v40_customer_allowed()') IS NULL THEN
  RAISE EXCEPTION 'Client quotation migrations required';
 END IF;
END $$;
CREATE TABLE private.adm_rental_documents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 quote_id uuid NOT NULL REFERENCES private.adm_client_quotes(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('contract','handover','return','extension','incident','transport')),
 state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','final')),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 snapshot jsonb NOT NULL,
 fields jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_by uuid NOT NULL, updated_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 finalized_at timestamptz
);
CREATE INDEX ON private.adm_rental_documents(quote_id);
ALTER TABLE private.adm_rental_documents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.adm_rental_documents FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON SEQUENCE private.adm_rental_documents_number_seq FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.admin_rental_document(p_action text,p_quote_id uuid,p_id uuid,p_version integer,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE q private.adm_client_quotes%ROWTYPE; d private.adm_rental_documents%ROWTYPE;
 k text; f jsonb; item record; allowed text[]:=ARRAY['date','location','contact','meter','fuel','accessories','condition','notes','new_end','incident','route','carrier','clauses','payment','insurance'];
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
  IF k IS NULL OR k NOT IN ('contract','handover','return','extension','incident','transport') THEN RAISE EXCEPTION 'Invalid document type' USING ERRCODE='22023'; END IF;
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
    UPDATE private.adm_rental_documents SET fields=f,version=version+1,updated_by=auth.uid(),updated_at=now() WHERE id=d.id RETURNING * INTO d;
   ELSE
    IF coalesce(d.fields->>'date','')='' OR
      (d.kind='contract' AND (coalesce(d.fields->>'clauses','')='' OR coalesce(d.snapshot#>>'{quote,terms,lessor_signer}','')='' OR coalesce(d.snapshot#>>'{quote,terms,lessee_signer}','')='')) OR
      (d.kind IN ('handover','return') AND coalesce(d.fields->>'condition','')='') OR
      (d.kind='extension' AND (coalesce(d.fields->>'new_end','')='' OR (d.fields->>'new_end')::timestamp <= nullif(d.snapshot#>>'{quote,terms,end}','')::timestamp)) OR
      (d.kind='incident' AND coalesce(d.fields->>'incident','')='') OR
      (d.kind='transport' AND coalesce(d.fields->>'route','')='') THEN
       RAISE EXCEPTION 'Complete required fields first' USING ERRCODE='22023'; END IF;
    UPDATE private.adm_rental_documents SET state='final',version=version+1,updated_by=auth.uid(),updated_at=now(),finalized_at=now() WHERE id=d.id RETURNING * INTO d;
   END IF;
  ELSIF p_action IS DISTINCT FROM 'read' THEN RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023'; END IF;
 END IF;
 RETURN jsonb_build_object('id',d.id,'number',d.number::text,'quote_id',d.quote_id,'kind',d.kind,'state',d.state,'version',d.version,'snapshot',d.snapshot,'fields',d.fields);
END $$;
REVOKE ALL ON FUNCTION public.admin_rental_document(text,uuid,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_rental_document(text,uuid,uuid,integer,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
