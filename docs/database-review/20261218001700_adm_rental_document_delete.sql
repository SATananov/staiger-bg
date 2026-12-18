BEGIN;
DO $$ BEGIN
 IF to_regclass('private.adm_rental_documents') IS NULL OR to_regclass('private.audit_events') IS NULL THEN
  RAISE EXCEPTION 'Rental document suite and audit tables required';
 END IF;
END $$;
CREATE FUNCTION public.admin_rental_document_delete(p_quote_id uuid,p_id uuid,p_version integer,p_number text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE d private.adm_rental_documents%ROWTYPE;
BEGIN
 IF private.adm_v40_customer_allowed() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_quote_id IS NULL OR p_id IS NULL OR p_version IS NULL OR p_version<1 OR p_number IS NULL THEN
  RAISE EXCEPTION 'Invalid confirmation' USING ERRCODE='22023'; END IF;
 LOCK TABLE private.profiles,private.user_roles IN SHARE MODE;
 IF private.adm_v40_customer_allowed() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO d FROM private.adm_rental_documents WHERE id=p_id AND quote_id=p_quote_id FOR UPDATE;
 IF NOT FOUND OR d.version<>p_version THEN RAISE EXCEPTION 'Document changed or unavailable' USING ERRCODE='40001'; END IF;
 IF d.state='final' AND private.user_has_role(auth.uid(),'owner') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Owner required for finalized documents' USING ERRCODE='42501'; END IF;
 IF d.number::text IS DISTINCT FROM p_number THEN RAISE EXCEPTION 'Invalid confirmation' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM pg_constraint WHERE contype='f' AND confrelid='private.adm_rental_documents'::regclass) THEN
  RAISE EXCEPTION 'Dependent records require review' USING ERRCODE='23503'; END IF;
 DELETE FROM private.adm_rental_documents WHERE id=d.id;
 INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id,metadata)
 VALUES(auth.uid(),'rental_document_deleted','private.adm_rental_documents',d.id,
  jsonb_build_object('quote_id',p_quote_id,'number',d.number::text,'kind',d.kind,'state',d.state));
END $$;
REVOKE ALL ON FUNCTION public.admin_rental_document_delete(uuid,uuid,integer,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_rental_document_delete(uuid,uuid,integer,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
