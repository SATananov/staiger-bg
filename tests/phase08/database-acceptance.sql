-- Run against the disposable Supabase Postgres test database after:
--   db-compat-bootstrap.sql
--   Phase 04, Phase 05, Phase 06
--   db-pre-migration-fixtures.sql
--   Phase 08.1 migration
-- All identities and media rows are synthetic. JWT claims below are simulated
-- PostgreSQL request claims; these tests do not exercise GoTrue MFA or Storage.
\set ON_ERROR_STOP on
SET client_min_messages = notice;

DO $$
DECLARE v_serial text;
BEGIN
  SELECT serial_number INTO v_serial FROM private.machine_confidential_details
   WHERE machine_id='00000000-0000-4000-8000-000000000401';
  IF v_serial IS DISTINCT FROM ('  ' || repeat('S',180) || '  ') THEN
    RAISE EXCEPTION 'DB-01 failed: long whitespace-preserving legacy serial backfill';
  END IF;
  SELECT serial_number INTO v_serial FROM private.machine_confidential_details
   WHERE machine_id='00000000-0000-4000-8000-000000000402';
  IF v_serial IS DISTINCT FROM 'LEGACY-WHITESPACE-02 ' THEN
    RAISE EXCEPTION 'DB-01 failed: second legacy serial backfill';
  END IF;
  IF (SELECT count(*) FROM public.listings WHERE machine_id IN
      ('00000000-0000-4000-8000-000000000401','00000000-0000-4000-8000-000000000402')) <> 2
     OR (SELECT amount FROM public.listings WHERE id='00000000-0000-4000-8000-000000000501') <> 875.20 THEN
    RAISE EXCEPTION 'DB-01 failed: legacy listing relationship or historical price changed';
  END IF;
  RAISE NOTICE 'PASS DB-01 exact serial backfill, missing manufacturer, listing relationship and historical price';
END $$;

-- Anon can read only the published legacy machine, and its row shape has no
-- serial field because serial_number no longer exists on public.machines.
SELECT set_config('request.jwt.claim.sub','',false);
SELECT set_config('request.jwt.claims','{"role":"anon","aal":"aal1"}',false);
SET ROLE anon;
DO $$
DECLARE v_denied boolean := false;
BEGIN
  IF (SELECT count(*) FROM public.machines WHERE catalog_number LIKE 'P081-LEGACY-%') <> 1 THEN
    RAISE EXCEPTION 'DB-02 failed: anonymous public/draft visibility boundary';
  END IF;
  IF EXISTS (SELECT 1 FROM public.machines WHERE catalog_number='P081-LEGACY-PUBLIC'
             AND to_jsonb(machines) ? 'serial_number') THEN
    RAISE EXCEPTION 'DB-02 failed: serial exposed in public row shape';
  END IF;
  BEGIN
    PERFORM public.phase081_machine_serial('00000000-0000-4000-8000-000000000401');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'DB-02 failed: anonymous serial RPC access allowed'; END IF;
  RAISE NOTICE 'PASS DB-02 anonymous access limited to approved publication; serial column absent';
END $$;
RESET ROLE;

-- Owner creates the same physical asset with separate rental and sales offers,
-- writes the confidential serial and attaches an existing image through the
-- version-checked Phase 08.1 wrapper around the Phase 06 media operation.
INSERT INTO public.media_assets(id,storage_key,sha256,mime_type,byte_size,media_kind,
  review_status,is_public_approved,storage_bucket,original_filename,processing_status)
VALUES ('00000000-0000-4000-8000-000000000601','phase081/images/synthetic.jpg',repeat('a',64),
  'image/jpeg',512,'image','draft',false,'media-originals','synthetic.jpg','review');
-- Current Phase 08.3 gallery authorization requires generated thumbnail metadata.
INSERT INTO public.media_assets(id,storage_key,sha256,mime_type,byte_size,media_kind,original_asset_id,
  review_status,is_public_approved,storage_bucket,original_filename,width_px,height_px,processing_status,variant_name)
