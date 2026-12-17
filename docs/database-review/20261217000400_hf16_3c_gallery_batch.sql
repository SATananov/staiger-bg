-- HF16.3C: set-based gallery verification and shared private gallery implementation.
-- No catalog DML, no release RPC, no changes to public signatures or grants.
-- Requires exact installed HF15 gallery/media and HF16.3B profiling functions.
BEGIN;
SET LOCAL lock_timeout='2s';
DO $baseline$
BEGIN
 IF auth.uid() IS NOT NULL OR to_regprocedure('private.hf16_catalog_gallery_batch(uuid[])') IS NOT NULL
 OR (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('private.hf15_catalog_gallery_rows(uuid)')) IS DISTINCT FROM '5ae4f1d0f322a967ab4205c2a42a1df0195a0e9a739efe13a1168c5782b70591'
 OR (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('public.hf15_catalog_gallery(uuid)')) IS DISTINCT FROM '58e3509ee96efc41b93e1ea841a7ed8001654cc46730fbc4986589a383ec366b'
 OR (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('public.hf15_catalog_media_object(uuid,uuid)')) IS DISTINCT FROM 'd1a8aab58cc2a21c8b7169b3655c0fde3c34e72e83d8a12ced51a282e5255eec'
 OR (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('private.hf16_apply_exact_rehearsal(jsonb)')) IS DISTINCT FROM '721b9fd57f9a55c1809fcd7d3c8a72e494aa679da1393ad00b0ec28b4f38fa75'
 OR (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('public.hf16_rehearse_legacy(text,text,boolean)')) IS DISTINCT FROM '46c77182f611a89c23be224952f33e97f2ff3f038648bbdd566efc34ed0a6f2e'
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.hf16_rehearse_legacy(text,text,boolean)') AND prosecdef AND proconfig @> ARRAY['search_path=pg_catalog','statement_timeout=60s'])
 OR has_function_privilege('anon','private.hf15_catalog_gallery_rows(uuid)','EXECUTE')
 OR has_function_privilege('authenticated','private.hf15_catalog_gallery_rows(uuid)','EXECUTE')
 OR has_function_privilege('service_role','private.hf15_catalog_gallery_rows(uuid)','EXECUTE')
 OR has_function_privilege('anon','private.hf16_apply_exact_rehearsal(jsonb)','EXECUTE')
 OR has_function_privilege('authenticated','private.hf16_apply_exact_rehearsal(jsonb)','EXECUTE')
 OR has_function_privilege('service_role','private.hf16_apply_exact_rehearsal(jsonb)','EXECUTE')
 OR NOT has_function_privilege('anon','public.hf15_catalog_gallery(uuid)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.hf15_catalog_gallery(uuid)','EXECUTE')
 OR has_function_privilege('service_role','public.hf15_catalog_gallery(uuid)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.hf15_catalog_media_object(uuid,uuid)','EXECUTE')
 OR has_function_privilege('anon','public.hf15_catalog_media_object(uuid,uuid)','EXECUTE')
 OR has_function_privilege('authenticated','public.hf15_catalog_media_object(uuid,uuid)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.hf16_rehearse_legacy(text,text,boolean)','EXECUTE')
 OR has_function_privilege('anon','public.hf16_rehearse_legacy(text,text,boolean)','EXECUTE')
 OR has_function_privilege('service_role','public.hf16_rehearse_legacy(text,text,boolean)','EXECUTE')
 THEN RAISE EXCEPTION 'STOP: exact HF15/HF16.3B baseline or privilege check failed'; END IF;
 PERFORM private.hf16_assert_plan(private.hf16_exact_plan());
END $baseline$;

