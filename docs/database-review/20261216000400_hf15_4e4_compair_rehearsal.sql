-- HF15.4E4 — install a REHEARSAL-ONLY authority boundary.
-- No public publish RPC is installed. Actual authenticated test rolls back all row changes.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='30s';
DO $pre$
BEGIN
 IF auth.uid() IS NOT NULL OR to_regprocedure('private.hf15_compair_apply(bigint,bigint,uuid,boolean)') IS NOT NULL
 OR to_regprocedure('public.hf15_rehearse_compair(bigint,bigint,uuid,boolean)') IS NOT NULL
 OR to_regprocedure('public.hf15_publish_pilot(bigint,bigint,uuid,boolean)') IS NOT NULL
 OR to_regprocedure('public.hf15_catalog_gallery(uuid)') IS NOT NULL
 OR to_regprocedure('public.hf15_catalog_media_object(uuid,uuid)') IS NOT NULL
 OR to_regprocedure('private.hf15_catalog_gallery_rows(uuid)') IS NOT NULL
 OR to_regprocedure('private.is_super_admin()') IS NULL THEN
  RAISE EXCEPTION 'STOP: unexpected authority or installed HF15 functions';
 END IF;
 IF EXISTS(SELECT 1 FROM public.machines WHERE publication_status='published')
 OR EXISTS(SELECT 1 FROM public.listings WHERE publication_status='published')
 OR EXISTS(SELECT 1 FROM public.media_assets WHERE is_public_approved)
 OR NOT EXISTS(SELECT 1 FROM public.machines WHERE id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND row_version=66 AND publication_status='draft')
 OR NOT EXISTS(SELECT 1 FROM public.listings WHERE id='b79810e3-ec76-45e5-84a5-1bb7430b6e2e' AND row_version=1 AND publication_status='draft')
 THEN RAISE EXCEPTION 'STOP: baseline changed'; END IF;
END $pre$;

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