VALUES ('00000000-0000-4000-8000-000000000850','phase081/images/synthetic-thumbnail.webp',repeat('c',64),
  'image/webp',512,'image','00000000-0000-4000-8000-000000000601','draft',false,'machine-images',
  'synthetic-thumbnail.webp',320,240,'ready','thumbnail');
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
SELECT * FROM public.phase081_save_machine_dossier(
  NULL,NULL,
  jsonb_build_object(
    'catalog_number','P081-OWNER-001',
    'category_id','00000000-0000-4000-8000-000000000201',
    'manufacturer_id','00000000-0000-4000-8000-000000000301',
    'model','Owner Synthetic Model','condition','operational',
    'title','Owner synthetic machine','description','Owner-created test dossier',
    'serial_action','set','serial_number','OWNER-SECRET-P081',
    'offerings',jsonb_build_array(
      jsonb_build_object('kind','rental','listing_code','P081-OWNER-RENTAL','title','Owner rental offer'),
      jsonb_build_object('kind','sale','listing_code','P081-OWNER-SALE','title','Owner sale offer'))));
SELECT public.phase081_attach_media('machine',
  (SELECT id FROM public.machines WHERE catalog_number='P081-OWNER-001'),
  '00000000-0000-4000-8000-000000000601',
  (SELECT row_version FROM public.machines WHERE catalog_number='P081-OWNER-001'));
RESET ROLE;

DO $$
DECLARE v_machine uuid;
BEGIN
  SELECT id INTO v_machine FROM public.machines WHERE catalog_number='P081-OWNER-001';
  IF v_machine IS NULL OR (SELECT count(*) FROM public.listings WHERE machine_id=v_machine) <> 2 THEN
    RAISE EXCEPTION 'DB-03 failed: Owner create and dual-offering transaction';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.machine_media WHERE machine_id=v_machine AND media_id='00000000-0000-4000-8000-000000000601') THEN
    RAISE EXCEPTION 'DB-04 failed: Owner inherited Phase 06 media association';
  END IF;
  RAISE NOTICE 'PASS DB-03/04 Owner independently creates a machine, rental and sale offers, and associates media';
END $$;

-- Owner reads and edits their own draft; stale expected_version is rejected.
SET ROLE authenticated;
DO $$
DECLARE v_serial text;
BEGIN
  v_serial := public.phase081_machine_serial((SELECT id FROM public.machines WHERE catalog_number='P081-OWNER-001'));
  IF v_serial IS DISTINCT FROM 'OWNER-SECRET-P081' OR
     (SELECT serial_number FROM private.machine_confidential_details
       WHERE machine_id=(SELECT id FROM public.machines WHERE catalog_number='P081-OWNER-001')) IS DISTINCT FROM v_serial THEN
    RAISE EXCEPTION 'DB-04 failed: Owner serial RPC returned wrong value';
  END IF;
  RAISE NOTICE 'PASS DB-04 Owner can read confidential serial at AAL2';
END $$;
SELECT * FROM public.phase081_save_machine_dossier(
  (SELECT id FROM public.machines WHERE catalog_number='P081-OWNER-001'),
  (SELECT row_version FROM public.machines WHERE catalog_number='P081-OWNER-001'),
  jsonb_build_object(
    'catalog_number','P081-OWNER-001','category_id','00000000-0000-4000-8000-000000000201',
    'manufacturer_id','00000000-0000-4000-8000-000000000301','model','Owner Synthetic Model v2',
    'condition','maintenance','title','Owner synthetic machine revised','description','Revised test dossier',
    'serial_action','unchanged',
    'offerings',jsonb_build_array(
      jsonb_build_object('kind','rental','listing_code','P081-OWNER-RENTAL','title','Owner rental offer v2'),
      jsonb_build_object('kind','sale','listing_code','P081-OWNER-SALE','title','Owner sale offer v2'))));
