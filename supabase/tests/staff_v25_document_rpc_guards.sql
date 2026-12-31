-- Run with psql -v ON_ERROR_STOP=1 against a freshly migrated, isolated
-- Supabase test database only. All fixtures and mutations are rolled back.
-- Requires a database owner connection to create synthetic identities.
BEGIN;
DO $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.document_extraction_runs) THEN
  RAISE EXCEPTION 'Use an empty isolated test database';
 END IF;
 IF has_function_privilege('anon','public.phase086_claim_extraction(uuid)','EXECUTE')
 OR has_function_privilege('anon','public.phase086_create_specification_candidate(uuid,integer,text,text,text,text,text,uuid,jsonb,text,uuid,text,boolean)','EXECUTE')
 OR has_function_privilege('anon','public.phase086_reconcile_stale_extractions(interval)','EXECUTE')
 OR has_function_privilege('authenticated','private.phase086_claim_extraction(uuid)','EXECUTE')
 OR has_function_privilege('authenticated','private.phase086_create_specification_candidate(uuid,integer,text,text,text,text,text,uuid,jsonb,text,uuid,text,boolean)','EXECUTE')
 OR has_function_privilege('authenticated','private.phase086_reconcile_stale_extractions(interval)','EXECUTE') THEN
  RAISE EXCEPTION 'Unexpected EXECUTE grant';
 END IF;
END $$;

INSERT INTO auth.users(id) VALUES
 ('10000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002'),
 ('10000000-0000-4000-8000-000000000003'),
 ('10000000-0000-4000-8000-000000000004'),
 ('10000000-0000-4000-8000-000000000005'),
 ('10000000-0000-4000-8000-000000000006');
INSERT INTO private.profiles(user_id,disabled_at) VALUES
 ('10000000-0000-4000-8000-000000000001',NULL),
 ('10000000-0000-4000-8000-000000000002',NULL),
 ('10000000-0000-4000-8000-000000000003',NULL),
 ('10000000-0000-4000-8000-000000000004',now()),
 ('10000000-0000-4000-8000-000000000005',NULL),
 ('10000000-0000-4000-8000-000000000006',NULL);
INSERT INTO private.user_roles(user_id,role) VALUES
 ('10000000-0000-4000-8000-000000000001','editor'),
 ('10000000-0000-4000-8000-000000000002','admin'),
 ('10000000-0000-4000-8000-000000000003','editor'),
 ('10000000-0000-4000-8000-000000000004','admin'),
 ('10000000-0000-4000-8000-000000000006','admin');
INSERT INTO private.staff_v13_document_access(user_id,denied) VALUES
 ('10000000-0000-4000-8000-000000000003',ARRAY['documents.extract']),
 ('10000000-0000-4000-8000-000000000006',ARRAY['documents.read']);

-- Admin retains document rights but cannot edit machines.
INSERT INTO private.staff_v12_machine_access(user_id,denied) VALUES
 ('10000000-0000-4000-8000-000000000002',ARRAY['machines.edit']);
