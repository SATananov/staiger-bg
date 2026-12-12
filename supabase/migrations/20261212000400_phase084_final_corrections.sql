BEGIN;

CREATE OR REPLACE FUNCTION public.phase084_register_document_asset(
  p_machine_id uuid,p_asset jsonb,p_metadata jsonb,p_family_id uuid DEFAULT NULL
) RETURNS TABLE(family_id uuid,version_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_id uuid; v_family uuid; v_version uuid; v_previous uuid; v_visibility text; v_kind text; v_bucket text;
  v_sha text; v_key text; v_label text; v_creator uuid;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN
    RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501';
  END IF;
  PERFORM 1 FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='draft' FOR KEY SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'draft machine unavailable' USING ERRCODE='55000'; END IF;
  IF jsonb_typeof(p_asset)<>'object' OR jsonb_typeof(p_metadata)<>'object' THEN RAISE EXCEPTION 'invalid document metadata' USING ERRCODE='22023'; END IF;
  v_id:=(p_asset->>'id')::uuid; v_sha:=p_asset->>'sha256'; v_key:=p_asset->>'storage_key'; v_label:=NULLIF(btrim(p_metadata->>'version_label'),'');
  IF v_id IS NULL OR v_sha !~ '^[0-9a-f]{64}$' OR p_asset->>'mime_type'<>'application/pdf'
    OR COALESCE((p_asset->>'byte_size')::bigint,0) NOT BETWEEN 1 AND 26214400
    OR p_asset->>'variant_name'<>'original' OR NULLIF(p_asset->>'original_filename','') IS NULL
    OR length(p_asset->>'original_filename')>255 OR p_asset->>'original_filename' ~ '[[:cntrl:]/]'
    OR position(chr(92) in p_asset->>'original_filename')>0 OR v_key IS NULL
    OR v_key !~ ('^'||p_machine_id::text||'/'||v_id::text||'/'||v_sha||'\.pdf$')
    OR (v_label IS NOT NULL AND length(v_label)>80) THEN
    RAISE EXCEPTION 'invalid PDF file metadata' USING ERRCODE='23514';
  END IF;

  IF p_family_id IS NULL THEN
    v_visibility:=p_metadata->>'access_classification';
    IF v_visibility NOT IN ('public_intended','internal','owner_only') THEN RAISE EXCEPTION 'invalid document access classification' USING ERRCODE='23514'; END IF;
    IF v_visibility='public_intended' AND NOT private.has_role('owner') THEN RAISE EXCEPTION 'only Owner may mark a document public-intended' USING ERRCODE='42501'; END IF;
    IF v_visibility='owner_only' AND NOT private.has_role('owner') THEN RAISE EXCEPTION 'Owner-only document access required' USING ERRCODE='42501'; END IF;
    IF jsonb_typeof(p_metadata->'title_by_locale') IS DISTINCT FROM 'object'
      OR jsonb_typeof(p_metadata->'description_by_locale') IS DISTINCT FROM 'object'
      OR COALESCE(p_metadata->>'document_language','') !~ '^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$'
      OR length(p_metadata->>'document_language')>35
      OR length(COALESCE(p_metadata->>'applicable_model',''))>160 THEN
      RAISE EXCEPTION 'invalid document title, language, or applicability metadata' USING ERRCODE='23514';
    END IF;
    IF NOT EXISTS(SELECT 1 FROM jsonb_each_text(p_metadata->'title_by_locale') WHERE key IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') AND length(btrim(value))>0) THEN
      RAISE EXCEPTION 'at least one localized document title is required' USING ERRCODE='23514';
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_each_text(p_metadata->'title_by_locale') WHERE key NOT IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') OR length(value)>200)
      OR EXISTS (SELECT 1 FROM jsonb_each_text(p_metadata->'description_by_locale') WHERE key NOT IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') OR length(value)>3000) THEN
      RAISE EXCEPTION 'invalid localized document text' USING ERRCODE='23514';
    END IF;
    v_kind:=CASE WHEN v_visibility='owner_only' THEN 'private_document' ELSE 'document' END;
    v_bucket:=CASE WHEN v_visibility='owner_only' THEN 'private-documents' ELSE 'machine-documents' END;
    IF p_asset->>'storage_bucket' IS DISTINCT FROM v_bucket OR p_asset->>'media_kind' IS DISTINCT FROM v_kind THEN
      RAISE EXCEPTION 'document storage classification does not match access level' USING ERRCODE='23514';
    END IF;
    INSERT INTO public.technical_document_families(classification,document_language,title_by_locale,description_by_locale,
      manufacturer_id,applicable_model,access_classification,created_by)
    VALUES(p_metadata->>'classification',p_metadata->>'document_language',p_metadata->'title_by_locale',p_metadata->'description_by_locale',
      NULLIF(p_metadata->>'manufacturer_id','')::uuid,NULLIF(p_metadata->>'applicable_model',''),v_visibility,auth.uid())
    RETURNING id INTO v_family;
  ELSE
    SELECT f.id,f.access_classification,f.created_by INTO v_family,v_visibility,v_creator
      FROM public.technical_document_families f WHERE f.id=p_family_id AND f.deleted_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'document family unavailable' USING ERRCODE='P0002'; END IF;
    IF v_visibility='owner_only' AND NOT private.has_role('owner') THEN RAISE EXCEPTION 'Owner-only document access required' USING ERRCODE='42501'; END IF;
    IF private.has_role('admin') AND v_visibility='owner_only' THEN RAISE EXCEPTION 'Administrator cannot upload an Owner-only document version' USING ERRCODE='42501'; END IF;
    IF private.has_role('editor') AND v_creator IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Editor cannot version another staff member document' USING ERRCODE='42501'; END IF;
    v_kind:=CASE WHEN v_visibility='owner_only' THEN 'private_document' ELSE 'document' END;
    v_bucket:=CASE WHEN v_visibility='owner_only' THEN 'private-documents' ELSE 'machine-documents' END;
    IF p_asset->>'storage_bucket' IS DISTINCT FROM v_bucket OR p_asset->>'media_kind' IS DISTINCT FROM v_kind THEN RAISE EXCEPTION 'document storage classification mismatch' USING ERRCODE='23514'; END IF;
    SELECT id INTO v_previous FROM public.technical_document_versions WHERE technical_document_versions.family_id=v_family
      ORDER BY created_at DESC,id DESC LIMIT 1 FOR UPDATE;
  END IF;

  v_version:=gen_random_uuid();
  INSERT INTO public.media_assets(id,storage_key,sha256,mime_type,byte_size,media_kind,review_status,is_public_approved,
    storage_bucket,original_filename,width_px,height_px,processing_status,variant_name,source_provenance,ingest_recovery_status)
  VALUES(v_id,v_key,v_sha,'application/pdf',(p_asset->>'byte_size')::bigint,v_kind,'draft',false,v_bucket,
    p_asset->>'original_filename',NULL,NULL,'queued','original',
    jsonb_build_object('source','phase084_machine_document','entity_kind','machine','entity_id',p_machine_id,'uploaded_by',auth.uid()),
    'upload_pending');
  INSERT INTO public.technical_document_versions(id,family_id,media_asset_id,version_label,supersedes_version_id,created_by)
    VALUES(v_version,v_family,v_id,v_label,v_previous,auth.uid());
  RETURN QUERY SELECT v_family,v_version;
END $$;

CREATE OR REPLACE FUNCTION public.phase084_reorder_machine_documents(p_machine_id uuid,p_version_ids uuid[],p_expected_version bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_version bigint; v_count integer;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN
    RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501';
  END IF;
  IF p_version_ids IS NULL OR cardinality(p_version_ids)>200
    OR cardinality(p_version_ids)<>(SELECT count(DISTINCT x) FROM unnest(p_version_ids) x) THEN
    RAISE EXCEPTION 'invalid document order list' USING ERRCODE='22023';
  END IF;
  SELECT row_version INTO v_version FROM public.machines
    WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='draft' FOR UPDATE;
  IF NOT FOUND OR p_expected_version IS NULL OR p_expected_version<>v_version THEN
    RAISE EXCEPTION 'stale version or draft machine unavailable' USING ERRCODE='40001';
  END IF;

  SELECT count(*)::integer INTO v_count
  FROM public.machine_documents md
  JOIN public.technical_document_families f ON f.id=md.document_family_id
  WHERE md.machine_id=p_machine_id AND md.deleted_at IS NULL
    AND (private.has_role('owner') OR (f.access_classification<>'owner_only' AND
      (private.has_role('admin') OR (private.has_role('editor') AND
        (md.editor_manageable OR f.created_by=auth.uid())))));
  IF v_count<>cardinality(p_version_ids)
    OR EXISTS(
      SELECT document_version_id FROM public.machine_documents md
      JOIN public.technical_document_families f ON f.id=md.document_family_id
      WHERE md.machine_id=p_machine_id AND md.deleted_at IS NULL
        AND (private.has_role('owner') OR (f.access_classification<>'owner_only' AND
          (private.has_role('admin') OR (private.has_role('editor') AND
            (md.editor_manageable OR f.created_by=auth.uid())))))
      EXCEPT SELECT unnest(p_version_ids))
    OR EXISTS(SELECT unnest(p_version_ids) EXCEPT
      SELECT md.document_version_id FROM public.machine_documents md
      JOIN public.technical_document_families f ON f.id=md.document_family_id
      WHERE md.machine_id=p_machine_id AND md.deleted_at IS NULL
        AND (private.has_role('owner') OR (f.access_classification<>'owner_only' AND
          (private.has_role('admin') OR (private.has_role('editor') AND
            (md.editor_manageable OR f.created_by=auth.uid())))))) THEN
    RAISE EXCEPTION 'Document order must include every document in the actor authorized scope exactly once' USING ERRCODE='42501';
  END IF;

  -- Update the scope by pairing requested order with the original authorized slots.
  WITH slots AS (
    SELECT md.document_version_id,md.sort_order AS pos,
      row_number() OVER(ORDER BY md.sort_order,md.document_version_id)::integer AS slot
    FROM public.machine_documents md JOIN public.technical_document_families f ON f.id=md.document_family_id
    WHERE md.machine_id=p_machine_id AND md.deleted_at IS NULL
      AND (private.has_role('owner') OR (f.access_classification<>'owner_only' AND
        (private.has_role('admin') OR (private.has_role('editor') AND
          (md.editor_manageable OR f.created_by=auth.uid())))))
  ),
  requested AS (
    SELECT value AS document_version_id,ordinality::integer AS slot
    FROM unnest(p_version_ids) WITH ORDINALITY AS x(value,ordinality)
  )
  UPDATE public.machine_documents md SET sort_order=slots.pos,updated_at=now()
  FROM requested r JOIN slots USING(slot)
  WHERE md.machine_id=p_machine_id AND md.document_version_id=r.document_version_id
    AND md.deleted_at IS NULL AND md.sort_order IS DISTINCT FROM slots.pos;
END $$;

CREATE OR REPLACE FUNCTION public.phase084_update_document_metadata(
  p_machine_id uuid,p_family_id uuid,p_expected_version bigint,p_metadata jsonb
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE
  v_version bigint;
  v_family public.technical_document_families%ROWTYPE;
  v_classification text;
  v_language text;
  v_title jsonb;
  v_description jsonb;
  v_manufacturer uuid;
  v_model text;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN
    RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501';
  END IF;
  IF jsonb_typeof(p_metadata) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'invalid document metadata patch' USING ERRCODE='22023';
  END IF;
  IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_metadata) AS k(key) WHERE key NOT IN
      ('classification','document_language','title_by_locale','description_by_locale','manufacturer_id','applicable_model','access_classification')) THEN
    RAISE EXCEPTION 'unsupported document metadata field' USING ERRCODE='22023';
  END IF;

  PERFORM 1 FROM public.machines m
  WHERE m.id IN (
    SELECT md.machine_id FROM public.machine_documents md
      WHERE md.document_family_id=p_family_id AND md.deleted_at IS NULL
    UNION
    SELECT l.machine_id FROM public.listing_documents ld
      JOIN public.listings l ON l.id=ld.listing_id
      JOIN public.technical_document_versions v ON v.media_asset_id=ld.media_id
      WHERE v.family_id=p_family_id AND l.deleted_at IS NULL
    UNION SELECT p_machine_id
  )
  ORDER BY m.id FOR UPDATE;

  SELECT row_version INTO v_version FROM public.machines
    WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='draft';
  IF NOT FOUND OR v_version IS DISTINCT FROM p_expected_version THEN
    RAISE EXCEPTION 'stale version or draft machine unavailable' USING ERRCODE='40001';
  END IF;
  SELECT f.* INTO v_family FROM public.technical_document_families f
    WHERE f.id=p_family_id AND f.deleted_at IS NULL AND (
      EXISTS(SELECT 1 FROM public.machine_documents md WHERE md.document_family_id=f.id AND md.machine_id=p_machine_id AND md.deleted_at IS NULL)
      OR EXISTS(SELECT 1 FROM public.listing_documents ld JOIN public.listings l ON l.id=ld.listing_id
        JOIN public.technical_document_versions v ON v.media_asset_id=ld.media_id
        WHERE v.family_id=f.id AND l.machine_id=p_machine_id AND l.deleted_at IS NULL)
    )
    FOR UPDATE OF f;
  IF NOT FOUND THEN RAISE EXCEPTION 'document association unavailable' USING ERRCODE='P0002'; END IF;
  IF v_family.access_classification='owner_only' AND NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'Owner-only document access required' USING ERRCODE='42501';
  END IF;
  IF private.has_role('admin') AND v_family.access_classification='owner_only' THEN
    RAISE EXCEPTION 'Administrator cannot edit Owner-only document metadata' USING ERRCODE='42501';
  END IF;
  IF private.has_role('editor') AND v_family.created_by IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Editor cannot edit this document metadata' USING ERRCODE='42501';
  END IF;

  v_classification:=CASE WHEN p_metadata ? 'classification' THEN p_metadata->>'classification' ELSE v_family.classification END;
  v_language:=CASE WHEN p_metadata ? 'document_language' THEN p_metadata->>'document_language' ELSE v_family.document_language END;
  v_title:=CASE WHEN p_metadata ? 'title_by_locale' THEN p_metadata->'title_by_locale' ELSE v_family.title_by_locale END;
  v_description:=CASE WHEN p_metadata ? 'description_by_locale' THEN p_metadata->'description_by_locale' ELSE v_family.description_by_locale END;
  v_manufacturer:=CASE WHEN p_metadata ? 'manufacturer_id' THEN NULLIF(p_metadata->>'manufacturer_id','')::uuid ELSE v_family.manufacturer_id END;
  v_model:=CASE WHEN p_metadata ? 'applicable_model' THEN NULLIF(p_metadata->>'applicable_model','') ELSE v_family.applicable_model END;
  IF jsonb_typeof(v_title) IS DISTINCT FROM 'object' OR jsonb_typeof(v_description) IS DISTINCT FROM 'object'
    OR v_classification NOT IN ('technical_datasheet','technical_drawing','manufacturer_catalog','operating_manual','service_manual','safety_instructions','certificate','inspection_document','other_technical_documentation')
    OR v_language !~ '^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$' OR length(v_language)>35
    OR length(v_model)>160
    OR EXISTS(SELECT 1 FROM jsonb_each_text(v_title) WHERE key NOT IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') OR length(value)>200)
    OR EXISTS(SELECT 1 FROM jsonb_each_text(v_description) WHERE key NOT IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') OR length(value)>3000)
    OR NOT EXISTS(SELECT 1 FROM jsonb_each_text(v_title) WHERE key IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') AND length(btrim(value))>0) THEN
    RAISE EXCEPTION 'invalid document metadata values' USING ERRCODE='23514';
  END IF;

  IF p_metadata ? 'access_classification'
    AND p_metadata->>'access_classification' IS DISTINCT FROM v_family.access_classification THEN
    RAISE EXCEPTION 'visibility transition requires an approved storage and review workflow' USING ERRCODE='P0844';
  END IF;
  IF (v_classification,v_language,v_title,v_description,v_manufacturer,v_model) IS NOT DISTINCT FROM
      (v_family.classification,v_family.document_language,v_family.title_by_locale,v_family.description_by_locale,v_family.manufacturer_id,v_family.applicable_model) THEN
    RETURN;
  END IF;
  IF EXISTS(SELECT 1 FROM public.machine_documents md JOIN public.machines m ON m.id=md.machine_id
      WHERE md.document_family_id=p_family_id AND md.deleted_at IS NULL AND m.publication_status='published')
    OR EXISTS(SELECT 1 FROM public.listing_documents ld JOIN public.listings l ON l.id=ld.listing_id
      JOIN public.technical_document_versions v ON v.media_asset_id=ld.media_id
      WHERE v.family_id=p_family_id AND l.deleted_at IS NULL AND l.publication_status='published') THEN
    RAISE EXCEPTION 'published document content requires an approved revision' USING ERRCODE='55000';
  END IF;

  UPDATE public.technical_document_families SET classification=v_classification,document_language=v_language,
    title_by_locale=v_title,description_by_locale=v_description,manufacturer_id=v_manufacturer,applicable_model=v_model
    WHERE id=p_family_id;
END $$;

CREATE OR REPLACE FUNCTION private.phase084_can_read_listing_document(p_listing_id uuid,p_media_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_kind text; v_family uuid; v_visibility text;
BEGIN
  SELECT a.media_kind,v.family_id,f.access_classification INTO v_kind,v_family,v_visibility
  FROM public.media_assets a LEFT JOIN public.technical_document_versions v ON v.media_asset_id=a.id
  LEFT JOIN public.technical_document_families f ON f.id=v.family_id
  WHERE a.id=p_media_id AND a.deleted_at IS NULL;
  -- Unmapped or non-family media is closed by default; Phase 08.4 backfills all document originals.
  IF NOT FOUND OR v_family IS NULL OR v_kind='private_document' OR v_visibility IS DISTINCT FROM 'public_intended' THEN
    IF NOT FOUND OR v_family IS NULL OR v_kind='private_document' OR v_visibility='owner_only' THEN
      RETURN auth.uid() IS NOT NULL AND COALESCE(auth.jwt()->>'aal','aal1')='aal2' AND private.has_role('owner');
    END IF;
  END IF;
  IF auth.uid() IS NOT NULL AND COALESCE(auth.jwt()->>'aal','aal1')='aal2' THEN
    IF private.has_role('owner') THEN RETURN true; END IF;
    IF private.has_role('admin') THEN RETURN true; END IF;
    IF private.has_role('editor') AND private.phase084_can_read_family(v_family) THEN RETURN true; END IF;
  END IF;
  RETURN EXISTS(SELECT 1 FROM public.technical_document_families f
    JOIN public.technical_document_versions v ON v.family_id=f.id
    JOIN public.media_assets a ON a.id=v.media_asset_id
    JOIN public.listings l ON l.id=p_listing_id
    WHERE f.id=v_family AND f.access_classification='public_intended'
      AND a.is_public_approved AND a.review_status='approved' AND l.publication_status='published'
      AND l.deleted_at IS NULL AND a.deleted_at IS NULL AND a.media_kind='document');
END $$;
REVOKE ALL ON FUNCTION private.phase084_can_read_listing_document(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.phase084_can_read_listing_document(uuid,uuid) TO anon,authenticated;

DROP POLICY IF EXISTS phase084_listing_document_access_guard ON public.listing_documents;
CREATE POLICY phase084_listing_document_access_guard ON public.listing_documents AS RESTRICTIVE
  FOR SELECT TO anon,authenticated USING (private.phase084_can_read_listing_document(listing_id,media_id));
CREATE OR REPLACE FUNCTION private.phase084_family_metadata_version_bump() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF (OLD.classification,OLD.document_language,OLD.title_by_locale,OLD.description_by_locale,OLD.manufacturer_id,OLD.applicable_model,OLD.access_classification)
     IS DISTINCT FROM
     (NEW.classification,NEW.document_language,NEW.title_by_locale,NEW.description_by_locale,NEW.manufacturer_id,NEW.applicable_model,NEW.access_classification) THEN
    UPDATE public.machine_documents SET updated_at=now()
      WHERE document_family_id=NEW.id AND deleted_at IS NULL;
    UPDATE public.machines m SET row_version=row_version+1,updated_at=now()
      WHERE m.id IN (
        SELECT l.machine_id FROM public.listing_documents ld
          JOIN public.listings l ON l.id=ld.listing_id
          JOIN public.technical_document_versions v ON v.media_asset_id=ld.media_id
          WHERE v.family_id=NEW.id AND l.deleted_at IS NULL
      )
      AND NOT EXISTS(SELECT 1 FROM public.machine_documents md
        WHERE md.document_family_id=NEW.id AND md.machine_id=m.id AND md.deleted_at IS NULL);
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.phase084_classify_stale_document_recovery(p_asset_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_family uuid; v_version uuid; v_status text; v_created timestamptz; v_machine uuid;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
    RAISE EXCEPTION 'Owner or Administrator with verified MFA required' USING ERRCODE='42501'; END IF;
  SELECT v.family_id,v.id,a.processing_status,a.created_at,(a.source_provenance->>'entity_id')::uuid
    INTO v_family,v_version,v_status,v_created,v_machine
  FROM public.media_assets a JOIN public.technical_document_versions v ON v.media_asset_id=a.id
  WHERE a.id=p_asset_id AND a.media_kind IN ('document','private_document') AND a.variant_name='original' AND a.deleted_at IS NULL
  FOR UPDATE OF a,v;
  IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.machines WHERE id=v_machine AND deleted_at IS NULL AND publication_status='draft') THEN
    RAISE EXCEPTION 'draft document recovery record unavailable' USING ERRCODE='55000';
  END IF;
  IF EXISTS(SELECT 1 FROM public.technical_document_families WHERE id=v_family AND access_classification='owner_only')
    AND NOT private.has_role('owner') THEN RAISE EXCEPTION 'Owner-only document recovery access required' USING ERRCODE='42501'; END IF;
  IF v_created>now()-interval '15 minutes' OR v_status NOT IN ('queued','processing') THEN
    RAISE EXCEPTION 'document upload is not stale' USING ERRCODE='P0842'; END IF;
  IF EXISTS(SELECT 1 FROM public.machine_documents WHERE document_version_id=v_version AND deleted_at IS NULL)
    OR EXISTS(SELECT 1 FROM public.listing_documents WHERE media_id=p_asset_id) THEN
    RAISE EXCEPTION 'document version is already associated' USING ERRCODE='P0843'; END IF;
  UPDATE public.media_assets SET processing_status='failed',ingest_recovery_status='source_outcome_unknown' WHERE id=p_asset_id;
END $$;

CREATE OR REPLACE FUNCTION public.phase084_retire_incomplete_document(p_asset_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_family uuid; v_version uuid; v_visibility text; v_status text; v_recovery text;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
    RAISE EXCEPTION 'Owner or Administrator with verified MFA required' USING ERRCODE='42501'; END IF;
  SELECT v.family_id,v.id,f.access_classification,a.processing_status,a.ingest_recovery_status
    INTO v_family,v_version,v_visibility,v_status,v_recovery
  FROM public.media_assets a JOIN public.technical_document_versions v ON v.media_asset_id=a.id
  JOIN public.technical_document_families f ON f.id=v.family_id
  WHERE a.id=p_asset_id AND a.deleted_at IS NULL FOR UPDATE OF a,f,v;
  IF NOT FOUND THEN RAISE EXCEPTION 'document recovery record unavailable' USING ERRCODE='P0002'; END IF;
  IF v_visibility='owner_only' AND NOT private.has_role('owner') THEN RAISE EXCEPTION 'Owner-only document recovery access required' USING ERRCODE='42501'; END IF;
  IF v_status<>'failed' OR v_recovery NOT IN ('source_outcome_unknown','source_preserved','derivatives_incomplete') THEN
    RAISE EXCEPTION 'only confirmed incomplete documents may be retired' USING ERRCODE='55000'; END IF;
  IF EXISTS(SELECT 1 FROM public.machine_documents WHERE document_version_id=v_version AND deleted_at IS NULL)
    OR EXISTS(SELECT 1 FROM public.listing_documents WHERE media_id=p_asset_id) THEN
    RAISE EXCEPTION 'referenced document version cannot be retired' USING ERRCODE='23503'; END IF;
  UPDATE public.media_assets SET deleted_at=now(),deleted_by=auth.uid(),is_public_approved=false,review_status='rejected'
    WHERE id=p_asset_id;
END $$;

COMMIT;