DO $$
DECLARE v_denied boolean := false;
BEGIN
  BEGIN
    PERFORM * FROM public.phase081_save_machine_dossier(
      (SELECT id FROM public.machines WHERE catalog_number='P081-OWNER-001'),1,
      jsonb_build_object('catalog_number','P081-OWNER-001','category_id','00000000-0000-4000-8000-000000000201',
        'condition','unknown','title','Stale write','offerings','[]'::jsonb));
  EXCEPTION WHEN SQLSTATE '40001' THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'DB-05 failed: stale version accepted'; END IF;
  RAISE NOTICE 'PASS DB-05 Owner reads/edits own content and stale expected version is rejected';
END $$;
RESET ROLE;

-- Admin may prepare/approve drafts and manage operational values, but cannot
-- initially publish, republish, archive, or read confidential serials.
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000102',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
SELECT * FROM public.phase081_save_machine_dossier(
  NULL,NULL,jsonb_build_object(
    'catalog_number','P081-ADMIN-001','category_id','00000000-0000-4000-8000-000000000201',
    'model','Admin Synthetic Model','condition','operational','title','Admin draft','description','Admin draft',
    'serial_number','','offerings',jsonb_build_array(
      jsonb_build_object('kind','sale','listing_code','P081-ADMIN-SALE','title','Admin sale'))));
UPDATE public.listings SET amount=499.99,currency='EUR',price_mode='fixed',vat_included=true,row_version=row_version+1
 WHERE listing_code='P081-ADMIN-SALE';
UPDATE public.machines SET review_status='approved',row_version=row_version+1
 WHERE catalog_number='P081-ADMIN-001';
DO $$
DECLARE v_denied boolean := false; v_machine uuid; v_affected bigint;
BEGIN
  SELECT id INTO v_machine FROM public.machines WHERE catalog_number='P081-ADMIN-001';
  BEGIN
    PERFORM * FROM public.phase081_save_machine_dossier(
      NULL,NULL,jsonb_build_object('catalog_number','P081-ADMIN-SERIAL-ATTEMPT',
        'category_id','00000000-0000-4000-8000-000000000201','condition','unknown',
        'serial_action','set','serial_number','ADMIN-SHOULD-NOT-PERSIST','offerings','[]'::jsonb));
  EXCEPTION WHEN SQLSTATE '42501' THEN v_denied := true;
  END;
  IF NOT v_denied OR EXISTS (SELECT 1 FROM public.machines WHERE catalog_number='P081-ADMIN-SERIAL-ATTEMPT') THEN
    RAISE EXCEPTION 'DB-06 failed: Administrator serial write accepted';
  END IF;
  v_denied := false;
  BEGIN
    PERFORM public.phase081_machine_serial((SELECT id FROM public.machines WHERE catalog_number='P081-OWNER-001'));
  EXCEPTION WHEN SQLSTATE '42501' THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'DB-06 failed: Administrator read confidential serial'; END IF;
  IF EXISTS (SELECT 1 FROM private.machine_confidential_details
             WHERE machine_id=(SELECT id FROM public.machines WHERE catalog_number='P081-OWNER-001')) THEN
    RAISE EXCEPTION 'DB-06 failed: Administrator read confidential table row directly';
  END IF;
  v_denied := false;
  BEGIN
    UPDATE private.machine_confidential_details SET serial_number='ADMIN-ATTACK'
     WHERE machine_id=(SELECT id FROM public.machines WHERE catalog_number='P081-OWNER-001');
    GET DIAGNOSTICS v_affected = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege THEN v_denied := true;
  END;
  IF NOT v_denied AND v_affected <> 0 THEN RAISE EXCEPTION 'DB-06 failed: Administrator directly updated confidential serial'; END IF;
  v_denied := false;
  BEGIN
    UPDATE public.machines SET publication_status='published',row_version=row_version+1 WHERE id=v_machine;
  EXCEPTION WHEN SQLSTATE '42501' THEN v_denied := true;
  END;
  IF NOT v_denied OR (SELECT publication_status FROM public.machines WHERE id=v_machine) <> 'draft' THEN
    RAISE EXCEPTION 'DB-06 failed: Administrator initial publication accepted';
  END IF;
  RAISE NOTICE 'PASS DB-06 Administrator draft/approval/pricing allowed; serial read/write and initial publication denied';