INSERT INTO storage.objects(bucket_id,name) VALUES ('machine-documents','test/p0-document.pdf');
-- One synthetic document verifies family scope and a successful claim.
INSERT INTO public.media_assets(id,storage_key,sha256,media_kind,mime_type,storage_bucket)
VALUES ('30000000-0000-4000-8000-000000000001','test/p0-document.pdf',repeat('a',64),'document','application/pdf','machine-documents');
INSERT INTO public.technical_document_families(id,classification,document_language,access_classification,created_by,title_by_locale)
VALUES ('30000000-0000-4000-8000-000000000002','technical_datasheet','en','internal','10000000-0000-4000-8000-000000000001','{"en-GB":"Test document"}'::jsonb);
INSERT INTO public.technical_document_versions(id,family_id,media_asset_id,created_by)
VALUES ('30000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001');
INSERT INTO public.document_extraction_runs(id,document_family_id,document_version_id,source_asset_id,source_sha256,engine,engine_version,initiated_by)
VALUES ('30000000-0000-4000-8000-000000000004','30000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000001',repeat('a',64),'pdfjs-native','1.0.0','10000000-0000-4000-8000-000000000001');
-- Invoke the exposed functions as PostgREST's authenticated role. The
-- expected message distinguishes the permission gate from the existing
-- missing-document validation in the implementation.
-- Synthetic draft machine and completed evidence for a valid candidate.
INSERT INTO public.categories(id,slug,is_active)
VALUES ('40000000-0000-4000-8000-000000000001','p0-review-fixture',true);
INSERT INTO public.machines(id,catalog_number,category_id,publication_status)
VALUES ('40000000-0000-4000-8000-000000000002','P0-REVIEW-FIXTURE','40000000-0000-4000-8000-000000000001','draft');
INSERT INTO public.specification_definitions(id,category_id,stable_key,value_kind,is_active)
VALUES ('40000000-0000-4000-8000-000000000003','40000000-0000-4000-8000-000000000001','rated_load','text',true);
INSERT INTO public.document_extraction_runs(id,document_family_id,document_version_id,source_asset_id,source_sha256,engine,engine_version,status,result_class,initiated_by,completed_at)
VALUES ('40000000-0000-4000-8000-000000000004','30000000-0000-4000-8000-000000000002',
 '30000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000001',
 repeat('a',64),'pdfjs-native','1.0.0','completed','native_text','10000000-0000-4000-8000-000000000001',now());
INSERT INTO public.document_extracted_pages(run_id,page_number,page_text,lines)
VALUES ('40000000-0000-4000-8000-000000000004',1,'Rated load 100',
 '[{"id":"line-1","text":"Rated load 100","bbox":{"x":1,"y":1,"width":20,"height":5}}]'::jsonb);
-- An unowned family must not pass a nullable legacy scope predicate.
INSERT INTO public.media_assets(id,storage_key,sha256,media_kind,mime_type,storage_bucket)
VALUES ('50000000-0000-4000-8000-000000000001','test/p0-unowned.pdf',repeat('b',64),'document','application/pdf','machine-documents');
INSERT INTO public.technical_document_families(id,classification,document_language,access_classification,created_by,title_by_locale)
VALUES ('50000000-0000-4000-8000-000000000002','technical_datasheet','en','internal',NULL,'{"en-GB":"Unowned test document"}'::jsonb);
INSERT INTO public.technical_document_versions(id,family_id,media_asset_id)
VALUES ('50000000-0000-4000-8000-000000000003','50000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000001');
INSERT INTO public.document_extraction_runs(id,document_family_id,document_version_id,source_asset_id,source_sha256,engine,engine_version,initiated_by)
VALUES ('50000000-0000-4000-8000-000000000004','50000000-0000-4000-8000-000000000002',
 '50000000-0000-4000-8000-000000000003','50000000-0000-4000-8000-000000000001',
 repeat('b',64),'pdfjs-native','1.0.0','10000000-0000-4000-8000-000000000001');
