BEGIN;

-- Phase 08.5 central document library extensions. Originals remain media_assets;
-- versions and existing machine/listing associations remain authoritative.
ALTER TABLE public.technical_document_families ADD COLUMN row_version bigint NOT NULL DEFAULT 1 CHECK(row_version>0);
ALTER TABLE public.listing_documents ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE public.listing_documents ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.listing_documents ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS listing_documents_active_media_idx ON public.listing_documents(media_id) WHERE deleted_at IS NULL;

CREATE TABLE public.technical_document_categories(
  family_id uuid NOT NULL REFERENCES public.technical_document_families(id) ON DELETE RESTRICT,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  PRIMARY KEY(family_id,category_id)
);
CREATE INDEX technical_document_categories_active_idx ON public.technical_document_categories(category_id,family_id) WHERE deleted_at IS NULL;
ALTER TABLE public.technical_document_categories ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.technical_document_categories TO authenticated;
REVOKE INSERT,UPDATE,DELETE ON public.technical_document_categories FROM PUBLIC,anon,authenticated;
CREATE POLICY phase085_document_category_read ON public.technical_document_categories FOR SELECT TO authenticated
  USING(private.phase084_can_read_family(family_id));
CREATE OR REPLACE FUNCTION private.phase085_audit_document_category() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_family uuid; v_category uuid; v_old jsonb; v_new jsonb; v_changed jsonb;
BEGIN
 IF TG_OP='DELETE' THEN v_family:=OLD.family_id;v_category:=OLD.category_id;v_old:=to_jsonb(OLD);
 ELSE v_family:=NEW.family_id;v_category:=NEW.category_id;v_new:=to_jsonb(NEW);IF TG_OP='UPDATE' THEN v_old:=to_jsonb(OLD);END IF;END IF;
 IF TG_OP='UPDATE' THEN SELECT COALESCE(jsonb_agg(k ORDER BY k),'[]'::jsonb) INTO v_changed FROM (SELECT key k FROM jsonb_object_keys(v_old||v_new) keys(key) WHERE v_old->key IS DISTINCT FROM v_new->key) d;ELSE v_changed:='[]'::jsonb;END IF;
 INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES(auth.uid(),lower(TG_OP),'public.technical_document_categories',v_family,jsonb_build_object('family_id',v_family,'category_id',v_category,'changed_columns',v_changed,'transaction_id',txid_current()));
 IF TG_OP='DELETE' THEN RETURN OLD;ELSE RETURN NEW;END IF;
END $$;
REVOKE ALL ON FUNCTION private.phase085_audit_document_category() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER phase085_document_category_audit AFTER INSERT OR UPDATE OR DELETE ON public.technical_document_categories
  FOR EACH ROW EXECUTE FUNCTION private.phase085_audit_document_category();

-- Family update concurrency token is advanced on every metadata or version change.
CREATE OR REPLACE FUNCTION private.phase085_family_version() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF NEW.row_version=OLD.row_version THEN
    IF (to_jsonb(NEW)-'row_version') IS DISTINCT FROM (to_jsonb(OLD)-'row_version') THEN NEW.row_version:=OLD.row_version+1;
    ELSE NEW.row_version:=OLD.row_version; END IF;
  ELSIF NEW.row_version<>OLD.row_version+1 THEN NEW.row_version:=OLD.row_version+1;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.phase085_family_version() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER phase085_family_version BEFORE UPDATE ON public.technical_document_families
  FOR EACH ROW EXECUTE FUNCTION private.phase085_family_version();