END $$;
DO $$
DECLARE v_denied boolean := false; v_machine uuid; v_version bigint;
BEGIN
  SELECT id,row_version INTO v_machine,v_version FROM public.machines WHERE catalog_number='P081-OWNER-001';
  BEGIN
    PERFORM public.phase081_archive_machine(v_machine,v_version);
  EXCEPTION WHEN SQLSTATE '42501' THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'DB-07 failed: Administrator archived a machine'; END IF;
  RAISE NOTICE 'PASS DB-07 Administrator archive denied';
END $$;
RESET ROLE;

-- Editor can create/edit unverified draft content only; protected commercial
-- fields and verified machine conditions remain denied.
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000103',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000103","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
SELECT * FROM public.phase081_save_machine_dossier(
  NULL,NULL,jsonb_build_object(
    'catalog_number','P081-EDITOR-001','category_id','00000000-0000-4000-8000-000000000201',
    'model','Editor Synthetic Model','condition','unknown','title','Editor draft','description','Editor draft',
    'serial_number','','offerings',jsonb_build_array(
      jsonb_build_object('kind','rental','listing_code','P081-EDITOR-RENTAL','title','Editor rental'))));
SELECT * FROM public.phase081_save_machine_dossier(
  (SELECT id FROM public.machines WHERE catalog_number='P081-EDITOR-001'),
  (SELECT row_version FROM public.machines WHERE catalog_number='P081-EDITOR-001'),
  jsonb_build_object('catalog_number','P081-EDITOR-001','category_id','00000000-0000-4000-8000-000000000201',
    'model','Editor Synthetic Model v2','condition','unknown','title','Editor draft revised',
    'serial_number','','offerings',jsonb_build_array(
      jsonb_build_object('kind','rental','listing_code','P081-EDITOR-RENTAL','title','Editor rental revised'))));
DO $$
DECLARE v_denied boolean := false;
BEGIN
  BEGIN
    PERFORM * FROM public.phase081_save_machine_dossier(
      (SELECT id FROM public.machines WHERE catalog_number='P081-EDITOR-001'),
      (SELECT row_version FROM public.machines WHERE catalog_number='P081-EDITOR-001'),
      jsonb_build_object('catalog_number','P081-EDITOR-001','category_id','00000000-0000-4000-8000-000000000201',
        'condition','operational','title','Invalid editor condition','offerings','[]'::jsonb));
  EXCEPTION WHEN SQLSTATE '42501' THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'DB-08 failed: Editor set verified machine condition'; END IF;
  IF (SELECT model FROM public.machines WHERE catalog_number='P081-EDITOR-001') <> 'Editor Synthetic Model'
     OR (SELECT condition FROM public.machines WHERE catalog_number='P081-EDITOR-001') <> 'unknown'
     OR (SELECT title FROM public.machine_translations WHERE machine_id=(SELECT id FROM public.machines WHERE catalog_number='P081-EDITOR-001') AND locale='bg-BG') <> 'Editor draft revised' THEN
    RAISE EXCEPTION 'DB-08 failed: Editor draft save did not preserve protected model/condition while retaining permitted title edit';
  END IF;
  v_denied := false;
  BEGIN
    PERFORM * FROM public.phase081_save_machine_dossier(
      NULL,NULL,jsonb_build_object('catalog_number','P081-EDITOR-SERIAL-ATTEMPT',
        'category_id','00000000-0000-4000-8000-000000000201','condition','unknown',
        'serial_action','set','serial_number','EDITOR-SHOULD-NOT-PERSIST','offerings','[]'::jsonb));
  EXCEPTION WHEN SQLSTATE '42501' THEN v_denied := true;
  END;
  IF NOT v_denied OR EXISTS (SELECT 1 FROM public.machines WHERE catalog_number='P081-EDITOR-SERIAL-ATTEMPT') THEN
    RAISE EXCEPTION 'DB-08 failed: Editor serial write accepted';
  END IF;
  BEGIN
    UPDATE public.listings SET amount=1,currency='EUR',price_mode='fixed'
     WHERE listing_code='P081-EDITOR-RENTAL';
  END;
  IF (SELECT amount FROM public.listings WHERE listing_code='P081-EDITOR-RENTAL') IS NOT NULL THEN
    RAISE EXCEPTION 'DB-08 failed: Editor modified protected price';
  END IF;
  BEGIN
    UPDATE public.listings SET rental_status='available'
     WHERE listing_code='P081-EDITOR-RENTAL';
  END;
  IF (SELECT rental_status FROM public.listings WHERE listing_code='P081-EDITOR-RENTAL') <> 'unknown' THEN
    RAISE EXCEPTION 'DB-08 failed: Editor modified protected commercial status';
  END IF;
  v_denied := false;
  BEGIN
    PERFORM public.phase081_attach_media('machine',
      (SELECT id FROM public.machines WHERE catalog_number='P081-EDITOR-001'),
      '00000000-0000-4000-8000-000000000601',
      (SELECT row_version FROM public.machines WHERE catalog_number='P081-EDITOR-001'));
  EXCEPTION WHEN SQLSTATE '42501' THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'DB-08 failed: Editor attached media before Phase 08.3'; END IF;
  RAISE NOTICE 'PASS DB-08 Editor draft create/edit allowed; verified condition, price and media operations denied';
