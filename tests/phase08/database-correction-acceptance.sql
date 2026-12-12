-- Targeted SQL/RLS/RPC acceptance for independent review corrections.
-- Run only against the dedicated disposable correction-round database after
-- Phase 04-06, synthetic fixtures, Phase 08.1, and its correction migration.
SET client_min_messages = notice;

DO $$
BEGIN
  IF NOT has_table_privilege('authenticated','public.machines','INSERT') OR
     NOT has_table_privilege('authenticated','public.machines','UPDATE') OR
     has_table_privilege('authenticated','public.machines','DELETE') OR
     NOT has_table_privilege('authenticated','public.machine_translations','INSERT') OR
     NOT has_table_privilege('authenticated','public.machine_translations','UPDATE') OR
     has_table_privilege('authenticated','public.machine_translations','DELETE') OR
     NOT has_table_privilege('authenticated','public.listings','INSERT') OR
     NOT has_table_privilege('authenticated','public.listings','UPDATE') OR
     has_table_privilege('authenticated','public.listings','DELETE') OR
     NOT has_table_privilege('authenticated','public.listing_translations','INSERT') OR
     NOT has_table_privilege('authenticated','public.listing_translations','UPDATE') OR
     has_table_privilege('authenticated','public.listing_translations','DELETE') OR
     has_table_privilege('authenticated','public.machine_specifications','DELETE') OR
     has_table_privilege('authenticated','public.machine_media','INSERT') OR
     has_table_privilege('authenticated','public.machine_media','UPDATE') OR
     has_table_privilege('authenticated','public.machine_media','DELETE') OR
     has_table_privilege('authenticated','public.listing_documents','INSERT') OR
     has_table_privilege('authenticated','public.listing_documents','UPDATE') OR
     has_table_privilege('authenticated','public.listing_documents','DELETE') OR
     has_table_privilege('authenticated','private.machine_confidential_details','UPDATE') OR
     has_function_privilege('authenticated','public.phase06_attach_media(text,uuid,uuid)','EXECUTE') OR
     has_function_privilege('authenticated','public.phase06_set_machine_main_image(uuid,uuid)','EXECUTE') OR
     NOT has_function_privilege('authenticated','public.phase081_attach_media(text,uuid,uuid,bigint)','EXECUTE') OR
     NOT has_function_privilege('authenticated','public.phase081_set_main_image(uuid,uuid,bigint)','EXECUTE') THEN
    RAISE EXCEPTION 'CORR-DB-01 failed: an uncontrolled direct mutation privilege remains';
  END IF;
  RAISE NOTICE 'PASS CORR-DB-01 existing role-scoped writes remain; hard deletes and confidential direct writes are restricted';
END $$;

INSERT INTO public.specification_definitions(id,category_id,stable_key,value_kind,unit_code,review_status)
VALUES ('00000000-0000-4000-8000-000000000601','00000000-0000-4000-8000-000000000201',
        'correction_voltage','integer','V','approved')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.categories(id,slug,review_status,publication_status)
VALUES ('00000000-0000-4000-8000-000000000202','phase081-correction-alternate','approved','published')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.media_assets(id,storage_key,storage_bucket,original_filename,mime_type,byte_size,media_kind,processing_status,review_status)
VALUES ('00000000-0000-4000-8000-000000000602','correction-round/image.png','media-originals',
        'correction.png','image/png',1024,'image','review','draft')
ON CONFLICT (id) DO NOTHING;
-- Current Phase 08.3 gallery authorization requires generated thumbnail metadata.
INSERT INTO public.media_assets(id,storage_key,sha256,mime_type,byte_size,media_kind,original_asset_id,processing_status,
  review_status,is_public_approved,storage_bucket,original_filename,width_px,height_px,variant_name)
VALUES ('00000000-0000-4000-8000-000000000851','correction-round/image-thumbnail.webp',repeat('d',64),'image/webp',512,
        'image','00000000-0000-4000-8000-000000000602','ready','draft',false,'machine-images','correction-thumbnail.webp',320,240,'thumbnail')
ON CONFLICT (id) DO NOTHING;

SET ROLE authenticated;

