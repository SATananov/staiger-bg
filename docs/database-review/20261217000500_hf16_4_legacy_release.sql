-- HF16.4: install only. Real one-time release requires verified Owner/AAL2 and typed consent.
-- Uses exactly the already verified HF16.3C engine; no change to public media delivery.
BEGIN;
SET LOCAL statement_timeout='60s';
SET LOCAL lock_timeout='2s';
DO $baseline$
BEGIN
 IF auth.uid() IS NOT NULL
 OR to_regclass('private.hf16_legacy_release_receipts') IS NOT NULL
 OR to_regprocedure('public.hf16_publish_legacy(text,text,boolean,boolean)') IS NOT NULL
 OR to_regprocedure('public.hf16_withdraw_legacy(text,boolean)') IS NOT NULL
 OR to_regprocedure('public.hf16_legacy_release_status()') IS NOT NULL
 OR (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('private.hf16_exact_plan()')) IS DISTINCT FROM '67cebfb4c878f800f5841dbad22b9297ef9ce04b0d56a693bfce2c45bd827f63'
 OR (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('private.hf16_assert_plan(jsonb)')) IS DISTINCT FROM 'f3c43c11e4a3c8460b9c5aa0d354b0c0662d217423fd5c78e39f86aec6bcb093'
 OR (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('private.hf16_owner_required()')) IS DISTINCT FROM '10f9b3e3adfa2c84322adb6e86fd05d73ceacc778ad64507a022661e20181481'
 OR (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('private.hf16_state_digest(boolean)')) IS DISTINCT FROM '94ff44cc15e38c953f06047f3f4a91554083315d4a3e65bb3a2f9176ac942b76'
 OR (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('private.hf16_apply_exact_rehearsal(jsonb)')) IS DISTINCT FROM 'befae2a9eb0043995199819bb2dbbe3e5e644fdbe572bc22045ac7405d2ff15a'
 OR (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('private.hf16_catalog_gallery_batch(uuid[])')) IS DISTINCT FROM '3f649a20ace5bf2faec357926592db2707c493a582d650742ca5f0875178fa6e'
 OR (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('private.hf15_catalog_gallery_rows(uuid)')) IS DISTINCT FROM '510340d34869fcb1c4eebec09fbc1a9793c3003d0a688a7c88b89de382cda527'
 OR (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('public.hf15_catalog_gallery(uuid)')) IS DISTINCT FROM '58e3509ee96efc41b93e1ea841a7ed8001654cc46730fbc4986589a383ec366b'
 OR (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('public.hf15_catalog_media_object(uuid,uuid)')) IS DISTINCT FROM 'd1a8aab58cc2a21c8b7169b3655c0fde3c34e72e83d8a12ced51a282e5255eec'
 OR (SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex') FROM pg_proc WHERE oid=to_regprocedure('public.hf16_rehearse_legacy(text,text,boolean)')) IS DISTINCT FROM '46c77182f611a89c23be224952f33e97f2ff3f038648bbdd566efc34ed0a6f2e'
 OR has_function_privilege('anon','private.hf16_exact_plan()','EXECUTE')
 OR has_function_privilege('authenticated','private.hf16_exact_plan()','EXECUTE')
 OR has_function_privilege('service_role','private.hf16_exact_plan()','EXECUTE')
 OR has_function_privilege('anon','private.hf16_assert_plan(jsonb)','EXECUTE')
 OR has_function_privilege('authenticated','private.hf16_assert_plan(jsonb)','EXECUTE')
 OR has_function_privilege('service_role','private.hf16_assert_plan(jsonb)','EXECUTE')
 OR has_function_privilege('anon','private.hf16_owner_required()','EXECUTE')
 OR has_function_privilege('authenticated','private.hf16_owner_required()','EXECUTE')
 OR has_function_privilege('service_role','private.hf16_owner_required()','EXECUTE')
 OR has_function_privilege('anon','private.hf16_state_digest(boolean)','EXECUTE')
 OR has_function_privilege('authenticated','private.hf16_state_digest(boolean)','EXECUTE')
 OR has_function_privilege('service_role','private.hf16_state_digest(boolean)','EXECUTE')
 OR has_function_privilege('anon','private.hf16_apply_exact_rehearsal(jsonb)','EXECUTE')
 OR has_function_privilege('authenticated','private.hf16_apply_exact_rehearsal(jsonb)','EXECUTE')
 OR has_function_privilege('service_role','private.hf16_apply_exact_rehearsal(jsonb)','EXECUTE')
 OR has_function_privilege('anon','private.hf16_catalog_gallery_batch(uuid[])','EXECUTE')
 OR has_function_privilege('authenticated','private.hf16_catalog_gallery_batch(uuid[])','EXECUTE')
 OR has_function_privilege('service_role','private.hf16_catalog_gallery_batch(uuid[])','EXECUTE')
 OR has_function_privilege('anon','private.hf15_catalog_gallery_rows(uuid)','EXECUTE')
 OR has_function_privilege('authenticated','private.hf15_catalog_gallery_rows(uuid)','EXECUTE')
 OR has_function_privilege('service_role','private.hf15_catalog_gallery_rows(uuid)','EXECUTE')
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.hf16_rehearse_legacy(text,text,boolean)') AND prosecdef AND proconfig @> ARRAY['search_path=pg_catalog','statement_timeout=60s'])
 OR NOT has_function_privilege('authenticated','public.hf16_rehearse_legacy(text,text,boolean)','EXECUTE')
 OR has_function_privilege('anon','public.hf16_rehearse_legacy(text,text,boolean)','EXECUTE')
 OR has_function_privilege('service_role','public.hf16_rehearse_legacy(text,text,boolean)','EXECUTE')
 OR NOT has_function_privilege('anon','public.hf15_catalog_gallery(uuid)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.hf15_catalog_gallery(uuid)','EXECUTE')
 OR has_function_privilege('service_role','public.hf15_catalog_gallery(uuid)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.hf15_catalog_media_object(uuid,uuid)','EXECUTE')
 OR has_function_privilege('anon','public.hf15_catalog_media_object(uuid,uuid)','EXECUTE')
 OR has_function_privilege('authenticated','public.hf15_catalog_media_object(uuid,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'STOP: exact HF16.3C baseline or privileges differ'; END IF;
 PERFORM private.hf16_assert_plan(private.hf16_exact_plan());
END $baseline$;

-- Private, single-use release receipt. No client access, not in the public API schema.
CREATE TABLE private.hf16_legacy_release_receipts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 plan_sha256 text NOT NULL UNIQUE CHECK(plan_sha256='51a839244103e6e55b1851994f55b38c0090ece71d8b80047ac71a36c2fe8ad6'),
 exact_plan jsonb NOT NULL,
 before_lifecycle jsonb NOT NULL,
 after_full jsonb NOT NULL,
 released_by uuid NOT NULL,
 released_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 withdrawn_by uuid,
 withdrawn_at timestamptz,
 CHECK ((withdrawn_by IS NULL) = (withdrawn_at IS NULL))
);
ALTER TABLE private.hf16_legacy_release_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.hf16_legacy_release_receipts FROM PUBLIC,anon,authenticated,service_role;

-- Unlike the rehearsal's business digest, this additional fingerprint includes every lifecycle status.
-- For withdrawal compare all fields except the monotonic versions and automatic update timestamps.
-- Full post-release digest blocks withdrawal after any intervening catalog/association change.
CREATE FUNCTION private.hf16_release_digest(p_lifecycle_only boolean) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $digest$
WITH state_rows AS (
SELECT 'categories'::text AS relation,to_jsonb(a) AS body FROM public.categories a
 UNION ALL SELECT 'category_translations'::text AS relation,to_jsonb(a) AS body FROM public.category_translations a
 UNION ALL SELECT 'machines'::text AS relation,to_jsonb(a) AS body FROM public.machines a
 UNION ALL SELECT 'machine_translations'::text AS relation,to_jsonb(a) AS body FROM public.machine_translations a
 UNION ALL SELECT 'listings'::text AS relation,to_jsonb(a) AS body FROM public.listings a
 UNION ALL SELECT 'listing_translations'::text AS relation,to_jsonb(a) AS body FROM public.listing_translations a
 UNION ALL SELECT 'media_assets'::text AS relation,to_jsonb(a) AS body FROM public.media_assets a
 UNION ALL SELECT 'machine_media'::text AS relation,to_jsonb(a) AS body FROM public.machine_media a
 UNION ALL SELECT 'specification_definitions'::text AS relation,to_jsonb(a) AS body FROM public.specification_definitions a
 UNION ALL SELECT 'specification_definition_translations'::text AS relation,to_jsonb(a) AS body FROM public.specification_definition_translations a
 UNION ALL SELECT 'machine_specifications'::text AS relation,to_jsonb(a) AS body FROM public.machine_specifications a
 UNION ALL SELECT 'category_media'::text AS relation,to_jsonb(a) AS body FROM public.category_media a
 UNION ALL SELECT 'company_media'::text AS relation,to_jsonb(a) AS body FROM public.company_media a
 UNION ALL SELECT 'project_media'::text AS relation,to_jsonb(a) AS body FROM public.project_media a
 UNION ALL SELECT 'hero_slides'::text AS relation,to_jsonb(a) AS body FROM public.hero_slides a
 UNION ALL SELECT 'listing_documents'::text AS relation,to_jsonb(a) AS body FROM public.listing_documents a
 UNION ALL SELECT 'technical_document_versions'::text AS relation,to_jsonb(a) AS body FROM public.technical_document_versions a
 UNION ALL SELECT 'legacy_import_records',to_jsonb(a) FROM private.phase10_legacy_import_records a
), normalized AS (
 SELECT relation, CASE WHEN p_lifecycle_only THEN body-ARRAY['row_version','updated_at'] ELSE body END AS body
 FROM state_rows
)
SELECT COALESCE(jsonb_object_agg(relation,digest),'{}'::jsonb) FROM (
 SELECT relation,encode(sha256(convert_to(string_agg(body::text,E'\n' ORDER BY body::text COLLATE "C"),'UTF8')),'hex') AS digest
 FROM normalized GROUP BY relation
) d;
$digest$;
REVOKE ALL ON FUNCTION private.hf16_release_digest(boolean) FROM PUBLIC,anon,authenticated,service_role;

-- Shared inverse of the exact rehearsed DML, checked against original lifecycle digest.
-- No delete, no file operation, no changes to Compair or its compressor category.
CREATE FUNCTION private.hf16_restore_legacy(p jsonb,p_before_lifecycle jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $restore$
DECLARE n integer; pilot_before jsonb;
BEGIN
 PERFORM private.hf16_owner_required();
 IF p->'summary'->>'plan_sha256' IS DISTINCT FROM '51a839244103e6e55b1851994f55b38c0090ece71d8b80047ac71a36c2fe8ad6' OR p_before_lifecycle IS NULL
 THEN RAISE EXCEPTION 'Invalid release receipt'; END IF;
 SELECT jsonb_agg(to_jsonb(g) ORDER BY g.link_id) INTO pilot_before FROM public.hf15_catalog_gallery('b79810e3-ec76-45e5-84a5-1bb7430b6e2e') g;
 RAISE LOG 'HF16_RELEASE stage=restore.begin backend=%',pg_backend_pid();
 UPDATE public.listings l SET review_status='draft',publication_status='draft',row_version=row_version+1
 WHERE l.id IN(SELECT r.listing_id FROM jsonb_to_recordset(p->'scope') r(listing_id uuid,code text) WHERE r.code<>'M09-786-S')
 AND l.deleted_at IS NULL AND l.review_status='approved' AND l.publication_status='published';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>293 THEN RAISE EXCEPTION 'Listing count changed'; END IF;

 UPDATE public.machines m SET review_status='draft',publication_status='draft',row_version=row_version+1
 WHERE m.id IN(SELECT r.machine_id FROM jsonb_to_recordset(p->'scope') r(machine_id uuid,code text) WHERE r.code<>'M09-786-S')
 AND m.deleted_at IS NULL AND m.review_status='approved' AND m.publication_status='published';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>293 THEN RAISE EXCEPTION 'Machine count changed'; END IF;

 UPDATE public.listing_translations t SET review_status='draft',publication_status='draft',row_version=row_version+1
 WHERE t.listing_id IN(SELECT r.listing_id FROM jsonb_to_recordset(p->'scope') r(listing_id uuid,code text) WHERE r.code<>'M09-786-S')
 AND t.locale IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') AND t.review_status='approved' AND t.publication_status='published';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1172 THEN RAISE EXCEPTION 'Listing translation count changed'; END IF;

 UPDATE public.machine_translations t SET review_status='draft',publication_status='draft',row_version=row_version+1
 WHERE t.machine_id IN(SELECT r.machine_id FROM jsonb_to_recordset(p->'scope') r(machine_id uuid,code text) WHERE r.code<>'M09-786-S')
 AND t.locale IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') AND t.review_status='approved' AND t.publication_status='published';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1172 THEN RAISE EXCEPTION 'Machine translation count changed'; END IF;

 UPDATE public.category_translations t SET review_status='draft',publication_status='draft'
 WHERE t.category_id IN(SELECT DISTINCT r.category_id FROM jsonb_to_recordset(p->'scope') r(category_id uuid))
 AND t.category_id<>'985082bc-5b93-4565-b746-37566d001fe6' AND t.locale IN ('bg-BG','en-GB','el-GR','sr-Latn-RS')
 AND t.review_status='approved' AND t.publication_status='published';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>64 THEN RAISE EXCEPTION 'Category translation count changed'; END IF;

 UPDATE public.categories c SET review_status='draft',publication_status='draft'
 WHERE c.id IN(SELECT DISTINCT r.category_id FROM jsonb_to_recordset(p->'scope') r(category_id uuid))
 AND c.id<>'985082bc-5b93-4565-b746-37566d001fe6' AND c.review_status='approved' AND c.publication_status='published' AND c.is_active AND c.deleted_at IS NULL;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>16 THEN RAISE EXCEPTION 'Category count changed'; END IF;

 UPDATE public.machine_specifications s SET review_status='draft',row_version=row_version+1
 FROM jsonb_to_recordset(p->'specs') r(id uuid,definition_id uuid,value_type text)
 WHERE s.id=r.id AND s.definition_id=r.definition_id AND s.review_status='approved' AND r.value_type IN ('numeric','boolean');
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1807 THEN RAISE EXCEPTION 'Specification state changed'; END IF;

 UPDATE public.specification_definitions d SET review_status='draft'
 WHERE d.id IN (SELECT DISTINCT r.definition_id FROM jsonb_to_recordset(p->'specs') r(definition_id uuid))
 AND d.review_status='approved';
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>66 THEN RAISE EXCEPTION 'Definition state changed'; END IF;

 UPDATE public.media_assets a SET review_status='draft',processing_status='review',is_public_approved=false
 FROM jsonb_to_recordset(p->'assets') r(id uuid,original_id uuid,variant_name text,digest text)
 WHERE a.id=r.id AND a.original_asset_id=r.original_id AND a.variant_name=r.variant_name AND a.sha256::text=r.digest
   AND a.deleted_at IS NULL AND a.variant_name IN ('main','thumbnail') AND a.storage_bucket='machine-images'
   AND a.review_status='approved' AND a.processing_status='ready' AND a.is_public_approved IS TRUE;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>3624 THEN RAISE EXCEPTION 'Derivative count changed'; END IF;
 IF p_before_lifecycle IS DISTINCT FROM private.hf16_release_digest(true)
 OR (SELECT count(*) FROM public.machines WHERE publication_status='published')<>1
 OR (SELECT count(*) FROM public.listings WHERE publication_status='published')<>1
 OR (SELECT count(*) FROM public.categories WHERE publication_status='published')<>1
 OR (SELECT count(*) FROM public.media_assets WHERE is_public_approved)<>6
 OR EXISTS(SELECT 1 FROM public.media_assets WHERE variant_name='original' AND is_public_approved)
 OR (SELECT count(*) FROM storage.buckets WHERE id IN ('media-originals','machine-images') AND NOT public)<>2
 OR NOT EXISTS(SELECT 1 FROM public.machines WHERE id='002565cd-5d1a-432c-9ca2-6f6b18b3fa1d' AND publication_status='published' AND row_version=78)
 OR NOT EXISTS(SELECT 1 FROM public.listings WHERE id='b79810e3-ec76-45e5-84a5-1bb7430b6e2e' AND publication_status='published' AND row_version=2)
 OR pilot_before IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(g) ORDER BY g.link_id) FROM public.hf15_catalog_gallery('b79810e3-ec76-45e5-84a5-1bb7430b6e2e') g)
 OR jsonb_array_length(pilot_before) IS DISTINCT FROM 3
 OR EXISTS(SELECT 1 FROM private.hf16_catalog_gallery_batch(ARRAY(SELECT id FROM public.listings WHERE publication_status='draft')))
 THEN RAISE EXCEPTION 'STOP: withdrawal lifecycle, privacy or pilot verification failed'; END IF;
 RAISE LOG 'HF16_RELEASE stage=restore.done backend=%',pg_backend_pid();
 RETURN jsonb_build_object('status','WITHDRAWN','plan_sha256','51a839244103e6e55b1851994f55b38c0090ece71d8b80047ac71a36c2fe8ad6','published_machines',1,'published_listings',1,
 'approved_media',6,'approved_originals',0,'pilot_gallery',3,'lifecycle_restored',true,'versions_not_reset',true);
