-- Phase 08.5 synthetic SQL/RLS/RPC acceptance. No Storage API calls are made here.
BEGIN;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE f uuid; v uuid; v2 uuid; a uuid:='00000000-0000-4000-8000-000000000851'; a2 uuid:='00000000-0000-4000-8000-000000000852'; secret uuid:='00000000-0000-4000-8000-000000000853'; stale uuid:='00000000-0000-4000-8000-000000000854'; sha text:=repeat('a',64); result jsonb; before_version bigint; after_version bigint; listing uuid:='00000000-0000-4000-8000-000000000502';
BEGIN
 SELECT family_id,version_id INTO f,v FROM public.phase085_register_library_document(
  jsonb_build_object('id',a,'sha256',sha,'storage_key','document-library/'||a||'/'||sha||'.pdf','mime_type','application/pdf','byte_size',2048,'variant_name','original','original_filename','manual-original.pdf','storage_bucket','machine-documents','media_kind','document'),
  jsonb_build_object('classification','operating_manual','document_language','bg-BG','title_by_locale',jsonb_build_object('bg-BG','Central Synthetic Manual'),'description_by_locale',jsonb_build_object('bg-BG','Library acceptance fixture'),'manufacturer_id','00000000-0000-4000-8000-000000000301','applicable_model','Synthetic Model','access_classification','internal','version_label','Rev A'),NULL);
 PERFORM public.phase085_set_library_ingest_status(a,'processing','source_preserved');PERFORM public.phase085_set_library_ingest_status(a,'review','ready');
 IF (SELECT count(*) FROM public.technical_document_versions WHERE family_id=f)<>1 THEN RAISE EXCEPTION 'new library family did not retain exactly one version';END IF;
 IF (SELECT row_version FROM public.technical_document_families WHERE id=f)<2 THEN RAISE EXCEPTION 'family aggregate version did not advance for new document version';END IF;
 SELECT row_version INTO before_version FROM public.technical_document_families WHERE id=f;
 after_version:=public.phase085_update_document_family(f,before_version,jsonb_build_object('title_by_locale',jsonb_build_object('bg-BG','Central Synthetic Manual'),'description_by_locale',jsonb_build_object('bg-BG','Library acceptance fixture'),'document_language','bg-BG','classification','operating_manual','manufacturer_id','00000000-0000-4000-8000-000000000301','applicable_model','Synthetic Model'),ARRAY['00000000-0000-4000-8000-000000000201']::uuid[]);
 IF after_version<=before_version THEN RAISE EXCEPTION 'family version did not advance for category applicability';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.technical_document_categories WHERE family_id=f AND category_id='00000000-0000-4000-8000-000000000201' AND deleted_at IS NULL) THEN RAISE EXCEPTION 'category applicability did not persist';END IF;
 SELECT family_id,version_id INTO f,v2 FROM public.phase085_register_library_document(
  jsonb_build_object('id',a2,'sha256',repeat('b',64),'storage_key','document-library/'||a2||'/'||repeat('b',64)||'.pdf','mime_type','application/pdf','byte_size',3072,'variant_name','original','original_filename','manual-revision.pdf','storage_bucket','machine-documents','media_kind','document'),
  jsonb_build_object('version_label','Rev B'),f);
 PERFORM public.phase085_set_library_ingest_status(a2,'processing','source_preserved');PERFORM public.phase085_set_library_ingest_status(a2,'review','ready');
 IF (SELECT count(*) FROM public.technical_document_versions WHERE family_id=f)<>2 OR NOT EXISTS(SELECT 1 FROM public.technical_document_versions WHERE id=v2 AND supersedes_version_id=v) THEN RAISE EXCEPTION 'immutable version history or supersedes chain failed';END IF;
 result:=public.phase085_document_library_page('Central Synthetic Manual',NULL,NULL,NULL,NULL,NULL,'ready','title',false,1,1,false);
 IF (result->>'total')::integer<>1 OR jsonb_array_length(result->'items')<>1 THEN RAISE EXCEPTION 'authorized search, count, or pagination failed: %',result;END IF;
 IF (public.phase085_document_family_detail(f)->'versions') IS NULL OR jsonb_array_length(public.phase085_document_family_detail(f)->'versions')<>2 THEN RAISE EXCEPTION 'authorized family detail did not include both immutable versions';END IF;
 SELECT row_version INTO before_version FROM public.machines WHERE id='00000000-0000-4000-8000-000000000402';
 PERFORM public.phase084_attach_machine_document('00000000-0000-4000-8000-000000000402',v2,before_version,false);
 SELECT row_version INTO after_version FROM public.machines WHERE id='00000000-0000-4000-8000-000000000402';
 IF after_version<=before_version THEN RAISE EXCEPTION 'machine association failed aggregate dossier version bump';END IF;
 PERFORM public.phase085_attach_listing_document('00000000-0000-4000-8000-000000000402',listing,v2,after_version);
 IF (SELECT count(*) FROM public.phase084_authorized_listing_document_object('00000000-0000-4000-8000-000000000402',listing,v2))<>1 THEN RAISE EXCEPTION 'offering-specific version access failed';END IF;
 SELECT row_version INTO before_version FROM public.machines WHERE id='00000000-0000-4000-8000-000000000402';
 PERFORM public.phase085_remove_listing_document('00000000-0000-4000-8000-000000000402',listing,a2,before_version);
 result:=public.phase085_document_family_detail(f);IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(result->'offering_associations') x WHERE x->>'media_id'=a2::text AND x->>'deleted_at' IS NOT NULL) THEN RAISE EXCEPTION 'offering link removal was not retained as history';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.media_assets WHERE id=a2 AND deleted_at IS NULL) THEN RAISE EXCEPTION 'removing an offering link destroyed its shared original';END IF;
 BEGIN PERFORM * FROM public.phase084_authorized_listing_document_object('00000000-0000-4000-8000-000000000402',listing,v2);RAISE EXCEPTION 'retired offering link still downloadable';EXCEPTION WHEN no_data_found OR insufficient_privilege THEN NULL;END;
 SELECT row_version INTO before_version FROM public.machines WHERE id='00000000-0000-4000-8000-000000000402';
 PERFORM public.phase085_attach_listing_document('00000000-0000-4000-8000-000000000402',listing,v2,before_version);
 IF NOT EXISTS(SELECT 1 FROM public.listing_documents WHERE listing_id=listing AND media_id=a2 AND deleted_at IS NULL) THEN RAISE EXCEPTION 'explicit re-association did not reactivate the historical link';END IF;
 SELECT row_version INTO before_version FROM public.machines WHERE id='00000000-0000-4000-8000-000000000402';
 PERFORM public.phase085_remove_listing_document('00000000-0000-4000-8000-000000000402',listing,a2,before_version);
 SELECT row_version INTO before_version FROM public.machines WHERE id='00000000-0000-4000-8000-000000000402';
 PERFORM public.phase084_remove_machine_document('00000000-0000-4000-8000-000000000402',f,before_version);
 SELECT row_version INTO before_version FROM public.technical_document_families WHERE id=f;
 PERFORM public.phase085_archive_document_family(f,before_version);
 IF NOT EXISTS(SELECT 1 FROM public.technical_document_families WHERE id=f AND deleted_at IS NOT NULL) THEN RAISE EXCEPTION 'controlled archive failed';END IF;
 IF (SELECT count(*) FROM public.phase085_library_document_object(v2))<>1 THEN RAISE EXCEPTION 'archived historical version is not accessible to Owner';END IF;
 SELECT row_version INTO before_version FROM public.technical_document_families WHERE id=f;
 PERFORM public.phase085_restore_document_family(f,before_version);
 IF NOT EXISTS(SELECT 1 FROM public.technical_document_families WHERE id=f AND deleted_at IS NULL) THEN RAISE EXCEPTION 'controlled restore failed';END IF;
 SELECT family_id,version_id INTO f,v FROM public.phase085_register_library_document(
  jsonb_build_object('id',secret,'sha256',repeat('c',64),'storage_key','document-library/'||secret||'/'||repeat('c',64)||'.pdf','mime_type','application/pdf','byte_size',512,'variant_name','original','original_filename','owner-private.pdf','storage_bucket','private-documents','media_kind','private_document'),
  jsonb_build_object('classification','safety_instructions','document_language','bg-BG','title_by_locale',jsonb_build_object('bg-BG','OwnerOnlySecretFixture'),'description_by_locale','{}'::jsonb,'access_classification','owner_only','version_label','Private'),NULL);
 PERFORM public.phase085_set_library_ingest_status(secret,'processing','source_preserved');PERFORM public.phase085_set_library_ingest_status(secret,'review','ready');
 SELECT row_version INTO before_version FROM public.technical_document_families WHERE id=f;
 PERFORM public.phase085_archive_document_family(f,before_version);
 SELECT row_version INTO before_version FROM public.technical_document_families WHERE id=f;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000102',false);
 PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal2"}',false);
 result:=public.phase085_document_library_page('OwnerOnlySecretFixture',NULL,NULL,NULL,NULL,NULL,NULL,'title',true,1,20,true);
 IF (result->>'total')::integer<>0 OR jsonb_array_length(result->'items')<>0 THEN RAISE EXCEPTION 'Administrator search/count exposed Owner-only family';END IF;
 IF (SELECT count(*) FROM public.technical_document_families WHERE id=f)<>0 OR (SELECT count(*) FROM public.media_assets WHERE id=secret)<>0 THEN RAISE EXCEPTION 'Administrator read archived Owner-only metadata';END IF;
 BEGIN PERFORM public.phase085_restore_document_family(f,before_version);RAISE EXCEPTION 'Administrator restored Owner-only family';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM * FROM public.phase085_library_document_object(v);RAISE EXCEPTION 'Administrator downloaded Owner-only version';EXCEPTION WHEN insufficient_privilege OR no_data_found THEN NULL;END;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
 PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
 result:=public.phase085_document_family_detail(f);IF result->'family' IS NULL THEN RAISE EXCEPTION 'Owner lost archived family details';END IF;
 IF (SELECT count(*) FROM public.phase085_library_document_object(v))<>1 THEN RAISE EXCEPTION 'Owner lost access to archived Owner-only historical version';END IF;
 SELECT row_version INTO before_version FROM public.technical_document_families WHERE id=f;
 PERFORM public.phase085_restore_document_family(f,before_version);
 SELECT family_id,version_id INTO f,v FROM public.phase085_register_library_document(
  jsonb_build_object('id',stale,'sha256',repeat('d',64),'storage_key','document-library/'||stale||'/'||repeat('d',64)||'.pdf','mime_type','application/pdf','byte_size',1024,'variant_name','original','original_filename','pending-recovery.pdf','storage_bucket','machine-documents','media_kind','document'),
  jsonb_build_object('classification','certificate','document_language','en-GB','title_by_locale',jsonb_build_object('en-GB','Pending Recovery Fixture'),'description_by_locale','{}'::jsonb,'access_classification','internal','version_label','pending'),NULL);
 PERFORM public.phase085_set_library_ingest_status(stale,'failed','source_outcome_unknown');
 IF NOT EXISTS(SELECT 1 FROM public.phase085_library_recoveries() r WHERE r.asset_id=stale AND r.ingest_recovery_status='source_outcome_unknown') THEN RAISE EXCEPTION 'central recovery status was not durable';END IF;
 PERFORM public.phase085_retire_incomplete_document(stale);
 IF NOT EXISTS(SELECT 1 FROM public.media_assets WHERE id=stale AND deleted_at IS NOT NULL) THEN RAISE EXCEPTION 'controlled retirement did not preserve metadata as archived';END IF;
 RAISE NOTICE 'PASS PH085 owner creation, version history, category applicability, search/count/page, associations, soft removal/reactivation, archive/restore, historical download, and durable recovery';
