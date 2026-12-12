BEGIN;

CREATE TABLE private.phase10_legacy_import_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  archive_sha256 text NOT NULL CHECK (archive_sha256 ~ '^[0-9a-f]{64}$'),
  source_table text NOT NULL CHECK (source_table IN ('machine_listings','categories','specification_definitions','specification_source_rows','media_assets')),
  source_record_id text NOT NULL CHECK (length(source_record_id) BETWEEN 1 AND 160),
  source_identity_id uuid,
  target_kind text NOT NULL CHECK (target_kind IN ('category','specification_definition','machine_listing','specification_value','image','document')),
  target_id uuid NOT NULL,
  machine_id uuid REFERENCES public.machines(id) ON DELETE RESTRICT,
  listing_id uuid REFERENCES public.listings(id) ON DELETE RESTRICT,
  source_record jsonb NOT NULL CHECK (jsonb_typeof(source_record)='object'),
  imported_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (archive_sha256,source_table,source_record_id)
);

REVOKE ALL ON private.phase10_legacy_import_records FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.phase10_legacy_map_source(
  p_archive_sha256 text,p_source_table text,p_source_record_id text,p_target_kind text,p_target_id uuid,p_source_record jsonb
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_id uuid;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'verified Owner required' USING ERRCODE='42501';
  END IF;
  IF p_archive_sha256 !~ '^[0-9a-f]{64}$' OR p_source_table NOT IN ('categories','specification_definitions','specification_source_rows','media_assets')
     OR p_source_record_id IS NULL OR length(p_source_record_id) NOT BETWEEN 1 AND 160 OR p_target_kind NOT IN ('category','specification_definition','specification_value','image','document')
     OR p_target_id IS NULL OR jsonb_typeof(p_source_record) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'invalid source provenance mapping' USING ERRCODE='22023';
  END IF;
  INSERT INTO private.phase10_legacy_import_records(archive_sha256,source_table,source_record_id,target_kind,target_id,source_record,imported_by)
  VALUES(p_archive_sha256,p_source_table,p_source_record_id,p_target_kind,p_target_id,p_source_record,auth.uid())
  ON CONFLICT(archive_sha256,source_table,source_record_id) DO UPDATE
    SET target_kind=EXCLUDED.target_kind,target_id=EXCLUDED.target_id,source_record=EXCLUDED.source_record,updated_at=now()
    WHERE private.phase10_legacy_import_records.target_kind=EXCLUDED.target_kind
      AND private.phase10_legacy_import_records.target_id=EXCLUDED.target_id
  RETURNING id INTO v_id;
  IF v_id IS NULL THEN RAISE EXCEPTION 'source record already mapped to a different target' USING ERRCODE='23505'; END IF;
  RETURN v_id;
END $$;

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
  SELECT id INTO v_listing FROM public.listings WHERE machine_id=v_machine AND listing_code=v_code;
  IF v_listing IS NULL OR v_kind IS NULL THEN RAISE EXCEPTION 'legacy listing was not created' USING ERRCODE='23503'; END IF;
  INSERT INTO private.phase10_legacy_import_records(archive_sha256,source_table,source_record_id,source_identity_id,target_kind,target_id,machine_id,listing_id,source_record,imported_by)
  VALUES(p_archive_sha256,'machine_listings',p_listing_source_id::text,p_source_identity_id,'machine_listing',v_listing,v_machine,v_listing,p_source_record,auth.uid());
  RETURN QUERY SELECT v_machine,v_listing,false;
END $$;

CREATE OR REPLACE FUNCTION public.phase10_legacy_import_status(p_archive_sha256 text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin')) THEN
    RAISE EXCEPTION 'verified staff required' USING ERRCODE='42501';
  END IF;
  RETURN jsonb_build_object('archive_sha256',p_archive_sha256,'database',current_database(),
    'migrations',(SELECT count(*) FROM supabase_migrations.schema_migrations),
    'rows',COALESCE((SELECT jsonb_agg(jsonb_build_object('target_kind',target_kind,'count',n) ORDER BY target_kind) FROM (SELECT target_kind,count(*) n FROM private.phase10_legacy_import_records WHERE archive_sha256=p_archive_sha256 GROUP BY target_kind) s),'[]'::jsonb));
END $$;

REVOKE ALL ON FUNCTION public.phase10_legacy_map_source(text,text,text,text,uuid,jsonb),public.phase10_legacy_import_dossier(text,uuid,uuid,jsonb,jsonb),public.phase10_legacy_import_status(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.phase10_legacy_map_source(text,text,text,text,uuid,jsonb),public.phase10_legacy_import_dossier(text,uuid,uuid,jsonb,jsonb),public.phase10_legacy_import_status(text) TO authenticated;

INSERT INTO supabase_migrations.schema_migrations(version,name,statements)
VALUES('20261213000100','phase10_legacy_import_pilot',ARRAY['Phase 10 M09 local pilot provenance and idempotent source map'])
ON CONFLICT(version) DO NOTHING;

COMMIT;
