-- Document extraction authorization for direct RPC and extraction table reads.
BEGIN;

-- RLS policies already call this helper. Apply the same read restriction to
-- direct table access while preserving the original family visibility rules.
CREATE OR REPLACE FUNCTION private.phase086_can_access_family(p_family uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,private,auth AS $$
 SELECT private.staff_v13_document_allowed('documents.read') IS TRUE
    AND auth.uid() IS NOT NULL AND coalesce(auth.jwt()->>'aal','')='aal2'
    AND (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor'))
    AND private.phase084_can_read_family(p_family) IS TRUE;
$$;

-- A family with a NULL creator can make the legacy family predicate NULL.
-- Normalize it to false so PL/pgSQL IF NOT cannot fail open.
CREATE OR REPLACE FUNCTION private.phase086_can_manage_family(p_family uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,private,auth AS $$
 SELECT auth.uid() IS NOT NULL AND coalesce(auth.jwt()->>'aal','')='aal2'
    AND (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor'))
    AND private.phase085_can_manage_family(p_family) IS TRUE;
$$;

-- Move the installed implementations out of the exposed API schema.
-- Their existing role, family, state and validation checks remain in force.
ALTER FUNCTION public.phase086_extraction_cancel_requested(uuid) SET SCHEMA private;
ALTER FUNCTION public.phase086_claim_extraction(uuid) SET SCHEMA private;
ALTER FUNCTION public.phase086_create_specification_candidate(uuid,integer,text,text,text,text,text,uuid,jsonb,text,uuid,text,boolean) SET SCHEMA private;
ALTER FUNCTION public.phase086_reconcile_stale_extractions(interval) SET SCHEMA private;
REVOKE ALL ON FUNCTION private.phase086_extraction_cancel_requested(uuid), private.phase086_claim_extraction(uuid),
 private.phase086_create_specification_candidate(uuid,integer,text,text,text,text,text,uuid,jsonb,text,uuid,text,boolean),
 private.phase086_reconcile_stale_extractions(interval)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.phase086_extraction_cancel_requested(p_run uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth AS $$
BEGIN
 PERFORM private.staff_v13_document_assert('documents.read');
 PERFORM private.staff_v13_document_assert('documents.extract');
 RETURN private.phase086_extraction_cancel_requested(p_run);
END $$;

CREATE FUNCTION public.phase086_claim_extraction(p_run uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth AS $$
BEGIN
 PERFORM private.staff_v13_document_assert('documents.read');
 PERFORM private.staff_v13_document_assert('documents.extract');
 RETURN private.phase086_claim_extraction(p_run);
END $$;

CREATE FUNCTION public.phase086_create_specification_candidate(
 p_run uuid,p_page integer,p_line text,p_excerpt text,p_label text,
 p_original_value text,p_original_unit text,p_definition uuid,p_proposed jsonb,
 p_proposed_unit text,p_machine uuid,p_applicability_note text,p_applicability_confirmed boolean
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth AS $$
BEGIN
 PERFORM private.staff_v13_document_assert('documents.read');
 PERFORM private.staff_v13_document_assert('documents.extract');
 -- The original implementation validates through the v12 machine RPC.
 PERFORM private.staff_v12_machine_assert('machines.read');
 PERFORM private.staff_v12_machine_assert('machines.edit');
 RETURN private.phase086_create_specification_candidate(
  p_run,p_page,p_line,p_excerpt,p_label,p_original_value,p_original_unit,p_definition,
  p_proposed,p_proposed_unit,p_machine,p_applicability_note,p_applicability_confirmed);
END $$;

CREATE FUNCTION public.phase086_reconcile_stale_extractions(p_older_than interval DEFAULT interval '20 minutes')
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth AS $$
BEGIN
 PERFORM private.staff_v13_document_assert('documents.read');
 PERFORM private.staff_v13_document_assert('documents.extract');
 RETURN private.phase086_reconcile_stale_extractions(p_older_than);
END $$;

REVOKE ALL ON FUNCTION public.phase086_extraction_cancel_requested(uuid), public.phase086_claim_extraction(uuid),
 public.phase086_create_specification_candidate(uuid,integer,text,text,text,text,text,uuid,jsonb,text,uuid,text,boolean),
 public.phase086_reconcile_stale_extractions(interval)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.phase086_extraction_cancel_requested(uuid), public.phase086_claim_extraction(uuid),
 public.phase086_create_specification_candidate(uuid,integer,text,text,text,text,text,uuid,jsonb,text,uuid,text,boolean),
 public.phase086_reconcile_stale_extractions(interval) TO authenticated;
-- Legacy document RPC remain callable directly, including from the machine
-- editor. Keep their existing implementations and enforce individual rights.
ALTER FUNCTION public.phase084_update_document_metadata(uuid,uuid,bigint,jsonb) SET SCHEMA private;
ALTER FUNCTION public.phase084_attach_listing_document(uuid,uuid,uuid,bigint) SET SCHEMA private;
REVOKE ALL ON FUNCTION private.phase084_update_document_metadata(uuid,uuid,bigint,jsonb),
 private.phase084_attach_listing_document(uuid,uuid,uuid,bigint)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.phase084_update_document_metadata(
 p_machine_id uuid,p_family_id uuid,p_expected_version bigint,p_metadata jsonb
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth AS $$
BEGIN
 PERFORM private.staff_v13_document_assert('documents.read');
 PERFORM private.staff_v13_document_assert('documents.edit');
 PERFORM private.phase084_update_document_metadata(p_machine_id,p_family_id,p_expected_version,p_metadata);
END $$;

CREATE FUNCTION public.phase084_attach_listing_document(
 p_machine_id uuid,p_listing_id uuid,p_version_id uuid,p_expected_version bigint
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth AS $$
BEGIN
 PERFORM private.staff_v13_document_assert('documents.read');
 PERFORM private.staff_v13_document_assert('documents.associate');
 PERFORM private.phase084_attach_listing_document(p_machine_id,p_listing_id,p_version_id,p_expected_version);
END $$;
REVOKE ALL ON FUNCTION public.phase084_update_document_metadata(uuid,uuid,bigint,jsonb),
 public.phase084_attach_listing_document(uuid,uuid,uuid,bigint)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.phase084_update_document_metadata(uuid,uuid,bigint,jsonb),
 public.phase084_attach_listing_document(uuid,uuid,uuid,bigint) TO authenticated;

-- Restrictive policies preserve the existing family/role rules and require
-- document read permission for direct staff table access.
CREATE POLICY staff_v25_family_read ON public.technical_document_families
 AS RESTRICTIVE FOR SELECT TO authenticated USING (public.staff_v13_document_check('documents.read') IS TRUE);
CREATE POLICY staff_v25_version_read ON public.technical_document_versions
 AS RESTRICTIVE FOR SELECT TO authenticated USING (public.staff_v13_document_check('documents.read') IS TRUE);
CREATE POLICY staff_v25_category_read ON public.technical_document_categories
 AS RESTRICTIVE FOR SELECT TO authenticated USING (public.staff_v13_document_check('documents.read') IS TRUE);
CREATE POLICY staff_v25_machine_document_read ON public.machine_documents
 AS RESTRICTIVE FOR SELECT TO authenticated USING (public.staff_v13_document_check('documents.read') IS TRUE);
CREATE POLICY staff_v25_media_document_read ON public.media_assets
 AS RESTRICTIVE FOR SELECT TO authenticated USING (
  media_kind NOT IN ('document','private_document') OR cardinality(public.phase06_current_staff_roles())=0
  OR public.staff_v13_document_check('documents.read') IS TRUE);
CREATE POLICY staff_v25_listing_document_read ON public.listing_documents
 AS RESTRICTIVE FOR SELECT TO authenticated USING (
  cardinality(public.phase06_current_staff_roles())=0 OR public.staff_v13_document_check('documents.read') IS TRUE);
CREATE POLICY staff_v25_storage_document_read ON storage.objects
 AS RESTRICTIVE FOR SELECT TO authenticated USING (
  bucket_id NOT IN ('machine-documents','private-documents') OR public.staff_v13_document_check('documents.read') IS TRUE);
NOTIFY pgrst,'reload schema';
COMMIT;