END $$;
RESET ROLE;
COMMIT;

-- Editor can create/manage an own internal draft document but cannot see confidential Owner-only data.
BEGIN;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000103',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000103","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
DO $$DECLARE f uuid;v uuid;result jsonb;BEGIN
 SELECT family_id,version_id INTO f,v FROM public.phase085_register_library_document(
  jsonb_build_object('id','00000000-0000-4000-8000-000000000855','sha256',repeat('e',64),'storage_key','document-library/00000000-0000-4000-8000-000000000855/'||repeat('e',64)||'.pdf','mime_type','application/pdf','byte_size',1200,'variant_name','original','original_filename','editor-own.pdf','storage_bucket','machine-documents','media_kind','document'),
  jsonb_build_object('classification','technical_datasheet','document_language','en-GB','title_by_locale',jsonb_build_object('en-GB','Editor Own Draft Fixture'),'description_by_locale','{}'::jsonb,'access_classification','internal','version_label','Draft'),NULL);
 PERFORM public.phase085_set_library_ingest_status('00000000-0000-4000-8000-000000000855','processing','source_preserved');PERFORM public.phase085_set_library_ingest_status('00000000-0000-4000-8000-000000000855','review','ready');
 result:=public.phase085_document_library_page('Editor Own Draft Fixture',NULL,NULL,NULL,NULL,NULL,NULL,'title',true,1,20,false);
 IF (result->>'total')::integer<>1 THEN RAISE EXCEPTION 'Editor cannot see own draft library document';END IF;
 IF (SELECT count(*) FROM public.technical_document_families WHERE title_by_locale->>'bg-BG'='OwnerOnlySecretFixture')<>0 THEN RAISE EXCEPTION 'Editor read Owner-only family';END IF;
 BEGIN PERFORM public.phase085_register_library_document(jsonb_build_object('id','00000000-0000-4000-8000-000000000856','sha256',repeat('f',64),'storage_key','document-library/00000000-0000-4000-8000-000000000856/'||repeat('f',64)||'.pdf','mime_type','application/pdf','byte_size',123,'variant_name','original','original_filename','secret.pdf','storage_bucket','private-documents','media_kind','private_document'),jsonb_build_object('classification','certificate','document_language','en-GB','title_by_locale',jsonb_build_object('en-GB','Not Allowed'),'description_by_locale','{}'::jsonb,'access_classification','owner_only','version_label','x'),NULL);RAISE EXCEPTION 'Editor created Owner-only document';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 RAISE NOTICE 'PASS PH085 Editor can manage own internal draft and cannot create/read Owner-only documents';