DO $$
DECLARE
  v_machine uuid;
  v_version bigint;
  v_base_version bigint;
  v_serial text;
  v_count integer;
  v_amount numeric;
  v_currency text;
  v_title text;
BEGIN
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);

  -- Create without offers, then add each kind later; one machine holds both.
  SELECT machine_id,row_version INTO v_machine,v_version FROM public.phase081_save_machine_dossier(
    NULL,NULL,jsonb_build_object('catalog_number','P081-CORR-OWNER','category_id','00000000-0000-4000-8000-000000000201',
      'condition','operational','title','Correction owner machine','serial_action','unchanged','offerings','[]'::jsonb));
  IF v_version<1 OR EXISTS(SELECT 1 FROM public.listings WHERE machine_id=v_machine) THEN
    RAISE EXCEPTION 'CORR-DB-02 failed: create-without-offer scenario';
  END IF;
  v_base_version := v_version;
  SELECT row_version INTO v_version FROM public.phase081_save_machine_dossier(v_machine,v_version,
    jsonb_build_object('catalog_number','P081-CORR-OWNER','category_id','00000000-0000-4000-8000-000000000201',
      'condition','operational','title','Correction owner machine','serial_action','unchanged',
      'offerings',jsonb_build_array(jsonb_build_object('kind','rental','listing_code','P081-CORR-OWNER-R','title','Rental draft'))));
  IF v_version<=v_base_version OR (SELECT count(*) FROM public.listings WHERE machine_id=v_machine)<>1 THEN
    RAISE EXCEPTION 'CORR-DB-02 failed: add rental later';
  END IF;
  v_base_version := v_version;
  SELECT row_version INTO v_version FROM public.phase081_save_machine_dossier(v_machine,v_version,
    jsonb_build_object('catalog_number','P081-CORR-OWNER','category_id','00000000-0000-4000-8000-000000000201',
      'condition','operational','title','Correction owner machine','serial_action','unchanged',
      'offerings',jsonb_build_array(jsonb_build_object('kind','sale','listing_code','P081-CORR-OWNER-S','title','Sale draft'))));
  IF v_version<=v_base_version OR (SELECT count(*) FROM public.listings WHERE machine_id=v_machine)<>2 THEN
    RAISE EXCEPTION 'CORR-DB-02 failed: add sale later while retaining rental';
  END IF;

  -- Seed commercial values as the disposable DB administrator, then an
  -- unrelated draft save must retain price/status and both offering rows.
  PERFORM set_config('app.correction.machine_id',v_machine::text,false);
  RAISE NOTICE 'PASS CORR-DB-02 machine without offers; later rental and sale additions';
END $$;

DO $$
DECLARE
  v_machine uuid;
  v_version bigint;
  v_read_serial text;
