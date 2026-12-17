-- HF16.3B profiling instrumentation only; does not execute the rehearsal or publish.
-- Fixed event labels and elapsed time only; no catalog data, credentials, or request parameters in logs.
-- Replacements require exact HF16.3A source fingerprints and function-only 60s timeout.
BEGIN;
SET LOCAL lock_timeout='2s';
DO $baseline$
BEGIN
 IF auth.uid() IS NOT NULL
 OR  (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('private.hf16_apply_exact_rehearsal(jsonb)')) IS DISTINCT FROM '91c95f561f02bf94afdc11259a815bf79c9cf7688fcb1de0e0495ee56937b59c'
 OR  (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('public.hf16_rehearse_legacy(text,text,boolean)')) IS DISTINCT FROM '608f5e5cfdc5b82b812faa13e29b044c159a9454c4c7416a2c517c6169aa33d8'
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.hf16_rehearse_legacy(text,text,boolean)') AND prosecdef AND proconfig @> ARRAY['search_path=pg_catalog','statement_timeout=60s'])
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('private.hf16_apply_exact_rehearsal(jsonb)') AND prosecdef AND proconfig @> ARRAY['search_path=pg_catalog'])
 THEN RAISE EXCEPTION 'STOP: HF16.3A/3A.1 function baseline changed'; END IF;
 IF has_function_privilege('anon','public.hf16_rehearse_legacy(text,text,boolean)','EXECUTE')
 OR has_function_privilege('service_role','public.hf16_rehearse_legacy(text,text,boolean)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.hf16_rehearse_legacy(text,text,boolean)','EXECUTE')
 OR has_function_privilege('anon','private.hf16_apply_exact_rehearsal(jsonb)','EXECUTE')
 OR has_function_privilege('authenticated','private.hf16_apply_exact_rehearsal(jsonb)','EXECUTE')
 OR has_function_privilege('service_role','private.hf16_apply_exact_rehearsal(jsonb)','EXECUTE')
 THEN RAISE EXCEPTION 'Unexpected privileges'; END IF;
 PERFORM private.hf16_assert_plan(private.hf16_exact_plan());
END $baseline$;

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
 WITH scope AS (SELECT * FROM jsonb_to_recordset(p->'scope') r(listing_id uuid,code text)),
 links AS (SELECT * FROM jsonb_to_recordset(p->'links') r(listing_id uuid,link_id uuid,original_id uuid,is_main boolean,sort_order integer)),
 assets AS (SELECT * FROM jsonb_to_recordset(p->'assets') r(id uuid,original_id uuid,variant_name text)),
 actual AS (SELECT s.listing_id,s.code,g.* FROM scope s CROSS JOIN LATERAL public.hf15_catalog_gallery(s.listing_id) g),
 expected AS (
   SELECT l.listing_id,l.link_id,m.id AS asset_id,t.id AS thumbnail_id,l.is_main,l.sort_order
   FROM links l JOIN assets m ON m.original_id=l.original_id AND m.variant_name='main'
   JOIN assets t ON t.original_id=l.original_id AND t.variant_name='thumbnail'
 )
 SELECT (SELECT count(*) FROM actual),
   (SELECT count(*) FROM actual a JOIN expected e ON e.listing_id=a.listing_id AND e.link_id=a.link_id
     AND e.asset_id=a.asset_id AND e.thumbnail_id=a.thumbnail_id AND e.is_main IS NOT DISTINCT FROM a.is_main
     AND e.sort_order=a.sort_order WHERE a.variant='main'),
   (SELECT count(*) FROM scope s WHERE NOT EXISTS(SELECT 1 FROM actual a WHERE a.listing_id=s.listing_id))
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