END $$;
RESET ROLE;
COMMIT;

-- AAL1 Owner has no family-list or version-download access.
BEGIN;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal1"}',true);
SET LOCAL ROLE authenticated;
DO $$BEGIN
 IF (SELECT count(*) FROM public.technical_document_families)>0 THEN RAISE EXCEPTION 'AAL1 Owner read document-family metadata';END IF;
 BEGIN PERFORM public.phase085_document_library_page(NULL,NULL,NULL,NULL,NULL,NULL,NULL,'updated_at',true,1,20,false);RAISE EXCEPTION 'AAL1 Owner listed documents';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 RAISE NOTICE 'PASS PH085 AAL1 denial';
END $$;
RESET ROLE;
COMMIT;

-- A published association blocks unreviewed metadata edits even for Owner; links are fixture-only.
INSERT INTO public.listing_documents(listing_id,media_id,document_role) VALUES('00000000-0000-4000-8000-000000000501','00000000-0000-4000-8000-000000000851','technical');
BEGIN;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
DO $$DECLARE f uuid; v bigint; BEGIN
 SELECT id,row_version INTO f,v FROM public.technical_document_families WHERE title_by_locale->>'bg-BG'='Central Synthetic Manual';
 BEGIN PERFORM public.phase085_update_document_family(f,v,'{}'::jsonb,NULL);RAISE EXCEPTION 'Owner changed content linked to published offering';EXCEPTION WHEN SQLSTATE '55000' THEN NULL;END;
 RAISE NOTICE 'PASS PH085 published offering protects content metadata pending Phase 08.7';
END $$;
RESET ROLE;
COMMIT;
DELETE FROM public.listing_documents WHERE listing_id='00000000-0000-4000-8000-000000000501' AND media_id='00000000-0000-4000-8000-000000000851';

SELECT 'PASS PH085-DB-01 independent document reservation, immutable version history and authorized search/count/pagination' AS result;
SELECT 'PASS PH085-DB-02 Owner/Admin/Editor/AAL2 permission boundaries and Owner-only count/download isolation' AS result;
SELECT 'PASS PH085-DB-03 explicit category and machine/offering associations with aggregate dossier version changes' AS result;
SELECT 'PASS PH085-DB-04 soft offering removal/reactivation, historical access, controlled archive/restore and published mutation protection boundary' AS result;
SELECT 'PASS PH085-DB-05 durable incomplete upload reconciliation and controlled metadata retirement without object deletion' AS result;