BEGIN
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
  SELECT machine_id,row_version INTO v_machine,v_version FROM public.phase081_save_machine_dossier(
    NULL,NULL,jsonb_build_object('catalog_number','P081-CORR-PROTECTED','category_id','00000000-0000-4000-8000-000000000201',
      'manufacturer_id','00000000-0000-4000-8000-000000000301','model','Owner Maintained Model',
      'condition','operational','title','Protected dossier','serial_action','set','serial_number','OWNER-PROTECTED-CORR',
      'offerings',jsonb_build_array(jsonb_build_object('kind','sale','listing_code','P081-CORR-PROTECTED-S',
        'title','Protected sale','commercial_action','update','amount','875.20','currency','EUR',
        'price_mode','fixed','availability_status','available'))));
  SELECT row_version INTO v_version FROM public.machines WHERE id=v_machine;

  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000103',false);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000103","role":"authenticated","aal":"aal2"}',false);
  SELECT row_version INTO v_version FROM public.phase081_save_machine_dossier(v_machine,v_version,
    jsonb_build_object('catalog_number','P081-CORR-EDITOR-TAMPER','category_id','00000000-0000-4000-8000-000000000202',
      'manufacturer_id',NULL,'model','Editor attempted model change','condition','unknown',
      'title','Editor permitted title update','serial_action','unchanged',
      'offerings','[]'::jsonb));

  IF NOT EXISTS(SELECT 1 FROM public.machines WHERE id=v_machine
      AND catalog_number='P081-CORR-PROTECTED' AND category_id='00000000-0000-4000-8000-000000000201'
      AND manufacturer_id='00000000-0000-4000-8000-000000000301' AND model='Owner Maintained Model'
      AND condition='operational' AND identity_state='unverified') OR
     (SELECT amount FROM public.listings WHERE machine_id=v_machine AND kind='sale')<>875.20 OR
     (SELECT sale_status FROM public.listings WHERE machine_id=v_machine AND kind='sale')<>'available' OR
     (SELECT currency FROM public.listings WHERE machine_id=v_machine AND kind='sale')<>'EUR' OR
     (SELECT title FROM public.machine_translations WHERE machine_id=v_machine AND locale='bg-BG')<>'Editor permitted title update' OR
     (SELECT title FROM public.listing_translations WHERE listing_id=(SELECT id FROM public.listings WHERE machine_id=v_machine AND kind='sale') AND locale='bg-BG')<>'Protected sale' THEN
    RAISE EXCEPTION 'CORR-DB-09 failed: Editor edit changed protected machine/commercial values or blocked permitted content edits';
  END IF;

  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
  SELECT public.phase081_machine_serial(v_machine) INTO v_read_serial;
  IF v_read_serial IS DISTINCT FROM 'OWNER-PROTECTED-CORR' THEN
    RAISE EXCEPTION 'CORR-DB-09 failed: Editor update changed protected confidential serial';
  END IF;
  RAISE NOTICE 'PASS CORR-DB-09 Editor can edit permitted content while protected identity, condition, commercial and serial values remain unchanged';
END $$;

RESET ROLE;
UPDATE public.listings SET amount=123.45,currency='EUR',price_mode='fixed',vat_included=true,rental_status='available'
WHERE machine_id=current_setting('app.correction.machine_id')::uuid AND kind='rental';
UPDATE public.listings SET amount=875.20,currency='EUR',price_mode='fixed',vat_included=true,sale_status='available'
WHERE machine_id=current_setting('app.correction.machine_id')::uuid AND kind='sale';
SET ROLE authenticated;

DO $$
DECLARE
  v_machine uuid := current_setting('app.correction.machine_id')::uuid;
  v_version bigint;
  v_serial text;
  v_count integer;
  v_amount numeric;
  v_currency text;
  v_title text;
  v_listing uuid;
  v_denied boolean;