END $$;
RESET ROLE;

-- AAL1 is not sufficient even when the subject has the Owner role.
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal1"}',false);
SET ROLE authenticated;
DO $$
DECLARE v_denied boolean := false;
BEGIN
  BEGIN
    PERFORM public.phase081_machine_serial('00000000-0000-4000-8000-000000000401');
  EXCEPTION WHEN SQLSTATE '42501' THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'DB-09 failed: AAL1 Owner read confidential serial'; END IF;
  RAISE NOTICE 'PASS DB-09 AAL1 Owner denied protected serial access';
END $$;
RESET ROLE;

-- Owner-only document association is enforced by the existing Phase 06 RPC.
INSERT INTO public.media_assets(id,storage_key,sha256,mime_type,byte_size,media_kind,
  review_status,is_public_approved,storage_bucket,original_filename,processing_status)
VALUES ('00000000-0000-4000-8000-000000000602','phase081/private/synthetic.pdf',repeat('b',64),
  'application/pdf',1024,'private_document','draft',false,'private-documents','synthetic.pdf','review');
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
SELECT public.phase081_attach_media('private_document',
  (SELECT id FROM public.listings WHERE listing_code='P081-OWNER-SALE'),
  '00000000-0000-4000-8000-000000000602',
  (SELECT m.row_version FROM public.machines m JOIN public.listings l ON l.machine_id=m.id WHERE l.listing_code='P081-OWNER-SALE'));
DO $$
BEGIN
  IF (SELECT count(*) FROM public.phase06_authorized_document_object('00000000-0000-4000-8000-000000000602')) <> 1 THEN
    RAISE EXCEPTION 'DB-10 failed: Owner cannot resolve private document';
  END IF;
  RAISE NOTICE 'PASS DB-10 Owner can resolve associated private document';
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000102',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
DO $$
DECLARE v_denied boolean := false;
BEGIN
  BEGIN
    PERFORM public.phase081_attach_media('private_document',
      (SELECT id FROM public.listings WHERE listing_code='P081-OWNER-SALE'),
      '00000000-0000-4000-8000-000000000602',
      (SELECT m.row_version FROM public.machines m JOIN public.listings l ON l.machine_id=m.id WHERE l.listing_code='P081-OWNER-SALE'));
  EXCEPTION WHEN SQLSTATE '42501' THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'DB-10 failed: Administrator associated Owner-only document'; END IF;
  IF EXISTS (SELECT 1 FROM public.phase06_authorized_document_object('00000000-0000-4000-8000-000000000602')) THEN
    RAISE EXCEPTION 'DB-10 failed: Administrator resolved Owner-only document';
  END IF;
  RAISE NOTICE 'PASS DB-10 Owner private-document association allowed; Administrator denied';
