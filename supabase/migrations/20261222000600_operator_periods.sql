BEGIN;
CREATE FUNCTION private.adm_validate_operator_periods() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public AS $$
DECLARE rental_start text; rental_end text; a jsonb; b jsonb; i bigint; j bigint;
BEGIN
 SELECT d.snapshot#>>'{quote,terms,start}',d.snapshot#>>'{quote,terms,end}'
 INTO rental_start,rental_end FROM private.adm_rental_documents d WHERE d.id=NEW.document_id;
 FOR a,i IN SELECT value,ordinality FROM jsonb_array_elements(NEW.assignments) WITH ORDINALITY LOOP
  IF a->>'role'<>'operator' THEN CONTINUE; END IF;
  IF coalesce(a->>'start','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$'
   OR coalesce(a->>'end','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$' THEN
   RAISE EXCEPTION 'Operator dates required' USING ERRCODE='22023'; END IF;
  IF (a->>'end')::timestamp <= (a->>'start')::timestamp THEN
   RAISE EXCEPTION 'Invalid operator period' USING ERRCODE='22023'; END IF;
  IF coalesce(rental_start,'')<>'' AND coalesce(rental_end,'')<>'' THEN
   IF (a->>'start')::timestamp < rental_start::timestamp OR (a->>'end')::timestamp > rental_end::timestamp THEN
    RAISE EXCEPTION 'Operator period outside rental' USING ERRCODE='22023'; END IF;
  END IF;
  FOR b,j IN SELECT value,ordinality FROM jsonb_array_elements(NEW.assignments) WITH ORDINALITY LOOP
   IF j<=i OR b->>'role'<>'operator' OR a->>'id' IS DISTINCT FROM b->>'id' THEN CONTINUE; END IF;
   IF coalesce(b->>'start','')<>'' AND coalesce(b->>'end','')<>'' AND
    (a->>'start')::timestamp < (b->>'end')::timestamp AND (b->>'start')::timestamp < (a->>'end')::timestamp THEN
    RAISE EXCEPTION 'Overlapping periods for the same operator' USING ERRCODE='22023'; END IF;
  END LOOP;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER adm_validate_operator_periods BEFORE INSERT OR UPDATE ON private.adm_rental_document_staff
 FOR EACH ROW EXECUTE FUNCTION private.adm_validate_operator_periods();
REVOKE ALL ON FUNCTION private.adm_validate_operator_periods() FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