BEGIN
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
  SELECT row_version INTO v_version FROM public.machines WHERE id=v_machine;
  SELECT row_version INTO v_version FROM public.phase081_save_machine_dossier(v_machine,v_version,
    jsonb_build_object('catalog_number','P081-CORR-OWNER','category_id','00000000-0000-4000-8000-000000000201',
      'condition','operational','title','Unrelated dossier edit','serial_action','unchanged','offerings','[]'::jsonb));
  SELECT count(*) INTO v_count FROM public.listings WHERE machine_id=v_machine;
  SELECT amount,currency INTO v_amount,v_currency FROM public.listings WHERE machine_id=v_machine AND kind='rental';
  IF v_count<>2 OR v_amount<>123.45 OR v_currency<>'EUR' THEN
    RAISE EXCEPTION 'CORR-DB-03 failed: unrelated dossier save changed offering count or commercial data';
  END IF;
  SELECT id INTO v_listing FROM public.listings WHERE machine_id=v_machine AND kind='rental';
  SELECT row_version INTO v_version FROM public.phase081_save_machine_dossier(v_machine,v_version,
    jsonb_build_object('catalog_number','P081-CORR-OWNER','category_id','00000000-0000-4000-8000-000000000201',
      'condition','operational','title','Unrelated dossier edit','serial_action','unchanged',
      'offerings',jsonb_build_array(jsonb_build_object('kind','rental','listing_code','P081-CORR-OWNER-R2','title','Rental revised'))));
  IF (SELECT count(*) FROM public.listings WHERE machine_id=v_machine)<>2 OR
     (SELECT amount FROM public.listings WHERE id=v_listing)<>123.45 OR
     (SELECT title FROM public.listing_translations WHERE listing_id=v_listing AND locale='bg-BG')<>'Rental revised' OR
     (SELECT amount FROM public.listings WHERE machine_id=v_machine AND kind='sale')<>875.20 THEN
    RAISE EXCEPTION 'CORR-DB-03 failed: permitted offering edit changed unrelated/commercial data';
  END IF;
  RAISE NOTICE 'PASS CORR-DB-03 permitted offer edit preserves commercial fields and sibling offer';

  -- Exact Owner serial replacement, unrelated-save preservation, empty-value
  -- versus absent-value distinction, and explicit clearing.
  SELECT row_version INTO v_version FROM public.phase081_save_machine_dossier(v_machine,v_version,
    jsonb_build_object('catalog_number','P081-CORR-OWNER','category_id','00000000-0000-4000-8000-000000000201',
      'condition','operational','title','Unrelated dossier edit','serial_action','set','serial_number','  SERIAL-CORR-EXACT  ','offerings','[]'::jsonb));
  SELECT public.phase081_machine_serial(v_machine) INTO v_serial;
  IF v_serial IS DISTINCT FROM '  SERIAL-CORR-EXACT  ' THEN RAISE EXCEPTION 'CORR-DB-04 failed: serial was trimmed or altered'; END IF;
  SELECT row_version INTO v_version FROM public.phase081_save_machine_dossier(v_machine,v_version,
    jsonb_build_object('catalog_number','P081-CORR-OWNER','category_id','00000000-0000-4000-8000-000000000201',
      'condition','operational','title','Other unrelated edit','serial_action','unchanged','offerings','[]'::jsonb));
  IF (SELECT public.phase081_machine_serial(v_machine)) IS DISTINCT FROM '  SERIAL-CORR-EXACT  ' THEN
    RAISE EXCEPTION 'CORR-DB-04 failed: unchanged serial was erased';
  END IF;
  SELECT row_version INTO v_version FROM public.phase081_save_machine_dossier(v_machine,v_version,
    jsonb_build_object('catalog_number','P081-CORR-OWNER','category_id','00000000-0000-4000-8000-000000000201',
      'condition','operational','title','Other unrelated edit','serial_action','set','serial_number','','offerings','[]'::jsonb));
  IF (SELECT public.phase081_machine_serial(v_machine)) IS DISTINCT FROM '' THEN
    RAISE EXCEPTION 'CORR-DB-04 failed: explicit empty string was conflated with null';
  END IF;
  SELECT row_version INTO v_version FROM public.phase081_save_machine_dossier(v_machine,v_version,
    jsonb_build_object('catalog_number','P081-CORR-OWNER','category_id','00000000-0000-4000-8000-000000000201',
      'condition','operational','title','Other unrelated edit','serial_action','clear','offerings','[]'::jsonb));
  IF (SELECT public.phase081_machine_serial(v_machine)) IS NOT NULL THEN
    RAISE EXCEPTION 'CORR-DB-04 failed: explicit clear did not store NULL';
  END IF;
  RAISE NOTICE 'PASS CORR-DB-04 exact serial, unchanged, explicit empty, explicit clear';

  -- Phase 06 attachment and Editor specification writes bump the aggregate
  -- version so any open machine-dossier form becomes stale.
  PERFORM public.phase081_attach_media('machine',v_machine,'00000000-0000-4000-8000-000000000602',v_version);
  SELECT row_version INTO v_version FROM public.machines WHERE id=v_machine;
  IF v_version<2 OR NOT EXISTS(SELECT 1 FROM public.machine_media WHERE machine_id=v_machine AND media_id='00000000-0000-4000-8000-000000000602') THEN
    RAISE EXCEPTION 'CORR-DB-05 failed: media association did not advance row_version';
  END IF;
  v_count := v_version;
  PERFORM public.phase081_set_main_image(v_machine,'00000000-0000-4000-8000-000000000602',v_version);
  SELECT row_version INTO v_version FROM public.machines WHERE id=v_machine;
  IF v_version<=v_count OR NOT EXISTS(SELECT 1 FROM public.machine_media WHERE machine_id=v_machine AND media_id='00000000-0000-4000-8000-000000000602' AND is_main) THEN
    RAISE EXCEPTION 'CORR-DB-05 failed: version-checked main-image selection did not advance aggregate';
  END IF;
  v_denied := false;
  BEGIN
    PERFORM public.phase081_set_main_image(v_machine,'00000000-0000-4000-8000-000000000602',v_count);
  EXCEPTION WHEN serialization_failure THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'CORR-DB-05 failed: stale main-image change was accepted'; END IF;
  PERFORM set_config('app.correction.owner_version',v_version::text,false);
  RAISE NOTICE 'PASS CORR-DB-05 version-checked media attach and main-image selection advance aggregate version';

  BEGIN
    DELETE FROM public.machines WHERE id=v_machine;
    RAISE EXCEPTION 'CORR-DB-06 failed: Owner hard delete unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.phase081_archive_machine(v_machine,v_version);
    SELECT row_version INTO v_version FROM public.machines WHERE id=v_machine;
    PERFORM public.phase081_restore_machine(v_machine,v_version);
  EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'CORR-DB-06 failed: Owner archive/restore control: %',SQLERRM;
  END;
  RAISE NOTICE 'PASS CORR-DB-06 Owner archive/restore works; hard delete denied';
