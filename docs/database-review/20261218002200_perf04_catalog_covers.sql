-- Requires the existing HF16.3C canonical batch function.
-- Only approved public gallery metadata is returned. Storage keys stay private.
BEGIN;
DO $check$
BEGIN
 IF to_regprocedure('private.hf16_catalog_gallery_batch(uuid[])') IS NULL THEN
   RAISE EXCEPTION 'HF16.3C gallery batch is required';
 END IF;
END $check$;

CREATE FUNCTION public.perf04_catalog_covers(p_listing_ids uuid[])
RETURNS TABLE(listing_id uuid,link_id uuid,asset_id uuid,thumbnail_id uuid,
 variant text,width_px integer,height_px integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
BEGIN
 IF p_listing_ids IS NULL OR cardinality(p_listing_ids)>48 OR array_position(p_listing_ids,NULL) IS NOT NULL THEN
   RAISE EXCEPTION 'Invalid listing batch';
 END IF;
 RETURN QUERY
 SELECT DISTINCT ON (g.listing_id) g.listing_id,g.link_id,g.asset_id,g.thumbnail_id,
   g.variant,g.width_px,g.height_px
 FROM private.hf16_catalog_gallery_batch(p_listing_ids) g
 ORDER BY g.listing_id, CASE g.variant WHEN 'studio' THEN 3 WHEN 'branded' THEN 2 ELSE 1 END DESC,
   g.is_main DESC NULLS LAST,g.sort_order ASC NULLS LAST,g.link_id;
END $fn$;
REVOKE ALL ON FUNCTION public.perf04_catalog_covers(uuid[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.perf04_catalog_covers(uuid[]) TO anon,authenticated;
COMMIT;
