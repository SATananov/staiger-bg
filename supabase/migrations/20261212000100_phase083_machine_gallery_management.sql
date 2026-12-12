BEGIN;

-- Protect media identity and references. Associations are soft removed; an
-- original cannot be hard deleted through an authenticated database session.
REVOKE DELETE ON public.media_assets FROM PUBLIC,anon,authenticated;
REVOKE INSERT,UPDATE,DELETE ON public.machine_media FROM PUBLIC,anon,authenticated;
CREATE POLICY phase083_media_image_insert_guard ON public.media_assets AS RESTRICTIVE
  FOR INSERT TO authenticated WITH CHECK (
    media_kind<>'image' OR (
      variant_name IN ('original','main','thumbnail') AND NOT is_public_approved AND review_status='draft'
      AND source_provenance->>'entity_kind'='machine'
      AND EXISTS(SELECT 1 FROM public.machines m WHERE m.id::text=source_provenance->>'entity_id'
        AND m.publication_status='draft' AND m.deleted_at IS NULL)
      AND (NOT private.has_role('editor') OR private.has_role('admin') OR private.has_role('owner')
        OR source_provenance->>'uploaded_by'=auth.uid()::text)
    )
  );
CREATE POLICY phase083_editor_draft_gallery_read ON public.machine_media FOR SELECT TO authenticated
  USING (private.has_role('editor') AND EXISTS(
    SELECT 1 FROM public.machines m JOIN public.media_assets a ON a.id=public.machine_media.media_id
    WHERE m.id=public.machine_media.machine_id AND m.publication_status='draft' AND m.deleted_at IS NULL
      AND a.media_kind='image' AND a.source_provenance->>'uploaded_by'=auth.uid()::text
  ));
-- This policy does not query machine_media: the gallery policy below reads
-- media_assets and must not create an RLS recursion cycle.
CREATE POLICY phase083_staff_media_metadata_read ON public.media_assets FOR SELECT TO authenticated
  USING (private.has_role('owner') OR private.has_role('admin') OR
    (private.has_role('editor') AND media_kind='image' AND source_provenance->>'uploaded_by'=auth.uid()::text));