END $$;
RESET ROLE;

-- Owner can publish their own content; Admin can withdraw but cannot republish.
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
UPDATE public.machines SET review_status='approved',publication_status='published',row_version=row_version+1
 WHERE catalog_number='P081-OWNER-001';
UPDATE public.machine_translations SET review_status='approved',publication_status='published',row_version=row_version+1
 WHERE machine_id=(SELECT id FROM public.machines WHERE catalog_number='P081-OWNER-001');
UPDATE public.listings SET review_status='approved',publication_status='published',row_version=row_version+1
 WHERE machine_id=(SELECT id FROM public.machines WHERE catalog_number='P081-OWNER-001');
UPDATE public.listing_translations SET review_status='approved',publication_status='published',row_version=row_version+1
 WHERE listing_id IN (SELECT id FROM public.listings WHERE machine_id=(SELECT id FROM public.machines WHERE catalog_number='P081-OWNER-001'));
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000102',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
DO $$
DECLARE v_denied boolean := false;
BEGIN
  BEGIN
    UPDATE public.machines SET model='unreviewed published edit',row_version=row_version+1
     WHERE catalog_number='P081-OWNER-001';
  EXCEPTION WHEN SQLSTATE '55000' THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'DB-11 failed: unreviewed published machine edit accepted'; END IF;
  v_denied := false;
  BEGIN
    UPDATE public.machines SET identity_state='confirmed',row_version=row_version+1
     WHERE catalog_number='P081-OWNER-001';
  EXCEPTION WHEN SQLSTATE '55000' THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'DB-11 failed: published identity edit accepted'; END IF;
  v_denied := false;
  BEGIN
    UPDATE public.machine_translations SET machine_id=
      (SELECT id FROM public.machines WHERE catalog_number='P081-ADMIN-001'),row_version=row_version+1
     WHERE machine_id=(SELECT id FROM public.machines WHERE catalog_number='P081-OWNER-001');
  EXCEPTION WHEN SQLSTATE '55000' THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'DB-11 failed: published translation reassignment accepted'; END IF;
  UPDATE public.machines SET publication_status='archived',row_version=row_version+1
   WHERE catalog_number='P081-OWNER-001';
  v_denied := false;
  BEGIN
    UPDATE public.machines SET publication_status='published',row_version=row_version+1
     WHERE catalog_number='P081-OWNER-001';
  EXCEPTION WHEN SQLSTATE '42501' THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'DB-11 failed: Administrator republication accepted'; END IF;
  RAISE NOTICE 'PASS DB-11 Administrator withdrawal allowed; republication and published-content edits denied';
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
DO $$
DECLARE v_denied boolean := false;
BEGIN
  BEGIN
    PERFORM public.phase06_set_staff_role('00000000-0000-4000-8000-000000000101','owner',false);
  EXCEPTION WHEN SQLSTATE '23514' THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'DB-11 failed: last active Owner could be removed'; END IF;
  RAISE NOTICE 'PASS DB-11 Phase 06 last active Owner protection preserved';
END $$;
UPDATE public.machines SET publication_status='published',row_version=row_version+1
 WHERE catalog_number='P081-OWNER-001';
RESET ROLE;

-- Owner archive/restore is version checked; other roles cannot do either.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000102',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal2"}',false);
DO $$
DECLARE v_denied boolean := false; v_id uuid; v_version bigint;
BEGIN
  SELECT id,row_version INTO v_id,v_version FROM public.machines WHERE catalog_number='P081-EDITOR-001';
  BEGIN PERFORM public.phase081_archive_machine(v_id,v_version);
  EXCEPTION WHEN SQLSTATE '42501' THEN v_denied := true; END;
  IF NOT v_denied THEN RAISE EXCEPTION 'DB-12 failed: Admin archive accepted'; END IF;
  RAISE NOTICE 'PASS DB-12 non-Owner archive denied';
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
SELECT set_config('app.acceptance.editor_archive_before',
  (SELECT row_version::text FROM public.machines WHERE catalog_number='P081-EDITOR-001'),false);