-- Private mutation engine, accessible only through a guarded definer wrapper.
CREATE FUNCTION private.hf15_compair_apply(
 p_expected_machine_version bigint,p_expected_listing_version bigint,
 p_main_original_id uuid,p_confirm_review boolean
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $engine$
DECLARE n integer; v_machine_version bigint;
BEGIN
 IF current_setting('role',true) IS DISTINCT FROM 'authenticated'
 OR auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','')<>'aal2'
 OR NOT COALESCE(private.has_role('owner'::public.user_role),false)
 OR NOT COALESCE(private.is_super_admin(),false)
 THEN RAISE EXCEPTION 'Verified Super Admin Owner session required' USING ERRCODE='42501'; END IF;
 IF p_confirm_review IS DISTINCT FROM true OR p_main_original_id IS NULL
 OR NOT (p_main_original_id=ANY(ARRAY['9f6c0680-62b7-4508-834d-e4ea6f5df63c'::uuid, 'adc40df2-d113-4f37-a4d5-46c497523257'::uuid, '4c754cc6-d50a-4c4e-a082-fd537ebd76bc'::uuid]))
 THEN RAISE EXCEPTION 'Explicit review and selected cover required' USING ERRCODE='22023'; END IF;
 PERFORM set_config('lock_timeout','2s',true);
 LOCK TABLE public.categories,public.category_translations,public.machines,public.listings,
 public.machine_translations,public.listing_translations,public.machine_media,public.media_assets,
 public.specification_definitions,public.machine_specifications,public.category_media,public.company_media,
 public.project_media,public.hero_slides,public.listing_documents,public.technical_document_versions IN SHARE ROW EXCLUSIVE MODE;
 IF NOT COALESCE(private.has_role('owner'::public.user_role),false) OR NOT COALESCE(private.is_super_admin(),false)
 THEN RAISE EXCEPTION 'Owner authority no longer present' USING ERRCODE='42501'; END IF;
 IF p_expected_machine_version IS DISTINCT FROM 66 OR p_expected_listing_version IS DISTINCT FROM 1
 OR NOT EXISTS(SELECT 1 FROM public.machines m JOIN public.listings l ON l.machine_id=m.id
 JOIN public.categories c ON c.id=m.category_id
 WHERE m.id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND m.catalog_number='M09-786-S' AND m.row_version=66
 AND l.id='b79810e3-ec76-45e5-84a5-1bb7430b6e2e' AND l.listing_code='M09-786-S' AND l.row_version=1
 AND c.id='985082bc-5b93-4565-b746-37566d001fe6' AND c.slug='compressors' AND c.parent_id IS NULL AND c.is_active
 AND m.deleted_at IS NULL AND l.deleted_at IS NULL AND c.deleted_at IS NULL
 AND m.review_status='draft' AND m.publication_status='draft' AND m.identity_state='provisional'
 AND m.model IS NULL AND m.condition='unknown'
 AND l.kind='sale' AND l.sale_status='unknown' AND l.rental_status IS NULL
 AND l.amount IS NULL AND l.currency IS NULL AND l.price_mode IS NULL AND l.price_unit IS NULL AND l.vat_included IS NULL
 AND l.review_status='draft' AND l.publication_status='draft'
 AND c.review_status='draft' AND c.publication_status='draft')
 THEN RAISE EXCEPTION 'Pilot identity or baseline changed' USING ERRCODE='40001'; END IF;
 IF (SELECT count(*) FROM public.listings WHERE machine_id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND deleted_at IS NULL)<>1
 OR EXISTS(SELECT 1 FROM public.machines WHERE publication_status='published')
 OR EXISTS(SELECT 1 FROM public.listings WHERE publication_status='published')
 OR EXISTS(SELECT 1 FROM public.media_assets WHERE is_public_approved)
 OR (SELECT count(*) FROM storage.buckets WHERE id IN ('machine-images','media-originals') AND NOT public)<>2
 THEN RAISE EXCEPTION 'Initial empty public catalog and private storage required'; END IF;
 IF (SELECT count(*) FROM public.category_translations WHERE category_id='985082bc-5b93-4565-b746-37566d001fe6')<>4
 OR (SELECT count(*) FROM public.category_translations t JOIN (VALUES ('bg-BG'::public.locale_code,'Компресори'), ('en-GB'::public.locale_code,'Compressors'), ('el-GR'::public.locale_code,'Συμπιεστές'), ('sr-Latn-RS'::public.locale_code,'Kompresori')) v(locale,name)
 ON t.locale=v.locale AND t.name=v.name WHERE t.category_id='985082bc-5b93-4565-b746-37566d001fe6'
 AND t.review_status='draft' AND t.publication_status='draft' AND NULLIF(btrim(t.description),'') IS NULL)<>4
 OR (SELECT count(*) FROM public.machine_translations WHERE machine_id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d')<>4
 OR (SELECT count(*) FROM public.machine_translations WHERE machine_id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND title='Compair DLT 0407'
 AND locale IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') AND row_version=1
 AND review_status='draft' AND publication_status='draft' AND NULLIF(btrim(description),'') IS NULL)<>4
 OR (SELECT count(*) FROM public.listing_translations WHERE listing_id='b79810e3-ec76-45e5-84a5-1bb7430b6e2e')<>4
 OR (SELECT count(*) FROM public.listing_translations WHERE listing_id='b79810e3-ec76-45e5-84a5-1bb7430b6e2e' AND title='Compair DLT 0407'
 AND locale IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') AND row_version=1
 AND review_status='draft' AND publication_status='draft' AND NULLIF(btrim(description),'') IS NULL)<>4
 THEN RAISE EXCEPTION 'Reviewed translations changed'; END IF;
 -- This exact dossier has no specifications or active category definitions.
 IF EXISTS(SELECT 1 FROM public.machine_specifications WHERE machine_id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d')
 OR EXISTS(SELECT 1 FROM public.specification_definitions WHERE category_id='985082bc-5b93-4565-b746-37566d001fe6' AND is_active)
 THEN RAISE EXCEPTION 'Specification baseline changed; review again'; END IF;
 IF (SELECT count(*) FROM public.machine_media WHERE machine_id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND deleted_at IS NULL)<>13
 OR (SELECT count(*) FROM public.machine_media mm JOIN (VALUES
    ('8fb0c3c1-cced-4a10-b657-0cf36ab79ff1'::uuid,'151123e2-1927-4dff-b172-de23b2291d69'::uuid,0),
    ('05e7864d-84b1-44a5-8c15-ba3b4f628e57'::uuid,'9f6c0680-62b7-4508-834d-e4ea6f5df63c'::uuid,1),
    ('984f0fda-7d63-438f-8461-b898c98f67bb'::uuid,'adc40df2-d113-4f37-a4d5-46c497523257'::uuid,2),
    ('a9992b34-08d8-4a6a-bb51-2790d4d5da44'::uuid,'4c754cc6-d50a-4c4e-a082-fd537ebd76bc'::uuid,3),
    ('f1bff445-9332-4ed2-bd07-2f547ef52aa0'::uuid,'9364d2fb-1d9e-4798-afdc-bd36e12bc8cf'::uuid,4),
    ('693dfbc0-58c9-4235-9d43-2e474fafcec5'::uuid,'7c169d62-fd9f-45f9-9c44-fbe8af5b4a77'::uuid,5),
    ('e27edf30-07f0-472b-a976-e1846434100b'::uuid,'20fc059b-2320-4c94-95bf-4c86f2491d7a'::uuid,6),
    ('b2368689-bad3-42fd-b538-824c1b0062b5'::uuid,'f78b3f92-ddf7-4d8b-b612-bb169156d19c'::uuid,7),
    ('1b3e6a1a-023c-4524-896d-562664719dd2'::uuid,'4ee98ef1-ddcc-48de-92fb-2839bd89648b'::uuid,8),
    ('92b0de0c-3069-42fa-b977-053d074ba700'::uuid,'12ccb688-6194-4586-97e0-c787508baeea'::uuid,9),
    ('33a4c6a2-3eef-4459-9331-60ce6ef07156'::uuid,'e0d55049-bdac-4836-ad99-20d92b579944'::uuid,10),
    ('f2247590-98de-41b7-ac6c-ef96c6f07584'::uuid,'6c1cc62b-4c2b-4661-8624-872e496c09c7'::uuid,11),
    ('624e2bbc-c957-42e0-a49c-566c6cc65ebe'::uuid,'e514549f-8abc-45f1-8542-0aa5861ec786'::uuid,12)
 ) v(link_id,original_id,sort_order) ON mm.id=v.link_id AND mm.media_id=v.original_id AND mm.sort_order=v.sort_order
 WHERE mm.machine_id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND mm.deleted_at IS NULL AND NOT mm.is_main)<>13
 THEN RAISE EXCEPTION 'Reviewed gallery order or membership changed'; END IF;
 -- Only the three explicitly visually reviewed originals are eligible.
 IF (SELECT count(*) FROM public.media_assets o WHERE o.id=ANY(ARRAY['9f6c0680-62b7-4508-834d-e4ea6f5df63c'::uuid, 'adc40df2-d113-4f37-a4d5-46c497523257'::uuid, '4c754cc6-d50a-4c4e-a082-fd537ebd76bc'::uuid])
 AND o.deleted_at IS NULL AND o.media_kind='image' AND o.variant_name='original'
 AND o.storage_bucket='media-originals' AND o.mime_type='image/jpeg' AND o.ingest_recovery_status='ready'
 AND o.review_status='draft' AND o.processing_status='review' AND NOT o.is_public_approved
 AND EXISTS(SELECT 1 FROM storage.objects so WHERE so.bucket_id=o.storage_bucket AND so.name=o.storage_key))<>3
 OR EXISTS(SELECT 1 FROM public.machine_media WHERE media_id=ANY(ARRAY['9f6c0680-62b7-4508-834d-e4ea6f5df63c'::uuid, 'adc40df2-d113-4f37-a4d5-46c497523257'::uuid, '4c754cc6-d50a-4c4e-a082-fd537ebd76bc'::uuid]) AND machine_id<>'002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND deleted_at IS NULL)
 OR (SELECT count(*) FROM public.media_assets WHERE original_asset_id=ANY(ARRAY['9f6c0680-62b7-4508-834d-e4ea6f5df63c'::uuid, 'adc40df2-d113-4f37-a4d5-46c497523257'::uuid, '4c754cc6-d50a-4c4e-a082-fd537ebd76bc'::uuid]) AND deleted_at IS NULL AND variant_name IN ('main','thumbnail'))<>6
 OR EXISTS(SELECT 1 FROM public.machine_media WHERE media_id=ANY(ARRAY['1bcd9d94-7177-4038-84d8-8771da5439e5'::uuid, '1dcbc6b7-69e7-4bcd-a267-e22e6e462a0c'::uuid, 'e6f49001-d9a5-4f68-81cc-467cd851f250'::uuid, '7a4f74ac-51a7-49e8-a39f-f1e16fcdbafb'::uuid, 'fc535ae3-1ebd-4b46-95e4-aa2d1882d8f2'::uuid, '1b0a3a6f-a75d-48e2-a89c-c4a6022a827c'::uuid]) AND deleted_at IS NULL)
 OR EXISTS(SELECT 1 FROM public.category_media WHERE media_id=ANY(ARRAY['9f6c0680-62b7-4508-834d-e4ea6f5df63c'::uuid, 'adc40df2-d113-4f37-a4d5-46c497523257'::uuid, '4c754cc6-d50a-4c4e-a082-fd537ebd76bc'::uuid, '1bcd9d94-7177-4038-84d8-8771da5439e5'::uuid, '1dcbc6b7-69e7-4bcd-a267-e22e6e462a0c'::uuid, 'e6f49001-d9a5-4f68-81cc-467cd851f250'::uuid, '7a4f74ac-51a7-49e8-a39f-f1e16fcdbafb'::uuid, 'fc535ae3-1ebd-4b46-95e4-aa2d1882d8f2'::uuid, '1b0a3a6f-a75d-48e2-a89c-c4a6022a827c'::uuid]) AND deleted_at IS NULL)
 OR EXISTS(SELECT 1 FROM public.company_media WHERE media_id=ANY(ARRAY['9f6c0680-62b7-4508-834d-e4ea6f5df63c'::uuid, 'adc40df2-d113-4f37-a4d5-46c497523257'::uuid, '4c754cc6-d50a-4c4e-a082-fd537ebd76bc'::uuid, '1bcd9d94-7177-4038-84d8-8771da5439e5'::uuid, '1dcbc6b7-69e7-4bcd-a267-e22e6e462a0c'::uuid, 'e6f49001-d9a5-4f68-81cc-467cd851f250'::uuid, '7a4f74ac-51a7-49e8-a39f-f1e16fcdbafb'::uuid, 'fc535ae3-1ebd-4b46-95e4-aa2d1882d8f2'::uuid, '1b0a3a6f-a75d-48e2-a89c-c4a6022a827c'::uuid]) AND deleted_at IS NULL)
 OR EXISTS(SELECT 1 FROM public.project_media WHERE media_id=ANY(ARRAY['9f6c0680-62b7-4508-834d-e4ea6f5df63c'::uuid, 'adc40df2-d113-4f37-a4d5-46c497523257'::uuid, '4c754cc6-d50a-4c4e-a082-fd537ebd76bc'::uuid, '1bcd9d94-7177-4038-84d8-8771da5439e5'::uuid, '1dcbc6b7-69e7-4bcd-a267-e22e6e462a0c'::uuid, 'e6f49001-d9a5-4f68-81cc-467cd851f250'::uuid, '7a4f74ac-51a7-49e8-a39f-f1e16fcdbafb'::uuid, 'fc535ae3-1ebd-4b46-95e4-aa2d1882d8f2'::uuid, '1b0a3a6f-a75d-48e2-a89c-c4a6022a827c'::uuid]) AND deleted_at IS NULL)
 OR EXISTS(SELECT 1 FROM public.hero_slides WHERE media_id=ANY(ARRAY['9f6c0680-62b7-4508-834d-e4ea6f5df63c'::uuid, 'adc40df2-d113-4f37-a4d5-46c497523257'::uuid, '4c754cc6-d50a-4c4e-a082-fd537ebd76bc'::uuid, '1bcd9d94-7177-4038-84d8-8771da5439e5'::uuid, '1dcbc6b7-69e7-4bcd-a267-e22e6e462a0c'::uuid, 'e6f49001-d9a5-4f68-81cc-467cd851f250'::uuid, '7a4f74ac-51a7-49e8-a39f-f1e16fcdbafb'::uuid, 'fc535ae3-1ebd-4b46-95e4-aa2d1882d8f2'::uuid, '1b0a3a6f-a75d-48e2-a89c-c4a6022a827c'::uuid]))
 OR EXISTS(SELECT 1 FROM public.listing_documents WHERE media_id=ANY(ARRAY['9f6c0680-62b7-4508-834d-e4ea6f5df63c'::uuid, 'adc40df2-d113-4f37-a4d5-46c497523257'::uuid, '4c754cc6-d50a-4c4e-a082-fd537ebd76bc'::uuid, '1bcd9d94-7177-4038-84d8-8771da5439e5'::uuid, '1dcbc6b7-69e7-4bcd-a267-e22e6e462a0c'::uuid, 'e6f49001-d9a5-4f68-81cc-467cd851f250'::uuid, '7a4f74ac-51a7-49e8-a39f-f1e16fcdbafb'::uuid, 'fc535ae3-1ebd-4b46-95e4-aa2d1882d8f2'::uuid, '1b0a3a6f-a75d-48e2-a89c-c4a6022a827c'::uuid]))
 OR EXISTS(SELECT 1 FROM public.technical_document_versions WHERE media_asset_id=ANY(ARRAY['9f6c0680-62b7-4508-834d-e4ea6f5df63c'::uuid, 'adc40df2-d113-4f37-a4d5-46c497523257'::uuid, '4c754cc6-d50a-4c4e-a082-fd537ebd76bc'::uuid, '1bcd9d94-7177-4038-84d8-8771da5439e5'::uuid, '1dcbc6b7-69e7-4bcd-a267-e22e6e462a0c'::uuid, 'e6f49001-d9a5-4f68-81cc-467cd851f250'::uuid, '7a4f74ac-51a7-49e8-a39f-f1e16fcdbafb'::uuid, 'fc535ae3-1ebd-4b46-95e4-aa2d1882d8f2'::uuid, '1b0a3a6f-a75d-48e2-a89c-c4a6022a827c'::uuid]))
 THEN RAISE EXCEPTION 'Unexpected selected media state or alternate association'; END IF;
 WITH selected(id,original_id,variant,width_px,height_px,byte_size) AS (VALUES
    ('1bcd9d94-7177-4038-84d8-8771da5439e5'::uuid,'9f6c0680-62b7-4508-834d-e4ea6f5df63c'::uuid,'main',1600,1200,440392),
    ('1dcbc6b7-69e7-4bcd-a267-e22e6e462a0c'::uuid,'9f6c0680-62b7-4508-834d-e4ea6f5df63c'::uuid,'thumbnail',400,300,24140),
    ('e6f49001-d9a5-4f68-81cc-467cd851f250'::uuid,'adc40df2-d113-4f37-a4d5-46c497523257'::uuid,'main',1600,1200,427164),
    ('7a4f74ac-51a7-49e8-a39f-f1e16fcdbafb'::uuid,'adc40df2-d113-4f37-a4d5-46c497523257'::uuid,'thumbnail',400,300,23332),
    ('fc535ae3-1ebd-4b46-95e4-aa2d1882d8f2'::uuid,'4c754cc6-d50a-4c4e-a082-fd537ebd76bc'::uuid,'main',1600,1200,385514),
    ('1b0a3a6f-a75d-48e2-a89c-c4a6022a827c'::uuid,'4c754cc6-d50a-4c4e-a082-fd537ebd76bc'::uuid,'thumbnail',400,300,21382)
 )
 UPDATE public.media_assets a SET review_status='approved',processing_status='ready',is_public_approved=true
 FROM selected s
 WHERE a.id=s.id AND a.original_asset_id=s.original_id AND a.variant_name=s.variant
 AND a.deleted_at IS NULL AND a.review_status='draft' AND a.processing_status='review' AND NOT a.is_public_approved
 AND a.storage_bucket='machine-images' AND a.media_kind='image' AND a.mime_type='image/webp'
 AND a.width_px=s.width_px AND a.height_px=s.height_px AND a.byte_size=s.byte_size
 AND a.source_provenance->>'entity_kind'='machine' AND a.source_provenance->>'entity_id'='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d'
 AND EXISTS(SELECT 1 FROM storage.objects so WHERE so.bucket_id=a.storage_bucket AND so.name=a.storage_key);
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>6 THEN RAISE EXCEPTION 'Expected 6 approved derivatives, got %',n; END IF;
 UPDATE public.machine_media SET is_main=true WHERE machine_id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND deleted_at IS NULL AND media_id=p_main_original_id AND NOT is_main;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Main association changed'; END IF;
 UPDATE public.category_translations SET review_status='approved',publication_status='published' WHERE category_id='985082bc-5b93-4565-b746-37566d001fe6';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>4 THEN RAISE EXCEPTION 'Category translation count changed'; END IF;
 UPDATE public.categories SET review_status='approved',publication_status='published' WHERE id='985082bc-5b93-4565-b746-37566d001fe6';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Category count changed'; END IF;
 UPDATE public.machine_translations SET review_status='approved',publication_status='published',row_version=row_version+1 WHERE machine_id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>4 THEN RAISE EXCEPTION 'Machine translation count changed'; END IF;
 UPDATE public.listing_translations SET review_status='approved',publication_status='published',row_version=row_version+1 WHERE listing_id='b79810e3-ec76-45e5-84a5-1bb7430b6e2e';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>4 THEN RAISE EXCEPTION 'Listing translation count changed'; END IF;
 UPDATE public.machines SET review_status='approved',publication_status='published',row_version=row_version+1 WHERE id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Machine count changed'; END IF;
 UPDATE public.listings SET review_status='approved',publication_status='published',row_version=row_version+1 WHERE id='b79810e3-ec76-45e5-84a5-1bb7430b6e2e';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Listing count changed'; END IF;
 IF (SELECT count(*) FROM public.machines WHERE publication_status='published')<>1
 OR (SELECT count(*) FROM public.listings WHERE publication_status='published')<>1
 OR (SELECT count(*) FROM public.media_assets WHERE is_public_approved)<>6
 OR EXISTS(SELECT 1 FROM public.media_assets WHERE is_public_approved AND NOT id=ANY(ARRAY['1bcd9d94-7177-4038-84d8-8771da5439e5'::uuid, '1dcbc6b7-69e7-4bcd-a267-e22e6e462a0c'::uuid, 'e6f49001-d9a5-4f68-81cc-467cd851f250'::uuid, '7a4f74ac-51a7-49e8-a39f-f1e16fcdbafb'::uuid, 'fc535ae3-1ebd-4b46-95e4-aa2d1882d8f2'::uuid, '1b0a3a6f-a75d-48e2-a89c-c4a6022a827c'::uuid]))
 OR EXISTS(SELECT 1 FROM public.media_assets WHERE variant_name='original' AND is_public_approved)
 OR (SELECT count(*) FROM public.hf15_catalog_gallery('b79810e3-ec76-45e5-84a5-1bb7430b6e2e'))<>3
 OR (SELECT count(*) FROM public.hf15_catalog_gallery('b79810e3-ec76-45e5-84a5-1bb7430b6e2e') g JOIN (VALUES ('05e7864d-84b1-44a5-8c15-ba3b4f628e57'::uuid,'1bcd9d94-7177-4038-84d8-8771da5439e5'::uuid,'1dcbc6b7-69e7-4bcd-a267-e22e6e462a0c'::uuid), ('984f0fda-7d63-438f-8461-b898c98f67bb'::uuid,'e6f49001-d9a5-4f68-81cc-467cd851f250'::uuid,'7a4f74ac-51a7-49e8-a39f-f1e16fcdbafb'::uuid), ('a9992b34-08d8-4a6a-bb51-2790d4d5da44'::uuid,'fc535ae3-1ebd-4b46-95e4-aa2d1882d8f2'::uuid,'1b0a3a6f-a75d-48e2-a89c-c4a6022a827c'::uuid)) v(link_id,asset_id,thumbnail_id)
 ON g.link_id=v.link_id AND g.asset_id=v.asset_id AND g.thumbnail_id=v.thumbnail_id WHERE g.variant='main')<>3
 OR (SELECT count(*) FROM public.hf15_catalog_gallery('b79810e3-ec76-45e5-84a5-1bb7430b6e2e') WHERE is_main)<>1
 OR NOT EXISTS(SELECT 1 FROM public.hf15_catalog_gallery('b79810e3-ec76-45e5-84a5-1bb7430b6e2e') g JOIN public.machine_media mm ON mm.id=g.link_id WHERE g.is_main AND mm.media_id=p_main_original_id)
 THEN RAISE EXCEPTION 'Publication postcondition failed'; END IF;
 -- Exercise the signer lookup contract without issuing any signed URLs.
 IF (SELECT count(*) FROM unnest(ARRAY['1bcd9d94-7177-4038-84d8-8771da5439e5'::uuid, '1dcbc6b7-69e7-4bcd-a267-e22e6e462a0c'::uuid, 'e6f49001-d9a5-4f68-81cc-467cd851f250'::uuid, '7a4f74ac-51a7-49e8-a39f-f1e16fcdbafb'::uuid, 'fc535ae3-1ebd-4b46-95e4-aa2d1882d8f2'::uuid, '1b0a3a6f-a75d-48e2-a89c-c4a6022a827c'::uuid]) x(asset_id)
 CROSS JOIN LATERAL public.hf15_catalog_media_object('b79810e3-ec76-45e5-84a5-1bb7430b6e2e',x.asset_id) q
 WHERE q.asset_id=x.asset_id AND q.bucket_id='machine-images')<>6
 OR EXISTS(SELECT 1 FROM unnest(ARRAY['151123e2-1927-4dff-b172-de23b2291d69'::uuid, '9f6c0680-62b7-4508-834d-e4ea6f5df63c'::uuid, 'adc40df2-d113-4f37-a4d5-46c497523257'::uuid, '4c754cc6-d50a-4c4e-a082-fd537ebd76bc'::uuid, '9364d2fb-1d9e-4798-afdc-bd36e12bc8cf'::uuid, '7c169d62-fd9f-45f9-9c44-fbe8af5b4a77'::uuid, '20fc059b-2320-4c94-95bf-4c86f2491d7a'::uuid, 'f78b3f92-ddf7-4d8b-b612-bb169156d19c'::uuid, '4ee98ef1-ddcc-48de-92fb-2839bd89648b'::uuid, '12ccb688-6194-4586-97e0-c787508baeea'::uuid, 'e0d55049-bdac-4836-ad99-20d92b579944'::uuid, '6c1cc62b-4c2b-4661-8624-872e496c09c7'::uuid, 'e514549f-8abc-45f1-8542-0aa5861ec786'::uuid]) x(asset_id)
 CROSS JOIN LATERAL public.hf15_catalog_media_object('b79810e3-ec76-45e5-84a5-1bb7430b6e2e',x.asset_id))
 THEN RAISE EXCEPTION 'Media lookup postcondition failed'; END IF;
 SELECT row_version INTO v_machine_version FROM public.machines WHERE id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d';
 INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id,metadata)
 VALUES(auth.uid(),'hf15_pilot_publish','public.machines','002565cd-5d1a-432c-9ca2-6f6b18b3fa1d',jsonb_build_object('listing_id','b79810e3-ec76-45e5-84a5-1bb7430b6e2e','main_original_id',p_main_original_id,'review_confirmed',true,'approved_derivatives',6,'approved_specs',0));
 RETURN jsonb_build_object('status','published','machine_id','002565cd-5d1a-432c-9ca2-6f6b18b3fa1d','listing_id','b79810e3-ec76-45e5-84a5-1bb7430b6e2e','row_version',v_machine_version,'gallery_count',3,'approved_derivatives',6);
END $engine$;
REVOKE ALL ON FUNCTION private.hf15_compair_apply(bigint,bigint,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;

-- The only callable mutation-test RPC always raises the rollback sentinel in
-- its own subtransaction; a successful return can never commit the engine's writes.
CREATE FUNCTION public.hf15_rehearse_compair(
 p_expected_machine_version bigint,p_expected_listing_version bigint,
 p_main_original_id uuid,p_confirm_review boolean
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $rehearse$
DECLARE v_result jsonb; v_message text;
BEGIN
 BEGIN
  v_result := private.hf15_compair_apply(p_expected_machine_version,p_expected_listing_version,p_main_original_id,p_confirm_review);
  RAISE EXCEPTION 'HF15_COMPAIR_ROLLBACK' USING ERRCODE='P1501';
 EXCEPTION WHEN SQLSTATE 'P1501' THEN
  GET STACKED DIAGNOSTICS v_message=MESSAGE_TEXT;
  IF v_message <> 'HF15_COMPAIR_ROLLBACK' OR v_result IS NULL OR v_result->>'status' IS DISTINCT FROM 'published'
  THEN RAISE; END IF;
 END;
 IF EXISTS(SELECT 1 FROM public.machines WHERE publication_status='published')
 OR EXISTS(SELECT 1 FROM public.listings WHERE publication_status='published')
 OR EXISTS(SELECT 1 FROM public.media_assets WHERE is_public_approved)
 OR NOT EXISTS(SELECT 1 FROM public.machines WHERE id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND row_version=66 AND publication_status='draft')
 OR NOT EXISTS(SELECT 1 FROM public.listings WHERE id='b79810e3-ec76-45e5-84a5-1bb7430b6e2e' AND row_version=1 AND publication_status='draft')
 OR NOT EXISTS(SELECT 1 FROM public.categories WHERE id='985082bc-5b93-4565-b746-37566d001fe6' AND publication_status='draft' AND review_status='draft')
 OR EXISTS(SELECT 1 FROM public.machine_media WHERE machine_id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND deleted_at IS NULL AND is_main)
 OR EXISTS(SELECT 1 FROM private.audit_events WHERE entity_id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND action='hf15_pilot_publish')
 OR EXISTS(SELECT 1 FROM public.hf15_catalog_gallery('b79810e3-ec76-45e5-84a5-1bb7430b6e2e'))
 THEN RAISE EXCEPTION 'Rollback verification failed'; END IF;
 RETURN jsonb_build_object('status','REHEARSAL_PASS','rolled_back',true,'machine_version',66,'listing_version',1,
 'temporary_gallery_count',3,'temporary_approved_derivatives',6,'published_machines',0,'published_listings',0,'approved_media',0,
 'main_original_id',p_main_original_id);
END $rehearse$;
REVOKE ALL ON FUNCTION public.hf15_rehearse_compair(bigint,bigint,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.hf15_rehearse_compair(bigint,bigint,uuid,boolean) TO authenticated;

DO $negative$
BEGIN
 IF has_function_privilege('anon','public.hf15_rehearse_compair(bigint,bigint,uuid,boolean)','EXECUTE')
 OR has_function_privilege('service_role','public.hf15_rehearse_compair(bigint,bigint,uuid,boolean)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.hf15_rehearse_compair(bigint,bigint,uuid,boolean)','EXECUTE')
 OR has_function_privilege('authenticated','private.hf15_compair_apply(bigint,bigint,uuid,boolean)','EXECUTE')
 OR has_function_privilege('anon','private.hf15_compair_apply(bigint,bigint,uuid,boolean)','EXECUTE')
 OR has_function_privilege('service_role','private.hf15_compair_apply(bigint,bigint,uuid,boolean)','EXECUTE')
 OR has_function_privilege('anon','public.hf15_catalog_media_object(uuid,uuid)','EXECUTE')
 OR has_function_privilege('authenticated','public.hf15_catalog_media_object(uuid,uuid)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.hf15_catalog_media_object(uuid,uuid)','EXECUTE')
 OR NOT has_function_privilege('anon','public.hf15_catalog_gallery(uuid)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.hf15_catalog_gallery(uuid)','EXECUTE')
 OR has_function_privilege('anon','private.hf15_catalog_gallery_rows(uuid)','EXECUTE')
 OR has_function_privilege('authenticated','private.hf15_catalog_gallery_rows(uuid)','EXECUTE')
 OR has_function_privilege('service_role','private.hf15_catalog_gallery_rows(uuid)','EXECUTE')
 OR to_regprocedure('public.hf15_publish_pilot(bigint,bigint,uuid,boolean)') IS NOT NULL
 THEN RAISE EXCEPTION 'Unexpected publication authority'; END IF;
 BEGIN
  PERFORM public.hf15_rehearse_compair(66,1,'9f6c0680-62b7-4508-834d-e4ea6f5df63c',true);
  RAISE EXCEPTION 'SQL Editor call unexpectedly allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $negative$;
SET LOCAL ROLE authenticated;
DO $no_identity$
BEGIN
 IF auth.uid() IS NOT NULL THEN RAISE EXCEPTION 'Expected no authenticated identity'; END IF;
 BEGIN
  PERFORM public.hf15_rehearse_compair(66,1,'9f6c0680-62b7-4508-834d-e4ea6f5df63c',true);
  RAISE EXCEPTION 'No-identity call unexpectedly allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $no_identity$;
RESET ROLE;
DO $last$
BEGIN
 IF EXISTS(SELECT 1 FROM public.machines WHERE publication_status='published')
 OR EXISTS(SELECT 1 FROM public.listings WHERE publication_status='published')
 OR EXISTS(SELECT 1 FROM public.media_assets WHERE is_public_approved)
 THEN RAISE EXCEPTION 'Unexpected mutation during installation'; END IF;
END $last$;
SELECT jsonb_build_object('status','PASS - rehearsal boundary installed; no publication RPC','published_machines',0,'published_listings',0,'approved_media',0,
 'sql_editor_denied',true,'missing_identity_denied',true,'authenticated_execute',true,'anon_execute',false,'service_role_execute',false) AS hf15_4e4_install;
COMMIT;
