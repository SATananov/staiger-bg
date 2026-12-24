BEGIN;

-- Bind the draft to the dossier and purpose displayed in the editor.
CREATE FUNCTION public.admin_update_bound_machine_purpose_draft(
 p_machine_id uuid, p_listing_id uuid, p_kind text,
 p_expected_version bigint, p_data jsonb
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE l public.listings%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
   RAISE EXCEPTION 'verified administrator required' USING ERRCODE='42501';
 END IF;
 IF p_machine_id IS NULL OR p_listing_id IS NULL OR p_kind IS NULL
    OR p_kind NOT IN ('rental','sale') THEN
   RAISE EXCEPTION 'invalid dossier' USING ERRCODE='22023';
 END IF;
 SELECT * INTO l FROM public.listings
 WHERE id=p_listing_id AND machine_id=p_machine_id AND kind::text=p_kind
   AND deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND OR l.publication_status<>'draft' OR l.row_version IS DISTINCT FROM p_expected_version THEN
   RAISE EXCEPTION 'draft does not belong to dossier or has changed' USING ERRCODE='40001';
 END IF;
 PERFORM public.admin_update_machine_purpose_draft(p_listing_id,p_expected_version,p_data);
END $$;
REVOKE ALL ON FUNCTION public.admin_update_bound_machine_purpose_draft(uuid,uuid,text,bigint,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_update_bound_machine_purpose_draft(uuid,uuid,text,bigint,jsonb) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_update_machine_purpose_draft(uuid,bigint,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;

-- Read only recorded audit events related to this machine or its listings.
CREATE FUNCTION public.admin_machine_dossier_events(p_machine_id uuid)
RETURNS TABLE(event_id bigint, occurred_at timestamptz, action text, entity_type text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
   RAISE EXCEPTION 'verified administrator required' USING ERRCODE='42501';
 END IF;
 RETURN QUERY
 WITH listings AS (SELECT id FROM public.listings WHERE machine_id=p_machine_id),
 related AS (
   SELECT p_machine_id AS id WHERE EXISTS(SELECT 1 FROM public.machines WHERE id=p_machine_id)
   UNION SELECT id FROM listings
 )
 SELECT e.id,e.occurred_at,e.action,e.entity_type
 FROM private.audit_events e
 WHERE EXISTS(SELECT 1 FROM related r WHERE r.id=e.entity_id)
    OR e.metadata->>'machine_id'=p_machine_id::text
    OR e.metadata->>'listing_id' IN (SELECT id::text FROM listings)
 ORDER BY e.occurred_at DESC,e.id DESC LIMIT 100;
END $$;
REVOKE ALL ON FUNCTION public.admin_machine_dossier_events(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_machine_dossier_events(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