END $$;

DO $$
DECLARE
  v_machine uuid;
  v_version bigint;
  v_base_version bigint;
  v_count integer;
  v_denied boolean := false;
BEGIN
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000102',false);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal2"}',false);
  SELECT machine_id,row_version INTO v_machine,v_version FROM public.phase081_save_machine_dossier(
    NULL,NULL,jsonb_build_object('catalog_number','P081-CORR-ADMIN','category_id','00000000-0000-4000-8000-000000000201',
      'condition','maintenance','title','Admin draft','serial_action','unchanged',
      'offerings',jsonb_build_array(jsonb_build_object('kind','sale','listing_code','P081-CORR-ADMIN-S',
        'title','Admin sale','commercial_action','update','amount','455.50','currency','EUR',
        'price_mode','fixed','price_unit','each','vat_included','true','availability_status','available'))));
  IF (SELECT amount FROM public.listings WHERE machine_id=v_machine AND kind='sale')<>455.50 OR
     (SELECT sale_status FROM public.listings WHERE machine_id=v_machine AND kind='sale')<>'available' THEN
    RAISE EXCEPTION 'CORR-DB-07 failed: Administrator offering operation was not applied';
  END IF;
  SELECT row_version INTO v_base_version FROM public.machines WHERE id=v_machine;
  UPDATE public.listings AS l SET amount=456.75,row_version=l.row_version+1
    WHERE l.machine_id=v_machine AND l.kind='sale'
      AND l.row_version=(SELECT current_listing.row_version FROM public.listings current_listing WHERE current_listing.machine_id=v_machine AND current_listing.kind='sale');
  GET DIAGNOSTICS v_count=ROW_COUNT;
  IF v_count<>1 OR (SELECT amount FROM public.listings WHERE machine_id=v_machine AND kind='sale')<>456.75 THEN
    RAISE EXCEPTION 'CORR-DB-07 failed: authorized Administrator CAS price update';
  END IF;
  IF (SELECT row_version FROM public.machines WHERE id=v_machine)<>v_base_version+1 THEN
    RAISE EXCEPTION 'CORR-DB-07 failed: listing mutation did not advance aggregate dossier version';
  END IF;
  BEGIN
    PERFORM public.phase081_archive_machine(v_machine,v_version);
  EXCEPTION WHEN insufficient_privilege THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'CORR-DB-07 failed: Administrator archive was allowed'; END IF;
  v_denied := false;
  BEGIN
    UPDATE public.machines SET deleted_at=now(),row_version=row_version+1
      WHERE id=v_machine AND row_version=(SELECT row_version FROM public.machines WHERE id=v_machine);
  EXCEPTION WHEN insufficient_privilege THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'CORR-DB-07 failed: direct Administrator archive was allowed'; END IF;
  v_denied := false;
  BEGIN
    UPDATE public.listings SET deleted_at=now(),row_version=row_version+1
      WHERE machine_id=v_machine AND kind='sale';
  EXCEPTION WHEN SQLSTATE '55000' THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'CORR-DB-07 failed: direct offering soft-delete was allowed'; END IF;
  UPDATE public.machines SET review_status='approved',row_version=row_version+1
    WHERE id=v_machine AND row_version=(SELECT row_version FROM public.machines WHERE id=v_machine);
  UPDATE public.machine_translations SET review_status='approved',row_version=row_version+1
    WHERE machine_id=v_machine;
  UPDATE public.listings SET review_status='approved',row_version=row_version+1
    WHERE machine_id=v_machine;
  UPDATE public.listing_translations SET review_status='approved',row_version=row_version+1
    WHERE listing_id IN (SELECT id FROM public.listings WHERE machine_id=v_machine);
  v_denied := false;
  BEGIN
    UPDATE public.machines SET publication_status='published',row_version=row_version+1
      WHERE id=v_machine AND row_version=(SELECT row_version FROM public.machines WHERE id=v_machine);
  EXCEPTION WHEN insufficient_privilege THEN v_denied := true;
  END;
  IF NOT v_denied OR (SELECT publication_status FROM public.machines WHERE id=v_machine)<>'draft' THEN
    RAISE EXCEPTION 'CORR-DB-07 failed: Administrator initial publication was allowed';
  END IF;
  RAISE NOTICE 'PASS CORR-DB-07 Administrator price, availability, approval and withdrawal permissions remain; archive and initial publication are Owner-only';