CREATE OR REPLACE FUNCTION public.phase083_register_machine_image(p_machine_id uuid,p_asset jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_id uuid; v_parent uuid; v_variant text; v_key text; v_bucket text; v_hash text;
  v_filename text; v_provenance jsonb; v_machine uuid;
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
  IF p_asset->>'media_kind' IS DISTINCT FROM 'image' OR v_id IS NULL OR v_hash IS NULL OR v_hash !~ '^[0-9a-f]{64}$'
    OR p_asset->>'mime_type' IS NULL OR p_asset->>'mime_type' NOT IN ('image/jpeg','image/png','image/webp')
    OR COALESCE((p_asset->>'byte_size')::bigint,0) NOT BETWEEN 1 AND 20971520
    OR COALESCE((p_asset->>'width_px')::integer,0) NOT BETWEEN 1 AND 30000
    OR COALESCE((p_asset->>'height_px')::integer,0) NOT BETWEEN 1 AND 30000
    OR (p_asset->>'width_px')::bigint*(p_asset->>'height_px')::bigint>40000000
    OR v_filename IS NULL OR length(v_filename) NOT BETWEEN 1 AND 255
    OR v_filename ~ '[[:cntrl:]/]' OR position(chr(92) in v_filename)>0
    OR v_variant IS NULL OR v_variant NOT IN ('original','main','thumbnail') THEN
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
      OR v_key !~ ('^'||p_machine_id::text||'/'||v_id::text||'/'||v_hash||'\.(jpg|png|webp)$') THEN
      RAISE EXCEPTION 'invalid immutable source object address' USING ERRCODE='23514';
    END IF;
  ELSE
    IF v_parent IS NULL OR v_bucket IS DISTINCT FROM 'machine-images' OR p_asset->>'mime_type'<>'image/webp' THEN
      RAISE EXCEPTION 'invalid image derivative metadata' USING ERRCODE='23514';
    END IF;
    SELECT (a.source_provenance->>'entity_id')::uuid INTO v_machine FROM public.media_assets a
      WHERE a.id=v_parent AND a.media_kind='image' AND a.variant_name='original'
        AND a.storage_bucket='media-originals' AND a.deleted_at IS NULL
        AND a.source_provenance->>'uploaded_by'=auth.uid()::text;
    IF v_machine IS DISTINCT FROM p_machine_id OR v_key IS DISTINCT FROM format('%s/%s/%s/%s-%s.webp',p_machine_id,v_parent,v_id,v_variant,v_hash) THEN
      RAISE EXCEPTION 'derivative does not match an authorized source image' USING ERRCODE='23514';
    END IF;
  END IF;
  v_provenance:=(v_provenance-'uploaded_by')||jsonb_build_object('uploaded_by',auth.uid(),'entity_kind','machine','entity_id',p_machine_id,'source','phase083_machine_gallery');
  INSERT INTO public.media_assets(id,storage_key,sha256,mime_type,byte_size,media_kind,original_asset_id,
    review_status,is_public_approved,storage_bucket,original_filename,width_px,height_px,processing_status,
    variant_name,source_provenance)
  VALUES(v_id,v_key,v_hash,p_asset->>'mime_type',(p_asset->>'byte_size')::bigint,'image',v_parent,
    'draft',false,v_bucket,v_filename,NULLIF(p_asset->>'width_px','')::integer,
    NULLIF(p_asset->>'height_px','')::integer,'queued',v_variant,v_provenance);
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.phase083_set_machine_image_processing_status(p_asset_id uuid,p_status text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_machine uuid; v_existing text;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN
    RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501';
  END IF;
  IF p_status NOT IN ('processing','review','failed') THEN RAISE EXCEPTION 'invalid processing transition' USING ERRCODE='22023'; END IF;
  SELECT (source_provenance->>'entity_id')::uuid,processing_status INTO v_machine,v_existing
    FROM public.media_assets WHERE id=p_asset_id AND media_kind='image' AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.machines m WHERE m.id=v_machine AND m.deleted_at IS NULL AND m.publication_status='draft') THEN
    RAISE EXCEPTION 'draft image is unavailable' USING ERRCODE='55000';
  END IF;
  IF private.has_role('editor') AND NOT private.has_role('admin') AND NOT private.has_role('owner')
    AND NOT EXISTS(SELECT 1 FROM public.media_assets a WHERE a.id=p_asset_id AND a.source_provenance->>'uploaded_by'=auth.uid()::text) THEN
    RAISE EXCEPTION 'image is outside the Editor upload scope' USING ERRCODE='42501';
  END IF;
  IF NOT ((v_existing='queued' AND p_status IN ('processing','review','failed')) OR
          (v_existing='processing' AND p_status IN ('review','failed')) OR
          (v_existing='review' AND p_status='failed')) THEN
    RAISE EXCEPTION 'invalid image processing state transition' USING ERRCODE='23514';
  END IF;
  UPDATE public.media_assets SET processing_status=p_status WHERE id=p_asset_id;
END $$;

CREATE OR REPLACE FUNCTION public.phase083_list_reusable_machine_images(p_machine_id uuid)
RETURNS TABLE(asset_id uuid,original_filename text,review_status public.review_state,processing_status text,
  width_px integer,height_px integer,created_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor'))
    OR NOT EXISTS(SELECT 1 FROM public.machines m WHERE m.id=p_machine_id AND m.deleted_at IS NULL AND m.publication_status='draft') THEN
    RAISE EXCEPTION 'verified draft media access required' USING ERRCODE='42501';
  END IF;
  RETURN QUERY SELECT a.id,a.original_filename,a.review_status,a.processing_status,a.width_px,a.height_px,a.created_at
  FROM public.media_assets a
  WHERE a.media_kind='image' AND a.variant_name='original' AND a.storage_bucket='media-originals'
    AND a.deleted_at IS NULL AND a.processing_status IN ('review','ready') AND a.review_status<>'rejected'
    AND (private.has_role('owner') OR private.has_role('admin') OR a.source_provenance->>'uploaded_by'=auth.uid()::text)
    AND EXISTS(SELECT 1 FROM public.media_assets d WHERE d.original_asset_id=a.id AND d.variant_name='thumbnail'
      AND d.storage_bucket='machine-images' AND d.mime_type='image/webp' AND d.deleted_at IS NULL)
    AND NOT EXISTS(SELECT 1 FROM public.machine_media mm WHERE mm.machine_id=p_machine_id AND mm.media_id=a.id AND mm.deleted_at IS NULL)
  ORDER BY a.created_at DESC,a.id LIMIT 200;
END $$;

CREATE OR REPLACE FUNCTION public.phase083_find_reusable_image_by_hash(p_machine_id uuid,p_sha256 text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_asset uuid;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor'))
    OR p_sha256 !~ '^[0-9a-f]{64}$'
    OR NOT EXISTS(SELECT 1 FROM public.machines m WHERE m.id=p_machine_id AND m.deleted_at IS NULL AND m.publication_status='draft') THEN
    RAISE EXCEPTION 'verified draft media access required' USING ERRCODE='42501';
  END IF;
  SELECT a.id INTO v_asset FROM public.media_assets a
  WHERE a.media_kind='image' AND a.variant_name='original' AND a.storage_bucket='media-originals'
    AND a.sha256=p_sha256 AND a.deleted_at IS NULL AND a.processing_status IN ('review','ready')
    AND (private.has_role('owner') OR private.has_role('admin') OR a.source_provenance->>'uploaded_by'=auth.uid()::text)
    AND EXISTS(SELECT 1 FROM public.media_assets d WHERE d.original_asset_id=a.id AND d.variant_name='thumbnail'
      AND d.storage_bucket='machine-images' AND d.deleted_at IS NULL)
  ORDER BY a.created_at,a.id LIMIT 1;
  RETURN v_asset;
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
    AND processing_status IN ('review','ready') AND review_status<>'rejected';
  IF NOT FOUND THEN RAISE EXCEPTION 'eligible original image not found' USING ERRCODE='P0002'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.media_assets d WHERE d.original_asset_id=p_media_id AND d.media_kind='image' AND d.variant_name='thumbnail' AND d.storage_bucket='machine-images' AND d.mime_type='image/webp' AND d.processing_status IN ('review','ready') AND d.deleted_at IS NULL) THEN RAISE EXCEPTION 'processed thumbnail is not available' USING ERRCODE='23514'; END IF;
  IF private.has_role('editor') AND NOT private.has_role('admin') AND NOT private.has_role('owner')
    AND v_source->>'uploaded_by'<>auth.uid()::text THEN RAISE EXCEPTION 'image is outside the Editor upload scope' USING ERRCODE='42501'; END IF;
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
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501'; END IF;
  IF EXISTS(SELECT 1 FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='published') THEN RAISE EXCEPTION 'published media requires an approved revision' USING ERRCODE='55000'; END IF;
  SELECT row_version INTO v_version FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='draft' FOR UPDATE;
  IF NOT FOUND OR p_expected_version IS NULL OR v_version<>p_expected_version THEN RAISE EXCEPTION 'stale version or draft machine unavailable' USING ERRCODE='40001'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.machine_media mm JOIN public.media_assets a ON a.id=mm.media_id
    WHERE mm.machine_id=p_machine_id AND mm.media_id=p_media_id AND mm.deleted_at IS NULL AND a.media_kind='image'
      AND (private.has_role('owner') OR private.has_role('admin') OR a.source_provenance->>'uploaded_by'=auth.uid()::text)) THEN
    RAISE EXCEPTION 'image association unavailable' USING ERRCODE='42501';
  END IF;
  UPDATE public.machine_media SET deleted_at=now(),is_main=false
    WHERE machine_id=p_machine_id AND media_id=p_media_id AND deleted_at IS NULL;
  WITH ordered AS (SELECT media_id,(row_number() OVER(ORDER BY sort_order,media_id)-1)::integer AS position
    FROM public.machine_media WHERE machine_id=p_machine_id AND deleted_at IS NULL)
  UPDATE public.machine_media mm SET sort_order=ordered.position FROM ordered
    WHERE mm.machine_id=p_machine_id AND mm.media_id=ordered.media_id AND mm.sort_order<>ordered.position;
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
  SELECT count(*) INTO v_count FROM public.machine_media WHERE machine_id=p_machine_id AND deleted_at IS NULL;
  IF v_count<>cardinality(p_media_ids) OR EXISTS(SELECT media_id FROM public.machine_media WHERE machine_id=p_machine_id AND deleted_at IS NULL EXCEPT SELECT unnest(p_media_ids)) THEN
    RAISE EXCEPTION 'gallery order must include every active association exactly once' USING ERRCODE='23514';
  END IF;
  IF EXISTS(SELECT unnest(p_media_ids) EXCEPT SELECT media_id FROM public.machine_media WHERE machine_id=p_machine_id AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'gallery order contains an unrelated image' USING ERRCODE='23514';
  END IF;
  WITH ordered AS (SELECT value AS media_id,(ordinality-1)::integer AS position FROM unnest(p_media_ids) WITH ORDINALITY AS x(value,ordinality))
  UPDATE public.machine_media mm SET sort_order=ordered.position FROM ordered
    WHERE mm.machine_id=p_machine_id AND mm.media_id=ordered.media_id AND mm.deleted_at IS NULL AND mm.sort_order<>ordered.position;
END $$;

CREATE OR REPLACE FUNCTION public.phase083_set_machine_main_image(p_machine_id uuid,p_media_id uuid,p_expected_version bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_version bigint;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501'; END IF;
  IF EXISTS(SELECT 1 FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='published') THEN RAISE EXCEPTION 'published media requires an approved revision' USING ERRCODE='55000'; END IF;
  SELECT row_version INTO v_version FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='draft' FOR UPDATE;
  IF NOT FOUND OR p_expected_version IS NULL OR v_version<>p_expected_version THEN RAISE EXCEPTION 'stale version or draft machine unavailable' USING ERRCODE='40001'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.machine_media mm JOIN public.media_assets a ON a.id=mm.media_id
    WHERE mm.machine_id=p_machine_id AND mm.media_id=p_media_id AND mm.deleted_at IS NULL AND a.media_kind='image'
      AND (private.has_role('owner') OR private.has_role('admin') OR a.source_provenance->>'uploaded_by'=auth.uid()::text)) THEN
    RAISE EXCEPTION 'image association unavailable' USING ERRCODE='42501';
  END IF;
  UPDATE public.machine_media SET is_main=false WHERE machine_id=p_machine_id AND deleted_at IS NULL AND is_main AND media_id<>p_media_id;
  UPDATE public.machine_media SET is_main=true WHERE machine_id=p_machine_id AND media_id=p_media_id AND deleted_at IS NULL AND NOT is_main;
END $$;

CREATE OR REPLACE FUNCTION public.phase083_update_machine_image_text(
  p_machine_id uuid,p_media_id uuid,p_expected_version bigint,p_alt_text jsonb,p_caption jsonb
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_version bigint; item record;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501'; END IF;
  IF EXISTS(SELECT 1 FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='published') THEN RAISE EXCEPTION 'published media requires an approved revision' USING ERRCODE='55000'; END IF;
  SELECT row_version INTO v_version FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='draft' FOR UPDATE;
  IF NOT FOUND OR p_expected_version IS NULL OR v_version<>p_expected_version THEN RAISE EXCEPTION 'stale version or draft machine unavailable' USING ERRCODE='40001'; END IF;
  IF jsonb_typeof(p_alt_text) IS DISTINCT FROM 'object' OR jsonb_typeof(p_caption) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'localized image text must be objects' USING ERRCODE='22023'; END IF;
  FOR item IN SELECT key,value,500 AS max_length FROM jsonb_each(p_alt_text)
    UNION ALL SELECT key,value,2000 AS max_length FROM jsonb_each(p_caption) LOOP
    IF item.key NOT IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') OR jsonb_typeof(item.value) IS DISTINCT FROM 'string'
      OR length(item.value#>>'{}')>item.max_length THEN
      RAISE EXCEPTION 'invalid localized image text' USING ERRCODE='22023';
    END IF;
  END LOOP;
  IF NOT EXISTS(SELECT 1 FROM public.machine_media mm JOIN public.media_assets a ON a.id=mm.media_id
    WHERE mm.machine_id=p_machine_id AND mm.media_id=p_media_id AND mm.deleted_at IS NULL AND a.media_kind='image'
      AND (private.has_role('owner') OR private.has_role('admin') OR a.source_provenance->>'uploaded_by'=auth.uid()::text)) THEN RAISE EXCEPTION 'image association unavailable' USING ERRCODE='42501'; END IF;
  UPDATE public.machine_media SET alt_text_by_locale=p_alt_text,caption_by_locale=p_caption
    WHERE machine_id=p_machine_id AND media_id=p_media_id AND deleted_at IS NULL
      AND (alt_text_by_locale IS DISTINCT FROM p_alt_text OR caption_by_locale IS DISTINCT FROM p_caption);
END $$;

CREATE OR REPLACE FUNCTION public.phase083_authorized_machine_image_preview(p_machine_id uuid,p_media_id uuid,p_variant text)
RETURNS TABLE(storage_bucket text,storage_key text) LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor'))
    OR p_variant NOT IN ('main','thumbnail') THEN RETURN; END IF;
  RETURN QUERY SELECT d.storage_bucket,d.storage_key FROM public.machines m
  JOIN public.machine_media mm ON mm.machine_id=m.id AND mm.media_id=p_media_id AND mm.deleted_at IS NULL
  JOIN public.media_assets o ON o.id=mm.media_id AND o.media_kind='image' AND o.variant_name='original' AND o.deleted_at IS NULL
  JOIN public.media_assets d ON d.original_asset_id=o.id AND d.variant_name=p_variant AND d.media_kind='image'
    AND d.storage_bucket='machine-images' AND d.mime_type='image/webp' AND d.processing_status IN ('review','ready') AND d.deleted_at IS NULL
  WHERE m.id=p_machine_id AND m.deleted_at IS NULL AND (m.publication_status='draft' OR private.has_role('owner') OR private.has_role('admin'))
    AND (private.has_role('owner') OR private.has_role('admin') OR o.source_provenance->>'uploaded_by'=auth.uid()::text)
  LIMIT 1;
END $$;

CREATE OR REPLACE FUNCTION public.phase083_list_unassociated_machine_images(p_machine_id uuid)
RETURNS TABLE(asset_id uuid,original_filename text,processing_status text,created_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor'))
    OR NOT EXISTS(SELECT 1 FROM public.machines m WHERE m.id=p_machine_id AND m.deleted_at IS NULL AND m.publication_status='draft') THEN
    RAISE EXCEPTION 'verified draft reconciliation access required' USING ERRCODE='42501';
  END IF;
  RETURN QUERY SELECT a.id,a.original_filename,a.processing_status,a.created_at
    FROM public.media_assets a
    WHERE a.media_kind='image' AND a.variant_name='original' AND a.storage_bucket='media-originals'
      AND a.deleted_at IS NULL AND a.processing_status IN ('failed','queued','processing')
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
CREATE OR REPLACE FUNCTION public.phase083_retire_unassociated_machine_image(p_asset_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_ids uuid[]; v_root uuid;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
    RAISE EXCEPTION 'Owner or Administrator with verified MFA required' USING ERRCODE='42501';
  END IF;
  SELECT CASE WHEN variant_name='original' THEN id ELSE original_asset_id END INTO v_root
    FROM public.media_assets WHERE id=p_asset_id AND media_kind='image' AND deleted_at IS NULL FOR UPDATE;
  IF v_root IS NULL THEN RAISE EXCEPTION 'active original image not found' USING ERRCODE='P0002'; END IF;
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

CREATE OR REPLACE FUNCTION public.phase081_attach_media(
  p_entity_kind text,p_entity_id uuid,p_media_id uuid,p_expected_version bigint DEFAULT NULL
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE v_machine uuid; v_version bigint;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
    RAISE EXCEPTION 'Administrator or Owner with verified MFA required' USING ERRCODE='42501'; END IF;
  IF p_entity_kind='machine' THEN v_machine:=p_entity_id;
  ELSIF p_entity_kind IN ('document','private_document') THEN SELECT l.machine_id INTO v_machine FROM public.listings l WHERE l.id=p_entity_id AND l.deleted_at IS NULL;
  END IF;
  IF v_machine IS NOT NULL THEN
    SELECT row_version INTO v_version FROM public.machines WHERE id=v_machine AND deleted_at IS NULL AND publication_status='draft' FOR UPDATE;
    IF NOT FOUND OR p_expected_version IS NULL OR v_version<>p_expected_version THEN RAISE EXCEPTION 'stale version or draft machine unavailable' USING ERRCODE='40001'; END IF;
  ELSIF p_entity_kind IN ('machine','document','private_document') THEN RAISE EXCEPTION 'machine or offering unavailable' USING ERRCODE='P0002';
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
DECLARE v_version bigint;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
    RAISE EXCEPTION 'Administrator or Owner with verified MFA required' USING ERRCODE='42501'; END IF;
  SELECT row_version INTO v_version FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL AND publication_status='draft' FOR UPDATE;
  IF NOT FOUND OR v_version<>p_expected_version THEN RAISE EXCEPTION 'stale version or draft machine unavailable' USING ERRCODE='40001'; END IF;
  PERFORM public.phase06_set_machine_main_image(p_machine_id,p_media_id);
END $$;

GRANT EXECUTE ON FUNCTION public.phase081_attach_media(text,uuid,uuid,bigint),public.phase081_set_main_image(uuid,uuid,bigint) TO authenticated;
REVOKE ALL ON FUNCTION public.phase083_register_machine_image(uuid,jsonb),public.phase083_set_machine_image_processing_status(uuid,text),
  public.phase083_list_reusable_machine_images(uuid),public.phase083_find_reusable_image_by_hash(uuid,text),
  public.phase083_attach_machine_image(uuid,uuid,bigint),public.phase083_remove_machine_image(uuid,uuid,bigint),
  public.phase083_reorder_machine_gallery(uuid,uuid[],bigint),public.phase083_set_machine_main_image(uuid,uuid,bigint),
  public.phase083_update_machine_image_text(uuid,uuid,bigint,jsonb,jsonb),public.phase083_authorized_machine_image_preview(uuid,uuid,text),public.phase083_list_unassociated_machine_images(uuid),
  public.phase083_retire_unassociated_machine_image(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.phase083_register_machine_image(uuid,jsonb),public.phase083_set_machine_image_processing_status(uuid,text),
  public.phase083_list_reusable_machine_images(uuid),public.phase083_find_reusable_image_by_hash(uuid,text),
  public.phase083_attach_machine_image(uuid,uuid,bigint),public.phase083_remove_machine_image(uuid,uuid,bigint),
  public.phase083_reorder_machine_gallery(uuid,uuid[],bigint),public.phase083_set_machine_main_image(uuid,uuid,bigint),
  public.phase083_update_machine_image_text(uuid,uuid,bigint,jsonb,jsonb),public.phase083_authorized_machine_image_preview(uuid,uuid,text),public.phase083_list_unassociated_machine_images(uuid),
  public.phase083_retire_unassociated_machine_image(uuid) TO authenticated;

COMMIT;
