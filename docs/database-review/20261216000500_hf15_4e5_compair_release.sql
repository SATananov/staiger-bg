-- HF15.4E5 — enable one explicit Compair pilot publication.
-- This installation writes functions/grants only. Real publication is via actual Super Admin UI.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='30s';
DO $pre$
BEGIN
 IF auth.uid() IS NOT NULL
 OR to_regprocedure('public.hf15_publish_pilot(bigint,bigint,uuid,boolean)') IS NOT NULL
 OR to_regprocedure('public.hf15_retract_compair(bigint,bigint,boolean)') IS NOT NULL
 OR NOT EXISTS(SELECT 1 FROM pg_catalog.pg_proc p WHERE oid=to_regprocedure('private.hf15_compair_apply(bigint,bigint,uuid,boolean)')
 AND p.prosecdef AND p.proconfig @> ARRAY['search_path=pg_catalog']
 AND md5(replace(p.prosrc,chr(13)||chr(10),chr(10)))='1b447c61762b266fc086a1d383764743')
 OR NOT EXISTS(SELECT 1 FROM pg_catalog.pg_proc p WHERE oid=to_regprocedure('public.hf15_rehearse_compair(bigint,bigint,uuid,boolean)')
 AND p.prosecdef AND p.proconfig @> ARRAY['search_path=pg_catalog']
 AND md5(replace(p.prosrc,chr(13)||chr(10),chr(10)))='1471d1a1f4636748a0a3d989995bad1d')
 OR has_function_privilege('authenticated','private.hf15_compair_apply(bigint,bigint,uuid,boolean)','EXECUTE')
 OR EXISTS(SELECT 1 FROM public.machines WHERE publication_status='published')
 OR EXISTS(SELECT 1 FROM public.listings WHERE publication_status='published')
 OR EXISTS(SELECT 1 FROM public.media_assets WHERE is_public_approved)
 OR NOT EXISTS(SELECT 1 FROM public.machines WHERE id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND row_version=66 AND publication_status='draft')
 OR NOT EXISTS(SELECT 1 FROM public.listings WHERE id='b79810e3-ec76-45e5-84a5-1bb7430b6e2e' AND row_version=1 AND publication_status='draft')
 THEN RAISE EXCEPTION 'STOP: exact rehearsal boundary or draft baseline differs'; END IF;
END $pre$;

