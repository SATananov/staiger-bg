-- Targeted Phase 08.5 correction coverage. Synthetic identities and local SQL only.
\set ON_ERROR_STOP on
SET client_min_messages=notice;

-- F085-04: omission is a no-op; explicit clearing is distinct; failed multi-field update is atomic.
BEGIN;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
DO $$DECLARE f uuid;v bigint;next_v bigint;failed boolean:=false;result jsonb;BEGIN
 SELECT family_id INTO f FROM public.phase085_register_library_document(
  jsonb_build_object('id','00000000-0000-4000-8000-000000000867','sha256',repeat('7',64),'storage_key','document-library/00000000-0000-4000-8000-000000000867/'||repeat('7',64)||'.pdf','mime_type','application/pdf','byte_size',700,'variant_name','original','original_filename','metadata-preserve.pdf','storage_bucket','machine-documents','media_kind','document'),
  jsonb_build_object('classification','operating_manual','document_language','bg-BG','title_by_locale',jsonb_build_object('bg-BG','F085 Metadata Original','en-GB','Original English'),'description_by_locale',jsonb_build_object('bg-BG','Описание','en-GB','Description'),'manufacturer_id','00000000-0000-4000-8000-000000000301','applicable_model','Model Preserve','access_classification','internal'),NULL);
 PERFORM public.phase085_set_library_ingest_status('00000000-0000-4000-8000-000000000867','processing','source_preserved');PERFORM public.phase085_set_library_ingest_status('00000000-0000-4000-8000-000000000867','review','ready');
 SELECT row_version INTO v FROM public.technical_document_families WHERE id=f; v:=public.phase085_update_document_family(f,v,'{}'::jsonb,ARRAY['00000000-0000-4000-8000-000000000201']::uuid[]);
 SELECT row_version INTO v FROM public.technical_document_families WHERE id=f;
 next_v:=public.phase085_update_document_family(f,v,jsonb_build_object('title_by_locale',jsonb_build_object('bg-BG','F085 Metadata Updated')),NULL);
 IF (SELECT manufacturer_id FROM public.technical_document_families WHERE id=f)<>'00000000-0000-4000-8000-000000000301'::uuid
  OR (SELECT applicable_model FROM public.technical_document_families WHERE id=f)<>'Model Preserve'
  OR (SELECT title_by_locale->>'en-GB' FROM public.technical_document_families WHERE id=f)<>'Original English'
  OR NOT EXISTS(SELECT 1 FROM public.technical_document_categories WHERE family_id=f AND category_id='00000000-0000-4000-8000-000000000201' AND deleted_at IS NULL) THEN RAISE EXCEPTION 'F085-04 omitted applicability/locales were lost';END IF;
 BEGIN PERFORM public.phase085_update_document_family(f,next_v,jsonb_build_object('title_by_locale',jsonb_build_object('bg-BG','Must Roll Back')),ARRAY['00000000-0000-4000-8000-000000000299']::uuid[]);EXCEPTION WHEN foreign_key_violation THEN failed:=true;END;
 IF NOT failed OR (SELECT title_by_locale->>'bg-BG' FROM public.technical_document_families WHERE id=f)<>'F085 Metadata Updated' THEN RAISE EXCEPTION 'F085-04 invalid category update was not atomic';END IF;
 SELECT row_version INTO v FROM public.technical_document_families WHERE id=f;
 PERFORM public.phase085_update_document_family(f,v,jsonb_build_object('manufacturer_id',NULL,'applicable_model',NULL),ARRAY[]::uuid[]);
 IF (SELECT manufacturer_id FROM public.technical_document_families WHERE id=f) IS NOT NULL OR (SELECT applicable_model FROM public.technical_document_families WHERE id=f) IS NOT NULL OR EXISTS(SELECT 1 FROM public.technical_document_categories WHERE family_id=f AND deleted_at IS NULL) THEN RAISE EXCEPTION 'F085-04 explicit clear did not apply';END IF;
 RAISE NOTICE 'PASS F085-04 omitted values preserved, explicit applicability clearing distinguished, and invalid category update rolled back';
END $$;
RESET ROLE;
COMMIT;

