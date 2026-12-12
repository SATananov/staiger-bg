BEGIN;

-- Reusable logical document identities are separate from immutable file versions
-- and from machine associations. Existing media_assets/listing_documents rows
-- remain the authoritative originals and offering links.
CREATE TABLE public.technical_document_families (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  classification text NOT NULL CHECK (classification IN (
    'technical_datasheet','technical_drawing','manufacturer_catalog','operating_manual',
    'service_manual','safety_instructions','certificate','inspection_document','other_technical_documentation')),
  document_language text NOT NULL CHECK (document_language ~ '^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$'),
  title_by_locale jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(title_by_locale)='object'),
  description_by_locale jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(description_by_locale)='object'),
  manufacturer_id uuid REFERENCES public.manufacturers(id) ON DELETE RESTRICT,
  applicable_model text CHECK (applicable_model IS NULL OR length(applicable_model)<=160),
  access_classification text NOT NULL CHECK (access_classification IN ('public_intended','internal','owner_only')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE public.technical_document_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.technical_document_families(id) ON DELETE RESTRICT,
  media_asset_id uuid NOT NULL UNIQUE REFERENCES public.media_assets(id) ON DELETE RESTRICT,
  version_label text CHECK (version_label IS NULL OR length(version_label) BETWEEN 1 AND 80),
  supersedes_version_id uuid REFERENCES public.technical_document_versions(id) ON DELETE RESTRICT,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id,version_label)
);
CREATE INDEX technical_document_versions_family_idx ON public.technical_document_versions(family_id,created_at DESC,id DESC);

CREATE TABLE public.machine_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  machine_id uuid NOT NULL REFERENCES public.machines(id) ON DELETE RESTRICT,
  document_family_id uuid NOT NULL REFERENCES public.technical_document_families(id) ON DELETE RESTRICT,
  document_version_id uuid NOT NULL REFERENCES public.technical_document_versions(id) ON DELETE RESTRICT,
  sort_order integer NOT NULL CHECK (sort_order>=0),
  editor_manageable boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CHECK (machine_id IS NOT NULL)
);
CREATE UNIQUE INDEX machine_documents_active_family_idx ON public.machine_documents(machine_id,document_family_id) WHERE deleted_at IS NULL;
CREATE INDEX machine_documents_version_idx ON public.machine_documents(document_version_id) WHERE deleted_at IS NULL;

-- Backfill only logical metadata for existing document assets. No original file
-- or listing_documents association is copied, rewritten, or removed.
CREATE TEMP TABLE phase084_legacy_document_family_map ON COMMIT DROP AS
SELECT a.id AS media_asset_id,gen_random_uuid() AS family_id
FROM public.media_assets a
WHERE a.media_kind IN ('document','private_document') AND a.variant_name='original'
  AND NOT EXISTS (SELECT 1 FROM public.technical_document_versions v WHERE v.media_asset_id=a.id);

INSERT INTO public.technical_document_families(
  id,classification,document_language,access_classification,created_by,created_at,updated_at,deleted_at)
SELECT map.family_id,'other_technical_documentation','und',
  CASE WHEN a.media_kind='private_document' THEN 'owner_only'
       WHEN a.is_public_approved AND a.review_status='approved' THEN 'public_intended'
       ELSE 'internal' END,
  CASE WHEN a.source_provenance->>'uploaded_by' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    THEN (a.source_provenance->>'uploaded_by')::uuid ELSE NULL END,
  a.created_at,a.created_at,a.deleted_at
FROM public.media_assets a JOIN phase084_legacy_document_family_map map ON map.media_asset_id=a.id;

INSERT INTO public.technical_document_versions(family_id,media_asset_id,created_by,created_at)
SELECT f.id,a.id,f.created_by,a.created_at
FROM public.media_assets a
JOIN phase084_legacy_document_family_map map ON map.media_asset_id=a.id
JOIN public.technical_document_families f ON f.id=map.family_id;