-- Reversible pilot-only withdrawal. Advances version tokens, never resets them.
CREATE FUNCTION public.hf15_retract_compair(p_expected_machine_version bigint,p_expected_listing_version bigint,p_confirm_retract boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $retract$
DECLARE n integer;
BEGIN
 IF current_setting('role',true) IS DISTINCT FROM 'authenticated' OR auth.uid() IS NULL
 OR COALESCE(auth.jwt()->>'aal','')<>'aal2' OR NOT COALESCE(private.has_role('owner'::public.user_role),false)
 OR NOT COALESCE(private.is_super_admin(),false)
 THEN RAISE EXCEPTION 'Verified Super Admin Owner session required' USING ERRCODE='42501'; END IF;
 IF p_confirm_retract IS DISTINCT FROM true OR p_expected_machine_version IS NULL OR p_expected_listing_version IS NULL
 THEN RAISE EXCEPTION 'Explicit withdrawal confirmation required' USING ERRCODE='22023'; END IF;
 PERFORM set_config('lock_timeout','2s',true);
 LOCK TABLE public.categories,public.category_translations,public.machines,public.listings,
 public.machine_translations,public.listing_translations,public.machine_media,public.media_assets,
 public.specification_definitions,public.machine_specifications,public.category_media,public.company_media,
 public.project_media,public.hero_slides,public.listing_documents,public.technical_document_versions IN SHARE ROW EXCLUSIVE MODE;
 IF NOT COALESCE(private.has_role('owner'::public.user_role),false) OR NOT COALESCE(private.is_super_admin(),false)
 THEN RAISE EXCEPTION 'Owner authority no longer present' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.machines m JOIN public.listings l ON l.machine_id=m.id
 JOIN public.categories c ON c.id=m.category_id WHERE m.id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND m.catalog_number='M09-786-S'
 AND m.row_version=p_expected_machine_version AND m.publication_status='published' AND m.review_status='approved'
 AND m.deleted_at IS NULL AND l.id='b79810e3-ec76-45e5-84a5-1bb7430b6e2e' AND l.row_version=p_expected_listing_version
 AND l.kind='sale' AND l.listing_code='M09-786-S' AND l.publication_status='published' AND l.review_status='approved'
 AND l.deleted_at IS NULL AND c.id='985082bc-5b93-4565-b746-37566d001fe6' AND c.publication_status='published' AND c.review_status='approved')
 OR (SELECT count(*) FROM public.machines WHERE publication_status='published')<>1
 OR (SELECT count(*) FROM public.listings WHERE publication_status='published')<>1
 OR (SELECT count(*) FROM public.media_assets WHERE is_public_approved)<>6
 OR (SELECT count(*) FROM public.media_assets WHERE id=ANY(ARRAY['1bcd9d94-7177-4038-84d8-8771da5439e5'::uuid, '1dcbc6b7-69e7-4bcd-a267-e22e6e462a0c'::uuid, 'e6f49001-d9a5-4f68-81cc-467cd851f250'::uuid, '7a4f74ac-51a7-49e8-a39f-f1e16fcdbafb'::uuid, 'fc535ae3-1ebd-4b46-95e4-aa2d1882d8f2'::uuid, '1b0a3a6f-a75d-48e2-a89c-c4a6022a827c'::uuid]) AND review_status='approved' AND processing_status='ready' AND is_public_approved)<>6
 OR (SELECT count(*) FROM public.machine_media WHERE machine_id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND deleted_at IS NULL AND is_main)<>1
 OR NOT EXISTS(SELECT 1 FROM public.machine_media WHERE machine_id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND media_id='9f6c0680-62b7-4508-834d-e4ea6f5df63c' AND deleted_at IS NULL AND is_main)
 OR NOT EXISTS(SELECT 1 FROM private.audit_events WHERE entity_id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND action='hf15_pilot_publish')
 THEN RAISE EXCEPTION 'Withdraw baseline changed; stop for review' USING ERRCODE='40001'; END IF;
 UPDATE public.listings SET publication_status='draft',review_status='draft',row_version=row_version+1 WHERE id='b79810e3-ec76-45e5-84a5-1bb7430b6e2e';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Listing count changed'; END IF;
 UPDATE public.machines SET publication_status='draft',review_status='draft',row_version=row_version+1 WHERE id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Machine count changed'; END IF;
 UPDATE public.listing_translations SET publication_status='draft',review_status='draft',row_version=row_version+1 WHERE listing_id='b79810e3-ec76-45e5-84a5-1bb7430b6e2e' AND publication_status='published' AND review_status='approved';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>4 THEN RAISE EXCEPTION 'Listing translations changed'; END IF;
 UPDATE public.machine_translations SET publication_status='draft',review_status='draft',row_version=row_version+1 WHERE machine_id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND publication_status='published' AND review_status='approved';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>4 THEN RAISE EXCEPTION 'Machine translations changed'; END IF;
 UPDATE public.category_translations SET publication_status='draft',review_status='draft' WHERE category_id='985082bc-5b93-4565-b746-37566d001fe6' AND publication_status='published' AND review_status='approved';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>4 THEN RAISE EXCEPTION 'Category translations changed'; END IF;
 UPDATE public.categories SET publication_status='draft',review_status='draft' WHERE id='985082bc-5b93-4565-b746-37566d001fe6';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Category count changed'; END IF;
 UPDATE public.media_assets SET review_status='draft',processing_status='review',is_public_approved=false WHERE id=ANY(ARRAY['1bcd9d94-7177-4038-84d8-8771da5439e5'::uuid, '1dcbc6b7-69e7-4bcd-a267-e22e6e462a0c'::uuid, 'e6f49001-d9a5-4f68-81cc-467cd851f250'::uuid, '7a4f74ac-51a7-49e8-a39f-f1e16fcdbafb'::uuid, 'fc535ae3-1ebd-4b46-95e4-aa2d1882d8f2'::uuid, '1b0a3a6f-a75d-48e2-a89c-c4a6022a827c'::uuid]) AND is_public_approved;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>6 THEN RAISE EXCEPTION 'Media count changed'; END IF;
 UPDATE public.machine_media SET is_main=false WHERE machine_id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND media_id='9f6c0680-62b7-4508-834d-e4ea6f5df63c' AND deleted_at IS NULL AND is_main;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Main association changed'; END IF;
 IF EXISTS(SELECT 1 FROM public.machines WHERE publication_status='published')
 OR EXISTS(SELECT 1 FROM public.listings WHERE publication_status='published')
 OR EXISTS(SELECT 1 FROM public.media_assets WHERE is_public_approved)
 OR EXISTS(SELECT 1 FROM public.hf15_catalog_gallery('b79810e3-ec76-45e5-84a5-1bb7430b6e2e'))
 THEN RAISE EXCEPTION 'Withdrawal postcondition failed'; END IF;
 INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id,metadata)
 VALUES(auth.uid(),'hf15_pilot_retract','public.machines','002565cd-5d1a-432c-9ca2-6f6b18b3fa1d',jsonb_build_object('listing_id','b79810e3-ec76-45e5-84a5-1bb7430b6e2e','review_confirmed',true,'approved_derivatives',0));
 RETURN jsonb_build_object('status','withdrawn','published_machines',0,'published_listings',0,'approved_media',0);