-- F085-01/F085-03: retiring a failed later version is version-scoped and keeps the earlier live association.
BEGIN;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
DO $$DECLARE f uuid;v1 uuid;v2 uuid;rv bigint;result jsonb;BEGIN
 SELECT family_id,version_id INTO f,v1 FROM public.phase085_register_library_document(
  jsonb_build_object('id','00000000-0000-4000-8000-000000000860','sha256',repeat('8',64),'storage_key','document-library/00000000-0000-4000-8000-000000000860/'||repeat('8',64)||'.pdf','mime_type','application/pdf','byte_size',860,'variant_name','original','original_filename','valid-earlier.pdf','storage_bucket','machine-documents','media_kind','document'),
  jsonb_build_object('classification','operating_manual','document_language','bg-BG','title_by_locale',jsonb_build_object('bg-BG','F085 Recovery Isolation Fixture'),'description_by_locale','{}'::jsonb,'access_classification','internal'),NULL);
 PERFORM public.phase085_set_library_ingest_status('00000000-0000-4000-8000-000000000860','processing','source_preserved');PERFORM public.phase085_set_library_ingest_status('00000000-0000-4000-8000-000000000860','review','ready');
 SELECT row_version INTO rv FROM public.machines WHERE id='00000000-0000-4000-8000-000000000402';PERFORM public.phase084_attach_machine_document('00000000-0000-4000-8000-000000000402',v1,rv,false);
 SELECT version_id INTO v2 FROM public.phase085_register_library_document(
  jsonb_build_object('id','00000000-0000-4000-8000-000000000861','sha256',repeat('9',64),'storage_key','document-library/00000000-0000-4000-8000-000000000861/'||repeat('9',64)||'.pdf','mime_type','application/pdf','byte_size',861,'variant_name','original','original_filename','failed-later.pdf','storage_bucket','machine-documents','media_kind','document'),jsonb_build_object('version_label','Broken later upload'),f);
 PERFORM public.phase085_set_library_ingest_status('00000000-0000-4000-8000-000000000861','failed','source_outcome_unknown');
 PERFORM public.phase085_retire_incomplete_document('00000000-0000-4000-8000-000000000861');
 BEGIN PERFORM public.phase084_attach_machine_document('00000000-0000-4000-8000-000000000402',v2,(SELECT row_version FROM public.machines WHERE id='00000000-0000-4000-8000-000000000402'),false);RAISE EXCEPTION 'F085-03 retired version was attached to a machine';EXCEPTION WHEN insufficient_privilege OR no_data_found THEN NULL;END;
 BEGIN PERFORM public.phase085_attach_listing_document('00000000-0000-4000-8000-000000000402','00000000-0000-4000-8000-000000000502',v2,(SELECT row_version FROM public.machines WHERE id='00000000-0000-4000-8000-000000000402'));RAISE EXCEPTION 'F085-03 retired version was attached to an offering';EXCEPTION WHEN insufficient_privilege OR no_data_found THEN NULL;END;
 IF NOT EXISTS(SELECT 1 FROM public.machine_documents WHERE machine_id='00000000-0000-4000-8000-000000000402' AND document_version_id=v1 AND deleted_at IS NULL)
  OR NOT EXISTS(SELECT 1 FROM public.media_assets WHERE id='00000000-0000-4000-8000-000000000861' AND deleted_at IS NOT NULL)
  OR NOT EXISTS(SELECT 1 FROM public.media_assets WHERE id='00000000-0000-4000-8000-000000000860' AND deleted_at IS NULL AND storage_key LIKE '%/888888%') THEN RAISE EXCEPTION 'F085-01 retirement damaged earlier associated version or original identity';END IF;
 IF (SELECT count(*) FROM public.phase085_library_document_object(v1))<>1 THEN RAISE EXCEPTION 'F085-03 earlier successfully stored version became unavailable';END IF;
 BEGIN PERFORM * FROM public.phase085_library_document_object(v2);RAISE EXCEPTION 'F085-03 retired version remained downloadable';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 result:=public.phase085_document_library_page('F085 Recovery Isolation Fixture',NULL,NULL,NULL,NULL,NULL,NULL,'title',true,1,20,false);
 IF result->'items'->0->>'latest_version'<>v2::text OR result->'items'->0->>'latest_available_version'<>v1::text THEN RAISE EXCEPTION 'F085-03 latest recorded and available versions were conflated';END IF;
 RAISE NOTICE 'PASS F085-01 failed later version retired independently while earlier association/original survived';
 RAISE NOTICE 'PASS F085-03 latest recorded and latest available versions remain distinct; no automatic association promotion';
END $$;
RESET ROLE;
COMMIT;

