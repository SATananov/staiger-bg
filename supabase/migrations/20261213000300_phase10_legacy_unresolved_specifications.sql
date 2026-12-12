BEGIN;

CREATE TABLE private.phase10_legacy_unresolved_specifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  archive_sha256 text NOT NULL CHECK (archive_sha256 ~ '^[0-9a-f]{64}$'),
  source_record_id text NOT NULL CHECK (length(source_record_id) BETWEEN 1 AND 160),
  listing_source_id uuid NOT NULL,
  reason text NOT NULL CHECK (reason IN ('normalization_unavailable','unsupported_value_type','typed_value_unavailable')),
  source_record jsonb NOT NULL CHECK (jsonb_typeof(source_record)='object'),
  recorded_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (archive_sha256,source_record_id)
);

REVOKE ALL ON private.phase10_legacy_unresolved_specifications FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.phase10_legacy_preserve_unresolved_specifications(
  p_archive_sha256 text,p_rows jsonb
) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_count integer; v_input_count integer;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'verified Owner required' USING ERRCODE='42501';
  END IF;
  IF p_archive_sha256 !~ '^[0-9a-f]{64}$' OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_rows)>1000 THEN
    RAISE EXCEPTION 'invalid unresolved specification evidence' USING ERRCODE='22023';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(p_rows) AS r(source_record_id text,listing_source_id uuid,reason text,source_record jsonb)
    WHERE source_record_id IS NULL OR length(source_record_id) NOT BETWEEN 1 AND 160 OR listing_source_id IS NULL
      OR reason NOT IN ('normalization_unavailable','unsupported_value_type','typed_value_unavailable')
      OR jsonb_typeof(source_record) IS DISTINCT FROM 'object') THEN
    RAISE EXCEPTION 'invalid unresolved specification row' USING ERRCODE='22023';
  END IF;
  SELECT count(*) INTO v_input_count FROM jsonb_to_recordset(p_rows) AS r(source_record_id text,listing_source_id uuid,reason text,source_record jsonb);
  IF (SELECT count(DISTINCT source_record_id) FROM jsonb_to_recordset(p_rows) AS r(source_record_id text,listing_source_id uuid,reason text,source_record jsonb))<>v_input_count THEN
    RAISE EXCEPTION 'duplicate unresolved specification identity' USING ERRCODE='23505';
  END IF;
  INSERT INTO private.phase10_legacy_unresolved_specifications(
    archive_sha256,source_record_id,listing_source_id,reason,source_record,recorded_by
  ) SELECT p_archive_sha256,r.source_record_id,r.listing_source_id,r.reason,r.source_record,auth.uid()
    FROM jsonb_to_recordset(p_rows) AS r(source_record_id text,listing_source_id uuid,reason text,source_record jsonb)
  ON CONFLICT(archive_sha256,source_record_id) DO UPDATE
    SET listing_source_id=EXCLUDED.listing_source_id,reason=EXCLUDED.reason,
        source_record=EXCLUDED.source_record
    WHERE private.phase10_legacy_unresolved_specifications.listing_source_id=EXCLUDED.listing_source_id;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count<>v_input_count THEN RAISE EXCEPTION 'unresolved specification identity conflict' USING ERRCODE='23505'; END IF;
  RETURN v_count;
END $$;

CREATE OR REPLACE FUNCTION public.phase10_legacy_reorder_machine_images(p_archive_sha256 text,p_machine_id uuid,p_media_ids uuid[])
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_expected integer; v_count integer;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'verified Owner required' USING ERRCODE='42501';
  END IF;
  IF p_archive_sha256 !~ '^[0-9a-f]{64}$' OR p_machine_id IS NULL OR p_media_ids IS NULL OR cardinality(p_media_ids)>1000
     OR EXISTS(SELECT 1 FROM unnest(p_media_ids) AS media_id GROUP BY media_id HAVING count(*)>1) THEN
    RAISE EXCEPTION 'invalid machine image ordering' USING ERRCODE='22023';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM private.phase10_legacy_import_records
    WHERE archive_sha256=p_archive_sha256 AND source_table='machine_listings' AND machine_id=p_machine_id) THEN
    RAISE EXCEPTION 'machine is not part of this legacy import' USING ERRCODE='42501';
  END IF;
  v_expected:=cardinality(p_media_ids);
  IF (SELECT count(*) FROM public.machine_media WHERE machine_id=p_machine_id AND deleted_at IS NULL)<>v_expected THEN
    RAISE EXCEPTION 'machine image set differs from requested source ordering' USING ERRCODE='23514';
  END IF;
  UPDATE public.machine_media AS mm SET sort_order=ordered.ordinality::integer
    FROM unnest(p_media_ids) WITH ORDINALITY AS ordered(media_id,ordinality)
    WHERE mm.machine_id=p_machine_id AND mm.media_id=ordered.media_id AND mm.deleted_at IS NULL;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count<>v_expected THEN RAISE EXCEPTION 'machine image ordering incomplete' USING ERRCODE='23514'; END IF;
  RETURN v_count;
END $$;

REVOKE ALL ON FUNCTION public.phase10_legacy_preserve_unresolved_specifications(text,jsonb),public.phase10_legacy_reorder_machine_images(text,uuid,uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.phase10_legacy_preserve_unresolved_specifications(text,jsonb),public.phase10_legacy_reorder_machine_images(text,uuid,uuid[]) TO authenticated;

INSERT INTO supabase_migrations.schema_migrations(version,name,statements)
VALUES('20261213000300','phase10_legacy_unresolved_specifications',ARRAY['Preserve unsupported M09 specification evidence and restore source gallery ordering'])
ON CONFLICT(version) DO NOTHING;

COMMIT;