END $retract$;
REVOKE ALL ON FUNCTION public.hf15_retract_compair(bigint,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.hf15_retract_compair(bigint,bigint,boolean) TO authenticated;

-- Only the rehearsed cover and versions are accepted. Test the withdrawal
-- path inside a subtransaction before allowing the publication to commit.
CREATE FUNCTION public.hf15_publish_pilot(p_expected_machine_version bigint,p_expected_listing_version bigint,p_main_original_id uuid,p_confirm_review boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $release$
DECLARE v_public jsonb; v_retract jsonb; v_version bigint; v_listing_version bigint; v_message text;
BEGIN
 IF current_setting('role',true) IS DISTINCT FROM 'authenticated' OR auth.uid() IS NULL
 OR COALESCE(auth.jwt()->>'aal','')<>'aal2' OR NOT COALESCE(private.has_role('owner'::public.user_role),false)
 OR NOT COALESCE(private.is_super_admin(),false)
 THEN RAISE EXCEPTION 'Verified Super Admin Owner session required' USING ERRCODE='42501'; END IF;
 IF p_expected_machine_version IS DISTINCT FROM 66 OR p_expected_listing_version IS DISTINCT FROM 1
 OR p_main_original_id IS DISTINCT FROM '9f6c0680-62b7-4508-834d-e4ea6f5df63c'::uuid OR p_confirm_review IS DISTINCT FROM true
 THEN RAISE EXCEPTION 'Exact rehearsed pilot and cover confirmation required' USING ERRCODE='22023'; END IF;
 v_public := private.hf15_compair_apply(p_expected_machine_version,p_expected_listing_version,p_main_original_id,p_confirm_review);
 IF v_public->>'status' IS DISTINCT FROM 'published' THEN RAISE EXCEPTION 'Publication engine failed'; END IF;
 v_version := (v_public->>'row_version')::bigint;
 SELECT row_version INTO v_listing_version FROM public.listings WHERE id='b79810e3-ec76-45e5-84a5-1bb7430b6e2e';
 BEGIN
  v_retract := public.hf15_retract_compair(v_version,v_listing_version,true);
  RAISE EXCEPTION 'HF15_WITHDRAWAL_ROLLBACK' USING ERRCODE='P1502';
 EXCEPTION WHEN SQLSTATE 'P1502' THEN
  GET STACKED DIAGNOSTICS v_message=MESSAGE_TEXT;
  IF v_message <> 'HF15_WITHDRAWAL_ROLLBACK' OR v_retract IS NULL OR v_retract->>'status' IS DISTINCT FROM 'withdrawn'
  THEN RAISE; END IF;
 END;
 -- Withdrawal was rolled back, so the exact publication must still be intact.
 IF (SELECT count(*) FROM public.machines WHERE publication_status='published')<>1
 OR (SELECT count(*) FROM public.listings WHERE publication_status='published')<>1
 OR (SELECT count(*) FROM public.media_assets WHERE is_public_approved)<>6
 OR (SELECT count(*) FROM public.hf15_catalog_gallery('b79810e3-ec76-45e5-84a5-1bb7430b6e2e'))<>3
 OR EXISTS(SELECT 1 FROM private.audit_events WHERE entity_id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND action='hf15_pilot_retract')
 OR NOT EXISTS(SELECT 1 FROM public.machines WHERE id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND row_version=v_version AND publication_status='published')
 OR NOT EXISTS(SELECT 1 FROM public.listings WHERE id='b79810e3-ec76-45e5-84a5-1bb7430b6e2e' AND row_version=v_listing_version AND publication_status='published')
 THEN RAISE EXCEPTION 'Release postcondition failed'; END IF;
 RETURN v_public || jsonb_build_object('listing_version',v_listing_version,'main_original_id',p_main_original_id,'withdrawal_rehearsed',true);
END $release$;
REVOKE ALL ON FUNCTION public.hf15_publish_pilot(bigint,bigint,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.hf15_publish_pilot(bigint,bigint,uuid,boolean) TO authenticated;
DO $neg$
BEGIN
 IF has_function_privilege('anon','public.hf15_publish_pilot(bigint,bigint,uuid,boolean)','EXECUTE')
 OR has_function_privilege('service_role','public.hf15_publish_pilot(bigint,bigint,uuid,boolean)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.hf15_publish_pilot(bigint,bigint,uuid,boolean)','EXECUTE')
 OR has_function_privilege('anon','public.hf15_retract_compair(bigint,bigint,boolean)','EXECUTE')
 OR has_function_privilege('service_role','public.hf15_retract_compair(bigint,bigint,boolean)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.hf15_retract_compair(bigint,bigint,boolean)','EXECUTE')
 THEN RAISE EXCEPTION 'Unsafe release privileges'; END IF;
 BEGIN
  PERFORM public.hf15_publish_pilot(66,1,'9f6c0680-62b7-4508-834d-e4ea6f5df63c',true);
  RAISE EXCEPTION 'SQL Editor publish unexpectedly allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.hf15_retract_compair(66,1,true);
  RAISE EXCEPTION 'SQL Editor retract unexpectedly allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $neg$;
SET LOCAL ROLE authenticated;
DO $no_identity$
BEGIN
 IF auth.uid() IS NOT NULL THEN RAISE EXCEPTION 'Expected no authenticated identity'; END IF;
 BEGIN
  PERFORM public.hf15_publish_pilot(66,1,'9f6c0680-62b7-4508-834d-e4ea6f5df63c',true);
  RAISE EXCEPTION 'No-identity publish unexpectedly allowed';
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
SELECT jsonb_build_object('status','PASS - explicit pilot release and withdrawal enabled; nothing published yet','published_machines',0,'published_listings',0,'approved_media',0,'sql_editor_denied',true,'missing_identity_denied',true,'anon_execute',false,'service_role_execute',false,'authenticated_execute',true) AS hf15_4e5_install;
COMMIT;
