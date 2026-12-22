BEGIN;
DO $$ BEGIN
 IF to_regclass('private.adm_client_quotes') IS NULL OR
    to_regclass('private.adm_rental_documents') IS NULL OR
    to_regclass('private.machine_calendar_quotes') IS NULL OR
    to_regprocedure('private.adm_v40_customer_allowed()') IS NULL THEN
  RAISE EXCEPTION 'Quotation and calendar migrations required';
 END IF;
END $$;
ALTER TABLE private.adm_client_quotes
 ADD COLUMN supersedes_id uuid REFERENCES private.adm_client_quotes(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX adm_client_quotes_one_revision ON private.adm_client_quotes(supersedes_id)
 WHERE supersedes_id IS NOT NULL;

CREATE FUNCTION public.admin_quote_workspace(p_action text,p_id uuid,p_version integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE q private.adm_client_quotes%ROWTYPE; child private.adm_client_quotes%ROWTYPE;
 parent_number bigint;
BEGIN
 IF private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_action='read' THEN
  SELECT * INTO q FROM private.adm_client_quotes WHERE id=p_id;
 ELSE
  SELECT * INTO q FROM private.adm_client_quotes WHERE id=p_id FOR UPDATE;
 END IF;
 IF NOT FOUND THEN RAISE EXCEPTION 'Quotation unavailable' USING ERRCODE='P0002'; END IF;
 IF p_action='read' THEN
  SELECT number INTO parent_number FROM private.adm_client_quotes WHERE id=q.supersedes_id;
  SELECT * INTO child FROM private.adm_client_quotes WHERE supersedes_id=q.id;
  RETURN jsonb_build_object('parent_id',q.supersedes_id,'parent_number',parent_number,
    'child_id',child.id,'child_number',child.number,'child_state',child.state);
 END IF;
 IF p_version IS NULL OR q.version<>p_version THEN
  RAISE EXCEPTION 'Quotation changed' USING ERRCODE='40001'; END IF;
 IF p_action='revise' THEN
  IF q.state<>'final' THEN RAISE EXCEPTION 'Final quotation required' USING ERRCODE='22023'; END IF;
  SELECT * INTO child FROM private.adm_client_quotes WHERE supersedes_id=q.id;
  IF FOUND THEN RETURN jsonb_build_object('id',child.id); END IF;
  INSERT INTO private.adm_client_quotes(customer_id,listing_id,snapshot,terms,created_by,updated_by,supersedes_id)
   VALUES(q.customer_id,q.listing_id,q.snapshot,q.terms,auth.uid(),auth.uid(),q.id)
   RETURNING * INTO child;
  -- Existing insert triggers enrich current machine data. Keep the original snapshot for the revision.
  UPDATE private.adm_client_quotes SET snapshot=q.snapshot WHERE id=child.id;
  RETURN jsonb_build_object('id',child.id);
 ELSIF p_action='delete' THEN
  IF q.state<>'draft' OR EXISTS(SELECT 1 FROM private.adm_client_quotes WHERE supersedes_id=q.id)
    OR EXISTS(SELECT 1 FROM private.adm_rental_documents WHERE quote_id=q.id)
    OR EXISTS(SELECT 1 FROM private.machine_calendar_quotes WHERE quote_id=q.id)
    OR EXISTS(SELECT 1 FROM private.machine_calendar_events WHERE quote_id=q.id) THEN
   RAISE EXCEPTION 'Quotation cannot be deleted' USING ERRCODE='55000'; END IF;
  DELETE FROM private.adm_client_quotes WHERE id=q.id;
  RETURN jsonb_build_object('deleted',true);
 END IF;
 RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023';
END $$;
REVOKE ALL ON FUNCTION public.admin_quote_workspace(text,uuid,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_quote_workspace(text,uuid,integer) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