CREATE OR REPLACE FUNCTION public.hf16_rehearse_legacy(p_plan_sha256 text,p_confirmation text,p_acknowledge_unclassified boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET statement_timeout='60s' AS $wrapper$
DECLARE v_profile_started timestamptz:=clock_timestamp(); p jsonb; v_result jsonb; v_message text; before_state jsonb;
BEGIN
 PERFORM private.hf16_owner_required();
 IF p_plan_sha256 IS DISTINCT FROM '51a839244103e6e55b1851994f55b38c0090ece71d8b80047ac71a36c2fe8ad6'
 OR p_confirmation IS DISTINCT FROM 'HF16 LEGACY 294' OR p_acknowledge_unclassified IS DISTINCT FROM true
 THEN RAISE EXCEPTION 'Explicit rehearsal confirmation and archive acknowledgment required' USING ERRCODE='22023'; END IF;
 PERFORM set_config('lock_timeout','2s',true);
 RAISE LOG 'HF16_PROFILE stage=wrapper.lock.begin elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 LOCK TABLE public.categories,public.category_translations,public.machines,public.listings,
   public.machine_translations,public.listing_translations,public.machine_media,public.media_assets,
   public.specification_definitions,public.machine_specifications,public.specification_definition_translations,
   public.category_media,public.company_media,public.project_media,public.hero_slides,public.listing_documents,public.technical_document_versions,
   private.phase10_legacy_import_records IN SHARE ROW EXCLUSIVE MODE;
 PERFORM private.hf16_owner_required();
 RAISE LOG 'HF16_PROFILE stage=wrapper.lock.done elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 RAISE LOG 'HF16_PROFILE stage=wrapper.plan.begin elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 p:=private.hf16_exact_plan();
 RAISE LOG 'HF16_PROFILE stage=wrapper.plan.done elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 PERFORM private.hf16_assert_plan(p);
 before_state:=private.hf16_state_digest(false);
 RAISE LOG 'HF16_PROFILE stage=wrapper.snapshot.done elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 BEGIN
 RAISE LOG 'HF16_PROFILE stage=wrapper.engine.begin elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
   v_result:=private.hf16_apply_exact_rehearsal(p);
 RAISE LOG 'HF16_PROFILE stage=wrapper.engine.done elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
   RAISE EXCEPTION 'HF16_LEGACY_ROLLBACK' USING ERRCODE='P1601';
 EXCEPTION WHEN SQLSTATE 'P1601' THEN
   GET STACKED DIAGNOSTICS v_message=MESSAGE_TEXT;
   IF v_message IS DISTINCT FROM 'HF16_LEGACY_ROLLBACK' OR v_result->>'status' IS DISTINCT FROM 'TEMPORARY_PASS' THEN RAISE; END IF;
 END;
 RAISE LOG 'HF16_PROFILE stage=wrapper.rollback.done elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 RAISE LOG 'HF16_PROFILE stage=wrapper.verify_rollback.begin elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 IF before_state IS DISTINCT FROM private.hf16_state_digest(false)
 OR p IS DISTINCT FROM private.hf16_exact_plan()
 THEN RAISE EXCEPTION 'Rollback verification failed'; END IF;
 RAISE LOG 'HF16_PROFILE stage=wrapper.verify_rollback.done elapsed_ms=% backend=%', floor(extract(epoch FROM (clock_timestamp()-v_profile_started))*1000)::bigint,pg_backend_pid();
 RETURN jsonb_build_object('status','REHEARSAL_PASS','rolled_back',true,'plan_sha256',p_plan_sha256,
 'temporary',v_result,'persistent_published_machines',1,'persistent_published_listings',1,'persistent_approved_media',6,
 'persistent_approved_originals',0,'pilot_gallery',3,'exact_state_restored',true);
END $wrapper$;

DO $verify$
BEGIN
 IF  (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('private.hf16_apply_exact_rehearsal(jsonb)')) IS DISTINCT FROM '721b9fd57f9a55c1809fcd7d3c8a72e494aa679da1393ad00b0ec28b4f38fa75'
 OR  (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('public.hf16_rehearse_legacy(text,text,boolean)')) IS DISTINCT FROM '46c77182f611a89c23be224952f33e97f2ff3f038648bbdd566efc34ed0a6f2e'
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.hf16_rehearse_legacy(text,text,boolean)') AND prosecdef AND proconfig @> ARRAY['search_path=pg_catalog','statement_timeout=60s'])
 THEN RAISE EXCEPTION 'STOP: Profile function verification failed'; END IF;
 IF has_function_privilege('anon','public.hf16_rehearse_legacy(text,text,boolean)','EXECUTE')
 OR has_function_privilege('service_role','public.hf16_rehearse_legacy(text,text,boolean)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.hf16_rehearse_legacy(text,text,boolean)','EXECUTE')
 OR has_function_privilege('anon','private.hf16_apply_exact_rehearsal(jsonb)','EXECUTE')
 OR has_function_privilege('authenticated','private.hf16_apply_exact_rehearsal(jsonb)','EXECUTE')
 OR has_function_privilege('service_role','private.hf16_apply_exact_rehearsal(jsonb)','EXECUTE')
 THEN RAISE EXCEPTION 'Unexpected privileges'; END IF;
 PERFORM private.hf16_assert_plan(private.hf16_exact_plan());
 BEGIN
   PERFORM public.hf16_rehearse_legacy('51a839244103e6e55b1851994f55b38c0090ece71d8b80047ac71a36c2fe8ad6','HF16 LEGACY 294',true);
   RAISE EXCEPTION 'SQL Editor unexpectedly authorized';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE LOG 'HF16_PROFILE installation_verified';
END $verify$;
NOTIFY pgrst, 'reload schema';
SELECT jsonb_build_object('status','PASS - profiling only; no release RPC',
 'profile_checkpoints',34,
 'published_machines',(SELECT count(*) FROM public.machines WHERE publication_status='published'),
 'published_listings',(SELECT count(*) FROM public.listings WHERE publication_status='published'),
 'approved_media',(SELECT count(*) FROM public.media_assets WHERE is_public_approved),
 'approved_originals',(SELECT count(*) FROM public.media_assets WHERE is_public_approved AND variant_name='original'),
 'function_settings',(SELECT to_jsonb(proconfig) FROM pg_proc WHERE oid='public.hf16_rehearse_legacy(text,text,boolean)'::regprocedure),
 'private_engine_unchanged_except_logging',true,'rollback_wrapper_unchanged_except_logging',true) AS hf16_3b_profile_install;
COMMIT;