CREATE OR REPLACE FUNCTION private.phase084_can_read_family(p_family_id uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_visibility text; v_creator uuid;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' THEN RETURN false; END IF;
  SELECT access_classification,created_by INTO v_visibility,v_creator FROM public.technical_document_families WHERE id=p_family_id;
  IF NOT FOUND THEN RETURN false; END IF;
  IF private.has_role('owner') THEN RETURN true; END IF;
  IF v_visibility='owner_only' THEN RETURN false; END IF;
  IF private.has_role('admin') THEN RETURN true; END IF;
  IF private.has_role('editor') THEN RETURN v_creator=auth.uid() OR EXISTS(
    SELECT 1 FROM public.machine_documents md JOIN public.machines m ON m.id=md.machine_id
     WHERE md.document_family_id=p_family_id AND md.deleted_at IS NULL AND md.editor_manageable
       AND m.deleted_at IS NULL AND m.publication_status='draft'); END IF;
  RETURN false;
END $$;
REVOKE ALL ON FUNCTION private.phase084_can_read_family(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.phase084_can_read_family(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION private.phase085_can_manage_family(p_family_id uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_visibility text; v_creator uuid; v_deleted timestamptz;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' THEN RETURN false; END IF;
 SELECT access_classification,created_by,deleted_at INTO v_visibility,v_creator,v_deleted FROM public.technical_document_families WHERE id=p_family_id;
 IF NOT FOUND OR v_deleted IS NOT NULL THEN RETURN false; END IF;
 IF private.has_role('owner') THEN RETURN true; END IF;
 IF v_visibility='owner_only' THEN RETURN false; END IF;
 IF private.has_role('admin') THEN RETURN true; END IF;
 RETURN private.has_role('editor') AND v_creator=auth.uid()
   AND NOT EXISTS(SELECT 1 FROM public.machine_documents md JOIN public.machines m ON m.id=md.machine_id
      WHERE md.document_family_id=p_family_id AND md.deleted_at IS NULL AND m.publication_status='published')
   AND NOT EXISTS(SELECT 1 FROM public.listing_documents ld JOIN public.listings l ON l.id=ld.listing_id
      JOIN public.technical_document_versions v ON v.media_asset_id=ld.media_id
      WHERE v.family_id=p_family_id AND ld.deleted_at IS NULL AND l.publication_status='published');
END $$;
REVOKE ALL ON FUNCTION private.phase085_can_manage_family(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.phase085_register_library_document(p_asset jsonb,p_metadata jsonb,p_family_id uuid DEFAULT NULL)
RETURNS TABLE(family_id uuid,version_id uuid) LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_family uuid; v_version uuid; v_asset uuid; v_sha text; v_key text; v_label text; v_visibility text; v_kind text; v_bucket text; v_creator uuid; v_prior uuid;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff required' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_asset)<>'object' OR jsonb_typeof(p_metadata)<>'object' THEN RAISE EXCEPTION 'invalid document payload' USING ERRCODE='22023'; END IF;
 v_asset:=NULLIF(p_asset->>'id','')::uuid; v_sha:=p_asset->>'sha256'; v_key:=p_asset->>'storage_key'; v_label:=NULLIF(btrim(p_metadata->>'version_label'),'');
 IF v_asset IS NULL OR v_sha !~ '^[0-9a-f]{64}$' OR p_asset->>'mime_type'<>'application/pdf'
  OR COALESCE((p_asset->>'byte_size')::bigint,0) NOT BETWEEN 1 AND 26214400 OR p_asset->>'variant_name'<>'original'
  OR NULLIF(p_asset->>'original_filename','') IS NULL OR length(p_asset->>'original_filename')>255
  OR p_asset->>'original_filename' ~ '[[:cntrl:]/]' OR position(chr(92) in p_asset->>'original_filename')>0 OR v_key IS NULL
  OR (v_label IS NOT NULL AND length(v_label)>80) THEN RAISE EXCEPTION 'invalid PDF metadata' USING ERRCODE='23514'; END IF;
 IF p_family_id IS NULL THEN
  v_visibility:=p_metadata->>'access_classification';
  IF v_visibility NOT IN ('internal','public_intended','owner_only') OR (v_visibility='owner_only' AND NOT private.has_role('owner')) THEN RAISE EXCEPTION 'document visibility is not authorized' USING ERRCODE='42501'; END IF;
  IF jsonb_typeof(p_metadata->'title_by_locale') IS DISTINCT FROM 'object' OR jsonb_typeof(p_metadata->'description_by_locale') IS DISTINCT FROM 'object'
    OR COALESCE(p_metadata->>'document_language','') !~ '^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$'
    OR length(p_metadata->>'document_language')>35 OR length(COALESCE(p_metadata->>'applicable_model',''))>160
    OR NOT EXISTS(SELECT 1 FROM jsonb_each_text(p_metadata->'title_by_locale') WHERE key IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') AND length(btrim(value)) BETWEEN 1 AND 200)
    OR EXISTS(SELECT 1 FROM jsonb_each_text(p_metadata->'title_by_locale') WHERE key NOT IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') OR length(value)>200)
    OR EXISTS(SELECT 1 FROM jsonb_each_text(p_metadata->'description_by_locale') WHERE key NOT IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') OR length(value)>3000) THEN RAISE EXCEPTION 'invalid localized document metadata' USING ERRCODE='23514'; END IF;
  v_kind:=CASE WHEN v_visibility='owner_only' THEN 'private_document' ELSE 'document' END;
  v_bucket:=CASE WHEN v_visibility='owner_only' THEN 'private-documents' ELSE 'machine-documents' END;
  IF p_asset->>'storage_bucket' IS DISTINCT FROM v_bucket OR p_asset->>'media_kind' IS DISTINCT FROM v_kind
    OR v_key !~ ('^document-library/'||v_asset::text||'/'||v_sha||'\.pdf$') THEN RAISE EXCEPTION 'storage identity or classification mismatch' USING ERRCODE='23514'; END IF;
  IF NULLIF(p_metadata->>'manufacturer_id','') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.manufacturers WHERE id=(p_metadata->>'manufacturer_id')::uuid) THEN RAISE EXCEPTION 'manufacturer reference unavailable' USING ERRCODE='23503'; END IF;
  INSERT INTO public.technical_document_families(classification,document_language,title_by_locale,description_by_locale,manufacturer_id,applicable_model,access_classification,created_by)
   VALUES(p_metadata->>'classification',p_metadata->>'document_language',p_metadata->'title_by_locale',p_metadata->'description_by_locale',NULLIF(p_metadata->>'manufacturer_id','')::uuid,NULLIF(p_metadata->>'applicable_model',''),v_visibility,auth.uid()) RETURNING id INTO v_family;
 ELSE
  SELECT id,access_classification,created_by INTO v_family,v_visibility,v_creator FROM public.technical_document_families WHERE id=p_family_id AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR NOT private.phase085_can_manage_family(v_family) THEN RAISE EXCEPTION 'document family is not manageable' USING ERRCODE='42501'; END IF;
  IF private.has_role('editor') AND v_creator IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Editor may only add own document versions' USING ERRCODE='42501'; END IF;
  v_kind:=CASE WHEN v_visibility='owner_only' THEN 'private_document' ELSE 'document' END; v_bucket:=CASE WHEN v_visibility='owner_only' THEN 'private-documents' ELSE 'machine-documents' END;
  IF p_asset->>'storage_bucket' IS DISTINCT FROM v_bucket OR p_asset->>'media_kind' IS DISTINCT FROM v_kind OR v_key !~ ('^document-library/'||v_asset::text||'/'||v_sha||'\.pdf$') THEN RAISE EXCEPTION 'storage identity or classification mismatch' USING ERRCODE='23514'; END IF;
  SELECT id INTO v_prior FROM public.technical_document_versions WHERE technical_document_versions.family_id=v_family ORDER BY created_at DESC,id DESC LIMIT 1 FOR UPDATE;
 END IF;
 INSERT INTO public.media_assets(id,storage_key,sha256,mime_type,byte_size,media_kind,review_status,is_public_approved,storage_bucket,original_filename,width_px,height_px,processing_status,variant_name,source_provenance,ingest_recovery_status)
 VALUES(v_asset,v_key,v_sha,'application/pdf',(p_asset->>'byte_size')::bigint,v_kind,'draft',false,v_bucket,p_asset->>'original_filename',NULL,NULL,'queued','original',jsonb_build_object('source','phase085_document_library','entity_kind','document_library','entity_id',v_family,'uploaded_by',auth.uid()),'upload_pending');
 INSERT INTO public.technical_document_versions(family_id,media_asset_id,version_label,supersedes_version_id,created_by) VALUES(v_family,v_asset,v_label,v_prior,auth.uid()) RETURNING id INTO v_version;
 RETURN QUERY SELECT v_family,v_version;
END $$;

CREATE OR REPLACE FUNCTION public.phase085_set_library_ingest_status(p_asset_id uuid,p_processing text,p_recovery text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_family uuid; v_old text; v_new text;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff required' USING ERRCODE='42501'; END IF;
 SELECT v.family_id,a.processing_status INTO v_family,v_old FROM public.media_assets a JOIN public.technical_document_versions v ON v.media_asset_id=a.id WHERE a.id=p_asset_id AND a.deleted_at IS NULL FOR UPDATE OF a;
 IF NOT FOUND OR NOT private.phase085_can_manage_family(v_family) THEN RAISE EXCEPTION 'document recovery scope unavailable' USING ERRCODE='42501'; END IF;
 IF NOT ((p_processing='processing' AND p_recovery='source_preserved') OR (p_processing='review' AND p_recovery='ready') OR (p_processing='failed' AND p_recovery IN ('source_outcome_unknown','source_preserved','derivatives_incomplete'))) THEN RAISE EXCEPTION 'invalid recovery transition' USING ERRCODE='23514'; END IF;
 UPDATE public.media_assets SET processing_status=p_processing,ingest_recovery_status=p_recovery WHERE id=p_asset_id;
END $$;

CREATE OR REPLACE FUNCTION public.phase085_document_library_page(p_query text DEFAULT NULL,p_category uuid DEFAULT NULL,p_manufacturer uuid DEFAULT NULL,p_model text DEFAULT NULL,p_classification text DEFAULT NULL,p_visibility text DEFAULT NULL,p_status text DEFAULT NULL,p_sort text DEFAULT 'updated_at',p_desc boolean DEFAULT true,p_page integer DEFAULT 1,p_page_size integer DEFAULT 20,p_archived boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_total bigint; v_items jsonb; v_q text:=NULLIF(btrim(p_query),'');
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff required' USING ERRCODE='42501'; END IF;
 IF p_page NOT BETWEEN 1 AND 100000 OR p_page_size NOT BETWEEN 1 AND 100 OR p_sort NOT IN ('updated_at','title','classification','created_at') THEN RAISE EXCEPTION 'invalid page arguments' USING ERRCODE='22023'; END IF;
 WITH visible AS (
  SELECT f.id,f.classification,f.document_language,f.title_by_locale,f.description_by_locale,f.manufacturer_id,f.applicable_model,f.access_classification,f.created_at,f.updated_at,f.deleted_at,f.row_version,m.name AS manufacturer_name,
   (SELECT count(*) FROM public.technical_document_versions v WHERE v.family_id=f.id) AS version_count,
   (SELECT count(*) FROM public.machine_documents md WHERE md.document_family_id=f.id AND md.deleted_at IS NULL) AS machine_count,
   (SELECT count(*) FROM public.listing_documents ld JOIN public.technical_document_versions v ON v.media_asset_id=ld.media_id WHERE v.family_id=f.id AND ld.deleted_at IS NULL) AS offering_count,
   (SELECT a.original_filename FROM public.technical_document_versions v JOIN public.media_assets a ON a.id=v.media_asset_id WHERE v.family_id=f.id ORDER BY v.created_at DESC,v.id DESC LIMIT 1) AS latest_filename,
   (SELECT a.processing_status FROM public.technical_document_versions v JOIN public.media_assets a ON a.id=v.media_asset_id WHERE v.family_id=f.id ORDER BY v.created_at DESC,v.id DESC LIMIT 1) AS latest_status,
   (SELECT v.id FROM public.technical_document_versions v WHERE v.family_id=f.id ORDER BY v.created_at DESC,v.id DESC LIMIT 1) AS latest_version
  FROM public.technical_document_families f LEFT JOIN public.manufacturers m ON m.id=f.manufacturer_id WHERE private.phase084_can_read_family(f.id)
    AND ((p_archived AND f.deleted_at IS NOT NULL) OR (NOT p_archived AND f.deleted_at IS NULL))
    AND (p_category IS NULL OR EXISTS(SELECT 1 FROM public.technical_document_categories c WHERE c.family_id=f.id AND c.category_id=p_category AND c.deleted_at IS NULL))
    AND (p_manufacturer IS NULL OR f.manufacturer_id=p_manufacturer)
    AND (p_model IS NULL OR f.applicable_model ILIKE '%'||left(p_model,160)||'%')
    AND (p_classification IS NULL OR f.classification=p_classification)
    AND (p_visibility IS NULL OR f.access_classification=p_visibility)
    AND (p_status IS NULL OR EXISTS(SELECT 1 FROM public.technical_document_versions v JOIN public.media_assets a ON a.id=v.media_asset_id WHERE v.family_id=f.id AND (p_status='failed' AND a.processing_status='failed' OR p_status='ready' AND a.ingest_recovery_status='ready' OR p_status='pending' AND a.ingest_recovery_status<>'ready')))
    AND (v_q IS NULL OR f.title_by_locale::text ILIKE '%'||left(v_q,100)||'%' OR f.description_by_locale::text ILIKE '%'||left(v_q,100)||'%' OR COALESCE(f.applicable_model,'') ILIKE '%'||left(v_q,100)||'%' OR EXISTS(SELECT 1 FROM public.manufacturers m WHERE m.id=f.manufacturer_id AND m.name ILIKE '%'||left(v_q,100)||'%') OR EXISTS(SELECT 1 FROM public.technical_document_versions v JOIN public.media_assets a ON a.id=v.media_asset_id WHERE v.family_id=f.id AND a.original_filename ILIKE '%'||left(v_q,100)||'%'))
 ), counted AS (SELECT count(*) AS total FROM visible), page_rows AS (
  SELECT * FROM visible ORDER BY CASE WHEN p_sort='title' AND p_desc THEN title_by_locale->>'bg-BG' END DESC NULLS LAST,CASE WHEN p_sort='title' AND NOT p_desc THEN title_by_locale->>'bg-BG' END ASC NULLS LAST,CASE WHEN p_sort='classification' AND p_desc THEN classification END DESC,CASE WHEN p_sort='classification' AND NOT p_desc THEN classification END ASC,CASE WHEN p_sort='created_at' AND p_desc THEN created_at END DESC,CASE WHEN p_sort='created_at' AND NOT p_desc THEN created_at END ASC,CASE WHEN p_sort='updated_at' AND p_desc THEN updated_at END DESC,CASE WHEN p_sort='updated_at' AND NOT p_desc THEN updated_at END ASC,id LIMIT p_page_size OFFSET (p_page-1)*p_page_size
 ) SELECT counted.total,COALESCE((SELECT jsonb_agg(to_jsonb(page_rows)) FROM page_rows),'[]'::jsonb) INTO v_total,v_items FROM counted;
 RETURN jsonb_build_object('total',v_total,'page',p_page,'page_size',p_page_size,'items',v_items);
END $$;

CREATE OR REPLACE FUNCTION public.phase085_update_document_family(p_family_id uuid,p_expected_version bigint,p_metadata jsonb,p_category_ids uuid[] DEFAULT NULL)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_row bigint; v_visibility text; v_title jsonb; v_desc jsonb; v_language text; v_class text; v_manufacturer uuid; v_model text; x uuid;
BEGIN
 IF NOT private.phase085_can_manage_family(p_family_id) THEN RAISE EXCEPTION 'document family not manageable' USING ERRCODE='42501'; END IF;
 SELECT row_version,access_classification,title_by_locale,description_by_locale,document_language,classification,manufacturer_id,applicable_model INTO v_row,v_visibility,v_title,v_desc,v_language,v_class,v_manufacturer,v_model FROM public.technical_document_families WHERE id=p_family_id FOR UPDATE;
 IF p_expected_version IS NULL OR p_expected_version<>v_row THEN RAISE EXCEPTION 'stale document family version' USING ERRCODE='40001'; END IF;
 IF jsonb_typeof(p_metadata)<>'object' THEN RAISE EXCEPTION 'invalid document metadata' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM public.machine_documents md JOIN public.machines m ON m.id=md.machine_id WHERE md.document_family_id=p_family_id AND md.deleted_at IS NULL AND m.publication_status='published') OR EXISTS(SELECT 1 FROM public.listing_documents ld JOIN public.listings l ON l.id=ld.listing_id JOIN public.technical_document_versions v ON v.media_asset_id=ld.media_id WHERE v.family_id=p_family_id AND ld.deleted_at IS NULL AND l.publication_status='published') THEN RAISE EXCEPTION 'published references require approved revision workflow' USING ERRCODE='55000'; END IF;
 v_title:=COALESCE(p_metadata->'title_by_locale',v_title); v_desc:=COALESCE(p_metadata->'description_by_locale',v_desc); v_language:=COALESCE(p_metadata->>'document_language',v_language); v_class:=COALESCE(p_metadata->>'classification',v_class); v_model:=CASE WHEN p_metadata ? 'applicable_model' THEN NULLIF(p_metadata->>'applicable_model','') ELSE v_model END; v_manufacturer:=CASE WHEN p_metadata ? 'manufacturer_id' THEN NULLIF(p_metadata->>'manufacturer_id','')::uuid ELSE v_manufacturer END;
 IF jsonb_typeof(v_title)<>'object' OR jsonb_typeof(v_desc)<>'object' OR v_language !~ '^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$' OR length(v_model)>160 OR (v_manufacturer IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.manufacturers WHERE id=v_manufacturer)) THEN RAISE EXCEPTION 'invalid metadata or reference' USING ERRCODE='23514'; END IF;
 UPDATE public.technical_document_families SET title_by_locale=v_title,description_by_locale=v_desc,document_language=v_language,classification=v_class,manufacturer_id=v_manufacturer,applicable_model=v_model,row_version=row_version+1,updated_at=clock_timestamp() WHERE id=p_family_id;
 IF p_category_ids IS NOT NULL THEN
  IF cardinality(p_category_ids)>100 OR cardinality(p_category_ids)<>(SELECT count(DISTINCT id) FROM unnest(p_category_ids) id) OR EXISTS(SELECT 1 FROM unnest(p_category_ids) id WHERE NOT EXISTS(SELECT 1 FROM public.categories c WHERE c.id=id AND c.deleted_at IS NULL)) THEN RAISE EXCEPTION 'invalid category applicability' USING ERRCODE='23503'; END IF;
  UPDATE public.technical_document_categories SET deleted_at=now(),deleted_by=auth.uid() WHERE family_id=p_family_id AND deleted_at IS NULL AND category_id<>ALL(p_category_ids);
  FOREACH x IN ARRAY p_category_ids LOOP INSERT INTO public.technical_document_categories(family_id,category_id,created_by) VALUES(p_family_id,x,auth.uid()) ON CONFLICT(family_id,category_id) DO UPDATE SET deleted_at=NULL,deleted_by=NULL WHERE technical_document_categories.deleted_at IS NOT NULL; END LOOP;
 END IF;
 RETURN (SELECT row_version FROM public.technical_document_families WHERE id=p_family_id);
END $$;

CREATE OR REPLACE FUNCTION public.phase085_remove_listing_document(p_machine_id uuid,p_listing_id uuid,p_media_id uuid,p_expected_version bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_version bigint; v_family uuid; v_visibility text; v_creator uuid;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff required' USING ERRCODE='42501'; END IF;
 SELECT row_version INTO v_version FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='draft' FOR UPDATE;
 IF NOT FOUND OR v_version<>p_expected_version THEN RAISE EXCEPTION 'stale machine version or draft unavailable' USING ERRCODE='40001'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.listings WHERE id=p_listing_id AND machine_id=p_machine_id AND deleted_at IS NULL AND publication_status='draft') THEN RAISE EXCEPTION 'draft offering unavailable' USING ERRCODE='55000'; END IF;
 SELECT f.id,f.access_classification,f.created_by INTO v_family,v_visibility,v_creator FROM public.listing_documents ld JOIN public.technical_document_versions v ON v.media_asset_id=ld.media_id JOIN public.technical_document_families f ON f.id=v.family_id WHERE ld.listing_id=p_listing_id AND ld.media_id=p_media_id AND ld.deleted_at IS NULL FOR UPDATE OF ld,f;
 IF NOT FOUND THEN RAISE EXCEPTION 'active document offering association unavailable' USING ERRCODE='P0002'; END IF;
 IF v_visibility='owner_only' AND NOT private.has_role('owner') THEN RAISE EXCEPTION 'Owner-only document' USING ERRCODE='42501'; END IF;
 IF private.has_role('editor') AND (v_visibility='owner_only' OR v_creator IS DISTINCT FROM auth.uid()) THEN RAISE EXCEPTION 'Editor may remove only own draft document associations' USING ERRCODE='42501'; END IF;
 UPDATE public.listing_documents SET deleted_at=now(),deleted_by=auth.uid(),updated_at=now() WHERE listing_id=p_listing_id AND media_id=p_media_id AND deleted_at IS NULL;
END $$;

CREATE OR REPLACE FUNCTION public.phase085_attach_listing_document(p_machine_id uuid,p_listing_id uuid,p_version_id uuid,p_expected_version bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_asset uuid; v_family uuid;
BEGIN
 SELECT media_asset_id,family_id INTO v_asset,v_family FROM public.technical_document_versions WHERE id=p_version_id;
 IF NOT FOUND OR NOT private.phase085_can_manage_family(v_family) THEN RAISE EXCEPTION 'document unavailable for association' USING ERRCODE='42501'; END IF;
 PERFORM public.phase084_attach_listing_document(p_machine_id,p_listing_id,p_version_id,p_expected_version);
 UPDATE public.listing_documents SET deleted_at=NULL,deleted_by=NULL,updated_at=now() WHERE listing_id=p_listing_id AND media_id=v_asset AND deleted_at IS NOT NULL;
END $$;

CREATE OR REPLACE FUNCTION public.phase085_library_document_object(p_version_id uuid)
RETURNS TABLE(storage_bucket text,storage_key text,mime_type text,original_filename text,byte_size bigint,sha256 text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
 RETURN QUERY SELECT a.storage_bucket,a.storage_key,a.mime_type,a.original_filename,a.byte_size,a.sha256::text FROM public.technical_document_versions v JOIN public.technical_document_families f ON f.id=v.family_id JOIN public.media_assets a ON a.id=v.media_asset_id WHERE v.id=p_version_id AND private.phase084_can_read_family(f.id) AND a.deleted_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'authorized document version unavailable' USING ERRCODE='42501'; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.phase085_library_recoveries()
RETURNS TABLE(asset_id uuid,family_id uuid,version_id uuid,original_filename text,byte_size bigint,processing_status text,ingest_recovery_status text,created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff required' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT a.id,f.id,v.id,a.original_filename,a.byte_size,a.processing_status,a.ingest_recovery_status,a.created_at FROM public.media_assets a JOIN public.technical_document_versions v ON v.media_asset_id=a.id JOIN public.technical_document_families f ON f.id=v.family_id WHERE a.deleted_at IS NULL AND a.ingest_recovery_status<>'ready' AND private.phase084_can_read_family(f.id) ORDER BY a.created_at DESC LIMIT 500;
END $$;

CREATE OR REPLACE FUNCTION public.phase085_archive_document_family(p_family_id uuid,p_expected_version bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_version bigint;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin')) THEN RAISE EXCEPTION 'Owner or Administrator with verified MFA required' USING ERRCODE='42501'; END IF;
 IF NOT private.phase085_can_manage_family(p_family_id) THEN RAISE EXCEPTION 'document family is outside role visibility' USING ERRCODE='42501'; END IF;
 SELECT row_version INTO v_version FROM public.technical_document_families WHERE id=p_family_id AND deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND OR v_version<>p_expected_version THEN RAISE EXCEPTION 'stale or unavailable document family' USING ERRCODE='40001'; END IF;
 IF EXISTS(SELECT 1 FROM public.machine_documents WHERE document_family_id=p_family_id AND deleted_at IS NULL) OR EXISTS(SELECT 1 FROM public.listing_documents ld JOIN public.technical_document_versions v ON v.media_asset_id=ld.media_id WHERE v.family_id=p_family_id AND ld.deleted_at IS NULL) THEN RAISE EXCEPTION 'remove active associations before archiving the family' USING ERRCODE='55000'; END IF;
 UPDATE public.technical_document_families SET deleted_at=now(),deleted_by=auth.uid() WHERE id=p_family_id;
END $$;

CREATE OR REPLACE FUNCTION public.phase085_restore_document_family(p_family_id uuid,p_expected_version bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_version bigint; v_visibility text;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin')) THEN RAISE EXCEPTION 'Owner or Administrator with verified MFA required' USING ERRCODE='42501'; END IF;
 SELECT row_version,access_classification INTO v_version,v_visibility FROM public.technical_document_families WHERE id=p_family_id AND deleted_at IS NOT NULL FOR UPDATE;
 IF NOT FOUND OR v_version<>p_expected_version THEN RAISE EXCEPTION 'stale or unavailable archived family' USING ERRCODE='40001'; END IF;
 IF v_visibility='owner_only' AND NOT private.has_role('owner') THEN RAISE EXCEPTION 'Owner-only family cannot be restored by Administrator' USING ERRCODE='42501'; END IF;
 UPDATE public.technical_document_families SET deleted_at=NULL,deleted_by=NULL WHERE id=p_family_id;
END $$;

CREATE OR REPLACE FUNCTION private.phase084_can_read_listing_document(p_listing_id uuid,p_media_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_family uuid; v_visibility text; v_approved boolean; v_review public.review_state; v_deleted timestamptz; v_kind text;
BEGIN
 SELECT f.id,f.access_classification,a.is_public_approved,a.review_status,a.deleted_at,a.media_kind INTO v_family,v_visibility,v_approved,v_review,v_deleted,v_kind FROM public.media_assets a LEFT JOIN public.technical_document_versions v ON v.media_asset_id=a.id LEFT JOIN public.technical_document_families f ON f.id=v.family_id WHERE a.id=p_media_id;
 IF NOT FOUND OR v_deleted IS NOT NULL OR NOT EXISTS(SELECT 1 FROM public.listing_documents ld WHERE ld.listing_id=p_listing_id AND ld.media_id=p_media_id AND ld.deleted_at IS NULL) THEN RETURN false; END IF;
 IF auth.uid() IS NOT NULL AND COALESCE(auth.jwt()->>'aal','aal1')='aal2' THEN
  IF private.has_role('owner') THEN RETURN true; END IF;
  IF v_visibility='owner_only' OR v_kind='private_document' THEN RETURN false; END IF;
  IF private.has_role('admin') THEN RETURN true; END IF;
  IF private.has_role('editor') THEN RETURN v_family IS NOT NULL AND private.phase084_can_read_family(v_family); END IF;
 END IF;
 RETURN v_family IS NOT NULL AND v_visibility='public_intended' AND v_approved AND v_review='approved' AND EXISTS(SELECT 1 FROM public.listings l WHERE l.id=p_listing_id AND l.deleted_at IS NULL AND l.publication_status='published') AND v_kind='document';
END $$;
REVOKE ALL ON FUNCTION private.phase084_can_read_listing_document(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.phase084_can_read_listing_document(uuid,uuid) TO anon,authenticated;
DROP POLICY IF EXISTS phase084_listing_document_access_guard ON public.listing_documents;
CREATE POLICY phase084_listing_document_access_guard ON public.listing_documents AS RESTRICTIVE FOR SELECT TO anon,authenticated USING(private.phase084_can_read_listing_document(listing_id,media_id));


CREATE OR REPLACE FUNCTION private.phase085_version_touch_family() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN UPDATE public.technical_document_families SET row_version=row_version+1,updated_at=clock_timestamp() WHERE id=NEW.family_id; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION private.phase085_version_touch_family() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER phase085_version_touch_family AFTER INSERT ON public.technical_document_versions FOR EACH ROW EXECUTE FUNCTION private.phase085_version_touch_family();
CREATE OR REPLACE FUNCTION private.phase085_audit_listing_document() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_listing uuid; v_media uuid; v_old jsonb; v_new jsonb; v_changed jsonb;
BEGIN
 IF TG_OP='DELETE' THEN v_listing:=OLD.listing_id;v_media:=OLD.media_id;v_old:=to_jsonb(OLD);
 ELSE v_listing:=NEW.listing_id;v_media:=NEW.media_id;v_new:=to_jsonb(NEW);IF TG_OP='UPDATE' THEN v_old:=to_jsonb(OLD);END IF;END IF;
 IF TG_OP='UPDATE' THEN SELECT COALESCE(jsonb_agg(k ORDER BY k),'[]'::jsonb) INTO v_changed FROM (SELECT key k FROM jsonb_object_keys(v_old||v_new) keys(key) WHERE v_old->key IS DISTINCT FROM v_new->key) d;ELSE v_changed:='[]'::jsonb;END IF;
 INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES(auth.uid(),lower(TG_OP),'public.listing_documents',v_media,jsonb_build_object('listing_id',v_listing,'media_id',v_media,'changed_columns',v_changed,'transaction_id',txid_current()));
 IF TG_OP='DELETE' THEN RETURN OLD;ELSE RETURN NEW;END IF;
END $$;
REVOKE ALL ON FUNCTION private.phase085_audit_listing_document() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS phase085_listing_document_audit ON public.listing_documents;
CREATE TRIGGER phase085_listing_document_audit AFTER INSERT OR UPDATE OR DELETE ON public.listing_documents FOR EACH ROW EXECUTE FUNCTION private.phase085_audit_listing_document();

CREATE OR REPLACE FUNCTION private.phase085_category_bump_machines() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v_family uuid;
BEGIN
 v_family:=COALESCE(NEW.family_id,OLD.family_id);
 IF TG_OP='INSERT' OR (TG_OP='UPDATE' AND NEW.deleted_at IS DISTINCT FROM OLD.deleted_at) THEN
  UPDATE public.machines m SET row_version=row_version+1,updated_at=now() WHERE m.id IN (
   SELECT md.machine_id FROM public.machine_documents md WHERE md.document_family_id=v_family AND md.deleted_at IS NULL
   UNION SELECT l.machine_id FROM public.listing_documents ld JOIN public.technical_document_versions v ON v.media_asset_id=ld.media_id JOIN public.listings l ON l.id=ld.listing_id WHERE v.family_id=v_family AND ld.deleted_at IS NULL
  );
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.phase085_category_bump_machines() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER phase085_category_bump_machines AFTER INSERT OR UPDATE OR DELETE ON public.technical_document_categories FOR EACH ROW EXECUTE FUNCTION private.phase085_category_bump_machines();

CREATE OR REPLACE FUNCTION public.phase085_classify_stale_recovery(p_asset_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_family uuid; v_created timestamptz; v_status text;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin')) THEN RAISE EXCEPTION 'Owner or Administrator with MFA required' USING ERRCODE='42501'; END IF;
 SELECT v.family_id,a.created_at,a.processing_status INTO v_family,v_created,v_status FROM public.media_assets a JOIN public.technical_document_versions v ON v.media_asset_id=a.id WHERE a.id=p_asset_id AND a.deleted_at IS NULL AND a.source_provenance->>'source'='phase085_document_library' FOR UPDATE OF a;
 IF NOT FOUND OR NOT private.phase085_can_manage_family(v_family) OR v_created>now()-interval '15 minutes' OR v_status NOT IN ('queued','processing') THEN RAISE EXCEPTION 'central recovery record is not stale' USING ERRCODE='55000'; END IF;
 IF EXISTS(SELECT 1 FROM public.machine_documents WHERE document_version_id IN (SELECT id FROM public.technical_document_versions WHERE family_id=v_family) AND deleted_at IS NULL) OR EXISTS(SELECT 1 FROM public.listing_documents WHERE media_id=p_asset_id AND deleted_at IS NULL) THEN RAISE EXCEPTION 'referenced document cannot be classified as incomplete' USING ERRCODE='23503'; END IF;
 UPDATE public.media_assets SET processing_status='failed',ingest_recovery_status='source_outcome_unknown' WHERE id=p_asset_id;
END $$;

CREATE OR REPLACE FUNCTION public.phase085_retire_incomplete_document(p_asset_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_family uuid; v_visibility text; v_status text; v_recovery text;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin')) THEN RAISE EXCEPTION 'Owner or Administrator with MFA required' USING ERRCODE='42501'; END IF;
 SELECT f.id,f.access_classification,a.processing_status,a.ingest_recovery_status INTO v_family,v_visibility,v_status,v_recovery FROM public.media_assets a JOIN public.technical_document_versions v ON v.media_asset_id=a.id JOIN public.technical_document_families f ON f.id=v.family_id WHERE a.id=p_asset_id AND a.deleted_at IS NULL AND a.source_provenance->>'source'='phase085_document_library' FOR UPDATE OF a,f;
 IF NOT FOUND OR (v_visibility='owner_only' AND NOT private.has_role('owner')) OR v_status<>'failed' OR v_recovery NOT IN ('source_outcome_unknown','source_preserved','derivatives_incomplete') THEN RAISE EXCEPTION 'failed central document is not eligible for controlled retirement' USING ERRCODE='55000'; END IF;
 IF EXISTS(SELECT 1 FROM public.machine_documents WHERE document_version_id IN (SELECT id FROM public.technical_document_versions WHERE family_id=v_family) AND deleted_at IS NULL) OR EXISTS(SELECT 1 FROM public.listing_documents WHERE media_id=p_asset_id AND deleted_at IS NULL) THEN RAISE EXCEPTION 'referenced original cannot be retired' USING ERRCODE='23503'; END IF;
 UPDATE public.media_assets SET deleted_at=now(),deleted_by=auth.uid(),review_status='rejected',is_public_approved=false WHERE id=p_asset_id;
END $$;

CREATE OR REPLACE FUNCTION public.phase084_authorized_listing_document_object(p_machine_id uuid,p_listing_id uuid,p_version_id uuid)
RETURNS TABLE(asset_id uuid,bucket_id text,object_key text,mime_type text,original_filename text,sha256 text)
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff required' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT a.id,a.storage_bucket,a.storage_key,a.mime_type,a.original_filename,a.sha256::text FROM public.listings l JOIN public.machines m ON m.id=l.machine_id JOIN public.listing_documents ld ON ld.listing_id=l.id JOIN public.technical_document_versions v ON v.media_asset_id=ld.media_id JOIN public.technical_document_families f ON f.id=v.family_id JOIN public.media_assets a ON a.id=v.media_asset_id WHERE l.id=p_listing_id AND l.machine_id=p_machine_id AND v.id=p_version_id AND ld.deleted_at IS NULL AND l.deleted_at IS NULL AND m.deleted_at IS NULL AND f.deleted_at IS NULL AND a.deleted_at IS NULL AND a.variant_name='original' AND a.mime_type='application/pdf' AND a.ingest_recovery_status='ready' AND a.storage_bucket=CASE WHEN f.access_classification='owner_only' THEN 'private-documents' ELSE 'machine-documents' END AND (private.has_role('owner') OR (f.access_classification<>'owner_only' AND (private.has_role('admin') OR (private.has_role('editor') AND m.publication_status='draft' AND l.publication_status='draft' AND f.created_by=auth.uid()))));
 IF NOT FOUND THEN RAISE EXCEPTION 'authorized offering document not found' USING ERRCODE='P0002'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.phase085_classify_stale_recovery(uuid),public.phase085_retire_incomplete_document(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.phase085_classify_stale_recovery(uuid),public.phase085_retire_incomplete_document(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.phase085_document_family_detail(p_family_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_result jsonb; v_manage boolean;
BEGIN
 IF NOT private.phase084_can_read_family(p_family_id) THEN RAISE EXCEPTION 'document family unavailable' USING ERRCODE='42501'; END IF;
 v_manage:=private.phase085_can_manage_family(p_family_id);
 SELECT jsonb_build_object('family',to_jsonb(f)||jsonb_build_object('manufacturer_name',m.name,'can_manage',v_manage,'published_reference',EXISTS(SELECT 1 FROM public.machine_documents md JOIN public.machines m2 ON m2.id=md.machine_id WHERE md.document_family_id=f.id AND md.deleted_at IS NULL AND m2.publication_status='published') OR EXISTS(SELECT 1 FROM public.listing_documents ld JOIN public.listings l ON l.id=ld.listing_id JOIN public.technical_document_versions vx ON vx.media_asset_id=ld.media_id WHERE vx.family_id=f.id AND ld.deleted_at IS NULL AND l.publication_status='published')),
  'categories',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',c.id,'slug',c.slug,'name',ct.name) ORDER BY c.sort_order,c.slug) FROM public.technical_document_categories dc JOIN public.categories c ON c.id=dc.category_id LEFT JOIN public.category_translations ct ON ct.category_id=c.id AND ct.locale='bg-BG' WHERE dc.family_id=f.id AND dc.deleted_at IS NULL),'[]'::jsonb),
  'versions',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',v.id,'version_label',v.version_label,'supersedes_version_id',v.supersedes_version_id,'created_at',v.created_at,'asset_id',a.id,'original_filename',a.original_filename,'byte_size',a.byte_size,'sha256',a.sha256,'processing_status',a.processing_status,'ingest_recovery_status',a.ingest_recovery_status) ORDER BY v.created_at DESC,v.id DESC) FROM public.technical_document_versions v JOIN public.media_assets a ON a.id=v.media_asset_id WHERE v.family_id=f.id),'[]'::jsonb),
  'machine_associations',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',md.id,'machine_id',md.machine_id,'catalog_number',m2.catalog_number,'deleted_at',md.deleted_at) ORDER BY md.created_at DESC) FROM public.machine_documents md JOIN public.machines m2 ON m2.id=md.machine_id WHERE md.document_family_id=f.id AND (private.has_role('owner') OR private.has_role('admin') OR (private.has_role('editor') AND md.deleted_at IS NULL AND m2.publication_status='draft' AND (md.editor_manageable OR f.created_by=auth.uid())))),'[]'::jsonb),
  'offering_associations',COALESCE((SELECT jsonb_agg(jsonb_build_object('listing_id',l.id,'kind',l.kind,'listing_code',l.listing_code,'media_id',ld.media_id,'deleted_at',ld.deleted_at) ORDER BY l.kind,l.listing_code) FROM public.listing_documents ld JOIN public.technical_document_versions v ON v.media_asset_id=ld.media_id JOIN public.listings l ON l.id=ld.listing_id WHERE v.family_id=f.id AND (private.has_role('owner') OR private.has_role('admin') OR (private.has_role('editor') AND ld.deleted_at IS NULL AND l.publication_status='draft' AND f.created_by=auth.uid()))),'[]'::jsonb))
 INTO v_result FROM public.technical_document_families f LEFT JOIN public.manufacturers m ON m.id=f.manufacturer_id WHERE f.id=p_family_id;
 RETURN v_result;
END $$;
REVOKE ALL ON FUNCTION public.phase085_document_family_detail(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.phase085_document_family_detail(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.phase085_register_library_document(jsonb,jsonb,uuid),public.phase085_set_library_ingest_status(uuid,text,text),public.phase085_document_library_page(text,uuid,uuid,text,text,text,text,text,boolean,integer,integer,boolean),public.phase085_update_document_family(uuid,bigint,jsonb,uuid[]),public.phase085_remove_listing_document(uuid,uuid,uuid,bigint),public.phase085_attach_listing_document(uuid,uuid,uuid,bigint),public.phase085_library_document_object(uuid),public.phase085_library_recoveries(),public.phase085_archive_document_family(uuid,bigint),public.phase085_restore_document_family(uuid,bigint),public.phase085_document_family_detail(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.phase085_register_library_document(jsonb,jsonb,uuid),public.phase085_set_library_ingest_status(uuid,text,text),public.phase085_document_library_page(text,uuid,uuid,text,text,text,text,text,boolean,integer,integer,boolean),public.phase085_update_document_family(uuid,bigint,jsonb,uuid[]),public.phase085_remove_listing_document(uuid,uuid,uuid,bigint),public.phase085_attach_listing_document(uuid,uuid,uuid,bigint),public.phase085_library_document_object(uuid),public.phase085_library_recoveries(),public.phase085_archive_document_family(uuid,bigint),public.phase085_restore_document_family(uuid,bigint),public.phase085_document_family_detail(uuid) TO authenticated;
COMMIT;