END $$;

DO $$
DECLARE v_machine uuid; v_version bigint;
BEGIN
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
  SELECT machine_id,row_version INTO v_machine,v_version FROM public.phase081_save_machine_dossier(
    NULL,NULL,jsonb_build_object('catalog_number','P081-CORR-OWNER-PUBLISH','category_id','00000000-0000-4000-8000-000000000201',
      'condition','unknown','title','Owner own review','serial_action','unchanged','offerings','[]'::jsonb));
  UPDATE public.machines SET review_status='approved',row_version=row_version+1
    WHERE id=v_machine AND row_version=(SELECT row_version FROM public.machines WHERE id=v_machine);
  UPDATE public.machine_translations SET review_status='approved',row_version=row_version+1 WHERE machine_id=v_machine;
  UPDATE public.machines SET publication_status='published',row_version=row_version+1
    WHERE id=v_machine AND review_status='approved'
      AND row_version=(SELECT row_version FROM public.machines WHERE id=v_machine);
  UPDATE public.machine_translations SET publication_status='published',row_version=row_version+1
    WHERE machine_id=v_machine AND review_status='approved';
  IF (SELECT publication_status FROM public.machines WHERE id=v_machine)<>'published' THEN
    RAISE EXCEPTION 'CORR-DB-07 failed: Owner could not approve and publish their own content';
  END IF;
  RAISE NOTICE 'PASS CORR-DB-07 Owner can approve and publish their own content at AAL2';

  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000102',false);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal2"}',false);
  -- The existing publication_state enum has draft/published/archived; in
  -- this catalog workflow, publication_status='archived' is withdrawal.
  UPDATE public.machines SET publication_status='archived',row_version=row_version+1
    WHERE id=v_machine AND publication_status='published'
      AND row_version=(SELECT row_version FROM public.machines WHERE id=v_machine);
  UPDATE public.machine_translations SET publication_status='archived',row_version=row_version+1 WHERE machine_id=v_machine;
  UPDATE public.listings SET publication_status='archived',row_version=row_version+1 WHERE machine_id=v_machine;
  UPDATE public.listing_translations SET publication_status='archived',row_version=row_version+1
    WHERE listing_id IN (SELECT id FROM public.listings WHERE machine_id=v_machine);
  IF (SELECT publication_status FROM public.machines WHERE id=v_machine)<>'archived' OR
     EXISTS(SELECT 1 FROM public.machine_translations WHERE machine_id=v_machine AND publication_status<>'archived') THEN
    RAISE EXCEPTION 'CORR-DB-07 failed: Administrator could not withdraw published content';
  END IF;
  RAISE NOTICE 'PASS CORR-DB-07 Administrator can withdraw published content';
END $$;

DO $$
DECLARE
  v_machine uuid;
  v_version bigint;
  v_base_version bigint;
  v_affected integer;
  v_denied boolean := false;