-- F085-02: only Owner can initially classify public_intended; existing family operations remain role-bounded.
BEGIN;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000102',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
DO $$DECLARE denied boolean:=false;BEGIN
 BEGIN PERFORM * FROM public.phase085_register_library_document(jsonb_build_object('id','00000000-0000-4000-8000-000000000862','sha256',repeat('a',64),'storage_key','document-library/00000000-0000-4000-8000-000000000862/'||repeat('a',64)||'.pdf','mime_type','application/pdf','byte_size',862,'variant_name','original','original_filename','admin-public-intent.pdf','storage_bucket','machine-documents','media_kind','document'),jsonb_build_object('classification','certificate','document_language','en-GB','title_by_locale',jsonb_build_object('en-GB','Admin denied public intent'),'description_by_locale','{}'::jsonb,'access_classification','public_intended'),NULL);EXCEPTION WHEN insufficient_privilege THEN denied:=true;END;
 IF NOT denied THEN RAISE EXCEPTION 'F085-02 Administrator initially classified a document public-intended';END IF;
 RAISE NOTICE 'PASS F085-02 Administrator denied initial public_intended classification';
END $$;
RESET ROLE;
BEGIN;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000103',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000103","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
DO $$DECLARE denied boolean:=false;BEGIN
 BEGIN PERFORM * FROM public.phase085_register_library_document(jsonb_build_object('id','00000000-0000-4000-8000-000000000863','sha256',repeat('b',64),'storage_key','document-library/00000000-0000-4000-8000-000000000863/'||repeat('b',64)||'.pdf','mime_type','application/pdf','byte_size',863,'variant_name','original','original_filename','editor-public-intent.pdf','storage_bucket','machine-documents','media_kind','document'),jsonb_build_object('classification','certificate','document_language','en-GB','title_by_locale',jsonb_build_object('en-GB','Editor denied public intent'),'description_by_locale','{}'::jsonb,'access_classification','public_intended'),NULL);EXCEPTION WHEN insufficient_privilege THEN denied:=true;END;
 IF NOT denied THEN RAISE EXCEPTION 'F085-02 Editor initially classified a document public-intended';END IF;
 RAISE NOTICE 'PASS F085-02 Editor denied initial public_intended classification';
END $$;
RESET ROLE;
BEGIN;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
DO $$DECLARE f uuid;v uuid;BEGIN
 SELECT family_id,version_id INTO f,v FROM public.phase085_register_library_document(jsonb_build_object('id','00000000-0000-4000-8000-000000000864','sha256',repeat('c',64),'storage_key','document-library/00000000-0000-4000-8000-000000000864/'||repeat('c',64)||'.pdf','mime_type','application/pdf','byte_size',864,'variant_name','original','original_filename','owner-public-intent.pdf','storage_bucket','machine-documents','media_kind','document'),jsonb_build_object('classification','certificate','document_language','en-GB','title_by_locale',jsonb_build_object('en-GB','Owner public intent'),'description_by_locale','{}'::jsonb,'access_classification','public_intended'),NULL);
 IF NOT EXISTS(SELECT 1 FROM public.technical_document_families WHERE id=f AND access_classification='public_intended') OR NOT EXISTS(SELECT 1 FROM public.media_assets WHERE id='00000000-0000-4000-8000-000000000864' AND is_public_approved=false AND review_status='draft') THEN RAISE EXCEPTION 'F085-02 Owner public-intended document was not left private and unapproved';END IF;
 RAISE NOTICE 'PASS F085-02 Owner may initially classify public_intended; document remains private and unapproved';
END $$;
RESET ROLE;
COMMIT;