CREATE FUNCTION pg_temp.check_rpc(command text, expected_message text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
 BEGIN
  EXECUTE command;
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM=expected_message THEN RETURN; END IF;
  RAISE;
 END;
 RAISE EXCEPTION 'Expected permission error for %',command;
END $$;

SET LOCAL ROLE authenticated;
DO $$
DECLARE
 u uuid; aal text; expected text; scenario record;
 missing uuid:='20000000-0000-4000-8000-000000000001';
 claim_sql text; candidate_sql text; cancel_sql text; reconcile_sql text;
BEGIN
 claim_sql:=format('SELECT public.phase086_claim_extraction(%L::uuid)',missing);
 candidate_sql:=format('SELECT public.phase086_create_specification_candidate(%L::uuid,1, NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,false)',missing);
 cancel_sql:=format('SELECT public.phase086_extraction_cancel_requested(%L::uuid)',missing);
 reconcile_sql:='SELECT public.phase086_reconcile_stale_extractions(interval ''20 minutes'')';
 FOR scenario IN SELECT * FROM (VALUES
  ('10000000-0000-4000-8000-000000000001','aal2',true),
  ('10000000-0000-4000-8000-000000000003','aal2',false),
  ('10000000-0000-4000-8000-000000000004','aal2',false),
  ('10000000-0000-4000-8000-000000000005','aal2',false),
  ('10000000-0000-4000-8000-000000000006','aal2',false),
  ('10000000-0000-4000-8000-000000000001','aal1',false)
 ) AS cases(id,level,allowed) LOOP
  u:=scenario.id::uuid; aal:=scenario.level;
  PERFORM set_config('request.jwt.claim.sub',u::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','aal',aal)::text,true);
  expected:=CASE WHEN scenario.allowed THEN 'extraction unavailable' ELSE 'Access denied' END;
  PERFORM pg_temp.check_rpc(claim_sql,expected);
  PERFORM pg_temp.check_rpc(cancel_sql,expected);
  expected:=CASE WHEN scenario.allowed THEN 'completed extraction unavailable' ELSE 'Access denied' END;
  PERFORM pg_temp.check_rpc(candidate_sql,expected);
  IF NOT scenario.allowed THEN PERFORM pg_temp.check_rpc(reconcile_sql,'Access denied'); END IF;
 END LOOP;
 -- Admin with AAL2 can reconcile an empty queue.
 u:='10000000-0000-4000-8000-000000000002';
 PERFORM set_config('request.jwt.claim.sub',u::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','aal','aal2')::text,true);
 IF public.phase086_reconcile_stale_extractions(interval '20 minutes')<>0 THEN
  RAISE EXCEPTION 'Expected an empty queue';
 END IF;
 PERFORM pg_temp.check_rpc(claim_sql,'extraction unavailable');
 PERFORM pg_temp.check_rpc(candidate_sql,'Access denied'); -- machines.edit denied for this admin
 IF (SELECT count(*) FROM storage.objects WHERE bucket_id='machine-documents' AND name='test/p0-document.pdf')<>1 THEN
  RAISE EXCEPTION 'Authorized storage read failed';
 END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','aal','aal1')::text,true);
 IF EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='machine-documents' AND name='test/p0-document.pdf') THEN
  RAISE EXCEPTION 'AAL1 storage read exposed a document';
 END IF;
 -- Authorized editor can claim the document, and read its run via RLS.
 u:='10000000-0000-4000-8000-000000000001';
 PERFORM set_config('request.jwt.claim.sub',u::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','aal','aal2')::text,true);
 IF NOT public.phase086_claim_extraction('30000000-0000-4000-8000-000000000004') THEN
  RAISE EXCEPTION 'Authorized claim failed';
 END IF;
 IF (SELECT count(*) FROM public.document_extraction_runs WHERE id='30000000-0000-4000-8000-000000000004')<>1 THEN
  RAISE EXCEPTION 'Authorized RLS read failed';
 END IF;
 -- Explicit read denial hides the same run and blocks direct RPC.
 u:='10000000-0000-4000-8000-000000000006';
 PERFORM set_config('request.jwt.claim.sub',u::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','aal','aal2')::text,true);
 IF EXISTS(SELECT 1 FROM public.document_extraction_runs WHERE id='30000000-0000-4000-8000-000000000004') THEN
  RAISE EXCEPTION 'Denied RLS read exposed a run';
 END IF;
 PERFORM pg_temp.check_rpc('SELECT public.phase086_claim_extraction(''30000000-0000-4000-8000-000000000004'')','Access denied');
 IF EXISTS(SELECT 1 FROM public.technical_document_families WHERE id='30000000-0000-4000-8000-000000000002') THEN
  RAISE EXCEPTION 'Denied direct document read exposed a family';
 END IF;
 IF EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='machine-documents' AND name='test/p0-document.pdf') THEN
  RAISE EXCEPTION 'Denied storage read exposed a document';
 END IF;
 PERFORM pg_temp.check_rpc('SELECT public.phase084_update_document_metadata(NULL,NULL,NULL,''{}''::jsonb)','Access denied');
 PERFORM pg_temp.check_rpc('SELECT public.phase084_attach_listing_document(NULL,NULL,NULL,NULL)','Access denied');
END $$;
-- The dry-run specification write must roll back, leaving a valid candidate.
DO $$
DECLARE cid uuid; before_version bigint;
BEGIN
 PERFORM set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
 PERFORM set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
 PERFORM pg_temp.check_rpc('SELECT public.phase086_claim_extraction(''50000000-0000-4000-8000-000000000004'')','extraction unavailable');
 SELECT row_version INTO STRICT before_version FROM public.machines WHERE id='40000000-0000-4000-8000-000000000002';
 cid:=public.phase086_create_specification_candidate(
  p_run=>'40000000-0000-4000-8000-000000000004',p_page=>1,p_line=>'line-1',
  p_excerpt=>'Rated load 100',p_label=>'Rated load',p_original_value=>'100',
  p_original_unit=>NULL,p_definition=>'40000000-0000-4000-8000-000000000003',
  p_proposed=>'{"text_value":"100"}'::jsonb,p_proposed_unit=>NULL,
  p_machine=>'40000000-0000-4000-8000-000000000002',
  p_applicability_note=>'Synthetic test document for this draft machine',
  p_applicability_confirmed=>true);
 IF NOT EXISTS(SELECT 1 FROM public.technical_specification_candidates
  WHERE id=cid AND validation_state='valid' AND status='pending_review') THEN
  RAISE EXCEPTION 'Candidate was not valid';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.technical_specification_candidate_events WHERE candidate_id=cid AND event_type='created') THEN
  RAISE EXCEPTION 'Candidate creation event missing';
 END IF;
 IF EXISTS(SELECT 1 FROM public.machine_specifications WHERE machine_id='40000000-0000-4000-8000-000000000002') THEN
  RAISE EXCEPTION 'Validation persisted a machine specification';
 END IF;
 IF (SELECT row_version FROM public.machines WHERE id='40000000-0000-4000-8000-000000000002') IS DISTINCT FROM before_version THEN
  RAISE EXCEPTION 'Validation changed machine version';
 END IF;
END $$;
-- Optional real photo-only fixture, provisioned in the isolated database
-- through its existing supported staff-management mechanism.
\if :{?photo_staff_id}
SELECT set_config('staiger_test.photo_staff_id', :'photo_staff_id', true);
DO $$
DECLARE u uuid:=current_setting('staiger_test.photo_staff_id')::uuid;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',u::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','aal','aal2')::text,true);
 IF cardinality(public.phase06_current_staff_roles())=0
    OR public.staff_photo_only_current() IS NOT TRUE THEN
  RAISE EXCEPTION 'photo_staff_id must identify an active photo-only staff member';
 END IF;
 IF public.staff_v13_document_check('documents.read') IS NOT FALSE THEN
  RAISE EXCEPTION 'Photo-only staff unexpectedly has document access';
 END IF;
 PERFORM pg_temp.check_rpc('SELECT public.phase086_claim_extraction(''30000000-0000-4000-8000-000000000004'')','Access denied');
 PERFORM pg_temp.check_rpc('SELECT public.phase086_create_specification_candidate(''20000000-0000-4000-8000-000000000001'',1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,false)','Access denied');
 PERFORM pg_temp.check_rpc('SELECT public.phase086_reconcile_stale_extractions(interval ''20 minutes'')','Access denied');
 IF EXISTS(SELECT 1 FROM public.document_extraction_runs WHERE id='30000000-0000-4000-8000-000000000004') THEN
  RAISE EXCEPTION 'Photo-only staff read an extraction run';
 END IF;
END $$;
\else
\echo 'SKIPPED photo-only test: supply -v photo_staff_id=<isolated-test-user-uuid>'
\endif

RESET ROLE;
ROLLBACK;