CREATE FUNCTION private.hf16_catalog_gallery_batch(p_listing_ids uuid[])
RETURNS TABLE(listing_id uuid, link_id uuid, asset_id uuid, thumbnail_id uuid, variant text,
  width_px integer, height_px integer, sort_order integer, is_main boolean,
  object_key text, thumbnail_key text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $batch$
  WITH links AS MATERIALIZED (
    SELECT l.id AS listing_id,m.id AS machine_id,mm.id AS link_id,o.id AS original_id,
      mm.sort_order,mm.is_main
    FROM public.listings l
    JOIN public.machines m ON m.id=l.machine_id
    JOIN public.categories c ON c.id=m.category_id
    JOIN public.machine_media mm ON mm.machine_id=m.id AND mm.deleted_at IS NULL
    JOIN public.media_assets o ON o.id=mm.media_id AND o.deleted_at IS NULL
      AND o.variant_name='original' AND o.media_kind='image' AND o.storage_bucket='media-originals'
    WHERE l.id=ANY(p_listing_ids) AND l.deleted_at IS NULL AND l.kind IN ('sale','rental')
      AND l.publication_status='published' AND l.review_status='approved'
      AND m.deleted_at IS NULL AND m.publication_status='published' AND m.review_status='approved'
      AND c.deleted_at IS NULL AND c.is_active IS TRUE
      AND c.publication_status='published' AND c.review_status='approved'
  ), originals AS MATERIALIZED (
    SELECT DISTINCT original_id FROM links
  ), variants AS MATERIALIZED (
    SELECT a.id,a.original_asset_id AS original_id,a.variant_name,a.width_px,a.height_px,
      a.storage_key,a.created_at,a.source_provenance
    FROM public.media_assets a JOIN originals o ON o.original_id=a.original_asset_id
    WHERE a.deleted_at IS NULL AND a.media_kind='image' AND a.storage_bucket='machine-images'
      AND a.mime_type='image/webp' AND a.processing_status='ready'
      AND a.review_status='approved' AND a.is_public_approved IS TRUE
      AND a.byte_size>0 AND a.width_px>0 AND a.height_px>0
      AND a.variant_name IN ('main','thumbnail','branded','studio')
      AND EXISTS (SELECT 1 FROM storage.objects so
        WHERE so.bucket_id=a.storage_bucket AND so.name=a.storage_key)
  ), main_variants AS MATERIALIZED (
    SELECT DISTINCT ON (l.listing_id,l.link_id)
      l.listing_id,l.link_id,l.original_id,l.sort_order,l.is_main,
      a.id,a.variant_name,a.width_px,a.height_px,a.storage_key
    FROM links l JOIN variants a ON a.original_id=l.original_id
    WHERE a.variant_name='main' OR (a.variant_name IN ('branded','studio')
      AND a.source_provenance->>'entity_kind'='machine'
      AND a.source_provenance->>'entity_id'=l.machine_id::text)
    ORDER BY l.listing_id,l.link_id,
      CASE a.variant_name WHEN 'studio' THEN 3 WHEN 'branded' THEN 2 ELSE 1 END DESC,
      a.created_at DESC NULLS LAST,a.id
  ), thumbnails AS MATERIALIZED (
    SELECT DISTINCT ON (a.original_id) a.original_id,a.id,a.storage_key
    FROM variants a WHERE a.variant_name='thumbnail'
    ORDER BY a.original_id,a.created_at DESC NULLS LAST,a.id
  )
  SELECT d.listing_id,d.link_id,d.id,
    CASE WHEN d.variant_name='main' THEN COALESCE(t.id,d.id) ELSE d.id END,
    d.variant_name,d.width_px,d.height_px,d.sort_order,d.is_main,d.storage_key,
    CASE WHEN d.variant_name='main' THEN COALESCE(t.storage_key,d.storage_key) ELSE d.storage_key END
  FROM main_variants d
  LEFT JOIN thumbnails t ON d.variant_name='main' AND t.original_id=d.original_id;
$batch$;
REVOKE ALL ON FUNCTION private.hf16_catalog_gallery_batch(uuid[]) FROM PUBLIC,anon,authenticated,service_role;

-- Compare actual current pilot gallery INCLUDING private object keys without exposing them.
-- Also compare a draft listing plus verify the complete batch has exactly the three public pilot records.
DO $parity$
DECLARE pilot uuid:='b79810e3-ec76-45e5-84a5-1bb7430b6e2e'; draft uuid; before_rows jsonb; after_rows jsonb;
BEGIN
 SELECT id INTO draft FROM public.listings WHERE publication_status='draft' AND deleted_at IS NULL ORDER BY id LIMIT 1;
 IF draft IS NULL THEN RAISE EXCEPTION 'STOP: expected draft listing missing'; END IF;
 SELECT jsonb_agg(to_jsonb(g) ORDER BY g.link_id) INTO before_rows FROM private.hf15_catalog_gallery_rows(pilot) g;
 SELECT jsonb_agg(to_jsonb(g)-'listing_id' ORDER BY g.link_id) INTO after_rows FROM private.hf16_catalog_gallery_batch(ARRAY[pilot,draft]) g;
 IF jsonb_array_length(before_rows) IS DISTINCT FROM 3 OR before_rows IS DISTINCT FROM after_rows
 OR EXISTS(SELECT 1 FROM private.hf15_catalog_gallery_rows(draft))
 OR EXISTS(SELECT 1 FROM private.hf16_catalog_gallery_batch(ARRAY[draft]))
 OR EXISTS(SELECT 1 FROM private.hf16_catalog_gallery_batch(ARRAY[]::uuid[]))
 OR (SELECT count(*) FROM private.hf16_catalog_gallery_batch(ARRAY(SELECT id FROM public.listings WHERE deleted_at IS NULL)))<>3
 THEN RAISE EXCEPTION 'STOP: batch/single pilot and draft parity failed'; END IF;
END $parity$;

-- Both existing public RPCs retain their original definitions and grants.
-- They call the private single-listing wrapper which now uses the same canonical batch logic.
CREATE OR REPLACE FUNCTION private.hf15_catalog_gallery_rows(p_listing_id uuid)
RETURNS TABLE(link_id uuid, asset_id uuid, thumbnail_id uuid, variant text,
  width_px integer, height_px integer, sort_order integer, is_main boolean,
  object_key text, thumbnail_key text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $single$
  SELECT g.link_id,g.asset_id,g.thumbnail_id,g.variant,g.width_px,g.height_px,
    g.sort_order,g.is_main,g.object_key,g.thumbnail_key
  FROM private.hf16_catalog_gallery_batch(ARRAY[p_listing_id]) g;
$single$;

CREATE OR REPLACE FUNCTION private.hf16_apply_exact_rehearsal(p jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $apply$
DECLARE v_profile_started timestamptz:=clock_timestamp(); n integer; before_content jsonb; pilot_gallery jsonb; matched integer; total_links integer; no_images integer;
BEGIN
 PERFORM private.hf16_owner_required();
 RAISE LOG 'HF16_PROFILE stage=engine.begin elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 PERFORM private.hf16_assert_plan(p);
 before_content := private.hf16_state_digest(true);
 RAISE LOG 'HF16_PROFILE stage=engine.content_before.done elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 SELECT jsonb_agg(to_jsonb(g) ORDER BY g.link_id) INTO pilot_gallery FROM public.hf15_catalog_gallery('b79810e3-ec76-45e5-84a5-1bb7430b6e2e') g;
 -- Strict draft-only transitions; ensure no already-approved or unrelated record is changed.
 RAISE LOG 'HF16_PROFILE stage=engine.media.begin elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 UPDATE public.media_assets a SET review_status='approved',processing_status='ready',is_public_approved=true
 FROM jsonb_to_recordset(p->'assets') r(id uuid,original_id uuid,variant_name text,digest text)
 WHERE a.id=r.id AND a.original_asset_id=r.original_id AND a.variant_name=r.variant_name AND a.sha256::text=r.digest
   AND a.deleted_at IS NULL AND a.variant_name IN ('main','thumbnail') AND a.storage_bucket='machine-images'
   AND a.review_status='draft' AND a.processing_status='review' AND NOT a.is_public_approved;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>3624 THEN RAISE EXCEPTION 'Derivative count changed'; END IF;
 RAISE LOG 'HF16_PROFILE stage=engine.media.done elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();

 RAISE LOG 'HF16_PROFILE stage=engine.definitions.begin elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 UPDATE public.specification_definitions d SET review_status='approved'
 WHERE d.id IN (SELECT DISTINCT r.definition_id FROM jsonb_to_recordset(p->'specs') r(definition_id uuid))
 AND d.review_status='draft';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>66 THEN RAISE EXCEPTION 'Definition state changed'; END IF;
 RAISE LOG 'HF16_PROFILE stage=engine.definitions.done elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 RAISE LOG 'HF16_PROFILE stage=engine.specifications.begin elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 UPDATE public.machine_specifications s SET review_status='approved',row_version=row_version+1
 FROM jsonb_to_recordset(p->'specs') r(id uuid,definition_id uuid,value_type text)
 WHERE s.id=r.id AND s.definition_id=r.definition_id AND s.review_status='draft' AND r.value_type IN ('numeric','boolean');
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1807 THEN RAISE EXCEPTION 'Specification state changed'; END IF;
 RAISE LOG 'HF16_PROFILE stage=engine.specifications.done elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();

 RAISE LOG 'HF16_PROFILE stage=engine.category_translations.begin elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 UPDATE public.category_translations t SET review_status='approved',publication_status='published'
 WHERE t.category_id IN(SELECT DISTINCT r.category_id FROM jsonb_to_recordset(p->'scope') r(category_id uuid))
 AND t.category_id<>'985082bc-5b93-4565-b746-37566d001fe6' AND t.locale IN ('bg-BG','en-GB','el-GR','sr-Latn-RS')
 AND t.review_status='draft' AND t.publication_status='draft';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>64 THEN RAISE EXCEPTION 'Category translation count changed'; END IF;
 RAISE LOG 'HF16_PROFILE stage=engine.category_translations.done elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 RAISE LOG 'HF16_PROFILE stage=engine.categories.begin elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 UPDATE public.categories c SET review_status='approved',publication_status='published'
 WHERE c.id IN(SELECT DISTINCT r.category_id FROM jsonb_to_recordset(p->'scope') r(category_id uuid))
 AND c.id<>'985082bc-5b93-4565-b746-37566d001fe6' AND c.review_status='draft' AND c.publication_status='draft' AND c.is_active AND c.deleted_at IS NULL;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>16 THEN RAISE EXCEPTION 'Category count changed'; END IF;
 RAISE LOG 'HF16_PROFILE stage=engine.categories.done elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();

 RAISE LOG 'HF16_PROFILE stage=engine.machine_translations.begin elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 UPDATE public.machine_translations t SET review_status='approved',publication_status='published',row_version=row_version+1
 WHERE t.machine_id IN(SELECT r.machine_id FROM jsonb_to_recordset(p->'scope') r(machine_id uuid,code text) WHERE r.code<>'M09-786-S')
 AND t.locale IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') AND t.review_status='draft' AND t.publication_status='draft';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1172 THEN RAISE EXCEPTION 'Machine translation count changed'; END IF;
 RAISE LOG 'HF16_PROFILE stage=engine.machine_translations.done elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 RAISE LOG 'HF16_PROFILE stage=engine.listing_translations.begin elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 UPDATE public.listing_translations t SET review_status='approved',publication_status='published',row_version=row_version+1
 WHERE t.listing_id IN(SELECT r.listing_id FROM jsonb_to_recordset(p->'scope') r(listing_id uuid,code text) WHERE r.code<>'M09-786-S')
 AND t.locale IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') AND t.review_status='draft' AND t.publication_status='draft';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1172 THEN RAISE EXCEPTION 'Listing translation count changed'; END IF;
 RAISE LOG 'HF16_PROFILE stage=engine.listing_translations.done elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 RAISE LOG 'HF16_PROFILE stage=engine.machines.begin elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 UPDATE public.machines m SET review_status='approved',publication_status='published',row_version=row_version+1
 WHERE m.id IN(SELECT r.machine_id FROM jsonb_to_recordset(p->'scope') r(machine_id uuid,code text) WHERE r.code<>'M09-786-S')
 AND m.deleted_at IS NULL AND m.review_status='draft' AND m.publication_status='draft';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>293 THEN RAISE EXCEPTION 'Machine count changed'; END IF;
 RAISE LOG 'HF16_PROFILE stage=engine.machines.done elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 RAISE LOG 'HF16_PROFILE stage=engine.listings.begin elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 UPDATE public.listings l SET review_status='approved',publication_status='published',row_version=row_version+1
 WHERE l.id IN(SELECT r.listing_id FROM jsonb_to_recordset(p->'scope') r(listing_id uuid,code text) WHERE r.code<>'M09-786-S')
 AND l.deleted_at IS NULL AND l.review_status='draft' AND l.publication_status='draft';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>293 THEN RAISE EXCEPTION 'Listing count changed'; END IF;
 RAISE LOG 'HF16_PROFILE stage=engine.listings.done elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();

 -- Check exact gallery associations and variants for every legacy listing.
 RAISE LOG 'HF16_PROFILE stage=engine.gallery.begin elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 WITH scope AS MATERIALIZED (SELECT * FROM jsonb_to_recordset(p->'scope') r(listing_id uuid,code text)),
 links AS MATERIALIZED (SELECT * FROM jsonb_to_recordset(p->'links') r(listing_id uuid,link_id uuid,original_id uuid,is_main boolean,sort_order integer,linked_machines integer)),
 assets AS MATERIALIZED (SELECT * FROM jsonb_to_recordset(p->'assets') r(id uuid,original_id uuid,variant_name text)),
 asset_pairs AS MATERIALIZED (
   SELECT original_id,
      (array_agg(id) FILTER (WHERE variant_name='main'))[1] AS asset_id,
      (array_agg(id) FILTER (WHERE variant_name='thumbnail'))[1] AS thumbnail_id
   FROM assets GROUP BY original_id
   HAVING count(*)=2 AND count(*) FILTER (WHERE variant_name='main')=1
                  AND count(*) FILTER (WHERE variant_name='thumbnail')=1
 ),
 actual AS MATERIALIZED (
   SELECT g.listing_id,g.link_id,g.asset_id,g.thumbnail_id,g.is_main,g.sort_order,g.variant
   FROM private.hf16_catalog_gallery_batch(ARRAY(SELECT listing_id FROM scope)) g
 ),
 expected AS MATERIALIZED (
   SELECT l.listing_id,l.link_id,a.asset_id,a.thumbnail_id,l.is_main,l.sort_order,'main'::text AS variant
   FROM links l JOIN asset_pairs a USING(original_id)
 ),
 actual_new AS MATERIALIZED (
   SELECT * FROM actual WHERE listing_id<>'b79810e3-ec76-45e5-84a5-1bb7430b6e2e'
 ),
 mismatch AS (
   (SELECT * FROM actual_new EXCEPT ALL SELECT * FROM expected)
   UNION ALL
   (SELECT * FROM expected EXCEPT ALL SELECT * FROM actual_new)
 ),
 sample_listings AS MATERIALIZED (
   -- Explicit public single-RPC cross-check: one normal, one shared-original, and SMK 40 (no image).
   SELECT listing_id FROM (SELECT l.listing_id FROM links l ORDER BY l.listing_id LIMIT 1) q
   UNION
   SELECT listing_id FROM (SELECT l.listing_id FROM links l WHERE l.linked_machines>1 ORDER BY l.listing_id LIMIT 1) q
   UNION
   SELECT listing_id FROM scope WHERE code='M09-691-R'
 ),
 single_samples AS MATERIALIZED (
   SELECT s.listing_id,g.link_id,g.asset_id,g.thumbnail_id,g.is_main,g.sort_order,g.variant
   FROM sample_listings s CROSS JOIN LATERAL public.hf15_catalog_gallery(s.listing_id) g
 ),
 batch_samples AS MATERIALIZED (
   SELECT a.* FROM actual a JOIN sample_listings s USING(listing_id)
 ),
 sample_mismatch AS (
   (SELECT * FROM single_samples EXCEPT ALL SELECT * FROM batch_samples)
   UNION ALL
   (SELECT * FROM batch_samples EXCEPT ALL SELECT * FROM single_samples)
 )
 SELECT (SELECT count(*) FROM actual),
   CASE WHEN EXISTS(SELECT 1 FROM mismatch) OR EXISTS(SELECT 1 FROM sample_mismatch)
       THEN -1 ELSE (SELECT count(*) FROM expected) END,
   (SELECT count(*) FROM scope)-(SELECT count(DISTINCT listing_id) FROM actual)
 INTO total_links,matched,no_images;
 RAISE LOG 'HF16_PROFILE stage=engine.gallery.done elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 RAISE LOG 'HF16_PROFILE stage=engine.postconditions.begin elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 IF total_links<>1931 OR matched<>1928 OR no_images<>32
 OR pilot_gallery IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(g) ORDER BY g.link_id) FROM public.hf15_catalog_gallery('b79810e3-ec76-45e5-84a5-1bb7430b6e2e') g)
 OR (SELECT count(*) FROM public.machines WHERE publication_status='published' AND review_status='approved' AND deleted_at IS NULL)<>294
 OR (SELECT count(*) FROM public.listings WHERE publication_status='published' AND review_status='approved' AND deleted_at IS NULL)<>294
 OR (SELECT count(*) FROM public.categories WHERE publication_status='published' AND review_status='approved' AND deleted_at IS NULL)<>17
 OR (SELECT count(*) FROM public.media_assets WHERE is_public_approved)<>3630
 OR EXISTS(SELECT 1 FROM public.media_assets WHERE is_public_approved AND (variant_name NOT IN ('main','thumbnail') OR storage_bucket<>'machine-images'))
 OR EXISTS(SELECT 1 FROM public.media_assets a WHERE a.is_public_approved AND a.id NOT IN (SELECT id FROM jsonb_to_recordset(p->'assets') r(id uuid)) AND NOT a.id=ANY(ARRAY['1bcd9d94-7177-4038-84d8-8771da5439e5'::uuid,'1dcbc6b7-69e7-4bcd-a267-e22e6e462a0c'::uuid,'e6f49001-d9a5-4f68-81cc-467cd851f250'::uuid,'7a4f74ac-51a7-49e8-a39f-f1e16fcdbafb'::uuid,'fc535ae3-1ebd-4b46-95e4-aa2d1882d8f2'::uuid,'1b0a3a6f-a75d-48e2-a89c-c4a6022a827c'::uuid]))
 OR (SELECT count(*) FROM storage.buckets WHERE id IN ('media-originals','machine-images') AND NOT public)<>2
 OR NOT EXISTS(SELECT 1 FROM public.machines WHERE id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND row_version=78)
 OR NOT EXISTS(SELECT 1 FROM public.listings WHERE id='b79810e3-ec76-45e5-84a5-1bb7430b6e2e' AND row_version=2)
 OR before_content IS DISTINCT FROM private.hf16_state_digest(true)
 THEN RAISE EXCEPTION 'Temporary publication or business-content postcondition failed'; END IF;
 RAISE LOG 'HF16_PROFILE stage=engine.postconditions.done elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 -- No persistent status or audit can leave the wrapper's subtransaction.
 RETURN jsonb_build_object('status','TEMPORARY_PASS','machines',294,'listings',294,'categories',17,'sales',131,'rentals',163,
 'gallery_links',total_links,'approved_derivatives',3630,'logo_only',no_images,'approved_specs',1807,'approved_definitions',66,
 'pilot_unchanged',true,'business_content_unchanged',true);
END $apply$;

DO $verify$
BEGIN
 IF (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('private.hf16_catalog_gallery_batch(uuid[])')) IS DISTINCT FROM '3f649a20ace5bf2faec357926592db2707c493a582d650742ca5f0875178fa6e'
 OR (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('private.hf15_catalog_gallery_rows(uuid)')) IS DISTINCT FROM '510340d34869fcb1c4eebec09fbc1a9793c3003d0a688a7c88b89de382cda527'
 OR (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('public.hf15_catalog_gallery(uuid)')) IS DISTINCT FROM '58e3509ee96efc41b93e1ea841a7ed8001654cc46730fbc4986589a383ec366b'
 OR (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('public.hf15_catalog_media_object(uuid,uuid)')) IS DISTINCT FROM 'd1a8aab58cc2a21c8b7169b3655c0fde3c34e72e83d8a12ced51a282e5255eec'
 OR (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('private.hf16_apply_exact_rehearsal(jsonb)')) IS DISTINCT FROM 'befae2a9eb0043995199819bb2dbbe3e5e644fdbe572bc22045ac7405d2ff15a'
 OR (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('public.hf16_rehearse_legacy(text,text,boolean)')) IS DISTINCT FROM '46c77182f611a89c23be224952f33e97f2ff3f038648bbdd566efc34ed0a6f2e'
 OR has_function_privilege('anon','private.hf15_catalog_gallery_rows(uuid)','EXECUTE')
 OR has_function_privilege('authenticated','private.hf15_catalog_gallery_rows(uuid)','EXECUTE')
 OR has_function_privilege('service_role','private.hf15_catalog_gallery_rows(uuid)','EXECUTE')
 OR has_function_privilege('anon','private.hf16_apply_exact_rehearsal(jsonb)','EXECUTE')
 OR has_function_privilege('authenticated','private.hf16_apply_exact_rehearsal(jsonb)','EXECUTE')
 OR has_function_privilege('service_role','private.hf16_apply_exact_rehearsal(jsonb)','EXECUTE')
 OR has_function_privilege('anon','private.hf16_catalog_gallery_batch(uuid[])','EXECUTE')
 OR has_function_privilege('authenticated','private.hf16_catalog_gallery_batch(uuid[])','EXECUTE')
 OR has_function_privilege('service_role','private.hf16_catalog_gallery_batch(uuid[])','EXECUTE')
 OR NOT has_function_privilege('anon','public.hf15_catalog_gallery(uuid)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.hf15_catalog_gallery(uuid)','EXECUTE')
 OR has_function_privilege('service_role','public.hf15_catalog_gallery(uuid)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.hf15_catalog_media_object(uuid,uuid)','EXECUTE')
 OR has_function_privilege('anon','public.hf15_catalog_media_object(uuid,uuid)','EXECUTE')
 OR has_function_privilege('authenticated','public.hf15_catalog_media_object(uuid,uuid)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.hf16_rehearse_legacy(text,text,boolean)','EXECUTE')
 OR has_function_privilege('anon','public.hf16_rehearse_legacy(text,text,boolean)','EXECUTE')
 OR has_function_privilege('service_role','public.hf16_rehearse_legacy(text,text,boolean)','EXECUTE')
 THEN RAISE EXCEPTION 'STOP: batch installation fingerprint or privilege check failed'; END IF;
 PERFORM private.hf16_assert_plan(private.hf16_exact_plan());
 IF (SELECT count(*) FROM public.hf15_catalog_gallery('b79810e3-ec76-45e5-84a5-1bb7430b6e2e'))<>3
 OR EXISTS(SELECT 1 FROM private.hf16_catalog_gallery_batch(ARRAY(SELECT id FROM public.listings WHERE publication_status='draft')))
 THEN RAISE EXCEPTION 'STOP: pilot / draft isolation failed'; END IF;
 BEGIN
   PERFORM public.hf16_rehearse_legacy('51a839244103e6e55b1851994f55b38c0090ece71d8b80047ac71a36c2fe8ad6','HF16 LEGACY 294',true);
   RAISE EXCEPTION 'SQL Editor unexpectedly authorized';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $verify$;
NOTIFY pgrst, 'reload schema';
SELECT jsonb_build_object('status','PASS - shared gallery batch installed; no release RPC',
 'pilot_parity',true,'draft_gallery_empty',true,'public_rpc_definitions_unchanged',true,
 'batch_private',true,'profile_retained',true,
 'published_machines',(SELECT count(*) FROM public.machines WHERE publication_status='published'),
 'published_listings',(SELECT count(*) FROM public.listings WHERE publication_status='published'),
 'approved_media',(SELECT count(*) FROM public.media_assets WHERE is_public_approved),
 'approved_originals',(SELECT count(*) FROM public.media_assets WHERE is_public_approved AND variant_name='original')) AS hf16_3c_gallery_batch_install;
COMMIT;