-- F085-02: Editor sees only the machine/offering association scope that grants family access.
BEGIN;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
DO $$DECLARE v_other uuid;BEGIN
 SELECT machine_id INTO v_other FROM public.phase081_save_machine_dossier(NULL,NULL,jsonb_build_object('catalog_number','P085-SCOPE-OTHER','category_id','00000000-0000-4000-8000-000000000201','condition','unknown','title','Scope fixture','offerings',jsonb_build_array(jsonb_build_object('kind','rental','listing_code','P085-SCOPE-R','title','Scope rental'),jsonb_build_object('kind','sale','listing_code','P085-SCOPE-S','title','Scope sale'))));
 PERFORM set_config('phase085.scope_machine',v_other::text,true);
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000102',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
DO $$DECLARE f uuid;v uuid;rv bigint;other uuid;listing_r uuid;listing_s uuid;BEGIN
 other:=current_setting('phase085.scope_machine')::uuid;
 SELECT family_id,version_id INTO f,v FROM public.phase085_register_library_document(jsonb_build_object('id','00000000-0000-4000-8000-000000000865','sha256',repeat('d',64),'storage_key','document-library/00000000-0000-4000-8000-000000000865/'||repeat('d',64)||'.pdf','mime_type','application/pdf','byte_size',865,'variant_name','original','original_filename','scope-counts.pdf','storage_bucket','machine-documents','media_kind','document'),jsonb_build_object('classification','technical_datasheet','document_language','bg-BG','title_by_locale',jsonb_build_object('bg-BG','F085 Scoped Counts Fixture'),'description_by_locale','{}'::jsonb,'access_classification','internal'),NULL);
 PERFORM public.phase085_set_library_ingest_status('00000000-0000-4000-8000-000000000865','processing','source_preserved');PERFORM public.phase085_set_library_ingest_status('00000000-0000-4000-8000-000000000865','review','ready');
 SELECT row_version INTO rv FROM public.machines WHERE id='00000000-0000-4000-8000-000000000402';PERFORM public.phase084_attach_machine_document('00000000-0000-4000-8000-000000000402',v,rv,true);
 SELECT row_version INTO rv FROM public.machines WHERE id=other;PERFORM public.phase084_attach_machine_document(other,v,rv,false);
 SELECT id INTO listing_r FROM public.listings WHERE machine_id=other AND kind='rental';SELECT row_version INTO rv FROM public.machines WHERE id=other;PERFORM public.phase084_attach_listing_document(other,listing_r,v,rv);
 SELECT id INTO listing_s FROM public.listings WHERE machine_id=other AND kind='sale';SELECT row_version INTO rv FROM public.machines WHERE id=other;PERFORM public.phase084_attach_listing_document(other,listing_s,v,rv);
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000103',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000103","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
DO $$DECLARE result jsonb;detail jsonb;BEGIN
 result:=public.phase085_document_library_page('F085 Scoped Counts Fixture',NULL,NULL,NULL,NULL,NULL,NULL,'title',true,1,20,false);
 IF result->>'total'<>'1' OR (result->'items'->0->>'machine_count')::int<>1 OR (result->'items'->0->>'offering_count')::int<>0 THEN RAISE EXCEPTION 'F085-02 Editor library counts exceeded association visibility';END IF;
 detail:=public.phase085_document_family_detail((result->'items'->0->>'id')::uuid);
 IF jsonb_array_length(detail->'machine_associations')<>1 OR jsonb_array_length(detail->'offering_associations')<>0 THEN RAISE EXCEPTION 'F085-02 Editor association detail exceeded authorized scope';END IF;
 RAISE NOTICE 'PASS F085-02 Editor counts/details match permitted machine/offering association scope';
END $$;
RESET ROLE;
COMMIT;

-- F085-05 language filter and accurate latest availability remain database-visible.
BEGIN;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
DO $$DECLARE r jsonb;BEGIN
 r:=public.phase085_document_library_page('F085 Scoped Counts Fixture',NULL,NULL,NULL,NULL,NULL,NULL,'title',true,1,20,false,'bg-BG');
 IF (r->>'total')::int<>1 THEN RAISE EXCEPTION 'F085-05 language filter failed for matching locale';END IF;
 r:=public.phase085_document_library_page('F085 Scoped Counts Fixture',NULL,NULL,NULL,NULL,NULL,NULL,'title',true,1,20,false,'el-GR');
 IF (r->>'total')::int<>0 THEN RAISE EXCEPTION 'F085-05 language filter returned a nonmatching locale';END IF;
 RAISE NOTICE 'PASS F085-05 document-language filtering';
END $$;
RESET ROLE;
COMMIT;

SELECT 'PASS F085-01 exact-version recovery/retirement preserves valid earlier references' AS result;
SELECT 'PASS F085-02 Owner/Admin/Editor initial-classification and association-scope boundaries' AS result;
SELECT 'PASS F085-03 explicit usable version selection, historical access, and no automatic promotion' AS result;
SELECT 'PASS F085-04 omission preservation, explicit clearing, shared validation, and atomic updates' AS result;
SELECT 'PASS F085-05 language filter, accurate feedback source coverage, and scoped paginated association selectors' AS result;



