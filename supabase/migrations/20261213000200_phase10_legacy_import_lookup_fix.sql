BEGIN;

CREATE OR REPLACE FUNCTION public.phase10_legacy_import_dossier(
  p_archive_sha256 text,p_listing_source_id uuid,p_source_identity_id uuid,p_source_record jsonb,p_dossier jsonb
) RETURNS TABLE(machine_id uuid,listing_id uuid,already_imported boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_row private.phase10_legacy_import_records%ROWTYPE; v_machine uuid; v_listing uuid; v_version bigint; v_kind text; v_code text;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'verified Owner required' USING ERRCODE='42501';
  END IF;
  IF p_archive_sha256 !~ '^[0-9a-f]{64}$' OR p_listing_source_id IS NULL OR p_source_identity_id IS NULL
     OR jsonb_typeof(p_source_record) IS DISTINCT FROM 'object' OR jsonb_typeof(p_dossier) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'invalid legacy dossier payload' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_row FROM private.phase10_legacy_import_records
    WHERE archive_sha256=p_archive_sha256 AND source_table='machine_listings' AND source_record_id=p_listing_source_id::text FOR UPDATE;
  IF FOUND THEN
    IF v_row.target_kind<>'machine_listing' OR v_row.source_identity_id IS DISTINCT FROM p_source_identity_id THEN
      RAISE EXCEPTION 'legacy source identity conflicts with prior import' USING ERRCODE='23505';
    END IF;
    RETURN QUERY SELECT v_row.machine_id,v_row.listing_id,true; RETURN;
  END IF;
  SELECT * INTO v_machine,v_version FROM public.phase081_save_machine_dossier(NULL,NULL,p_dossier);
  UPDATE public.machines SET identity_state='provisional' WHERE id=v_machine AND publication_status='draft';
  v_kind:=CASE WHEN jsonb_array_length(p_dossier->'offerings')=1 THEN p_dossier->'offerings'->0->>'kind' ELSE NULL END;
  v_code:=p_dossier->'offerings'->0->>'listing_code';
  SELECT l.id INTO v_listing FROM public.listings AS l WHERE l.machine_id=v_machine AND l.listing_code=v_code;
  IF v_listing IS NULL OR v_kind IS NULL THEN RAISE EXCEPTION 'legacy listing was not created' USING ERRCODE='23503'; END IF;
  INSERT INTO private.phase10_legacy_import_records(archive_sha256,source_table,source_record_id,source_identity_id,target_kind,target_id,machine_id,listing_id,source_record,imported_by)
  VALUES(p_archive_sha256,'machine_listings',p_listing_source_id::text,p_source_identity_id,'machine_listing',v_listing,v_machine,v_listing,p_source_record,auth.uid());
  RETURN QUERY SELECT v_machine,v_listing,false;
END $$;

INSERT INTO supabase_migrations.schema_migrations(version,name,statements)
VALUES('20261213000200','phase10_legacy_import_lookup_fix',ARRAY['Qualify listing machine reference in M09 importer RPC'])
ON CONFLICT(version) DO NOTHING;

COMMIT;
