BEGIN;

-- F085-02: make the accepted Owner-only initial public_intended rule a database boundary.
CREATE OR REPLACE FUNCTION private.phase085_guard_family_metadata()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_nonblank_titles integer; v_bad boolean;
BEGIN
 IF TG_OP='INSERT' AND NEW.access_classification='public_intended' AND NOT private.has_role('owner') THEN
   RAISE EXCEPTION 'only Owner may initially classify a document as public-intended' USING ERRCODE='42501';
 END IF;
 IF jsonb_typeof(NEW.title_by_locale) IS DISTINCT FROM 'object' OR jsonb_typeof(NEW.description_by_locale) IS DISTINCT FROM 'object'
    OR NEW.document_language !~ '^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$' OR length(NEW.document_language)>35
    OR length(COALESCE(NEW.applicable_model,''))>160 THEN RAISE EXCEPTION 'invalid document metadata' USING ERRCODE='23514'; END IF;
 SELECT count(*) INTO v_nonblank_titles FROM jsonb_each_text(NEW.title_by_locale)
  WHERE key IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') AND length(btrim(value)) BETWEEN 1 AND 200;
 IF v_nonblank_titles=0 THEN RAISE EXCEPTION 'at least one localized document title is required' USING ERRCODE='23514'; END IF;
 SELECT EXISTS(SELECT 1 FROM jsonb_each_text(NEW.title_by_locale) WHERE key NOT IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') OR length(value)>200)
     OR EXISTS(SELECT 1 FROM jsonb_each_text(NEW.description_by_locale) WHERE key NOT IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') OR length(value)>3000)
 INTO v_bad;
 IF v_bad THEN RAISE EXCEPTION 'invalid localized document metadata' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.phase085_guard_family_metadata() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER phase085_family_metadata_guard BEFORE INSERT OR UPDATE OF classification,document_language,title_by_locale,description_by_locale,manufacturer_id,applicable_model,access_classification
 ON public.technical_document_families FOR EACH ROW EXECUTE FUNCTION private.phase085_guard_family_metadata();

CREATE OR REPLACE FUNCTION private.phase085_document_version_available(p_version_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT EXISTS(SELECT 1 FROM public.technical_document_versions v JOIN public.media_assets a ON a.id=v.media_asset_id
  JOIN public.technical_document_families f ON f.id=v.family_id
  WHERE v.id=p_version_id AND a.deleted_at IS NULL
    AND a.processing_status IN ('review','ready') AND a.ingest_recovery_status='ready'
    AND a.review_status<>'rejected' AND a.variant_name='original' AND a.mime_type='application/pdf'
    AND a.storage_bucket=CASE WHEN f.access_classification='owner_only' THEN 'private-documents' ELSE 'machine-documents' END)
$$;
REVOKE ALL ON FUNCTION private.phase085_document_version_available(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.phase085_document_version_available(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION private.phase085_can_read_machine_association(p_family_id uuid,p_machine_id uuid,p_editor_manageable boolean)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_access text;v_creator uuid;v_publication text;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' THEN RETURN false;END IF;
 SELECT f.access_classification,f.created_by,m.publication_status INTO v_access,v_creator,v_publication
 FROM public.technical_document_families f JOIN public.machines m ON m.id=p_machine_id
 WHERE f.id=p_family_id AND f.deleted_at IS NULL AND m.deleted_at IS NULL;
 IF NOT FOUND THEN RETURN false;END IF;
 IF private.has_role('owner') THEN RETURN true;END IF;
 IF v_access='owner_only' THEN RETURN false;END IF;
 IF private.has_role('admin') THEN RETURN true;END IF;
 RETURN private.has_role('editor') AND v_publication='draft' AND (p_editor_manageable OR v_creator=auth.uid());
END $$;
REVOKE ALL ON FUNCTION private.phase085_can_read_machine_association(uuid,uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.phase085_can_read_machine_association(uuid,uuid,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION private.phase085_can_read_listing_association(p_family_id uuid,p_listing_id uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_access text;v_creator uuid;v_publication text;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' THEN RETURN false;END IF;
 SELECT f.access_classification,f.created_by,l.publication_status INTO v_access,v_creator,v_publication
 FROM public.technical_document_families f JOIN public.listings l ON l.id=p_listing_id
 WHERE f.id=p_family_id AND f.deleted_at IS NULL AND l.deleted_at IS NULL;
 IF NOT FOUND THEN RETURN false;END IF;
 IF private.has_role('owner') THEN RETURN true;END IF;
 IF v_access='owner_only' THEN RETURN false;END IF;
 IF private.has_role('admin') THEN RETURN true;END IF;
 RETURN private.has_role('editor') AND v_creator=auth.uid() AND v_publication='draft';
END $$;
REVOKE ALL ON FUNCTION private.phase085_can_read_listing_association(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.phase085_can_read_listing_association(uuid,uuid) TO authenticated;

-- Serialize family recovery, association, and retirement changes in the same family->asset order.
CREATE OR REPLACE FUNCTION public.phase085_set_library_ingest_status(p_asset_id uuid,p_processing text,p_recovery text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_family uuid;v_old_processing text;v_old_recovery text;v_created text;v_deleted timestamptz;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff required' USING ERRCODE='42501';END IF;
 SELECT family_id INTO v_family FROM public.technical_document_versions WHERE media_asset_id=p_asset_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'document version unavailable' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM public.technical_document_families WHERE id=v_family FOR UPDATE;
 IF NOT FOUND OR NOT private.phase085_can_manage_family(v_family) THEN RAISE EXCEPTION 'document recovery scope unavailable' USING ERRCODE='42501';END IF;
 SELECT processing_status,ingest_recovery_status,source_provenance->>'source',deleted_at INTO v_old_processing,v_old_recovery,v_created,v_deleted
 FROM public.media_assets WHERE id=p_asset_id FOR UPDATE;
 IF NOT FOUND OR v_created IS DISTINCT FROM 'phase085_document_library' OR v_deleted IS NOT NULL THEN RAISE EXCEPTION 'central recovery record unavailable' USING ERRCODE='55000';END IF;
 IF NOT ((v_old_processing='queued' AND v_old_recovery='upload_pending' AND ((p_processing='processing' AND p_recovery='source_preserved') OR (p_processing='failed' AND p_recovery='source_outcome_unknown')))
   OR (v_old_processing='processing' AND v_old_recovery='source_preserved' AND ((p_processing='review' AND p_recovery='ready') OR (p_processing='failed' AND p_recovery IN ('source_outcome_unknown','source_preserved','derivatives_incomplete'))))) THEN
   RAISE EXCEPTION 'invalid or conflicting document lifecycle transition' USING ERRCODE='55000';
 END IF;
 UPDATE public.media_assets SET processing_status=p_processing,ingest_recovery_status=p_recovery WHERE id=p_asset_id;
END $$;

CREATE OR REPLACE FUNCTION public.phase085_classify_stale_recovery(p_asset_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_family uuid;v_created timestamptz;v_status text;v_recovery text;v_deleted timestamptz;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin')) THEN RAISE EXCEPTION 'Owner or Administrator with MFA required' USING ERRCODE='42501';END IF;
 SELECT family_id INTO v_family FROM public.technical_document_versions WHERE media_asset_id=p_asset_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'central recovery version unavailable' USING ERRCODE='55000';END IF;
 PERFORM 1 FROM public.technical_document_families WHERE id=v_family FOR UPDATE;
 IF NOT FOUND OR NOT private.phase085_can_manage_family(v_family) THEN RAISE EXCEPTION 'central recovery scope unavailable' USING ERRCODE='42501';END IF;
 SELECT created_at,processing_status,ingest_recovery_status,deleted_at INTO v_created,v_status,v_recovery,v_deleted
 FROM public.media_assets WHERE id=p_asset_id AND source_provenance->>'source'='phase085_document_library' FOR UPDATE;
 IF NOT FOUND OR v_deleted IS NOT NULL OR v_created>now()-interval '15 minutes' OR NOT((v_status='queued' AND v_recovery='upload_pending') OR (v_status='processing' AND v_recovery='source_preserved')) THEN RAISE EXCEPTION 'central recovery record is not stale or is already reconciled' USING ERRCODE='55000';END IF;
 IF EXISTS(SELECT 1 FROM public.machine_documents WHERE document_version_id=(SELECT id FROM public.technical_document_versions WHERE media_asset_id=p_asset_id) AND deleted_at IS NULL)
    OR EXISTS(SELECT 1 FROM public.listing_documents WHERE media_id=p_asset_id AND deleted_at IS NULL) THEN RAISE EXCEPTION 'referenced version cannot be classified as incomplete' USING ERRCODE='23503';END IF;
 UPDATE public.media_assets SET processing_status='failed',ingest_recovery_status='source_outcome_unknown' WHERE id=p_asset_id;
END $$;

CREATE OR REPLACE FUNCTION public.phase085_retire_incomplete_document(p_asset_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_family uuid;v_version uuid;v_visibility text;v_status text;v_recovery text;v_deleted timestamptz;v_source text;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin')) THEN RAISE EXCEPTION 'Owner or Administrator with MFA required' USING ERRCODE='42501';END IF;
 SELECT family_id,id INTO v_family,v_version FROM public.technical_document_versions WHERE media_asset_id=p_asset_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'central document version unavailable' USING ERRCODE='55000';END IF;
 PERFORM 1 FROM public.technical_document_families WHERE id=v_family FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'document family unavailable' USING ERRCODE='55000';END IF;
 SELECT f.access_classification,a.processing_status,a.ingest_recovery_status,a.deleted_at,a.source_provenance->>'source'
 INTO v_visibility,v_status,v_recovery,v_deleted,v_source
 FROM public.technical_document_families f CROSS JOIN public.media_assets a WHERE f.id=v_family AND a.id=p_asset_id FOR UPDATE OF a;
 IF NOT FOUND OR v_source IS DISTINCT FROM 'phase085_document_library' OR v_deleted IS NOT NULL OR (v_visibility='owner_only' AND NOT private.has_role('owner'))
    OR v_status<>'failed' OR v_recovery NOT IN ('source_outcome_unknown','source_preserved','derivatives_incomplete') THEN RAISE EXCEPTION 'failed central version is not eligible for controlled retirement' USING ERRCODE='55000';END IF;
 -- Only references to the failed version block it; healthy earlier versions in this family remain available.
 IF EXISTS(SELECT 1 FROM public.machine_documents WHERE document_version_id=v_version AND deleted_at IS NULL)
    OR EXISTS(SELECT 1 FROM public.listing_documents WHERE media_id=p_asset_id AND deleted_at IS NULL) THEN RAISE EXCEPTION 'referenced failed version cannot be retired' USING ERRCODE='23503';END IF;
 UPDATE public.media_assets SET deleted_at=now(),deleted_by=auth.uid(),review_status='rejected',is_public_approved=false WHERE id=p_asset_id;
END $$;

CREATE OR REPLACE FUNCTION public.phase085_update_document_family(p_family_id uuid,p_expected_version bigint,p_metadata jsonb,p_category_ids uuid[] DEFAULT NULL)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_row bigint;v_title jsonb;v_desc jsonb;v_language text;v_class text;v_manufacturer uuid;v_model text;x uuid;
BEGIN
 IF NOT private.phase085_can_manage_family(p_family_id) THEN RAISE EXCEPTION 'document family not manageable' USING ERRCODE='42501';END IF;
 SELECT row_version,title_by_locale,description_by_locale,document_language,classification,manufacturer_id,applicable_model
 INTO v_row,v_title,v_desc,v_language,v_class,v_manufacturer,v_model FROM public.technical_document_families WHERE id=p_family_id FOR UPDATE;
 IF NOT FOUND OR p_expected_version IS NULL OR p_expected_version<>v_row THEN RAISE EXCEPTION 'stale document family version' USING ERRCODE='40001';END IF;
 IF jsonb_typeof(p_metadata) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_metadata) AS keys(key) WHERE key NOT IN ('title_by_locale','description_by_locale','document_language','classification','manufacturer_id','applicable_model')) THEN RAISE EXCEPTION 'invalid document metadata patch' USING ERRCODE='22023';END IF;
 IF EXISTS(SELECT 1 FROM public.machine_documents md JOIN public.machines m ON m.id=md.machine_id WHERE md.document_family_id=p_family_id AND md.deleted_at IS NULL AND m.publication_status='published') OR EXISTS(SELECT 1 FROM public.listing_documents ld JOIN public.listings l ON l.id=ld.listing_id JOIN public.technical_document_versions v ON v.media_asset_id=ld.media_id WHERE v.family_id=p_family_id AND ld.deleted_at IS NULL AND l.publication_status='published') THEN RAISE EXCEPTION 'published references require approved revision workflow' USING ERRCODE='55000';END IF;
 IF p_metadata ? 'title_by_locale' THEN IF jsonb_typeof(p_metadata->'title_by_locale') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'invalid localized titles' USING ERRCODE='23514';END IF;v_title:=v_title||(p_metadata->'title_by_locale');END IF;
 IF p_metadata ? 'description_by_locale' THEN IF jsonb_typeof(p_metadata->'description_by_locale') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'invalid localized descriptions' USING ERRCODE='23514';END IF;v_desc:=v_desc||(p_metadata->'description_by_locale');END IF;
 IF p_metadata ? 'document_language' THEN v_language:=p_metadata->>'document_language';END IF;
 IF p_metadata ? 'classification' THEN v_class:=p_metadata->>'classification';END IF;
 IF p_metadata ? 'manufacturer_id' THEN v_manufacturer:=NULLIF(p_metadata->>'manufacturer_id','')::uuid;END IF;
 IF p_metadata ? 'applicable_model' THEN v_model:=NULLIF(p_metadata->>'applicable_model','');END IF;
 UPDATE public.technical_document_families SET title_by_locale=v_title,description_by_locale=v_desc,document_language=v_language,classification=v_class,manufacturer_id=v_manufacturer,applicable_model=v_model,row_version=row_version+1,updated_at=clock_timestamp() WHERE id=p_family_id;
 IF p_category_ids IS NOT NULL THEN
  IF cardinality(p_category_ids)>100 OR cardinality(p_category_ids)<>(SELECT count(DISTINCT id) FROM unnest(p_category_ids) id) OR EXISTS(SELECT 1 FROM unnest(p_category_ids) id WHERE NOT EXISTS(SELECT 1 FROM public.categories c WHERE c.id=id AND c.deleted_at IS NULL)) THEN RAISE EXCEPTION 'invalid category applicability' USING ERRCODE='23503';END IF;
  UPDATE public.technical_document_categories SET deleted_at=now(),deleted_by=auth.uid() WHERE family_id=p_family_id AND deleted_at IS NULL AND category_id<>ALL(p_category_ids);
  FOREACH x IN ARRAY p_category_ids LOOP INSERT INTO public.technical_document_categories(family_id,category_id,created_by) VALUES(p_family_id,x,auth.uid()) ON CONFLICT(family_id,category_id) DO UPDATE SET deleted_at=NULL,deleted_by=NULL WHERE technical_document_categories.deleted_at IS NOT NULL;END LOOP;
 END IF;
 RETURN (SELECT row_version FROM public.technical_document_families WHERE id=p_family_id);
END $$;
-- Use a true insertion timestamp for document-version ordering, not a transaction-start timestamp.
CREATE OR REPLACE FUNCTION private.phase085_stamp_document_version_created_at()
RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 NEW.created_at:=clock_timestamp();
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.phase085_stamp_document_version_created_at() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS phase085_document_version_created_at ON public.technical_document_versions;
CREATE TRIGGER phase085_document_version_created_at BEFORE INSERT ON public.technical_document_versions
 FOR EACH ROW EXECUTE FUNCTION private.phase085_stamp_document_version_created_at();
-- Keep machine associations on the same recorded-version availability rule as listings.
CREATE OR REPLACE FUNCTION public.phase084_attach_machine_document(p_machine_id uuid,p_version_id uuid,p_expected_version bigint,p_editor_manageable boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_machine_version bigint;v_family uuid;v_visibility text;v_creator uuid;v_asset uuid;v_order integer;v_existing uuid;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501';END IF;
 SELECT row_version INTO v_machine_version FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='draft' FOR UPDATE;
 IF NOT FOUND OR p_expected_version IS NULL OR p_expected_version<>v_machine_version THEN RAISE EXCEPTION 'stale version or draft machine unavailable' USING ERRCODE='40001';END IF;
 SELECT v.family_id,f.access_classification,f.created_by,v.media_asset_id INTO v_family,v_visibility,v_creator,v_asset
 FROM public.technical_document_versions v JOIN public.technical_document_families f ON f.id=v.family_id JOIN public.media_assets a ON a.id=v.media_asset_id
 WHERE v.id=p_version_id AND f.deleted_at IS NULL AND private.phase085_document_version_available(v.id) FOR UPDATE OF f,a;
 IF NOT FOUND THEN RAISE EXCEPTION 'ready document version unavailable' USING ERRCODE='P0002';END IF;
 IF v_visibility='owner_only' AND NOT private.has_role('owner') THEN RAISE EXCEPTION 'Owner-only document access required' USING ERRCODE='42501';END IF;
 IF private.has_role('editor') AND (v_visibility='owner_only' OR v_creator IS DISTINCT FROM auth.uid()) THEN RAISE EXCEPTION 'Editor may associate only their own permitted draft documents' USING ERRCODE='42501';END IF;
 IF private.has_role('editor') AND p_editor_manageable THEN RAISE EXCEPTION 'Editor cannot grant document permissions' USING ERRCODE='42501';END IF;
 IF EXISTS(SELECT 1 FROM public.machine_documents md WHERE md.machine_id=p_machine_id AND md.document_family_id=v_family AND md.deleted_at IS NULL) THEN
  UPDATE public.machine_documents SET document_version_id=p_version_id,editor_manageable=CASE WHEN private.has_role('editor') THEN true ELSE editor_manageable OR p_editor_manageable END,updated_at=now() WHERE machine_id=p_machine_id AND document_family_id=v_family AND deleted_at IS NULL;
 ELSE
  SELECT count(*)::integer INTO v_order FROM public.machine_documents WHERE machine_id=p_machine_id AND deleted_at IS NULL;
  IF v_order>=200 THEN RAISE EXCEPTION 'machine document association limit of 200 reached' USING ERRCODE='54000';END IF;
  SELECT COALESCE(max(sort_order),-1)+1 INTO v_order FROM public.machine_documents WHERE machine_id=p_machine_id AND deleted_at IS NULL;
  SELECT id INTO v_existing FROM public.machine_documents WHERE machine_id=p_machine_id AND document_family_id=v_family AND deleted_at IS NOT NULL ORDER BY updated_at DESC LIMIT 1;
  IF v_existing IS NULL THEN
   INSERT INTO public.machine_documents(machine_id,document_family_id,document_version_id,sort_order,editor_manageable,created_by) VALUES(p_machine_id,v_family,p_version_id,v_order,private.has_role('editor') OR p_editor_manageable,auth.uid());
  ELSE
   UPDATE public.machine_documents SET document_version_id=p_version_id,sort_order=v_order,editor_manageable=private.has_role('editor') OR p_editor_manageable,deleted_at=NULL,deleted_by=NULL,created_by=COALESCE(created_by,auth.uid()),updated_at=now() WHERE id=v_existing;
  END IF;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION public.phase085_attach_listing_document(p_machine_id uuid,p_listing_id uuid,p_version_id uuid,p_expected_version bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_family uuid;v_asset uuid;
BEGIN
 SELECT family_id,media_asset_id INTO v_family,v_asset FROM public.technical_document_versions WHERE id=p_version_id;
 IF NOT FOUND OR NOT private.phase085_can_manage_family(v_family) OR NOT private.phase085_document_version_available(p_version_id) THEN RAISE EXCEPTION 'available document version is not authorized for association' USING ERRCODE='42501';END IF;
 PERFORM public.phase084_attach_listing_document(p_machine_id,p_listing_id,p_version_id,p_expected_version);
 UPDATE public.listing_documents SET deleted_at=NULL,deleted_by=NULL,updated_at=now() WHERE listing_id=p_listing_id AND media_id=v_asset AND deleted_at IS NOT NULL;
END $$;

CREATE OR REPLACE FUNCTION public.phase085_library_document_object(p_version_id uuid)
RETURNS TABLE(storage_bucket text,storage_key text,mime_type text,original_filename text,byte_size bigint,sha256 text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
 RETURN QUERY SELECT a.storage_bucket,a.storage_key,a.mime_type,a.original_filename,a.byte_size,a.sha256::text
 FROM public.technical_document_versions v JOIN public.technical_document_families f ON f.id=v.family_id JOIN public.media_assets a ON a.id=v.media_asset_id
 WHERE v.id=p_version_id AND private.phase084_can_read_family(f.id) AND private.phase085_document_version_available(v.id);
 IF NOT FOUND THEN RAISE EXCEPTION 'authorized available document version unavailable' USING ERRCODE='42501';END IF;
END $$;

-- Keep association downloads on the same availability rule as association creation.
CREATE OR REPLACE FUNCTION public.phase084_authorized_document_object(p_machine_id uuid,p_version_id uuid)
RETURNS TABLE(asset_id uuid,bucket_id text,object_key text,mime_type text,original_filename text,sha256 text)
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501';END IF;
 RETURN QUERY SELECT a.id,a.storage_bucket,a.storage_key,a.mime_type,a.original_filename,a.sha256::text
 FROM public.machine_documents md JOIN public.machines m ON m.id=md.machine_id JOIN public.technical_document_families f ON f.id=md.document_family_id
 JOIN public.technical_document_versions v ON v.id=md.document_version_id JOIN public.media_assets a ON a.id=v.media_asset_id
 WHERE md.machine_id=p_machine_id AND v.id=p_version_id AND md.deleted_at IS NULL AND f.deleted_at IS NULL
 AND private.phase085_document_version_available(v.id)
 AND (private.has_role('owner') OR (f.access_classification<>'owner_only' AND (private.has_role('admin') OR (private.has_role('editor') AND m.publication_status='draft' AND (md.editor_manageable OR f.created_by=auth.uid())))));
 IF NOT FOUND THEN RAISE EXCEPTION 'authorized available document version not found' USING ERRCODE='P0002';END IF;
END $$;

CREATE OR REPLACE FUNCTION public.phase084_authorized_listing_document_object(p_machine_id uuid,p_listing_id uuid,p_version_id uuid)
RETURNS TABLE(asset_id uuid,bucket_id text,object_key text,mime_type text,original_filename text,sha256 text)
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff required' USING ERRCODE='42501';END IF;
 RETURN QUERY SELECT a.id,a.storage_bucket,a.storage_key,a.mime_type,a.original_filename,a.sha256::text
 FROM public.listings l JOIN public.machines m ON m.id=l.machine_id JOIN public.listing_documents ld ON ld.listing_id=l.id
 JOIN public.technical_document_versions v ON v.media_asset_id=ld.media_id JOIN public.technical_document_families f ON f.id=v.family_id JOIN public.media_assets a ON a.id=v.media_asset_id
 WHERE l.id=p_listing_id AND l.machine_id=p_machine_id AND v.id=p_version_id AND ld.deleted_at IS NULL AND l.deleted_at IS NULL AND m.deleted_at IS NULL AND f.deleted_at IS NULL
 AND private.phase085_document_version_available(v.id)
 AND (private.has_role('owner') OR (f.access_classification<>'owner_only' AND (private.has_role('admin') OR (private.has_role('editor') AND m.publication_status='draft' AND l.publication_status='draft' AND f.created_by=auth.uid()))));
 IF NOT FOUND THEN RAISE EXCEPTION 'authorized available offering version not found' USING ERRCODE='P0002';END IF;
END $$;

-- Replace the list RPC to add language filtering and authorization-scoped association counts.
DROP FUNCTION public.phase085_document_library_page(text,uuid,uuid,text,text,text,text,text,boolean,integer,integer,boolean);
CREATE FUNCTION public.phase085_document_library_page(p_query text DEFAULT NULL,p_category uuid DEFAULT NULL,p_manufacturer uuid DEFAULT NULL,p_model text DEFAULT NULL,p_classification text DEFAULT NULL,p_visibility text DEFAULT NULL,p_status text DEFAULT NULL,p_sort text DEFAULT 'updated_at',p_desc boolean DEFAULT true,p_page integer DEFAULT 1,p_page_size integer DEFAULT 20,p_archived boolean DEFAULT false,p_document_language text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_total bigint;v_items jsonb;v_q text:=NULLIF(btrim(p_query),'');
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff required' USING ERRCODE='42501';END IF;
 IF p_page NOT BETWEEN 1 AND 100000 OR p_page_size NOT BETWEEN 1 AND 100 OR p_sort NOT IN ('updated_at','title','classification','created_at') THEN RAISE EXCEPTION 'invalid page arguments' USING ERRCODE='22023';END IF;
 WITH visible AS (
  SELECT f.id,f.classification,f.document_language,f.title_by_locale,f.description_by_locale,f.manufacturer_id,f.applicable_model,f.access_classification,f.created_at,f.updated_at,f.deleted_at,f.row_version,m.name AS manufacturer_name,
   (SELECT count(*) FROM public.technical_document_versions v WHERE v.family_id=f.id) AS version_count,
   (SELECT count(*) FROM public.machine_documents md WHERE md.document_family_id=f.id AND md.deleted_at IS NULL AND private.phase085_can_read_machine_association(f.id,md.machine_id,md.editor_manageable)) AS machine_count,
   (SELECT count(*) FROM public.listing_documents ld JOIN public.technical_document_versions va ON va.media_asset_id=ld.media_id WHERE va.family_id=f.id AND ld.deleted_at IS NULL AND private.phase085_can_read_listing_association(f.id,ld.listing_id)) AS offering_count,
   (SELECT a.original_filename FROM public.technical_document_versions v JOIN public.media_assets a ON a.id=v.media_asset_id WHERE v.family_id=f.id ORDER BY v.created_at DESC,v.id DESC LIMIT 1) AS latest_filename,
   (SELECT a.processing_status FROM public.technical_document_versions v JOIN public.media_assets a ON a.id=v.media_asset_id WHERE v.family_id=f.id ORDER BY v.created_at DESC,v.id DESC LIMIT 1) AS latest_status,
   (SELECT v.id FROM public.technical_document_versions v WHERE v.family_id=f.id ORDER BY v.created_at DESC,v.id DESC LIMIT 1) AS latest_version,
   (SELECT a.original_filename FROM public.technical_document_versions v JOIN public.media_assets a ON a.id=v.media_asset_id WHERE v.family_id=f.id AND private.phase085_document_version_available(v.id) ORDER BY v.created_at DESC,v.id DESC LIMIT 1) AS latest_available_filename,
   (SELECT v.id FROM public.technical_document_versions v WHERE v.family_id=f.id AND private.phase085_document_version_available(v.id) ORDER BY v.created_at DESC,v.id DESC LIMIT 1) AS latest_available_version
  FROM public.technical_document_families f LEFT JOIN public.manufacturers m ON m.id=f.manufacturer_id WHERE private.phase084_can_read_family(f.id)
   AND ((p_archived AND f.deleted_at IS NOT NULL) OR (NOT p_archived AND f.deleted_at IS NULL))
   AND (p_category IS NULL OR EXISTS(SELECT 1 FROM public.technical_document_categories c WHERE c.family_id=f.id AND c.category_id=p_category AND c.deleted_at IS NULL))
   AND (p_manufacturer IS NULL OR f.manufacturer_id=p_manufacturer) AND (p_model IS NULL OR f.applicable_model ILIKE '%'||left(p_model,160)||'%')
   AND (p_document_language IS NULL OR lower(f.document_language)=lower(left(p_document_language,35)))
   AND (p_classification IS NULL OR f.classification=p_classification) AND (p_visibility IS NULL OR f.access_classification=p_visibility)
   AND (p_status IS NULL OR EXISTS(SELECT 1 FROM public.technical_document_versions v JOIN public.media_assets a ON a.id=v.media_asset_id WHERE v.family_id=f.id AND ((p_status='failed' AND a.processing_status='failed') OR (p_status='ready' AND private.phase085_document_version_available(v.id)) OR (p_status='pending' AND a.ingest_recovery_status<>'ready'))))
   AND (v_q IS NULL OR f.title_by_locale::text ILIKE '%'||left(v_q,100)||'%' OR f.description_by_locale::text ILIKE '%'||left(v_q,100)||'%' OR COALESCE(f.applicable_model,'') ILIKE '%'||left(v_q,100)||'%' OR EXISTS(SELECT 1 FROM public.manufacturers mx WHERE mx.id=f.manufacturer_id AND mx.name ILIKE '%'||left(v_q,100)||'%') OR EXISTS(SELECT 1 FROM public.technical_document_versions v JOIN public.media_assets a ON a.id=v.media_asset_id WHERE v.family_id=f.id AND a.original_filename ILIKE '%'||left(v_q,100)||'%'))
 ), counted AS (SELECT count(*) AS total FROM visible), page_rows AS (
  SELECT * FROM visible ORDER BY CASE WHEN p_sort='title' AND p_desc THEN title_by_locale->>'bg-BG' END DESC NULLS LAST,CASE WHEN p_sort='title' AND NOT p_desc THEN title_by_locale->>'bg-BG' END ASC NULLS LAST,CASE WHEN p_sort='classification' AND p_desc THEN classification END DESC,CASE WHEN p_sort='classification' AND NOT p_desc THEN classification END ASC,CASE WHEN p_sort='created_at' AND p_desc THEN created_at END DESC,CASE WHEN p_sort='created_at' AND NOT p_desc THEN created_at END ASC,CASE WHEN p_sort='updated_at' AND p_desc THEN updated_at END DESC,CASE WHEN p_sort='updated_at' AND NOT p_desc THEN updated_at END ASC,id LIMIT p_page_size OFFSET (p_page-1)*p_page_size
 ) SELECT counted.total,COALESCE((SELECT jsonb_agg(to_jsonb(page_rows)) FROM page_rows),'[]'::jsonb) INTO v_total,v_items FROM counted;
 RETURN jsonb_build_object('total',v_total,'page',p_page,'page_size',p_page_size,'items',v_items);
END $$;

CREATE OR REPLACE FUNCTION public.phase085_document_family_detail(p_family_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_result jsonb;v_manage boolean;
BEGIN
 IF NOT private.phase084_can_read_family(p_family_id) THEN RAISE EXCEPTION 'document family unavailable' USING ERRCODE='42501';END IF;
 v_manage:=private.phase085_can_manage_family(p_family_id);
 SELECT jsonb_build_object('family',to_jsonb(f)||jsonb_build_object('manufacturer_name',m.name,'can_manage',v_manage,
   'published_reference',EXISTS(SELECT 1 FROM public.machine_documents md JOIN public.machines mx ON mx.id=md.machine_id WHERE md.document_family_id=f.id AND md.deleted_at IS NULL AND mx.publication_status='published') OR EXISTS(SELECT 1 FROM public.listing_documents ld JOIN public.listings lx ON lx.id=ld.listing_id JOIN public.technical_document_versions vx ON vx.media_asset_id=ld.media_id WHERE vx.family_id=f.id AND ld.deleted_at IS NULL AND lx.publication_status='published')),
  'categories',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',c.id,'slug',c.slug,'name',ct.name) ORDER BY c.sort_order,c.slug) FROM public.technical_document_categories dc JOIN public.categories c ON c.id=dc.category_id LEFT JOIN public.category_translations ct ON ct.category_id=c.id AND ct.locale='bg-BG' WHERE dc.family_id=f.id AND dc.deleted_at IS NULL),'[]'::jsonb),
  'versions',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',v.id,'version_label',v.version_label,'supersedes_version_id',v.supersedes_version_id,'created_at',v.created_at,'asset_id',a.id,'original_filename',a.original_filename,'byte_size',a.byte_size,'sha256',a.sha256,'processing_status',a.processing_status,'ingest_recovery_status',a.ingest_recovery_status,'deleted_at',a.deleted_at,'available',private.phase085_document_version_available(v.id)) ORDER BY v.created_at DESC,v.id DESC) FROM public.technical_document_versions v JOIN public.media_assets a ON a.id=v.media_asset_id WHERE v.family_id=f.id),'[]'::jsonb),
  'machine_associations',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',md.id,'machine_id',md.machine_id,'catalog_number',mx.catalog_number,'machine_row_version',mx.row_version,'machine_publication_status',mx.publication_status,'version_id',v.id,'version_label',v.version_label,'original_filename',a.original_filename,'processing_status',a.processing_status,'ingest_recovery_status',a.ingest_recovery_status,'version_available',private.phase085_document_version_available(v.id),'deleted_at',md.deleted_at) ORDER BY md.created_at DESC) FROM public.machine_documents md JOIN public.machines mx ON mx.id=md.machine_id JOIN public.technical_document_versions v ON v.id=md.document_version_id JOIN public.media_assets a ON a.id=v.media_asset_id WHERE md.document_family_id=f.id AND private.phase085_can_read_machine_association(f.id,md.machine_id,md.editor_manageable)),'[]'::jsonb),
  'offering_associations',COALESCE((SELECT jsonb_agg(jsonb_build_object('listing_id',l.id,'kind',l.kind,'listing_code',l.listing_code,'publication_status',l.publication_status,'machine_id',l.machine_id,'machine_row_version',mx.row_version,'media_id',ld.media_id,'version_id',v.id,'version_label',v.version_label,'original_filename',a.original_filename,'processing_status',a.processing_status,'ingest_recovery_status',a.ingest_recovery_status,'version_available',private.phase085_document_version_available(v.id),'deleted_at',ld.deleted_at) ORDER BY l.kind,l.listing_code) FROM public.listing_documents ld JOIN public.technical_document_versions v ON v.media_asset_id=ld.media_id JOIN public.media_assets a ON a.id=ld.media_id JOIN public.listings l ON l.id=ld.listing_id JOIN public.machines mx ON mx.id=l.machine_id WHERE v.family_id=f.id AND private.phase085_can_read_listing_association(f.id,l.id)),'[]'::jsonb))
 INTO v_result FROM public.technical_document_families f LEFT JOIN public.manufacturers m ON m.id=f.manufacturer_id WHERE f.id=p_family_id;
 RETURN v_result;
END $$;

REVOKE ALL ON FUNCTION public.phase085_document_library_page(text,uuid,uuid,text,text,text,text,text,boolean,integer,integer,boolean,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.phase085_document_library_page(text,uuid,uuid,text,text,text,text,text,boolean,integer,integer,boolean,text) TO authenticated;
REVOKE ALL ON FUNCTION public.phase085_register_library_document(jsonb,jsonb,uuid),public.phase085_set_library_ingest_status(uuid,text,text),public.phase085_classify_stale_recovery(uuid),public.phase085_retire_incomplete_document(uuid),public.phase085_attach_listing_document(uuid,uuid,uuid,bigint),public.phase085_library_document_object(uuid),public.phase085_document_family_detail(uuid),public.phase084_authorized_document_object(uuid,uuid),public.phase084_authorized_listing_document_object(uuid,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.phase085_register_library_document(jsonb,jsonb,uuid),public.phase085_set_library_ingest_status(uuid,text,text),public.phase085_classify_stale_recovery(uuid),public.phase085_retire_incomplete_document(uuid),public.phase085_attach_listing_document(uuid,uuid,uuid,bigint),public.phase085_library_document_object(uuid),public.phase085_document_family_detail(uuid),public.phase084_authorized_document_object(uuid,uuid),public.phase084_authorized_listing_document_object(uuid,uuid,uuid) TO authenticated;

COMMIT;