END $restore$;
REVOKE ALL ON FUNCTION private.hf16_restore_legacy(jsonb,jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.hf16_publish_legacy(p_plan_sha256 text,p_confirmation text,p_acknowledge_unclassified boolean,p_confirm_release boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET statement_timeout='60s' AS $release$
DECLARE p jsonb; before_lifecycle jsonb; after_full jsonb; outcome jsonb; inverse_outcome jsonb; v_message text; receipt_id uuid;
BEGIN
 PERFORM private.hf16_owner_required();
 IF p_plan_sha256 IS DISTINCT FROM '51a839244103e6e55b1851994f55b38c0090ece71d8b80047ac71a36c2fe8ad6'
 OR p_confirmation IS DISTINCT FROM 'HF16 PUBLISH 294' OR p_acknowledge_unclassified IS DISTINCT FROM true OR p_confirm_release IS DISTINCT FROM true
 THEN RAISE EXCEPTION 'Explicit real release and archive acknowledgment required' USING ERRCODE='22023'; END IF;
 PERFORM set_config('lock_timeout','2s',true);
 LOCK TABLE public.categories,public.category_translations,public.machines,public.listings,
   public.machine_translations,public.listing_translations,public.machine_media,public.media_assets,
   public.specification_definitions,public.machine_specifications,public.specification_definition_translations,
   public.category_media,public.company_media,public.project_media,public.hero_slides,public.listing_documents,public.technical_document_versions,
   private.phase10_legacy_import_records,private.hf16_legacy_release_receipts IN SHARE ROW EXCLUSIVE MODE;
 PERFORM private.hf16_owner_required();
 IF EXISTS(SELECT 1 FROM private.hf16_legacy_release_receipts) THEN
   RAISE EXCEPTION 'Release already used; review required' USING ERRCODE='40001';
 END IF;
 p:=private.hf16_exact_plan();
 PERFORM private.hf16_assert_plan(p);
 before_lifecycle:=private.hf16_release_digest(true);
 outcome:=private.hf16_apply_exact_rehearsal(p);
 IF outcome->>'status' IS DISTINCT FROM 'TEMPORARY_PASS' THEN RAISE EXCEPTION 'Exact publication engine failed'; END IF;
 after_full:=private.hf16_release_digest(false);
 -- Test the real inverse within a subtransaction BEFORE allowing the release to commit.
 BEGIN
   inverse_outcome:=private.hf16_restore_legacy(p,before_lifecycle);
   RAISE EXCEPTION 'HF16_WITHDRAWAL_ROLLBACK' USING ERRCODE='P1602';
 EXCEPTION WHEN SQLSTATE 'P1602' THEN
   GET STACKED DIAGNOSTICS v_message=MESSAGE_TEXT;
   IF v_message IS DISTINCT FROM 'HF16_WITHDRAWAL_ROLLBACK' OR inverse_outcome->>'status' IS DISTINCT FROM 'WITHDRAWN' THEN RAISE; END IF;
 END;
 IF after_full IS DISTINCT FROM private.hf16_release_digest(false)
 OR (SELECT count(*) FROM public.machines WHERE publication_status='published')<>294
 OR (SELECT count(*) FROM public.listings WHERE publication_status='published')<>294
 OR (SELECT count(*) FROM public.media_assets WHERE is_public_approved)<>3630
 OR EXISTS(SELECT 1 FROM public.media_assets WHERE is_public_approved AND variant_name='original')
 OR (SELECT count(*) FROM storage.buckets WHERE id IN ('media-originals','machine-images') AND NOT public)<>2
 THEN RAISE EXCEPTION 'STOP: withdrawal rollback verification failed'; END IF;
 PERFORM private.hf16_owner_required();
 INSERT INTO private.hf16_legacy_release_receipts(plan_sha256,exact_plan,before_lifecycle,after_full,released_by)
 VALUES(p_plan_sha256,p,before_lifecycle,after_full,auth.uid()) RETURNING id INTO receipt_id;
 INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id,metadata)
 VALUES(auth.uid(),'hf16_legacy_publish','private.hf16_legacy_release_receipts',receipt_id,
 jsonb_build_object('plan_sha256',p_plan_sha256,'published_listings',294,'new_listings',293,'archive_acknowledged',true,'withdrawal_rehearsed',true));
 RETURN outcome || jsonb_build_object('status','PUBLISHED','plan_sha256',p_plan_sha256,'withdrawal_rehearsed',true,'approved_originals',0);
END $release$;

CREATE FUNCTION public.hf16_withdraw_legacy(p_confirmation text,p_confirm_withdraw boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET statement_timeout='60s' AS $withdraw$
DECLARE r private.hf16_legacy_release_receipts%ROWTYPE; outcome jsonb;
BEGIN
 PERFORM private.hf16_owner_required();
 IF p_confirmation IS DISTINCT FROM 'HF16 WITHDRAW 293' OR p_confirm_withdraw IS DISTINCT FROM true
 THEN RAISE EXCEPTION 'Explicit withdrawal confirmation required' USING ERRCODE='22023'; END IF;
 PERFORM set_config('lock_timeout','2s',true);
 LOCK TABLE public.categories,public.category_translations,public.machines,public.listings,
   public.machine_translations,public.listing_translations,public.machine_media,public.media_assets,
   public.specification_definitions,public.machine_specifications,public.specification_definition_translations,
   public.category_media,public.company_media,public.project_media,public.hero_slides,public.listing_documents,public.technical_document_versions,
   private.phase10_legacy_import_records,private.hf16_legacy_release_receipts IN SHARE ROW EXCLUSIVE MODE;
 PERFORM private.hf16_owner_required();
 SELECT * INTO r FROM private.hf16_legacy_release_receipts WHERE plan_sha256='51a839244103e6e55b1851994f55b38c0090ece71d8b80047ac71a36c2fe8ad6' AND withdrawn_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'No active exact release receipt' USING ERRCODE='40001'; END IF;
 IF r.after_full IS DISTINCT FROM private.hf16_release_digest(false) THEN
   RAISE EXCEPTION 'Catalog changed after release; manual scoped review required' USING ERRCODE='40001';
 END IF;
 outcome:=private.hf16_restore_legacy(r.exact_plan,r.before_lifecycle);
 PERFORM private.hf16_owner_required();
 UPDATE private.hf16_legacy_release_receipts SET withdrawn_by=auth.uid(),withdrawn_at=clock_timestamp() WHERE id=r.id AND withdrawn_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Receipt changed'; END IF;
 INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id,metadata)
 VALUES(auth.uid(),'hf16_legacy_withdraw','private.hf16_legacy_release_receipts',r.id,
 jsonb_build_object('plan_sha256',r.plan_sha256,'withdrawn_listings',293,'pilot_retained',true));
 RETURN outcome;
END $withdraw$;

-- Minimal UI state; no access to the private receipt contents or arbitrary IDs.
CREATE FUNCTION public.hf16_legacy_release_status() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET statement_timeout='8s' AS $status$
DECLARE r private.hf16_legacy_release_receipts%ROWTYPE;
BEGIN
 PERFORM private.hf16_owner_required();
 SELECT * INTO r FROM private.hf16_legacy_release_receipts WHERE plan_sha256='51a839244103e6e55b1851994f55b38c0090ece71d8b80047ac71a36c2fe8ad6';
 IF NOT FOUND THEN RETURN jsonb_build_object('status','READY','plan_sha256','51a839244103e6e55b1851994f55b38c0090ece71d8b80047ac71a36c2fe8ad6'); END IF;
 IF r.withdrawn_at IS NOT NULL THEN RETURN jsonb_build_object('status','WITHDRAWN','plan_sha256','51a839244103e6e55b1851994f55b38c0090ece71d8b80047ac71a36c2fe8ad6'); END IF;
 RETURN jsonb_build_object('status',CASE WHEN r.after_full IS NOT DISTINCT FROM private.hf16_release_digest(false) THEN 'PUBLISHED' ELSE 'CHANGED' END,
 'plan_sha256','51a839244103e6e55b1851994f55b38c0090ece71d8b80047ac71a36c2fe8ad6');
END $status$;

REVOKE ALL ON FUNCTION public.hf16_publish_legacy(text,text,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.hf16_publish_legacy(text,text,boolean,boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.hf16_withdraw_legacy(text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.hf16_withdraw_legacy(text,boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.hf16_legacy_release_status() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.hf16_legacy_release_status() TO authenticated;
DO $negative$
BEGIN
 IF NOT has_function_privilege('authenticated','public.hf16_publish_legacy(text,text,boolean,boolean)','EXECUTE') OR has_function_privilege('anon','public.hf16_publish_legacy(text,text,boolean,boolean)','EXECUTE') OR has_function_privilege('service_role','public.hf16_publish_legacy(text,text,boolean,boolean)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.hf16_withdraw_legacy(text,boolean)','EXECUTE') OR has_function_privilege('anon','public.hf16_withdraw_legacy(text,boolean)','EXECUTE') OR has_function_privilege('service_role','public.hf16_withdraw_legacy(text,boolean)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.hf16_legacy_release_status()','EXECUTE') OR has_function_privilege('anon','public.hf16_legacy_release_status()','EXECUTE') OR has_function_privilege('service_role','public.hf16_legacy_release_status()','EXECUTE')
 OR EXISTS(SELECT 1 FROM pg_proc f JOIN pg_namespace n ON n.oid=f.pronamespace WHERE n.nspname='private' AND f.proname LIKE 'hf16_%'
   AND (has_function_privilege('anon',f.oid,'EXECUTE') OR has_function_privilege('authenticated',f.oid,'EXECUTE') OR has_function_privilege('service_role',f.oid,'EXECUTE')))
 OR EXISTS(SELECT 1 FROM unnest(ARRAY['anon','authenticated','service_role']) r(role_name)
    WHERE has_table_privilege(r.role_name,'private.hf16_legacy_release_receipts','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))
 THEN RAISE EXCEPTION 'Unexpected release privileges'; END IF;
 BEGIN
  PERFORM public.hf16_publish_legacy('51a839244103e6e55b1851994f55b38c0090ece71d8b80047ac71a36c2fe8ad6','HF16 PUBLISH 294',true,true);
  RAISE EXCEPTION 'Unexpectedly authorized: public.hf16_publish_legacy';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.hf16_withdraw_legacy('HF16 WITHDRAW 293',true);
  RAISE EXCEPTION 'Unexpectedly authorized: public.hf16_withdraw_legacy';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.hf16_legacy_release_status();
  RAISE EXCEPTION 'Unexpectedly authorized: public.hf16_legacy_release_status';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $negative$;
SET LOCAL ROLE authenticated;
DO $negative$
BEGIN
 IF auth.uid() IS NOT NULL THEN RAISE EXCEPTION 'Expected no identity'; END IF;
 BEGIN
  PERFORM public.hf16_publish_legacy('51a839244103e6e55b1851994f55b38c0090ece71d8b80047ac71a36c2fe8ad6','HF16 PUBLISH 294',true,true);
  RAISE EXCEPTION 'Unexpectedly authorized: public.hf16_publish_legacy';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.hf16_withdraw_legacy('HF16 WITHDRAW 293',true);
  RAISE EXCEPTION 'Unexpectedly authorized: public.hf16_withdraw_legacy';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.hf16_legacy_release_status();
  RAISE EXCEPTION 'Unexpectedly authorized: public.hf16_legacy_release_status';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $negative$;
RESET ROLE;
DO $final$
BEGIN
 PERFORM private.hf16_assert_plan(private.hf16_exact_plan());
 IF EXISTS(SELECT 1 FROM private.hf16_legacy_release_receipts) OR (SELECT count(*) FROM public.hf15_catalog_gallery('b79810e3-ec76-45e5-84a5-1bb7430b6e2e'))<>3
 OR EXISTS(SELECT 1 FROM private.hf16_catalog_gallery_batch(ARRAY(SELECT id FROM public.listings WHERE publication_status='draft')))
 THEN RAISE EXCEPTION 'Installation must not publish'; END IF;
END $final$;
NOTIFY pgrst,'reload schema';
SELECT jsonb_build_object('status','PASS - explicit legacy release and guarded withdrawal installed; no new publication',
 'plan_sha256','51a839244103e6e55b1851994f55b38c0090ece71d8b80047ac71a36c2fe8ad6','published_machines',(SELECT count(*) FROM public.machines WHERE publication_status='published'),
 'published_listings',(SELECT count(*) FROM public.listings WHERE publication_status='published'),
 'approved_media',(SELECT count(*) FROM public.media_assets WHERE is_public_approved),
 'approved_originals',(SELECT count(*) FROM public.media_assets WHERE is_public_approved AND variant_name='original'),
 'receipt_count',(SELECT count(*) FROM private.hf16_legacy_release_receipts),
 'sql_editor_denied',true,'missing_identity_denied',true,'anon_execute',false,'service_role_execute',false,'authenticated_execute',true) AS hf16_4_install;
COMMIT;