ALTER TABLE public.technical_document_families ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technical_document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.machine_documents ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.technical_document_families,public.technical_document_versions,public.machine_documents TO authenticated;
REVOKE INSERT,UPDATE,DELETE ON public.technical_document_families,public.technical_document_versions,public.machine_documents FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.phase084_can_read_family(p_family_id uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_visibility text; v_creator uuid;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' THEN RETURN false; END IF;
  SELECT f.access_classification,f.created_by INTO v_visibility,v_creator
  FROM public.technical_document_families f WHERE f.id=p_family_id AND f.deleted_at IS NULL;
  IF NOT FOUND OR auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' THEN RETURN false; END IF;
  IF private.has_role('owner') THEN RETURN true; END IF;
  IF v_visibility='owner_only' THEN RETURN false; END IF;
  IF private.has_role('admin') THEN RETURN true; END IF;
  IF private.has_role('editor') THEN
    RETURN v_creator=auth.uid() OR EXISTS(
      SELECT 1 FROM public.machine_documents md JOIN public.machines m ON m.id=md.machine_id
      WHERE md.document_family_id=p_family_id AND md.deleted_at IS NULL AND md.editor_manageable
        AND m.deleted_at IS NULL AND m.publication_status='draft');
  END IF;
  RETURN false;
END $$;

CREATE OR REPLACE FUNCTION private.phase084_can_read_media_asset(
  p_asset_id uuid,p_media_kind text,p_public_approved boolean,p_review_status public.review_state)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_family uuid; v_visibility text;
BEGIN
  IF p_media_kind IN ('document','private_document')
    AND (auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2') THEN RETURN false; END IF;
  IF p_media_kind='private_document' AND NOT private.has_role('owner') THEN RETURN false; END IF;
  SELECT v.family_id,f.access_classification INTO v_family,v_visibility
  FROM public.technical_document_versions v JOIN public.technical_document_families f ON f.id=v.family_id
  WHERE v.media_asset_id=p_asset_id AND f.deleted_at IS NULL;
  IF NOT FOUND THEN RETURN true; END IF;
  IF private.has_role('owner') THEN RETURN true; END IF;
  IF v_visibility='owner_only' THEN RETURN false; END IF;
  IF private.has_role('admin') THEN RETURN true; END IF;
  IF private.has_role('editor') THEN RETURN private.phase084_can_read_family(v_family); END IF;
  RETURN v_visibility='public_intended' AND p_public_approved AND p_review_status='approved';
END $$;

CREATE POLICY phase084_family_staff_read ON public.technical_document_families
  FOR SELECT TO authenticated USING (private.phase084_can_read_family(id));
CREATE POLICY phase084_version_staff_read ON public.technical_document_versions
  FOR SELECT TO authenticated USING (private.phase084_can_read_family(family_id));
CREATE POLICY phase084_machine_document_staff_read ON public.machine_documents
  FOR SELECT TO authenticated USING (
    auth.uid() IS NOT NULL AND COALESCE(auth.jwt()->>'aal','aal1')='aal2' AND (private.has_role('owner') OR EXISTS (
      SELECT 1 FROM public.technical_document_families f JOIN public.machines m ON m.id=machine_documents.machine_id
      WHERE f.id=machine_documents.document_family_id AND f.deleted_at IS NULL
        AND f.access_classification<>'owner_only' AND m.deleted_at IS NULL
        AND (private.has_role('admin') OR (private.has_role('editor') AND m.publication_status='draft'
          AND (machine_documents.editor_manageable OR f.created_by=auth.uid())))
    )));
CREATE POLICY phase084_media_asset_access_guard ON public.media_assets AS RESTRICTIVE
  FOR SELECT TO anon,authenticated USING (private.phase084_can_read_media_asset(id,media_kind,is_public_approved,review_status));
CREATE POLICY phase084_listing_document_access_guard ON public.listing_documents AS RESTRICTIVE
  FOR SELECT TO anon,authenticated USING (
    (auth.uid() IS NOT NULL AND COALESCE(auth.jwt()->>'aal','aal1')='aal2' AND private.has_role('owner')) OR
    (NOT EXISTS (SELECT 1 FROM public.media_assets a WHERE a.id=listing_documents.media_id AND a.media_kind='private_document') AND
      NOT EXISTS (SELECT 1 FROM public.technical_document_versions v JOIN public.technical_document_families f ON f.id=v.family_id
      WHERE v.media_asset_id=listing_documents.media_id AND f.access_classification='owner_only') AND
      ((auth.uid() IS NOT NULL AND COALESCE(auth.jwt()->>'aal','aal1')='aal2' AND private.has_role('admin')) OR
       (auth.uid() IS NOT NULL AND COALESCE(auth.jwt()->>'aal','aal1')='aal2' AND private.has_role('editor') AND EXISTS (
        SELECT 1 FROM public.technical_document_versions v JOIN public.technical_document_families f ON f.id=v.family_id
        WHERE v.media_asset_id=listing_documents.media_id AND private.phase084_can_read_family(f.id))) OR
       NOT EXISTS (SELECT 1 FROM public.technical_document_versions v JOIN public.technical_document_families f ON f.id=v.family_id
         WHERE v.media_asset_id=listing_documents.media_id AND f.access_classification<>'public_intended')))
  );

CREATE OR REPLACE FUNCTION private.phase084_bump_machine_document_version() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v_machine uuid;
BEGIN
  IF TG_OP<>'INSERT' THEN v_machine:=OLD.machine_id; END IF;
  IF TG_OP<>'DELETE' THEN v_machine:=NEW.machine_id; END IF;
  UPDATE public.machines SET row_version=row_version+1,updated_at=now() WHERE id=v_machine;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.phase084_bump_machine_document_version() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER phase084_machine_document_aggregate_version AFTER INSERT OR UPDATE OR DELETE ON public.machine_documents
  FOR EACH ROW EXECUTE FUNCTION private.phase084_bump_machine_document_version();
CREATE TRIGGER phase084_machine_document_audit AFTER INSERT OR UPDATE OR DELETE ON public.machine_documents
  FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
CREATE TRIGGER phase084_document_family_audit AFTER INSERT OR UPDATE OR DELETE ON public.technical_document_families
  FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
CREATE TRIGGER phase084_document_version_audit AFTER INSERT OR UPDATE OR DELETE ON public.technical_document_versions
  FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
CREATE TRIGGER phase084_document_family_updated BEFORE UPDATE ON public.technical_document_families
  FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();

CREATE OR REPLACE FUNCTION private.phase084_family_metadata_version_bump() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF (OLD.classification,OLD.document_language,OLD.title_by_locale,OLD.description_by_locale,OLD.manufacturer_id,OLD.applicable_model,OLD.access_classification)
     IS DISTINCT FROM
     (NEW.classification,NEW.document_language,NEW.title_by_locale,NEW.description_by_locale,NEW.manufacturer_id,NEW.applicable_model,NEW.access_classification) THEN
    UPDATE public.machine_documents SET updated_at=now()
      WHERE document_family_id=NEW.id AND deleted_at IS NULL;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.phase084_family_metadata_version_bump() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER phase084_family_metadata_aggregate_version AFTER UPDATE ON public.technical_document_families
  FOR EACH ROW EXECUTE FUNCTION private.phase084_family_metadata_version_bump();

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

CREATE OR REPLACE FUNCTION public.phase084_set_document_ingest_status(p_asset_id uuid,p_processing text,p_recovery text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_family uuid; v_created text; v_old_processing text; v_old_recovery text;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501'; END IF;
  SELECT v.family_id,a.source_provenance->>'entity_id',a.processing_status,a.ingest_recovery_status
    INTO v_family,v_created,v_old_processing,v_old_recovery
  FROM public.media_assets a JOIN public.technical_document_versions v ON v.media_asset_id=a.id
  WHERE a.id=p_asset_id AND a.variant_name='original' AND a.deleted_at IS NULL FOR UPDATE OF a;
  IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.machines m WHERE m.id=v_created::uuid AND m.deleted_at IS NULL AND m.publication_status='draft') THEN
    RAISE EXCEPTION 'draft document recovery record unavailable' USING ERRCODE='55000';
  END IF;
  IF (private.has_role('admin') AND EXISTS(SELECT 1 FROM public.technical_document_families f WHERE f.id=v_family AND f.access_classification='owner_only'))
    OR (private.has_role('editor') AND NOT EXISTS(SELECT 1 FROM public.technical_document_families f WHERE f.id=v_family AND f.created_by=auth.uid() AND f.access_classification<>'owner_only')) THEN
    RAISE EXCEPTION 'document outside authorized recovery scope' USING ERRCODE='42501';
  END IF;
  IF p_processing NOT IN ('processing','review','failed') OR p_recovery NOT IN ('source_outcome_unknown','source_preserved','ready')
    OR NOT ((v_old_recovery='upload_pending' AND p_recovery IN ('source_outcome_unknown','source_preserved'))
      OR (v_old_recovery='source_outcome_unknown' AND p_recovery='source_preserved')
      OR (v_old_recovery='source_preserved' AND p_recovery='ready')
      OR v_old_recovery=p_recovery)
    OR NOT ((v_old_processing='queued' AND p_processing IN ('processing','failed','review'))
      OR (v_old_processing='processing' AND p_processing IN ('failed','review'))
      OR v_old_processing=p_processing) THEN
    RAISE EXCEPTION 'invalid document recovery transition' USING ERRCODE='23514';
  END IF;
  UPDATE public.media_assets SET processing_status=p_processing,ingest_recovery_status=p_recovery WHERE id=p_asset_id;
END $$;

CREATE OR REPLACE FUNCTION public.phase084_attach_machine_document(
  p_machine_id uuid,p_version_id uuid,p_expected_version bigint,p_editor_manageable boolean DEFAULT false
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_machine_version bigint; v_family uuid; v_visibility text; v_creator uuid; v_asset uuid; v_order integer; v_existing uuid;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501'; END IF;
  SELECT row_version INTO v_machine_version FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='draft' FOR UPDATE;
  IF NOT FOUND OR p_expected_version IS NULL OR p_expected_version<>v_machine_version THEN RAISE EXCEPTION 'stale version or draft machine unavailable' USING ERRCODE='40001'; END IF;
  SELECT v.family_id,f.access_classification,f.created_by,v.media_asset_id INTO v_family,v_visibility,v_creator,v_asset
  FROM public.technical_document_versions v JOIN public.technical_document_families f ON f.id=v.family_id
  JOIN public.media_assets a ON a.id=v.media_asset_id
  WHERE v.id=p_version_id AND f.deleted_at IS NULL AND a.deleted_at IS NULL AND a.processing_status IN ('review','ready')
    AND a.ingest_recovery_status='ready' AND a.review_status<>'rejected' FOR UPDATE OF f,a;
  IF NOT FOUND THEN RAISE EXCEPTION 'ready document version unavailable' USING ERRCODE='P0002'; END IF;
  IF v_visibility='owner_only' AND NOT private.has_role('owner') THEN RAISE EXCEPTION 'Owner-only document access required' USING ERRCODE='42501'; END IF;
  IF private.has_role('admin') AND v_visibility='owner_only' THEN RAISE EXCEPTION 'Administrator cannot associate Owner-only documents' USING ERRCODE='42501'; END IF;
  IF private.has_role('editor') AND (v_visibility='owner_only' OR v_creator IS DISTINCT FROM auth.uid()) THEN RAISE EXCEPTION 'Editor may associate only their own permitted draft documents' USING ERRCODE='42501'; END IF;
  IF private.has_role('editor') AND p_editor_manageable THEN RAISE EXCEPTION 'Editor cannot grant document permissions' USING ERRCODE='42501'; END IF;
  IF EXISTS(SELECT 1 FROM public.machine_documents md WHERE md.machine_id=p_machine_id AND md.document_family_id=v_family AND md.deleted_at IS NULL) THEN
    UPDATE public.machine_documents SET document_version_id=p_version_id,
      editor_manageable=CASE WHEN private.has_role('editor') THEN true ELSE editor_manageable OR p_editor_manageable END,
      updated_at=now() WHERE machine_id=p_machine_id AND document_family_id=v_family AND deleted_at IS NULL;
  ELSE
    SELECT count(*)::integer INTO v_order FROM public.machine_documents WHERE machine_id=p_machine_id AND deleted_at IS NULL;
    IF v_order>=200 THEN RAISE EXCEPTION 'machine document association limit of 200 reached' USING ERRCODE='54000'; END IF;
    SELECT COALESCE(max(sort_order),-1)+1 INTO v_order FROM public.machine_documents WHERE machine_id=p_machine_id AND deleted_at IS NULL;
    SELECT id INTO v_existing FROM public.machine_documents WHERE machine_id=p_machine_id AND document_family_id=v_family AND deleted_at IS NOT NULL ORDER BY updated_at DESC LIMIT 1;
    IF v_existing IS NULL THEN
      INSERT INTO public.machine_documents(machine_id,document_family_id,document_version_id,sort_order,editor_manageable,created_by)
      VALUES(p_machine_id,v_family,p_version_id,v_order,private.has_role('editor') OR p_editor_manageable,auth.uid());
    ELSE
      UPDATE public.machine_documents SET document_version_id=p_version_id,sort_order=v_order,editor_manageable=private.has_role('editor') OR p_editor_manageable,
        deleted_at=NULL,deleted_by=NULL,created_by=COALESCE(created_by,auth.uid()),updated_at=now() WHERE id=v_existing;
    END IF;
  END IF;
END $$;

-- Offering associations reuse the same versioned asset identity; no copy of
-- the original file or parallel Storage location is created.
CREATE OR REPLACE FUNCTION public.phase084_attach_listing_document(
  p_machine_id uuid,p_listing_id uuid,p_version_id uuid,p_expected_version bigint
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_row_version bigint; v_family uuid; v_visibility text; v_creator uuid; v_asset uuid;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN
    RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501'; END IF;
  SELECT row_version INTO v_row_version FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='draft' FOR UPDATE;
  IF NOT FOUND OR p_expected_version IS NULL OR p_expected_version<>v_row_version THEN RAISE EXCEPTION 'stale version or draft machine unavailable' USING ERRCODE='40001'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.listings WHERE id=p_listing_id AND machine_id=p_machine_id AND deleted_at IS NULL AND publication_status='draft') THEN
    RAISE EXCEPTION 'draft offering unavailable' USING ERRCODE='55000'; END IF;
  SELECT f.id,f.access_classification,f.created_by,v.media_asset_id INTO v_family,v_visibility,v_creator,v_asset
  FROM public.technical_document_versions v JOIN public.technical_document_families f ON f.id=v.family_id
  JOIN public.media_assets a ON a.id=v.media_asset_id
  WHERE v.id=p_version_id AND f.deleted_at IS NULL AND a.deleted_at IS NULL AND a.processing_status IN ('review','ready')
    AND a.ingest_recovery_status='ready' AND a.review_status<>'rejected' FOR UPDATE OF f,a;
  IF NOT FOUND THEN RAISE EXCEPTION 'ready document version unavailable' USING ERRCODE='P0002'; END IF;
  IF v_visibility='owner_only' AND NOT private.has_role('owner') THEN RAISE EXCEPTION 'Owner-only document access required' USING ERRCODE='42501'; END IF;
  IF private.has_role('editor') AND v_creator IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Editor may associate only their own documents' USING ERRCODE='42501'; END IF;
  INSERT INTO public.listing_documents(listing_id,media_id,document_role) VALUES(p_listing_id,v_asset,'technical')
    ON CONFLICT(listing_id,media_id) DO NOTHING;
END $$;

CREATE OR REPLACE FUNCTION public.phase084_remove_machine_document(p_machine_id uuid,p_family_id uuid,p_expected_version bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_version bigint; v_visibility text; v_creator uuid; v_manageable boolean;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501'; END IF;
  SELECT row_version INTO v_version FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='draft' FOR UPDATE;
  IF NOT FOUND OR p_expected_version IS NULL OR p_expected_version<>v_version THEN RAISE EXCEPTION 'stale version or draft machine unavailable' USING ERRCODE='40001'; END IF;
  SELECT f.access_classification,f.created_by,md.editor_manageable INTO v_visibility,v_creator,v_manageable
  FROM public.machine_documents md JOIN public.technical_document_families f ON f.id=md.document_family_id
  WHERE md.machine_id=p_machine_id AND md.document_family_id=p_family_id AND md.deleted_at IS NULL AND f.deleted_at IS NULL FOR UPDATE OF md,f;
  IF NOT FOUND THEN RAISE EXCEPTION 'document association unavailable' USING ERRCODE='P0002'; END IF;
  IF v_visibility='owner_only' AND NOT private.has_role('owner') THEN RAISE EXCEPTION 'Owner-only document access required' USING ERRCODE='42501'; END IF;
  IF private.has_role('admin') AND v_visibility='owner_only' THEN RAISE EXCEPTION 'Administrator cannot remove Owner-only document associations' USING ERRCODE='42501'; END IF;
  IF private.has_role('editor') AND (v_visibility='owner_only' OR NOT (v_manageable OR v_creator=auth.uid())) THEN RAISE EXCEPTION 'Editor cannot remove this document association' USING ERRCODE='42501'; END IF;
  UPDATE public.machine_documents SET deleted_at=now(),deleted_by=auth.uid(),updated_at=now()
    WHERE machine_id=p_machine_id AND document_family_id=p_family_id AND deleted_at IS NULL;
END $$;

CREATE OR REPLACE FUNCTION public.phase084_reorder_machine_documents(p_machine_id uuid,p_version_ids uuid[],p_expected_version bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_version bigint; v_count integer; v_own_count integer;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501'; END IF;
  IF p_version_ids IS NULL OR cardinality(p_version_ids)>200 OR cardinality(p_version_ids)<>(SELECT count(DISTINCT x) FROM unnest(p_version_ids) x) THEN RAISE EXCEPTION 'invalid document order list' USING ERRCODE='22023'; END IF;
  SELECT row_version INTO v_version FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='draft' FOR UPDATE;
  IF NOT FOUND OR p_expected_version IS NULL OR p_expected_version<>v_version THEN RAISE EXCEPTION 'stale version or draft machine unavailable' USING ERRCODE='40001'; END IF;
  IF private.has_role('editor') AND NOT private.has_role('owner') AND NOT private.has_role('admin') THEN
    SELECT count(*)::integer INTO v_own_count FROM public.machine_documents md JOIN public.technical_document_families f ON f.id=md.document_family_id
      WHERE md.machine_id=p_machine_id AND md.deleted_at IS NULL AND f.access_classification<>'owner_only'
        AND (md.editor_manageable OR f.created_by=auth.uid());
    IF v_own_count<>cardinality(p_version_ids) OR EXISTS(SELECT unnest(p_version_ids) EXCEPT
      SELECT md.document_version_id FROM public.machine_documents md JOIN public.technical_document_families f ON f.id=md.document_family_id
      WHERE md.machine_id=p_machine_id AND md.deleted_at IS NULL AND f.access_classification<>'owner_only'
        AND (md.editor_manageable OR f.created_by=auth.uid())) THEN RAISE EXCEPTION 'Editor order must contain only permitted documents exactly once' USING ERRCODE='42501'; END IF;
    WITH slots AS (SELECT document_version_id,(row_number() OVER(ORDER BY sort_order,document_version_id)-1)::integer AS pos
      FROM public.machine_documents md JOIN public.technical_document_families f ON f.id=md.document_family_id
      WHERE md.machine_id=p_machine_id AND md.deleted_at IS NULL AND f.access_classification<>'owner_only'
        AND (md.editor_manageable OR f.created_by=auth.uid())),
    requested AS (SELECT value AS document_version_id,(ordinality-1)::integer AS pos FROM unnest(p_version_ids) WITH ORDINALITY AS x(value,ordinality))
    UPDATE public.machine_documents md SET sort_order=slots.pos,updated_at=now()
      FROM requested r JOIN slots USING(pos) WHERE md.machine_id=p_machine_id AND md.document_version_id=r.document_version_id
        AND md.deleted_at IS NULL AND md.sort_order<>slots.pos;
  ELSE
    SELECT count(*)::integer INTO v_count FROM public.machine_documents WHERE machine_id=p_machine_id AND deleted_at IS NULL;
    IF v_count<>cardinality(p_version_ids) OR EXISTS(SELECT document_version_id FROM public.machine_documents WHERE machine_id=p_machine_id AND deleted_at IS NULL EXCEPT SELECT unnest(p_version_ids))
      OR EXISTS(SELECT unnest(p_version_ids) EXCEPT SELECT document_version_id FROM public.machine_documents WHERE machine_id=p_machine_id AND deleted_at IS NULL) THEN
      RAISE EXCEPTION 'Document order must include every active association exactly once' USING ERRCODE='23514';
    END IF;
    WITH ordered AS (SELECT value AS document_version_id,(ordinality-1)::integer AS pos FROM unnest(p_version_ids) WITH ORDINALITY AS x(value,ordinality))
    UPDATE public.machine_documents md SET sort_order=ordered.pos,updated_at=now() FROM ordered
      WHERE md.machine_id=p_machine_id AND md.document_version_id=ordered.document_version_id AND md.deleted_at IS NULL AND md.sort_order<>ordered.pos;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.phase084_update_document_metadata(
  p_machine_id uuid,p_family_id uuid,p_expected_version bigint,p_metadata jsonb
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_version bigint; v_visibility text; v_creator uuid; v_classification text; v_language text;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501'; END IF;
  IF jsonb_typeof(p_metadata)<>'object' OR jsonb_typeof(p_metadata->'title_by_locale')<>'object' OR jsonb_typeof(p_metadata->'description_by_locale')<>'object' THEN RAISE EXCEPTION 'invalid document metadata' USING ERRCODE='22023'; END IF;
  PERFORM 1 FROM public.machines m WHERE m.id IN (
    SELECT DISTINCT md.machine_id FROM public.machine_documents md WHERE md.document_family_id=p_family_id AND md.deleted_at IS NULL
    UNION SELECT p_machine_id) ORDER BY m.id FOR UPDATE;
  SELECT row_version INTO v_version FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='draft';
  IF NOT FOUND OR v_version<>p_expected_version THEN RAISE EXCEPTION 'stale version or draft machine unavailable' USING ERRCODE='40001'; END IF;
  IF EXISTS(SELECT 1 FROM public.machine_documents md JOIN public.machines m ON m.id=md.machine_id
    WHERE md.document_family_id=p_family_id AND md.deleted_at IS NULL AND m.publication_status='published') THEN
    RAISE EXCEPTION 'published document content requires an approved revision' USING ERRCODE='55000';
  END IF;
  SELECT f.access_classification,f.created_by INTO v_visibility,v_creator FROM public.technical_document_families f
    JOIN public.machine_documents md ON md.document_family_id=f.id AND md.machine_id=p_machine_id AND md.deleted_at IS NULL
    WHERE f.id=p_family_id AND f.deleted_at IS NULL FOR UPDATE OF f,md;
  IF NOT FOUND THEN RAISE EXCEPTION 'document association unavailable' USING ERRCODE='P0002'; END IF;
  IF v_visibility='owner_only' AND NOT private.has_role('owner') THEN RAISE EXCEPTION 'Owner-only document access required' USING ERRCODE='42501'; END IF;
  IF private.has_role('admin') AND v_visibility='owner_only' THEN RAISE EXCEPTION 'Administrator cannot edit Owner-only document metadata' USING ERRCODE='42501'; END IF;
  IF private.has_role('editor') AND v_creator IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Editor cannot edit this document metadata' USING ERRCODE='42501'; END IF;
  v_classification:=p_metadata->>'classification';v_language:=p_metadata->>'document_language';
  IF v_classification NOT IN ('technical_datasheet','technical_drawing','manufacturer_catalog','operating_manual','service_manual','safety_instructions','certificate','inspection_document','other_technical_documentation')
    OR v_language !~ '^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$' OR length(v_language)>35
    OR length(COALESCE(p_metadata->>'applicable_model',''))>160
    OR EXISTS(SELECT 1 FROM jsonb_each_text(p_metadata->'title_by_locale') WHERE key NOT IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') OR length(value)>200)
    OR EXISTS(SELECT 1 FROM jsonb_each_text(p_metadata->'description_by_locale') WHERE key NOT IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') OR length(value)>3000) THEN
    RAISE EXCEPTION 'invalid document metadata values' USING ERRCODE='23514';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM jsonb_each_text(p_metadata->'title_by_locale') WHERE key IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') AND length(btrim(value))>0) THEN
    RAISE EXCEPTION 'at least one localized document title is required' USING ERRCODE='23514';
  END IF;
  IF p_metadata ? 'access_classification' AND p_metadata->>'access_classification' IS DISTINCT FROM v_visibility THEN
    IF NOT private.has_role('owner') OR p_metadata->>'access_classification' NOT IN ('public_intended','internal','owner_only') THEN RAISE EXCEPTION 'only Owner may change document access classification' USING ERRCODE='42501'; END IF;
    UPDATE public.technical_document_families SET access_classification=p_metadata->>'access_classification' WHERE id=p_family_id;
  END IF;
  UPDATE public.technical_document_families SET classification=v_classification,document_language=v_language,
    title_by_locale=p_metadata->'title_by_locale',description_by_locale=p_metadata->'description_by_locale',
    manufacturer_id=NULLIF(p_metadata->>'manufacturer_id','')::uuid,applicable_model=NULLIF(p_metadata->>'applicable_model','')
    WHERE id=p_family_id;
END $$;

CREATE OR REPLACE FUNCTION public.phase084_machine_documents(p_machine_id uuid)
RETURNS SETOF jsonb LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor'))
    OR NOT EXISTS(SELECT 1 FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL) THEN RAISE EXCEPTION 'verified machine document access required' USING ERRCODE='42501'; END IF;
  RETURN QUERY SELECT jsonb_build_object(
    'association_id',md.id,'family_id',f.id,'version_id',v.id,'asset_id',a.id,'sort_order',md.sort_order,
    'editor_manageable',md.editor_manageable,'classification',f.classification,'document_language',f.document_language,
    'title_by_locale',f.title_by_locale,'description_by_locale',f.description_by_locale,'manufacturer_id',f.manufacturer_id,
    'manufacturer_name',man.name,'applicable_model',f.applicable_model,'access_classification',f.access_classification,
    'version_label',v.version_label,'supersedes_version_id',v.supersedes_version_id,
    'versions',(SELECT jsonb_agg(jsonb_build_object('id',v2.id,'version_label',v2.version_label,'created_at',v2.created_at,
      'original_filename',a2.original_filename,'sha256',a2.sha256,'byte_size',a2.byte_size,'processing_status',a2.processing_status)
      ORDER BY v2.created_at DESC,v2.id DESC) FROM public.technical_document_versions v2
      JOIN public.media_assets a2 ON a2.id=v2.media_asset_id WHERE v2.family_id=f.id AND a2.deleted_at IS NULL),
    'original_filename',a.original_filename,'sha256',a.sha256,'byte_size',a.byte_size,'processing_status',a.processing_status,
    'ingest_recovery_status',a.ingest_recovery_status,'can_manage',private.has_role('owner') OR private.has_role('admin') OR
      (private.has_role('editor') AND m.publication_status='draft' AND (md.editor_manageable OR f.created_by=auth.uid())))
  FROM public.machine_documents md JOIN public.machines m ON m.id=md.machine_id
  JOIN public.technical_document_families f ON f.id=md.document_family_id
  JOIN public.technical_document_versions v ON v.id=md.document_version_id
  JOIN public.media_assets a ON a.id=v.media_asset_id
  LEFT JOIN public.manufacturers man ON man.id=f.manufacturer_id
  WHERE md.machine_id=p_machine_id AND md.deleted_at IS NULL AND f.deleted_at IS NULL AND a.deleted_at IS NULL
    AND (private.has_role('owner') OR (f.access_classification<>'owner_only' AND
      (private.has_role('admin') OR (private.has_role('editor') AND m.publication_status='draft' AND (md.editor_manageable OR f.created_by=auth.uid())))))
  ORDER BY md.sort_order,md.id;
END $$;

CREATE OR REPLACE FUNCTION public.phase084_available_machine_documents(p_machine_id uuid)
RETURNS SETOF jsonb LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor'))
    OR NOT EXISTS(SELECT 1 FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='draft') THEN RAISE EXCEPTION 'verified draft document access required' USING ERRCODE='42501'; END IF;
  RETURN QUERY SELECT jsonb_build_object('family_id',f.id,'version_id',v.id,'asset_id',a.id,'classification',f.classification,
    'document_language',f.document_language,'title_by_locale',f.title_by_locale,'description_by_locale',f.description_by_locale,
    'manufacturer_name',man.name,'applicable_model',f.applicable_model,'access_classification',f.access_classification,
    'version_label',v.version_label,'original_filename',a.original_filename,'sha256',a.sha256,'byte_size',a.byte_size,
    'processing_status',a.processing_status,'can_grant_editor',private.has_role('owner') OR private.has_role('admin'))
  FROM public.technical_document_versions v JOIN public.technical_document_families f ON f.id=v.family_id
  JOIN public.media_assets a ON a.id=v.media_asset_id LEFT JOIN public.manufacturers man ON man.id=f.manufacturer_id
  WHERE f.deleted_at IS NULL AND a.deleted_at IS NULL AND a.processing_status IN ('review','ready') AND a.ingest_recovery_status='ready'
    AND (private.has_role('owner') OR (f.access_classification<>'owner_only' AND
      (private.has_role('admin') OR (private.has_role('editor') AND f.created_by=auth.uid()))))
    AND NOT EXISTS(SELECT 1 FROM public.machine_documents md WHERE md.machine_id=p_machine_id AND md.document_family_id=f.id AND md.deleted_at IS NULL)
  ORDER BY f.updated_at DESC,v.created_at DESC;
END $$;

CREATE OR REPLACE FUNCTION public.phase084_machine_document_recoveries(p_machine_id uuid)
RETURNS SETOF jsonb LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin'))
    OR NOT EXISTS(SELECT 1 FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='draft') THEN
    RAISE EXCEPTION 'Owner or Administrator recovery access to a draft is required' USING ERRCODE='42501';
  END IF;
  RETURN QUERY SELECT jsonb_build_object('asset_id',a.id,'family_id',f.id,'version_id',v.id,
    'original_filename',a.original_filename,'byte_size',a.byte_size,'processing_status',a.processing_status,
    'ingest_recovery_status',a.ingest_recovery_status,'created_at',a.created_at,'access_classification',f.access_classification)
  FROM public.media_assets a JOIN public.technical_document_versions v ON v.media_asset_id=a.id
  JOIN public.technical_document_families f ON f.id=v.family_id
  WHERE a.deleted_at IS NULL AND f.deleted_at IS NULL AND a.ingest_recovery_status<>'ready'
    AND a.source_provenance->>'entity_id'=p_machine_id::text
    AND (private.has_role('owner') OR f.access_classification<>'owner_only')
  ORDER BY a.created_at,a.id;
END $$;

CREATE OR REPLACE FUNCTION public.phase084_authorized_document_object(p_machine_id uuid,p_version_id uuid)
RETURNS TABLE(asset_id uuid,bucket_id text,object_key text,mime_type text,original_filename text,sha256 text)
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501'; END IF;
  RETURN QUERY SELECT a.id,a.storage_bucket,a.storage_key,a.mime_type,a.original_filename,a.sha256::text
  FROM public.machine_documents md JOIN public.machines m ON m.id=md.machine_id
  JOIN public.technical_document_families f ON f.id=md.document_family_id
  JOIN public.technical_document_versions v ON v.id=md.document_version_id
  JOIN public.media_assets a ON a.id=v.media_asset_id
  WHERE md.machine_id=p_machine_id AND v.id=p_version_id AND md.deleted_at IS NULL AND f.deleted_at IS NULL AND a.deleted_at IS NULL
    AND a.variant_name='original' AND a.mime_type='application/pdf' AND a.ingest_recovery_status='ready'
    AND a.storage_bucket=CASE WHEN f.access_classification='owner_only' THEN 'private-documents' ELSE 'machine-documents' END
    AND (private.has_role('owner') OR (f.access_classification<>'owner_only' AND
      (private.has_role('admin') OR (private.has_role('editor') AND m.publication_status='draft' AND (md.editor_manageable OR f.created_by=auth.uid())))));
  IF NOT FOUND THEN RAISE EXCEPTION 'authorized document not found' USING ERRCODE='P0002'; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.phase084_authorized_listing_document_object(p_machine_id uuid,p_listing_id uuid,p_version_id uuid)
RETURNS TABLE(asset_id uuid,bucket_id text,object_key text,mime_type text,original_filename text,sha256 text)
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501'; END IF;
  RETURN QUERY SELECT a.id,a.storage_bucket,a.storage_key,a.mime_type,a.original_filename,a.sha256::text
  FROM public.listings l JOIN public.machines m ON m.id=l.machine_id
  JOIN public.listing_documents ld ON ld.listing_id=l.id
  JOIN public.technical_document_versions v ON v.media_asset_id=ld.media_id
  JOIN public.technical_document_families f ON f.id=v.family_id JOIN public.media_assets a ON a.id=v.media_asset_id
  WHERE l.id=p_listing_id AND l.machine_id=p_machine_id AND v.id=p_version_id AND l.deleted_at IS NULL
    AND m.deleted_at IS NULL AND f.deleted_at IS NULL AND a.deleted_at IS NULL AND a.variant_name='original'
    AND a.mime_type='application/pdf' AND a.ingest_recovery_status='ready'
    AND a.storage_bucket=CASE WHEN f.access_classification='owner_only' THEN 'private-documents' ELSE 'machine-documents' END
    AND (private.has_role('owner') OR (f.access_classification<>'owner_only' AND
      (private.has_role('admin') OR (private.has_role('editor') AND m.publication_status='draft'
        AND l.publication_status='draft' AND f.created_by=auth.uid()))));
  IF NOT FOUND THEN RAISE EXCEPTION 'authorized offering document not found' USING ERRCODE='P0002'; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.phase084_classify_stale_document_recovery(p_asset_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_family uuid; v_status text; v_created timestamptz; v_machine uuid;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
    RAISE EXCEPTION 'Owner or Administrator with verified MFA required' USING ERRCODE='42501'; END IF;
  SELECT v.family_id,a.processing_status,a.created_at,(a.source_provenance->>'entity_id')::uuid INTO v_family,v_status,v_created,v_machine
  FROM public.media_assets a JOIN public.technical_document_versions v ON v.media_asset_id=a.id
  WHERE a.id=p_asset_id AND a.media_kind IN ('document','private_document') AND a.variant_name='original' AND a.deleted_at IS NULL FOR UPDATE OF a;
  IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.machines WHERE id=v_machine AND deleted_at IS NULL AND publication_status='draft') THEN RAISE EXCEPTION 'draft document recovery record unavailable' USING ERRCODE='55000'; END IF;
  IF EXISTS(SELECT 1 FROM public.technical_document_families WHERE id=v_family AND access_classification='owner_only') AND NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'Owner-only document recovery access required' USING ERRCODE='42501'; END IF;
  IF v_created>now()-interval '15 minutes' OR v_status NOT IN ('queued','processing') THEN RAISE EXCEPTION 'document upload is not stale' USING ERRCODE='P0842'; END IF;
  IF EXISTS(SELECT 1 FROM public.machine_documents WHERE document_version_id IN (SELECT id FROM public.technical_document_versions WHERE family_id=v_family))
    OR EXISTS(SELECT 1 FROM public.listing_documents WHERE media_id=p_asset_id) THEN RAISE EXCEPTION 'associated document cannot be classified as incomplete' USING ERRCODE='P0843'; END IF;
  UPDATE public.media_assets SET processing_status='failed',ingest_recovery_status='source_outcome_unknown' WHERE id=p_asset_id;
END $$;

CREATE OR REPLACE FUNCTION public.phase084_retire_incomplete_document(p_asset_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_family uuid; v_visibility text; v_status text; v_recovery text;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN RAISE EXCEPTION 'Owner or Administrator with verified MFA required' USING ERRCODE='42501'; END IF;
  SELECT v.family_id,f.access_classification,a.processing_status,a.ingest_recovery_status INTO v_family,v_visibility,v_status,v_recovery
  FROM public.media_assets a JOIN public.technical_document_versions v ON v.media_asset_id=a.id
  JOIN public.technical_document_families f ON f.id=v.family_id WHERE a.id=p_asset_id AND a.deleted_at IS NULL FOR UPDATE OF a,f;
  IF NOT FOUND THEN RAISE EXCEPTION 'document recovery record unavailable' USING ERRCODE='P0002'; END IF;
  IF v_visibility='owner_only' AND NOT private.has_role('owner') THEN RAISE EXCEPTION 'Owner-only document recovery access required' USING ERRCODE='42501'; END IF;
  IF v_status<>'failed' OR v_recovery NOT IN ('source_outcome_unknown','source_preserved','derivatives_incomplete') THEN RAISE EXCEPTION 'only confirmed incomplete documents may be retired' USING ERRCODE='55000'; END IF;
  IF EXISTS(SELECT 1 FROM public.machine_documents WHERE document_version_id IN (SELECT id FROM public.technical_document_versions WHERE family_id=v_family))
    OR EXISTS(SELECT 1 FROM public.listing_documents WHERE media_id=p_asset_id) THEN RAISE EXCEPTION 'referenced document cannot be retired' USING ERRCODE='23503'; END IF;
  UPDATE public.media_assets SET deleted_at=now(),deleted_by=auth.uid(),is_public_approved=false,review_status='rejected' WHERE id=p_asset_id;
END $$;

REVOKE ALL ON FUNCTION private.phase084_can_read_family(uuid),private.phase084_can_read_media_asset(uuid,text,boolean,public.review_state) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.phase084_can_read_family(uuid),private.phase084_can_read_media_asset(uuid,text,boolean,public.review_state) TO anon,authenticated;
REVOKE ALL ON FUNCTION private.phase084_family_metadata_version_bump(),private.phase084_bump_machine_document_version() FROM PUBLIC,anon,authenticated;

REVOKE ALL ON FUNCTION public.phase084_register_document_asset(uuid,jsonb,jsonb,uuid),public.phase084_set_document_ingest_status(uuid,text,text),
  public.phase084_attach_machine_document(uuid,uuid,bigint,boolean),public.phase084_attach_listing_document(uuid,uuid,uuid,bigint),public.phase084_remove_machine_document(uuid,uuid,bigint),
  public.phase084_reorder_machine_documents(uuid,uuid[],bigint),public.phase084_update_document_metadata(uuid,uuid,bigint,jsonb),
  public.phase084_machine_documents(uuid),public.phase084_available_machine_documents(uuid),public.phase084_machine_document_recoveries(uuid),public.phase084_authorized_document_object(uuid,uuid),public.phase084_authorized_listing_document_object(uuid,uuid,uuid),
  public.phase084_classify_stale_document_recovery(uuid),public.phase084_retire_incomplete_document(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.phase084_register_document_asset(uuid,jsonb,jsonb,uuid),public.phase084_set_document_ingest_status(uuid,text,text),
  public.phase084_attach_machine_document(uuid,uuid,bigint,boolean),public.phase084_attach_listing_document(uuid,uuid,uuid,bigint),public.phase084_remove_machine_document(uuid,uuid,bigint),
  public.phase084_reorder_machine_documents(uuid,uuid[],bigint),public.phase084_update_document_metadata(uuid,uuid,bigint,jsonb),
  public.phase084_machine_documents(uuid),public.phase084_available_machine_documents(uuid),public.phase084_machine_document_recoveries(uuid),public.phase084_authorized_document_object(uuid,uuid),public.phase084_authorized_listing_document_object(uuid,uuid,uuid),
  public.phase084_classify_stale_document_recovery(uuid),public.phase084_retire_incomplete_document(uuid) TO authenticated;

COMMIT;