SELECT public.phase081_archive_machine(id,row_version) FROM public.machines WHERE catalog_number='P081-EDITOR-001';
SELECT public.phase081_restore_machine(id,row_version) FROM public.machines WHERE catalog_number='P081-EDITOR-001' AND deleted_at IS NOT NULL;
RESET ROLE;
DO $$
BEGIN
  IF (SELECT deleted_at FROM public.machines WHERE catalog_number='P081-EDITOR-001') IS NOT NULL
     OR (SELECT row_version FROM public.machines WHERE catalog_number='P081-EDITOR-001') <> (current_setting('app.acceptance.editor_archive_before')::bigint+2) THEN
    RAISE EXCEPTION 'DB-12 failed: Owner archive/restore integrity or version count';
  END IF;
  RAISE NOTICE 'PASS DB-12 Owner archive and restore succeed and increment versions';
END $$;

-- A failed second offering must roll back the machine and first offering.
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
DO $$
DECLARE v_failed boolean := false;
BEGIN
  BEGIN
    PERFORM * FROM public.phase081_save_machine_dossier(
      NULL,NULL,jsonb_build_object(
        'catalog_number','P081-ROLLBACK-001','category_id','00000000-0000-4000-8000-000000000201',
        'condition','unknown','title','Rollback test','offerings',jsonb_build_array(
          jsonb_build_object('kind','rental','listing_code','P081-ROLLBACK-RENTAL','title','Valid first'),
          jsonb_build_object('kind','invalid-kind','listing_code','P081-ROLLBACK-INVALID','title','Invalid second'))));
  EXCEPTION WHEN SQLSTATE '22P02' THEN v_failed := true;
  END;
  IF NOT v_failed THEN RAISE EXCEPTION 'DB-13 failed: invalid multi-record write did not fail'; END IF;
  RAISE NOTICE 'PASS DB-13 failed multi-offering save raises and rolls back';
END $$;
RESET ROLE;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.machines WHERE catalog_number='P081-ROLLBACK-001')
     OR EXISTS (SELECT 1 FROM public.listings WHERE listing_code LIKE 'P081-ROLLBACK-%') THEN
    RAISE EXCEPTION 'DB-13 failed: partial machine/listing rows survived rollback';
  END IF;
  RAISE NOTICE 'PASS DB-13 no partial machine/listing rows remain';
END $$;

-- Revision and audit payloads retain provenance without serial values.
DO $$
DECLARE v_id uuid;
BEGIN
  SELECT id INTO v_id FROM public.machines WHERE catalog_number='P081-OWNER-001';
  IF (SELECT count(*) FROM private.content_revisions WHERE entity_type='machines' AND entity_id=v_id) <> 2
     OR EXISTS (SELECT 1 FROM private.content_revisions WHERE entity_type='machines' AND entity_id=v_id
                AND (payload ? 'serial_number' OR payload::text LIKE '%OWNER-SECRET-P081%')) THEN
    RAISE EXCEPTION 'DB-14 failed: revision count or serial confidentiality';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM private.audit_events WHERE entity_type='public.machines' AND entity_id=v_id)
     OR NOT EXISTS (SELECT 1 FROM private.audit_events WHERE entity_type='private.machine_confidential_details'
                    AND metadata ? 'changed_columns')
     OR EXISTS (SELECT 1 FROM private.audit_events WHERE metadata::text LIKE '%OWNER-SECRET-P081%') THEN
    RAISE EXCEPTION 'DB-14 failed: audit consistency or serial confidentiality';
  END IF;
  RAISE NOTICE 'PASS DB-14 machine revisions and audit events exist without confidential serial values';
END $$;

DO $$
BEGIN
  RAISE NOTICE 'PASS DB acceptance group complete; synthetic JWT claim simulation only';
END $$;
