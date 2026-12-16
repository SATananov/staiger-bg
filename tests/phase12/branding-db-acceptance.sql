\set ON_ERROR_STOP on
BEGIN;

-- Synthetic media on the existing Phase 08 draft fixture; no real records/files.
INSERT INTO public.media_assets(
  id,storage_key,sha256,mime_type,byte_size,media_kind,original_asset_id,review_status,is_public_approved,
  storage_bucket,original_filename,width_px,height_px,processing_status,variant_name,source_provenance
) VALUES
  ('00000000-0000-4000-8000-000000000601','synthetic/machine/original.jpg',repeat('a',64),'image/jpeg',15000,
   'image',NULL,'approved',false,'media-originals','synthetic-telehandler.jpg',1200,800,'review','original',
   jsonb_build_object('uploaded_by','00000000-0000-4000-8000-000000000101','source_media_classification','machine_photo')),
  ('00000000-0000-4000-8000-000000000602','synthetic/machine/thumbnail.webp',repeat('1',64),'image/webp',3000,
   'image','00000000-0000-4000-8000-000000000601','draft',false,'machine-images','thumbnail.webp',400,267,'ready','thumbnail','{}'),
  ('00000000-0000-4000-8000-000000000603','synthetic/machine/main.webp',repeat('2',64),'image/webp',8000,
   'image','00000000-0000-4000-8000-000000000601','draft',false,'machine-images','main.webp',1200,800,'ready','main','{}');
INSERT INTO public.machine_media(machine_id,media_id,sort_order,is_main)
VALUES('00000000-0000-4000-8000-000000000402','00000000-0000-4000-8000-000000000601',0,true);

DO $$
DECLARE
  v_result record;
  v_retry record;
  v_preview record;
  v_original_sha text;
  v_original_key text;
  v_settings jsonb;
  v_bad jsonb;
  v_rejected boolean;
  v_list_count integer;
  v_key_1 text:=repeat('b',64);
  v_key_2 text:=repeat('d',64);
  v_key_3 text:=repeat('f',64);
  v_sha_1 text:=repeat('c',64);
  v_sha_2 text:=repeat('e',64);
  v_sha_3 text:=repeat('9',64);
  v_owner uuid:='00000000-0000-4000-8000-000000000101';
  v_editor uuid:='00000000-0000-4000-8000-000000000103';
  v_machine uuid:='00000000-0000-4000-8000-000000000402';
  v_source uuid:='00000000-0000-4000-8000-000000000601';
