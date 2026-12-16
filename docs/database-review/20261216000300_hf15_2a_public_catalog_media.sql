-- REVIEW CANDIDATE ONLY. Not an automatic Supabase migration.
-- Test in an isolated database before approving production installation.
BEGIN;
CREATE FUNCTION private.hf15_catalog_gallery_rows(p_listing_id uuid)
RETURNS TABLE(link_id uuid, asset_id uuid, thumbnail_id uuid, variant text,
  width_px integer, height_px integer, sort_order integer, is_main boolean,
  object_key text, thumbnail_key text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $function$
  SELECT mm.id, d.id,
    CASE WHEN d.variant_name = 'main' THEN COALESCE(t.id,d.id) ELSE d.id END,
    d.variant_name, d.width_px, d.height_px, mm.sort_order, mm.is_main,
    d.storage_key,
    CASE WHEN d.variant_name = 'main' THEN COALESCE(t.storage_key,d.storage_key) ELSE d.storage_key END
  FROM public.listings l
  JOIN public.machines m ON m.id=l.machine_id
  JOIN public.categories c ON c.id=m.category_id
  JOIN public.machine_media mm ON mm.machine_id=m.id AND mm.deleted_at IS NULL
  JOIN public.media_assets o ON o.id=mm.media_id AND o.deleted_at IS NULL
    AND o.variant_name='original' AND o.media_kind='image' AND o.storage_bucket='media-originals'
  JOIN LATERAL (
    SELECT a.id,a.variant_name,a.width_px,a.height_px,a.storage_key
    FROM public.media_assets a
    WHERE a.original_asset_id=o.id AND a.deleted_at IS NULL
      AND a.media_kind='image' AND a.storage_bucket='machine-images'
      AND a.mime_type='image/webp' AND a.processing_status='ready'
      AND a.review_status='approved' AND a.is_public_approved IS TRUE
      AND a.byte_size>0 AND a.width_px>0 AND a.height_px>0
      AND (a.variant_name='main' OR (a.variant_name IN ('branded','studio')
        AND a.source_provenance->>'entity_kind'='machine'
        AND a.source_provenance->>'entity_id'=m.id::text))
      AND EXISTS (SELECT 1 FROM storage.objects so
        WHERE so.bucket_id=a.storage_bucket AND so.name=a.storage_key)
    ORDER BY CASE a.variant_name WHEN 'studio' THEN 3 WHEN 'branded' THEN 2 ELSE 1 END DESC,
      a.created_at DESC NULLS LAST,a.id
    LIMIT 1
  ) d ON true
  LEFT JOIN LATERAL (
    SELECT a.id,a.storage_key FROM public.media_assets a
    WHERE d.variant_name='main' AND a.original_asset_id=o.id AND a.deleted_at IS NULL
      AND a.variant_name='thumbnail' AND a.media_kind='image' AND a.storage_bucket='machine-images'
      AND a.mime_type='image/webp' AND a.processing_status='ready'
      AND a.review_status='approved' AND a.is_public_approved IS TRUE
      AND a.byte_size>0 AND a.width_px>0 AND a.height_px>0
      AND EXISTS (SELECT 1 FROM storage.objects so
        WHERE so.bucket_id=a.storage_bucket AND so.name=a.storage_key)
    ORDER BY a.created_at DESC NULLS LAST,a.id LIMIT 1
  ) t ON true
  WHERE l.id=p_listing_id AND l.deleted_at IS NULL AND l.kind IN ('sale','rental')
    AND l.publication_status='published' AND l.review_status='approved'
    AND m.deleted_at IS NULL AND m.publication_status='published' AND m.review_status='approved'
    AND c.deleted_at IS NULL AND c.is_active IS TRUE
    AND c.publication_status='published' AND c.review_status='approved';
$function$;
REVOKE ALL ON FUNCTION private.hf15_catalog_gallery_rows(uuid) FROM PUBLIC, anon, authenticated, service_role;

-- Anonymous callers receive only selected derivative identifiers and layout metadata.
CREATE FUNCTION public.hf15_catalog_gallery(p_listing_id uuid)
RETURNS TABLE(link_id uuid, asset_id uuid, thumbnail_id uuid, variant text,
  width_px integer, height_px integer, sort_order integer, is_main boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $function$
  SELECT g.link_id,g.asset_id,g.thumbnail_id,g.variant,g.width_px,g.height_px,g.sort_order,g.is_main
  FROM private.hf15_catalog_gallery_rows(p_listing_id) g
  ORDER BY g.is_main DESC NULLS LAST,g.sort_order,g.link_id;
$function$;
REVOKE ALL ON FUNCTION public.hf15_catalog_gallery(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.hf15_catalog_gallery(uuid) TO anon, authenticated;

-- Server-only lookup repeats all eligibility checks; no user-supplied bucket or key.
CREATE FUNCTION public.hf15_catalog_media_object(p_listing_id uuid,p_asset_id uuid)
RETURNS TABLE(asset_id uuid,bucket_id text,object_key text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $function$
  SELECT DISTINCT p_asset_id,'machine-images'::text,
    CASE WHEN g.asset_id=p_asset_id THEN g.object_key ELSE g.thumbnail_key END
  FROM private.hf15_catalog_gallery_rows(p_listing_id) g
  WHERE p_asset_id IN (g.asset_id,g.thumbnail_id);
$function$;
REVOKE ALL ON FUNCTION public.hf15_catalog_media_object(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.hf15_catalog_media_object(uuid,uuid) TO service_role;
COMMIT;
-- Rollback after review (reverse dependency order, no CASCADE):
-- DROP FUNCTION public.hf15_catalog_media_object(uuid,uuid);
-- DROP FUNCTION public.hf15_catalog_gallery(uuid);
-- DROP FUNCTION private.hf15_catalog_gallery_rows(uuid);
