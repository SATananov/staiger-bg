BEGIN;

ALTER TABLE public.media_assets
  ADD COLUMN ingest_recovery_status text NOT NULL DEFAULT 'ready'
  CHECK (ingest_recovery_status IN ('upload_pending','source_outcome_unknown','source_preserved','derivatives_incomplete','ready'));
CREATE INDEX media_assets_recovery_status_idx ON public.media_assets(ingest_recovery_status)
  WHERE media_kind='image' AND variant_name='original' AND ingest_recovery_status<>'ready';

-- Dossier mutations already take the machine lock; this trigger ensures every
-- accepted association/metadata/order change advances that aggregate version.
CREATE TRIGGER phase083_machine_media_aggregate_version
  AFTER INSERT OR UPDATE OR DELETE ON public.machine_media
  FOR EACH ROW EXECUTE FUNCTION private.phase081_bump_machine_version();

CREATE OR REPLACE FUNCTION public.phase083_register_machine_image(p_machine_id uuid,p_asset jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_id uuid; v_parent uuid; v_variant text; v_key text; v_bucket text; v_hash text;
  v_filename text; v_provenance jsonb; v_machine uuid; v_recovery text;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN
    RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501';
  END IF;
  IF jsonb_typeof(p_asset) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'invalid media metadata' USING ERRCODE='22023'; END IF;
  PERFORM 1 FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='draft' FOR KEY SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'machine unavailable or published media requires an approved revision' USING ERRCODE='55000'; END IF;
  v_id:=(p_asset->>'id')::uuid; v_parent:=NULLIF(p_asset->>'original_asset_id','')::uuid;
  v_variant:=p_asset->>'variant_name'; v_key:=p_asset->>'storage_key'; v_bucket:=p_asset->>'storage_bucket';
  v_hash:=p_asset->>'sha256'; v_filename:=p_asset->>'original_filename';
  v_recovery:=COALESCE(p_asset->>'ingest_recovery_status',CASE WHEN v_variant='original' THEN 'upload_pending' ELSE 'ready' END);
  IF p_asset->>'media_kind' IS DISTINCT FROM 'image' OR v_id IS NULL OR v_hash IS NULL OR v_hash !~ '^[0-9a-f]{64}$'
    OR p_asset->>'mime_type' IS NULL OR p_asset->>'mime_type' NOT IN ('image/jpeg','image/png','image/webp')
    OR COALESCE((p_asset->>'byte_size')::bigint,0) NOT BETWEEN 1 AND 20971520
    OR COALESCE((p_asset->>'width_px')::integer,0) NOT BETWEEN 1 AND 30000
    OR COALESCE((p_asset->>'height_px')::integer,0) NOT BETWEEN 1 AND 30000
    OR (p_asset->>'width_px')::bigint*(p_asset->>'height_px')::bigint>40000000
    OR v_filename IS NULL OR length(v_filename) NOT BETWEEN 1 AND 255
    OR v_filename ~ '[[:cntrl:]/]' OR position(chr(92) in v_filename)>0
    OR v_variant IS NULL OR v_variant NOT IN ('original','main','thumbnail')
    OR v_recovery NOT IN ('upload_pending','source_outcome_unknown','source_preserved','derivatives_incomplete','ready') THEN
    RAISE EXCEPTION 'invalid machine image metadata' USING ERRCODE='23514';
  END IF;
  v_provenance:=COALESCE(p_asset->'source_provenance','{}'::jsonb);
  IF jsonb_typeof(v_provenance) IS DISTINCT FROM 'object'
    OR v_provenance->>'entity_kind' IS DISTINCT FROM 'machine'
    OR v_provenance->>'entity_id' IS DISTINCT FROM p_machine_id::text THEN
    RAISE EXCEPTION 'image provenance does not match the draft machine' USING ERRCODE='23514';
  END IF;
  IF v_variant='original' THEN
    IF v_parent IS NOT NULL OR v_bucket IS DISTINCT FROM 'media-originals' OR v_key IS NULL
      OR v_key !~ ('^'||p_machine_id::text||'/'||v_id::text||'/'||v_hash||'\.(jpg|png|webp)$')
      OR v_recovery NOT IN ('upload_pending','source_outcome_unknown','source_preserved','derivatives_incomplete','ready') THEN
      RAISE EXCEPTION 'invalid immutable source object address' USING ERRCODE='23514';
    END IF;
  ELSE
    IF v_parent IS NULL OR v_bucket IS DISTINCT FROM 'machine-images' OR p_asset->>'mime_type'<>'image/webp' THEN
      RAISE EXCEPTION 'invalid image derivative metadata' USING ERRCODE='23514';
    END IF;
    SELECT (a.source_provenance->>'entity_id')::uuid INTO v_machine FROM public.media_assets a
      WHERE a.id=v_parent AND a.media_kind='image' AND a.variant_name='original'
        AND a.storage_bucket='media-originals' AND a.deleted_at IS NULL
        AND a.source_provenance->>'uploaded_by'=auth.uid()::text FOR UPDATE;
    IF v_machine IS DISTINCT FROM p_machine_id OR v_key IS DISTINCT FROM format('%s/%s/%s/%s-%s.webp',p_machine_id,v_parent,v_id,v_variant,v_hash) THEN
      RAISE EXCEPTION 'derivative does not match an authorized source image' USING ERRCODE='23514';
    END IF;
  END IF;
  IF private.has_role('editor') AND NOT private.has_role('admin') AND NOT private.has_role('owner')
    AND v_provenance->>'uploaded_by' IS DISTINCT FROM auth.uid()::text THEN
    RAISE EXCEPTION 'image is outside the Editor upload scope' USING ERRCODE='42501';
  END IF;
  v_provenance:=(v_provenance-'uploaded_by')||jsonb_build_object('uploaded_by',auth.uid(),'entity_kind','machine','entity_id',p_machine_id,'source','phase083_machine_gallery');
  INSERT INTO public.media_assets(id,storage_key,sha256,mime_type,byte_size,media_kind,original_asset_id,
    review_status,is_public_approved,storage_bucket,original_filename,width_px,height_px,processing_status,
    variant_name,source_provenance,ingest_recovery_status)
  VALUES(v_id,v_key,v_hash,p_asset->>'mime_type',(p_asset->>'byte_size')::bigint,'image',v_parent,
    'draft',false,v_bucket,v_filename,NULLIF(p_asset->>'width_px','')::integer,
    NULLIF(p_asset->>'height_px','')::integer,'queued',v_variant,v_provenance,
    CASE WHEN v_variant='original' THEN v_recovery ELSE 'ready' END);
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.phase083_set_machine_image_recovery_status(p_asset_id uuid,p_status text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_machine uuid; v_existing text;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN
    RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501';
  END IF;
  IF p_status NOT IN ('source_outcome_unknown','source_preserved','derivatives_incomplete','ready') THEN
    RAISE EXCEPTION 'invalid image recovery status' USING ERRCODE='22023';
  END IF;
  SELECT (source_provenance->>'entity_id')::uuid,ingest_recovery_status INTO v_machine,v_existing
    FROM public.media_assets WHERE id=p_asset_id AND media_kind='image' AND variant_name='original' AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.machines WHERE id=v_machine AND deleted_at IS NULL AND publication_status='draft') THEN
    RAISE EXCEPTION 'draft image recovery record is unavailable' USING ERRCODE='55000';
  END IF;
  IF private.has_role('editor') AND NOT private.has_role('admin') AND NOT private.has_role('owner')
    AND NOT EXISTS(SELECT 1 FROM public.media_assets WHERE id=p_asset_id AND source_provenance->>'uploaded_by'=auth.uid()::text) THEN
    RAISE EXCEPTION 'image is outside the Editor upload scope' USING ERRCODE='42501';
  END IF;
  IF NOT (
    (v_existing='upload_pending' AND p_status IN ('source_outcome_unknown','source_preserved')) OR
    (v_existing='source_outcome_unknown' AND p_status='source_preserved') OR
    (v_existing='source_preserved' AND p_status IN ('derivatives_incomplete','ready')) OR
    (v_existing='derivatives_incomplete' AND p_status IN ('source_preserved','ready')) OR
    (v_existing=p_status)
  ) THEN RAISE EXCEPTION 'invalid image recovery transition' USING ERRCODE='23514'; END IF;
  UPDATE public.media_assets SET ingest_recovery_status=p_status WHERE id=p_asset_id;
END $$;

CREATE OR REPLACE FUNCTION public.phase083_attach_machine_image(p_machine_id uuid,p_media_id uuid,p_expected_version bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_version bigint; v_order integer; v_source jsonb;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN
    RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501';
  END IF;
  IF EXISTS(SELECT 1 FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='published') THEN RAISE EXCEPTION 'published media requires an approved revision' USING ERRCODE='55000'; END IF;
  SELECT row_version INTO v_version FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='draft' FOR UPDATE;
  IF NOT FOUND OR p_expected_version IS NULL OR v_version<>p_expected_version THEN RAISE EXCEPTION 'stale version or draft machine unavailable' USING ERRCODE='40001'; END IF;
  SELECT source_provenance INTO v_source FROM public.media_assets WHERE id=p_media_id AND media_kind='image'
    AND variant_name='original' AND storage_bucket='media-originals' AND deleted_at IS NULL
    AND processing_status IN ('review','ready') AND review_status<>'rejected' AND ingest_recovery_status='ready' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'eligible original image not found' USING ERRCODE='P0002'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.media_assets d WHERE d.original_asset_id=p_media_id AND d.media_kind='image' AND d.variant_name='thumbnail' AND d.storage_bucket='machine-images' AND d.mime_type='image/webp' AND d.processing_status IN ('review','ready') AND d.deleted_at IS NULL) THEN RAISE EXCEPTION 'processed thumbnail is not available' USING ERRCODE='23514'; END IF;
  IF private.has_role('editor') AND NOT private.has_role('admin') AND NOT private.has_role('owner')
    AND v_source->>'uploaded_by'<>auth.uid()::text THEN RAISE EXCEPTION 'image is outside the Editor upload scope' USING ERRCODE='42501'; END IF;
  SELECT count(*)::integer INTO v_order FROM public.machine_media WHERE machine_id=p_machine_id AND deleted_at IS NULL;
  IF v_order>=200 THEN RAISE EXCEPTION 'machine gallery limit of 200 images reached' USING ERRCODE='54000'; END IF;
  SELECT COALESCE(max(sort_order),-1)+1 INTO v_order FROM public.machine_media WHERE machine_id=p_machine_id AND deleted_at IS NULL;
  INSERT INTO public.machine_media(machine_id,media_id,sort_order,is_main,deleted_at)
    VALUES(p_machine_id,p_media_id,v_order,false,NULL)
    ON CONFLICT(machine_id,media_id) DO UPDATE SET sort_order=EXCLUDED.sort_order,is_main=false,deleted_at=NULL
      WHERE public.machine_media.deleted_at IS NOT NULL;
END $$;

CREATE OR REPLACE FUNCTION public.phase083_remove_machine_image(p_machine_id uuid,p_media_id uuid,p_expected_version bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_version bigint;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN
    RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501';
  END IF;
  IF EXISTS(SELECT 1 FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='published') THEN
    RAISE EXCEPTION 'published media requires an approved revision' USING ERRCODE='55000';
  END IF;
  SELECT row_version INTO v_version FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='draft' FOR UPDATE;
  IF NOT FOUND OR p_expected_version IS NULL OR v_version<>p_expected_version THEN RAISE EXCEPTION 'stale version or draft machine unavailable' USING ERRCODE='40001'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.machine_media mm JOIN public.media_assets a ON a.id=mm.media_id
    WHERE mm.machine_id=p_machine_id AND mm.media_id=p_media_id AND mm.deleted_at IS NULL AND a.media_kind='image'
      AND (private.has_role('owner') OR private.has_role('admin') OR a.source_provenance->>'uploaded_by'=auth.uid()::text)) THEN
    RAISE EXCEPTION 'image association unavailable' USING ERRCODE='42501';
  END IF;
  UPDATE public.machine_media SET deleted_at=now(),is_main=false
    WHERE machine_id=p_machine_id AND media_id=p_media_id AND deleted_at IS NULL;
  -- Editors remove only their own row; leave all other uploaders' positions
  -- untouched. Owner and Administrator may normalize the complete gallery.
  IF private.has_role('owner') OR private.has_role('admin') THEN
    WITH ordered AS (SELECT media_id,(row_number() OVER(ORDER BY sort_order,media_id)-1)::integer AS position
      FROM public.machine_media WHERE machine_id=p_machine_id AND deleted_at IS NULL)
    UPDATE public.machine_media mm SET sort_order=ordered.position FROM ordered
      WHERE mm.machine_id=p_machine_id AND mm.media_id=ordered.media_id AND mm.sort_order<>ordered.position;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.phase083_reorder_machine_gallery(p_machine_id uuid,p_media_ids uuid[],p_expected_version bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_version bigint; v_count integer;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501'; END IF;
  IF EXISTS(SELECT 1 FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='published') THEN RAISE EXCEPTION 'published media requires an approved revision' USING ERRCODE='55000'; END IF;
  SELECT row_version INTO v_version FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='draft' FOR UPDATE;
  IF NOT FOUND OR p_expected_version IS NULL OR v_version<>p_expected_version THEN RAISE EXCEPTION 'stale version or draft machine unavailable' USING ERRCODE='40001'; END IF;
  IF p_media_ids IS NULL OR cardinality(p_media_ids)>200 OR EXISTS(SELECT 1 FROM unnest(p_media_ids) x WHERE x IS NULL)
    OR (SELECT count(DISTINCT x) FROM unnest(p_media_ids) x)<>cardinality(p_media_ids) THEN RAISE EXCEPTION 'invalid gallery order' USING ERRCODE='22023'; END IF;
  IF private.has_role('editor') AND NOT private.has_role('admin') AND NOT private.has_role('owner') THEN
    SELECT count(*)::integer INTO v_count FROM public.machine_media mm JOIN public.media_assets a ON a.id=mm.media_id
      WHERE mm.machine_id=p_machine_id AND mm.deleted_at IS NULL AND a.source_provenance->>'uploaded_by'=auth.uid()::text;
    IF v_count<>cardinality(p_media_ids)
      OR EXISTS(SELECT unnest(p_media_ids) EXCEPT SELECT mm.media_id FROM public.machine_media mm JOIN public.media_assets a ON a.id=mm.media_id
        WHERE mm.machine_id=p_machine_id AND mm.deleted_at IS NULL AND a.source_provenance->>'uploaded_by'=auth.uid()::text)
      OR EXISTS(SELECT mm.media_id FROM public.machine_media mm JOIN public.media_assets a ON a.id=mm.media_id
        WHERE mm.machine_id=p_machine_id AND mm.deleted_at IS NULL AND a.source_provenance->>'uploaded_by'=auth.uid()::text
        EXCEPT SELECT unnest(p_media_ids)) THEN RAISE EXCEPTION 'Editor order must contain only their active images exactly once' USING ERRCODE='42501'; END IF;
    WITH slots AS (
      SELECT mm.sort_order,row_number() OVER(ORDER BY mm.sort_order,mm.media_id) AS position
      FROM public.machine_media mm JOIN public.media_assets a ON a.id=mm.media_id
      WHERE mm.machine_id=p_machine_id AND mm.deleted_at IS NULL AND a.source_provenance->>'uploaded_by'=auth.uid()::text
    ), requested AS (SELECT value AS media_id,ordinality AS position FROM unnest(p_media_ids) WITH ORDINALITY AS x(value,ordinality))
    UPDATE public.machine_media mm SET sort_order=slots.sort_order FROM requested r JOIN slots USING(position)
      WHERE mm.machine_id=p_machine_id AND mm.media_id=r.media_id AND mm.deleted_at IS NULL AND mm.sort_order<>slots.sort_order;
  ELSE
    SELECT count(*)::integer INTO v_count FROM public.machine_media WHERE machine_id=p_machine_id AND deleted_at IS NULL;
    IF v_count<>cardinality(p_media_ids) OR EXISTS(SELECT media_id FROM public.machine_media WHERE machine_id=p_machine_id AND deleted_at IS NULL EXCEPT SELECT unnest(p_media_ids))
      OR EXISTS(SELECT unnest(p_media_ids) EXCEPT SELECT media_id FROM public.machine_media WHERE machine_id=p_machine_id AND deleted_at IS NULL) THEN
      RAISE EXCEPTION 'gallery order must include every active association exactly once' USING ERRCODE='23514';
    END IF;
    WITH ordered AS (SELECT value AS media_id,(ordinality-1)::integer AS position FROM unnest(p_media_ids) WITH ORDINALITY AS x(value,ordinality))
    UPDATE public.machine_media mm SET sort_order=ordered.position FROM ordered
      WHERE mm.machine_id=p_machine_id AND mm.media_id=ordered.media_id AND mm.deleted_at IS NULL AND mm.sort_order<>ordered.position;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.phase083_set_machine_main_image(p_machine_id uuid,p_media_id uuid,p_expected_version bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_version bigint; v_source jsonb;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501'; END IF;
  IF EXISTS(SELECT 1 FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='published') THEN RAISE EXCEPTION 'published media requires an approved revision' USING ERRCODE='55000'; END IF;
  SELECT row_version INTO v_version FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='draft' FOR UPDATE;
  IF NOT FOUND OR p_expected_version IS NULL OR v_version<>p_expected_version THEN RAISE EXCEPTION 'stale version or draft machine unavailable' USING ERRCODE='40001'; END IF;
  SELECT source_provenance INTO v_source FROM public.media_assets WHERE id=p_media_id AND media_kind='image' AND variant_name='original'
    AND deleted_at IS NULL AND ingest_recovery_status='ready' FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.machine_media WHERE machine_id=p_machine_id AND media_id=p_media_id AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'image association unavailable' USING ERRCODE='42501';
  END IF;
  IF private.has_role('editor') AND NOT private.has_role('admin') AND NOT private.has_role('owner') THEN
    IF v_source->>'uploaded_by' IS DISTINCT FROM auth.uid()::text THEN RAISE EXCEPTION 'image is outside the Editor upload scope' USING ERRCODE='42501'; END IF;
    IF EXISTS(SELECT 1 FROM public.machine_media mm JOIN public.media_assets a ON a.id=mm.media_id
      WHERE mm.machine_id=p_machine_id AND mm.deleted_at IS NULL AND mm.is_main AND mm.media_id<>p_media_id
        AND a.source_provenance->>'uploaded_by' IS DISTINCT FROM auth.uid()::text) THEN
      RAISE EXCEPTION 'Editor cannot replace another uploader main image' USING ERRCODE='P0831';
    END IF;
  END IF;
  UPDATE public.machine_media SET is_main=false WHERE machine_id=p_machine_id AND deleted_at IS NULL AND is_main AND media_id<>p_media_id
    AND (private.has_role('owner') OR private.has_role('admin') OR EXISTS(SELECT 1 FROM public.media_assets a
      WHERE a.id=public.machine_media.media_id AND a.source_provenance->>'uploaded_by'=auth.uid()::text));
  UPDATE public.machine_media SET is_main=true WHERE machine_id=p_machine_id AND media_id=p_media_id AND deleted_at IS NULL AND NOT is_main;
END $$;

CREATE OR REPLACE FUNCTION public.phase083_retire_unassociated_machine_image(p_asset_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_ids uuid[]; v_root uuid;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
    RAISE EXCEPTION 'Owner or Administrator with verified MFA required' USING ERRCODE='42501';
  END IF;
  SELECT CASE WHEN variant_name='original' THEN id ELSE original_asset_id END INTO v_root
    FROM public.media_assets WHERE id=p_asset_id AND media_kind='image' AND deleted_at IS NULL;
  IF NOT FOUND OR v_root IS NULL THEN RAISE EXCEPTION 'active original image not found' USING ERRCODE='P0002'; END IF;
  PERFORM 1 FROM public.media_assets WHERE id=v_root AND variant_name='original' AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'active original image not found' USING ERRCODE='P0002'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.media_assets WHERE id=v_root AND (
      (processing_status='failed' AND ingest_recovery_status IN ('source_outcome_unknown','source_preserved','derivatives_incomplete'))
      OR (processing_status IN ('review','ready') AND ingest_recovery_status='ready'))) THEN
    RAISE EXCEPTION 'image upload is still active or has no confirmed recovery outcome' USING ERRCODE='55000';
  END IF;
  SELECT array_agg(id) INTO v_ids FROM public.media_assets WHERE id=v_root OR original_asset_id=v_root;
  IF EXISTS(SELECT 1 FROM public.machine_media WHERE media_id=ANY(v_ids) AND deleted_at IS NULL) OR
     EXISTS(SELECT 1 FROM public.listing_documents WHERE media_id=ANY(v_ids)) OR
     EXISTS(SELECT 1 FROM public.category_media WHERE media_id=ANY(v_ids) AND deleted_at IS NULL) OR
     EXISTS(SELECT 1 FROM public.company_media WHERE media_id=ANY(v_ids) AND deleted_at IS NULL) OR
     EXISTS(SELECT 1 FROM public.project_media WHERE media_id=ANY(v_ids) AND deleted_at IS NULL) OR
     EXISTS(SELECT 1 FROM public.hero_slides WHERE media_id=ANY(v_ids)) THEN
    RAISE EXCEPTION 'referenced image cannot be retired; associations must be reviewed first' USING ERRCODE='23503';
  END IF;
  UPDATE public.media_assets SET deleted_at=now(),deleted_by=auth.uid(),is_public_approved=false,review_status='rejected'
    WHERE id=ANY(v_ids) AND deleted_at IS NULL;
END $$;

CREATE OR REPLACE FUNCTION public.phase083_classify_stale_machine_image_recovery(p_asset_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_machine uuid; v_processing text; v_recovery text; v_created timestamptz;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
    RAISE EXCEPTION 'Owner or Administrator with verified MFA required' USING ERRCODE='42501';
  END IF;
  SELECT (source_provenance->>'entity_id')::uuid,processing_status,ingest_recovery_status,created_at
    INTO v_machine,v_processing,v_recovery,v_created
    FROM public.media_assets WHERE id=p_asset_id AND media_kind='image' AND variant_name='original' AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.machines WHERE id=v_machine AND deleted_at IS NULL AND publication_status='draft') THEN
    RAISE EXCEPTION 'draft image recovery record is unavailable' USING ERRCODE='55000';
  END IF;
  IF v_created>now()-interval '15 minutes' OR v_processing NOT IN ('queued','processing') THEN
    RAISE EXCEPTION 'image upload is not stale or has already reached a terminal state' USING ERRCODE='P0832';
  END IF;
  IF EXISTS(SELECT 1 FROM public.machine_media WHERE media_id=p_asset_id AND deleted_at IS NULL) OR
     EXISTS(SELECT 1 FROM public.listing_documents WHERE media_id=p_asset_id) OR
     EXISTS(SELECT 1 FROM public.category_media WHERE media_id=p_asset_id AND deleted_at IS NULL) OR
     EXISTS(SELECT 1 FROM public.company_media WHERE media_id=p_asset_id AND deleted_at IS NULL) OR
     EXISTS(SELECT 1 FROM public.project_media WHERE media_id=p_asset_id AND deleted_at IS NULL) OR
     EXISTS(SELECT 1 FROM public.hero_slides WHERE media_id=p_asset_id) THEN
    RAISE EXCEPTION 'referenced image cannot be classified as incomplete' USING ERRCODE='P0833';
  END IF;
  UPDATE public.media_assets SET processing_status='failed',
    ingest_recovery_status=CASE WHEN v_recovery='source_preserved' THEN 'derivatives_incomplete' ELSE 'source_outcome_unknown' END
    WHERE id=p_asset_id;
END $$;

CREATE OR REPLACE FUNCTION public.phase081_attach_media(
  p_entity_kind text,p_entity_id uuid,p_media_id uuid,p_expected_version bigint DEFAULT NULL
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_machine uuid; v_version bigint;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
    RAISE EXCEPTION 'Administrator or Owner with verified MFA required' USING ERRCODE='42501'; END IF;
  IF p_entity_kind='machine' THEN
    PERFORM public.phase083_attach_machine_image(p_entity_id,p_media_id,p_expected_version);
    RETURN;
  ELSIF p_entity_kind IN ('document','private_document') THEN
    SELECT l.machine_id INTO v_machine FROM public.listings l WHERE l.id=p_entity_id AND l.deleted_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'machine or offering unavailable' USING ERRCODE='P0002'; END IF;
    SELECT row_version INTO v_version FROM public.machines WHERE id=v_machine AND deleted_at IS NULL AND publication_status='draft' FOR UPDATE;
    IF NOT FOUND OR p_expected_version IS NULL OR v_version<>p_expected_version THEN RAISE EXCEPTION 'stale version or draft machine unavailable' USING ERRCODE='40001'; END IF;
  ELSIF p_entity_kind='category' AND NOT EXISTS(SELECT 1 FROM public.categories WHERE id=p_entity_id AND deleted_at IS NULL AND publication_status='draft') THEN
    RAISE EXCEPTION 'published category media requires an approved revision' USING ERRCODE='55000';
  ELSIF p_entity_kind='company' AND NOT EXISTS(SELECT 1 FROM public.company_profile WHERE id=p_entity_id AND publication_status='draft') THEN
    RAISE EXCEPTION 'published company media requires an approved revision' USING ERRCODE='55000';
  ELSIF p_entity_kind='project' AND NOT EXISTS(SELECT 1 FROM public.projects WHERE id=p_entity_id AND deleted_at IS NULL AND publication_status='draft') THEN
    RAISE EXCEPTION 'published project media requires an approved revision' USING ERRCODE='55000';
  END IF;
  PERFORM public.phase06_attach_media(p_entity_kind,p_entity_id,p_media_id);
END $$;

CREATE OR REPLACE FUNCTION public.phase081_set_main_image(p_machine_id uuid,p_media_id uuid,p_expected_version bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
    RAISE EXCEPTION 'Administrator or Owner with verified MFA required' USING ERRCODE='42501'; END IF;
  PERFORM public.phase083_set_machine_main_image(p_machine_id,p_media_id,p_expected_version);
END $$;

DROP FUNCTION public.phase083_list_unassociated_machine_images(uuid);
CREATE FUNCTION public.phase083_list_unassociated_machine_images(p_machine_id uuid)
RETURNS TABLE(asset_id uuid,original_filename text,processing_status text,ingest_recovery_status text,created_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor'))
    OR NOT EXISTS(SELECT 1 FROM public.machines m WHERE m.id=p_machine_id AND m.deleted_at IS NULL AND m.publication_status='draft') THEN
    RAISE EXCEPTION 'verified draft reconciliation access required' USING ERRCODE='42501';
  END IF;
  RETURN QUERY SELECT a.id,a.original_filename,a.processing_status,a.ingest_recovery_status,a.created_at
    FROM public.media_assets a
    WHERE a.media_kind='image' AND a.variant_name='original' AND a.storage_bucket='media-originals'
      AND a.deleted_at IS NULL AND (
        a.processing_status IN ('failed','queued','processing')
        OR a.ingest_recovery_status IN ('upload_pending','source_outcome_unknown','source_preserved','derivatives_incomplete'))
      AND a.source_provenance->>'entity_kind'='machine' AND a.source_provenance->>'entity_id'=p_machine_id::text
      AND (private.has_role('owner') OR private.has_role('admin') OR a.source_provenance->>'uploaded_by'=auth.uid()::text)
      AND NOT EXISTS(SELECT 1 FROM public.machine_media mm WHERE mm.media_id=a.id AND mm.deleted_at IS NULL)
      AND NOT EXISTS(SELECT 1 FROM public.listing_documents ld WHERE ld.media_id=a.id)
      AND NOT EXISTS(SELECT 1 FROM public.category_media cm WHERE cm.media_id=a.id AND cm.deleted_at IS NULL)
      AND NOT EXISTS(SELECT 1 FROM public.company_media cm WHERE cm.media_id=a.id AND cm.deleted_at IS NULL)
      AND NOT EXISTS(SELECT 1 FROM public.project_media pm WHERE pm.media_id=a.id AND pm.deleted_at IS NULL)
      AND NOT EXISTS(SELECT 1 FROM public.hero_slides hs WHERE hs.media_id=a.id)
    ORDER BY a.created_at,a.id LIMIT 100;
END $$;

REVOKE ALL ON FUNCTION public.phase083_set_machine_image_recovery_status(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.phase083_set_machine_image_recovery_status(uuid,text) TO authenticated;
REVOKE ALL ON FUNCTION public.phase083_list_unassociated_machine_images(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.phase083_list_unassociated_machine_images(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.phase083_classify_stale_machine_image_recovery(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.phase083_classify_stale_machine_image_recovery(uuid) TO authenticated;

COMMIT;