BEGIN
  SELECT sha256::text,storage_key INTO v_original_sha,v_original_key FROM public.media_assets WHERE id=v_source;
  PERFORM set_config('request.jwt.claims','{"role":"service_role","aal":"aal2"}',true);
  v_settings:='{"logo_width_percent":18,"opacity_percent":80,"margin_percent":3}'::jsonb;

  FOR v_bad IN SELECT bad_settings FROM (VALUES
    ('{"opacity_percent":80,"margin_percent":3}'::jsonb),
    ('{"logo_width_percent":18,"opacity_percent":null,"margin_percent":3}'::jsonb),
    ('{"logo_width_percent":"18","opacity_percent":80,"margin_percent":3}'::jsonb),
    ('{"logo_width_percent":18,"opacity_percent":80,"margin_percent":3,"unknown":1}'::jsonb),
    ('{"logo_width_percent":18.5,"opacity_percent":80,"margin_percent":3}'::jsonb),
    ('{"logo_width_percent":25,"opacity_percent":80,"margin_percent":3}'::jsonb),
    ('null'::jsonb)
  ) AS bad(bad_settings)
  LOOP
    v_rejected:=false;
    BEGIN
      PERFORM * FROM public.phase121_reserve_branded_variant(v_owner,'aal2',v_machine,v_source,repeat('a',64),
        repeat('7',64),v_bad,v_sha_1,12000,1200,800,true);
    EXCEPTION WHEN SQLSTATE '22023' THEN v_rejected:=true;
    END;
    IF NOT v_rejected THEN RAISE EXCEPTION 'invalid settings were accepted: %',v_bad; END IF;
  END LOOP;

  v_rejected:=false;
  BEGIN
    PERFORM * FROM public.phase121_reserve_branded_variant(v_owner,'aal1',v_machine,v_source,repeat('a',64),
      v_key_1,v_settings,v_sha_1,12000,1200,800,true);
  EXCEPTION WHEN insufficient_privilege THEN v_rejected:=true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'AAL1 reservation was accepted'; END IF;

  v_rejected:=false;
  BEGIN
    PERFORM * FROM public.phase121_reserve_branded_variant('00000000-0000-4000-8000-000000000199','aal2',v_machine,v_source,repeat('a',64),
      v_key_1,v_settings,v_sha_1,12000,1200,800,true);
  EXCEPTION WHEN insufficient_privilege THEN v_rejected:=true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'unknown actor was accepted'; END IF;

  SELECT * INTO v_result FROM public.phase121_reserve_branded_variant(v_owner,'aal2',v_machine,v_source,repeat('a',64),
    v_key_1,v_settings,v_sha_1,12000,1200,800,false);
  IF v_result.asset_id IS NULL OR v_result.operation_token IS NULL OR v_result.was_existing
    OR v_result.storage_bucket<>'machine-images' OR v_result.storage_key<>'branded/'||v_source::text||'/'||v_key_1||'.webp' THEN
    RAISE EXCEPTION 'first reservation returned incorrect identity';
  END IF;

  -- An upload interruption is resumable with the same asset and one-time token.
  SELECT * INTO v_retry FROM public.phase121_reserve_branded_variant(v_owner,'aal2',v_machine,v_source,repeat('a',64),
    v_key_1,v_settings,v_sha_1,12000,1200,800,false);
  IF v_retry.asset_id<>v_result.asset_id OR v_retry.operation_token<>v_result.operation_token OR NOT v_retry.was_existing THEN
    RAISE EXCEPTION 'identical interrupted reservation did not resume idempotently';
  END IF;

  -- Completion is denied before Storage exists and when the server read-back hash differs.
  v_rejected:=false;
  BEGIN
    PERFORM public.phase121_complete_branded_variant(v_result.operation_token,v_result.asset_id,v_sha_1,12000);
  EXCEPTION WHEN foreign_key_violation THEN v_rejected:=true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'completion accepted a missing Storage object'; END IF;

  INSERT INTO storage.objects(bucket_id,name,metadata)
  VALUES('machine-images',v_result.storage_key,jsonb_build_object('mimetype','image/webp','size','12000'));
  v_rejected:=false;
  BEGIN
    PERFORM public.phase121_complete_branded_variant(v_result.operation_token,v_result.asset_id,repeat('8',64),12000);
  EXCEPTION WHEN check_violation THEN v_rejected:=true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'completion accepted a mismatching verified digest'; END IF;
  PERFORM public.phase121_complete_branded_variant(v_result.operation_token,v_result.asset_id,v_sha_1,12000);

  IF NOT EXISTS(SELECT 1 FROM public.media_assets WHERE id=v_result.asset_id AND processing_status='review'
    AND review_status='draft' AND NOT is_public_approved AND variant_name='branded') THEN
    RAISE EXCEPTION 'successful completion did not retain a private draft';
  END IF;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',v_owner::text,'role','authenticated','aal','aal2')::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_owner::text,true);
  SELECT * INTO v_preview FROM public.phase121_authorized_branded_preview(v_machine,v_source,v_result.asset_id);
  IF v_preview.derivative_id<>v_result.asset_id OR v_preview.storage_key<>v_result.storage_key THEN
    RAISE EXCEPTION 'authorized branded preview did not identify exact derivative';
  END IF;
  SELECT count(*) INTO v_list_count FROM public.phase121_list_branded_variants(v_machine,v_source);
  IF v_list_count<>1 THEN RAISE EXCEPTION 'saved version list does not expose the completed version'; END IF;

  -- Identical settings reuse the completed row and do not mint another object.
  PERFORM set_config('request.jwt.claims','{"role":"service_role","aal":"aal2"}',true);
  PERFORM set_config('request.jwt.claim.sub','',true);
  SELECT * INTO v_retry FROM public.phase121_reserve_branded_variant(v_owner,'aal2',v_machine,v_source,repeat('a',64),
    v_key_1,v_settings,v_sha_1,12000,1200,800,false);
  IF v_retry.asset_id<>v_result.asset_id OR v_retry.operation_token IS NOT NULL OR NOT v_retry.was_existing THEN
    RAISE EXCEPTION 'identical completed save was not idempotent';
  END IF;

  -- A second settings digest gets an independent identity and exact preview path.
  SELECT * INTO v_retry FROM public.phase121_reserve_branded_variant(v_owner,'aal2',v_machine,v_source,repeat('a',64),
    v_key_2,'{"logo_width_percent":20,"opacity_percent":80,"margin_percent":3}'::jsonb,v_sha_2,12100,1200,800,false);
  IF v_retry.asset_id=v_result.asset_id OR v_retry.operation_token IS NULL OR v_retry.storage_key=v_result.storage_key THEN
    RAISE EXCEPTION 'different settings did not create an independent reservation';
  END IF;
  INSERT INTO storage.objects(bucket_id,name,metadata)
  VALUES('machine-images',v_retry.storage_key,jsonb_build_object('mimetype','image/webp','size','12100'));
  PERFORM public.phase121_complete_branded_variant(v_retry.operation_token,v_retry.asset_id,v_sha_2,12100);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',v_owner::text,'role','authenticated','aal','aal2')::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_owner::text,true);
  SELECT * INTO v_preview FROM public.phase121_authorized_branded_preview(v_machine,v_source,v_retry.asset_id);
  IF v_preview.derivative_id<>v_retry.asset_id OR v_preview.storage_key<>v_retry.storage_key THEN
    RAISE EXCEPTION 'second saved version preview resolved to the wrong derivative';
  END IF;
  SELECT count(*) INTO v_list_count FROM public.phase121_list_branded_variants(v_machine,v_source);
  IF v_list_count<>2 THEN RAISE EXCEPTION 'saved version list omitted a persisted derivative'; END IF;

  -- Third distinct version recovers after an interrupted request, then succeeds.
  PERFORM set_config('request.jwt.claims','{"role":"service_role","aal":"aal2"}',true);
  PERFORM set_config('request.jwt.claim.sub','',true);
  SELECT * INTO v_retry FROM public.phase121_reserve_branded_variant(v_owner,'aal2',v_machine,v_source,repeat('a',64),
    v_key_3,'{"logo_width_percent":18,"opacity_percent":70,"margin_percent":4}'::jsonb,v_sha_3,12200,1200,800,false);
  SELECT * INTO v_result FROM public.phase121_reserve_branded_variant(v_owner,'aal2',v_machine,v_source,repeat('a',64),
    v_key_3,'{"logo_width_percent":18,"opacity_percent":70,"margin_percent":4}'::jsonb,v_sha_3,12200,1200,800,false);
  IF v_result.asset_id<>v_retry.asset_id OR v_result.operation_token<>v_retry.operation_token THEN
    RAISE EXCEPTION 'interrupted upload did not resume using its bound operation token';
  END IF;
  INSERT INTO storage.objects(bucket_id,name,metadata)
  VALUES('machine-images',v_result.storage_key,jsonb_build_object('mimetype','image/webp','size','12200'));
  PERFORM public.phase121_complete_branded_variant(v_result.operation_token,v_result.asset_id,v_sha_3,12200);

  -- Existing optimized image preview remains unchanged.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',v_owner::text,'role','authenticated','aal','aal2')::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_owner::text,true);
  IF NOT EXISTS(SELECT 1 FROM public.phase083_authorized_machine_image_preview(v_machine,v_source,'thumbnail') p
    WHERE p.storage_key='synthetic/machine/thumbnail.webp') OR
    NOT EXISTS(SELECT 1 FROM public.phase083_authorized_machine_image_preview(v_machine,v_source,'main') p
    WHERE p.storage_key='synthetic/machine/main.webp') THEN
    RAISE EXCEPTION 'existing main/thumbnail preview behavior changed';
  END IF;
  IF EXISTS(SELECT 1 FROM private.approved_media_variants WHERE variant_id IN (v_retry.asset_id,v_result.asset_id)) THEN
    RAISE EXCEPTION 'branded draft leaked into approved public media view';
  END IF;
  v_rejected:=false;
  BEGIN
    UPDATE public.media_assets SET is_public_approved=true WHERE id=v_result.asset_id;
  EXCEPTION WHEN check_violation THEN v_rejected:=true;
  END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'branded draft could be marked public'; END IF;

  IF (SELECT sha256::text FROM public.media_assets WHERE id=v_source)<>v_original_sha
    OR (SELECT storage_key FROM public.media_assets WHERE id=v_source)<>v_original_key THEN
    RAISE EXCEPTION 'original source metadata was modified';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.media_assets WHERE id=v_source AND variant_name='original') THEN
    RAISE EXCEPTION 'original source was overwritten';
  END IF;

  -- Existing staff functions deny AAL1 and Editor access to another user's source.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',v_owner::text,'role','authenticated','aal','aal1')::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_owner::text,true);
  SELECT count(*) INTO v_list_count FROM public.phase121_list_branded_variants(v_machine,v_source);
  IF v_list_count<>0 THEN RAISE EXCEPTION 'AAL1 listing access was allowed'; END IF;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',v_editor::text,'role','authenticated','aal','aal2')::text,true);
  PERFORM set_config('request.jwt.claim.sub',v_editor::text,true);
  SELECT count(*) INTO v_list_count FROM public.phase121_list_branded_variants(v_machine,v_source);
  IF v_list_count<>0 THEN RAISE EXCEPTION 'Editor listed another actor''s source derivatives'; END IF;
  SELECT count(*) INTO v_list_count FROM public.phase121_authorized_branded_preview(v_machine,v_source,v_retry.asset_id);
  IF v_list_count<>0 THEN RAISE EXCEPTION 'Editor previewed another actor''s derivative'; END IF;

  IF has_function_privilege('authenticated','public.phase121_reserve_branded_variant(uuid,text,uuid,uuid,text,text,jsonb,text,bigint,integer,integer,boolean)','EXECUTE')
    OR has_function_privilege('authenticated','public.phase121_complete_branded_variant(uuid,uuid,text,bigint)','EXECUTE') THEN
    RAISE EXCEPTION 'browser role has access to server-only persistence RPCs';
  END IF;
  IF (SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version='20261213000500')<>1 THEN
    RAISE EXCEPTION 'new unique migration version was not recorded';
  END IF;
END $$;

-- Public storage reads remain denied by existing RLS even though objects exist.
SET LOCAL ROLE anon;
DO $$
BEGIN
  IF (SELECT count(*) FROM storage.objects WHERE bucket_id='machine-images' AND name LIKE 'branded/%')<>0 THEN
    RAISE EXCEPTION 'anonymous role can see branded Storage objects';
  END IF;
END $$;
RESET ROLE;

ROLLBACK;
