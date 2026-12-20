BEGIN;
CREATE OR REPLACE FUNCTION public.admin_remove_machine_specifications(
  p_machine_id uuid, p_expected_version bigint, p_definition_id uuid DEFAULT NULL
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth AS $$
DECLARE m public.machines%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1') <> 'aal2'
     OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN
    RAISE EXCEPTION 'verified staff required' USING ERRCODE='42501';
  END IF;
  SELECT * INTO m FROM public.machines WHERE id=p_machine_id FOR UPDATE;
  IF NOT FOUND OR m.deleted_at IS NOT NULL OR m.publication_status <> 'draft' THEN
    RAISE EXCEPTION 'draft required' USING ERRCODE='55000';
  END IF;
  IF m.row_version IS DISTINCT FROM p_expected_version THEN
    RAISE EXCEPTION 'stale dossier' USING ERRCODE='40001';
  END IF;
  DELETE FROM public.machine_specifications
    WHERE machine_id=m.id AND (p_definition_id IS NULL OR definition_id=p_definition_id);
  -- Existing specification triggers record changes and advance the dossier version.
END $$;
REVOKE ALL ON FUNCTION public.admin_remove_machine_specifications(uuid,bigint,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_remove_machine_specifications(uuid,bigint,uuid) TO authenticated;
COMMIT;