BEGIN
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000103',false);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000103","role":"authenticated","aal":"aal2"}',false);
  SELECT machine_id,row_version INTO v_machine,v_version FROM public.phase081_save_machine_dossier(
    NULL,NULL,jsonb_build_object('catalog_number','P081-CORR-EDITOR','category_id','00000000-0000-4000-8000-000000000201',
      'condition','unknown','title','Editor draft','serial_action','unchanged','offerings','[]'::jsonb));
  UPDATE public.machines SET model='Editor direct draft edit',row_version=row_version+1
    WHERE id=v_machine AND row_version=v_version;
  GET DIAGNOSTICS v_affected=ROW_COUNT;
  IF v_affected<>1 THEN RAISE EXCEPTION 'CORR-DB-08 failed: authorized Editor draft UPDATE'; END IF;
  SELECT row_version INTO v_version FROM public.machines WHERE id=v_machine;
  v_base_version := v_version;
  v_denied := false;
  BEGIN
    UPDATE public.machines SET model='Missing version increment',row_version=v_base_version
      WHERE id=v_machine;
  EXCEPTION WHEN serialization_failure THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'CORR-DB-08 failed: direct update without version increment was accepted'; END IF;
  UPDATE public.machines SET model='Stale direct edit',row_version=row_version+1
    WHERE id=v_machine AND row_version=v_base_version-1;
  GET DIAGNOSTICS v_affected=ROW_COUNT;
  IF v_affected<>0 THEN RAISE EXCEPTION 'CORR-DB-08 failed: stale direct compare-and-swap matched'; END IF;
  BEGIN
    PERFORM * FROM public.phase081_save_machine_dossier(v_machine,v_version,
      jsonb_build_object('catalog_number','P081-CORR-EDITOR','category_id','00000000-0000-4000-8000-000000000201',
        'condition','unknown','title','Editor draft','serial_action','unchanged',
        'offerings',jsonb_build_array(jsonb_build_object('kind','sale','listing_code','P081-CORR-EDITOR-S',
          'title','Editor sale','commercial_action','update','amount','1','currency','EUR',
          'price_mode','fixed','availability_status','available'))));
    RAISE EXCEPTION 'CORR-DB-08 failed: Editor commercial write unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM * FROM public.phase081_save_machine_dossier(v_machine,v_version,
      jsonb_build_object('catalog_number','P081-CORR-EDITOR','category_id','00000000-0000-4000-8000-000000000201',
        'condition','operational','title','Invalid Editor condition','serial_action','unchanged','offerings','[]'::jsonb));
  EXCEPTION WHEN insufficient_privilege THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'CORR-DB-08 failed: Editor set verified machine condition'; END IF;
  INSERT INTO public.machine_specifications(machine_id,category_id,definition_id,integer_value,review_status)
    VALUES(v_machine,'00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000601',230,'draft');
  SELECT row_version INTO v_version FROM public.machines WHERE id=v_machine;
  IF v_version<>v_base_version+1 THEN RAISE EXCEPTION 'CORR-DB-08 failed: allowed Editor draft specification did not advance version'; END IF;
  v_denied := false;
  BEGIN
    PERFORM * FROM public.phase081_save_machine_dossier(v_machine,v_base_version,
      jsonb_build_object('catalog_number','P081-CORR-EDITOR','category_id','00000000-0000-4000-8000-000000000201',
        'condition','unknown','title','Stale Editor draft','serial_action','unchanged','offerings','[]'::jsonb));
  EXCEPTION WHEN serialization_failure THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'CORR-DB-08 failed: stale Editor write after related specification change succeeded'; END IF;
  v_base_version := v_version;
  SELECT row_version INTO v_version FROM public.phase081_save_machine_dossier(v_machine,v_version,
    jsonb_build_object('catalog_number','P081-CORR-EDITOR','category_id','00000000-0000-4000-8000-000000000201',
      'condition','unknown','title','Current Editor draft','serial_action','unchanged','offerings','[]'::jsonb));
  IF v_version<=v_base_version THEN RAISE EXCEPTION 'CORR-DB-08 failed: authorized Editor draft save'; END IF;
  RAISE NOTICE 'PASS CORR-DB-08 Editor draft permission retained; related spec change invalidates stale version';
END $$;

RESET ROLE;
