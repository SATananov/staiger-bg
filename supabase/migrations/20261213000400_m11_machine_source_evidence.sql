BEGIN;

-- Expose preserved unresolved M09 specification rows to authorized staff on
-- the matching imported machine dossier. The private source tables remain
-- inaccessible directly; this function is read-only and MFA gated.
CREATE OR REPLACE FUNCTION public.phase11_machine_unresolved_specification_evidence(
  p_machine_id uuid
) RETURNS TABLE(source_record_id text, reason text, source_record jsonb, recorded_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
    RAISE EXCEPTION 'verified Owner or Administrator required' USING ERRCODE='42501';
  END IF;
  IF p_machine_id IS NULL THEN
    RAISE EXCEPTION 'machine id required' USING ERRCODE='22023';
  END IF;

  RETURN QUERY
  SELECT evidence.source_record_id,evidence.reason,evidence.source_record,evidence.created_at
  FROM private.phase10_legacy_unresolved_specifications AS evidence
  JOIN private.phase10_legacy_import_records AS provenance
    ON provenance.archive_sha256=evidence.archive_sha256
   AND provenance.source_table='machine_listings'
   AND provenance.source_record_id=evidence.listing_source_id::text
   AND provenance.target_kind='machine_listing'
  WHERE provenance.machine_id=p_machine_id
  ORDER BY evidence.source_record_id
  LIMIT 1000;
END $$;

REVOKE ALL ON FUNCTION public.phase11_machine_unresolved_specification_evidence(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.phase11_machine_unresolved_specification_evidence(uuid) TO authenticated;

INSERT INTO supabase_migrations.schema_migrations(version,name,statements)
VALUES('20261213000400','m11_machine_source_evidence',ARRAY['Expose private unresolved M09 specification evidence through MFA-gated read RPC'])
ON CONFLICT(version) DO NOTHING;

COMMIT;
