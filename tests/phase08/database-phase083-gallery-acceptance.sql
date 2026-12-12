-- Synthetic Phase 08.3 gallery authorization and lifecycle acceptance.
-- Run after the complete Phase 04-08.3 migration sequence on disposable PostgreSQL.
\set ON_ERROR_STOP on
SET client_min_messages=notice;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;

CREATE FUNCTION pg_temp.phase083_make_test_image(p_machine uuid,p_tag text) RETURNS uuid
LANGUAGE plpgsql AS $$
DECLARE v_root uuid:=gen_random_uuid(); v_main uuid:=gen_random_uuid(); v_thumb uuid:=gen_random_uuid();
  v_hash text:=repeat(md5(p_tag),2); v_main_hash text:=repeat(md5(p_tag||'-main'),2); v_thumb_hash text:=repeat(md5(p_tag||'-thumb'),2);
BEGIN
  PERFORM public.phase083_register_machine_image(p_machine,jsonb_build_object('id',v_root,'media_kind','image','variant_name','original','storage_bucket','media-originals','storage_key',p_machine||'/'||v_root||'/'||v_hash||'.png','sha256',v_hash,'mime_type','image/png','byte_size',1024,'original_filename',p_tag||'.png','width_px',320,'height_px',240,'source_provenance',jsonb_build_object('entity_kind','machine','entity_id',p_machine,'uploaded_by',auth.uid())));
  PERFORM public.phase083_set_machine_image_processing_status(v_root,'processing');
  PERFORM public.phase083_set_machine_image_recovery_status(v_root,'source_preserved');
  PERFORM public.phase083_set_machine_image_processing_status(v_root,'review');
  PERFORM public.phase083_register_machine_image(p_machine,jsonb_build_object('id',v_main,'original_asset_id',v_root,'media_kind','image','variant_name','main','storage_bucket','machine-images','storage_key',format('%s/%s/%s/main-%s.webp',p_machine,v_root,v_main,v_main_hash),'sha256',v_main_hash,'mime_type','image/webp','byte_size',512,'original_filename',p_tag||'-main.webp','width_px',320,'height_px',240,'source_provenance',jsonb_build_object('entity_kind','machine','entity_id',p_machine,'uploaded_by',auth.uid())));
  PERFORM public.phase083_set_machine_image_processing_status(v_main,'processing');
  PERFORM public.phase083_set_machine_image_processing_status(v_main,'review');
  PERFORM public.phase083_register_machine_image(p_machine,jsonb_build_object('id',v_thumb,'original_asset_id',v_root,'media_kind','image','variant_name','thumbnail','storage_bucket','machine-images','storage_key',format('%s/%s/%s/thumbnail-%s.webp',p_machine,v_root,v_thumb,v_thumb_hash),'sha256',v_thumb_hash,'mime_type','image/webp','byte_size',128,'original_filename',p_tag||'-thumbnail.webp','width_px',160,'height_px',120,'source_provenance',jsonb_build_object('entity_kind','machine','entity_id',p_machine,'uploaded_by',auth.uid())));
  PERFORM public.phase083_set_machine_image_processing_status(v_thumb,'processing');
  PERFORM public.phase083_set_machine_image_processing_status(v_thumb,'review');
  PERFORM public.phase083_set_machine_image_recovery_status(v_root,'ready');
  RETURN v_root;
END $$;

SELECT machine_id FROM public.phase081_save_machine_dossier(NULL,NULL,jsonb_build_object(
 'catalog_number','P083-OWNER-GALLERY','category_id','00000000-0000-4000-8000-000000000201',
 'manufacturer_id',NULL,'model',NULL,'condition','unknown','title','Synthetic gallery machine','offerings','[]'::jsonb)) AS created \gset
SELECT set_config('phase083.owner_machine',:'machine_id',false);
SELECT pg_temp.phase083_make_test_image(:'machine_id'::uuid,'owner-image-one') AS image_one \gset
SELECT pg_temp.phase083_make_test_image(:'machine_id'::uuid,'owner-image-two') AS image_two \gset
SELECT set_config('phase083.image_one',:'image_one',false);
SELECT set_config('phase083.image_two',:'image_two',false);
SELECT row_version AS v0 FROM public.machines WHERE id=:'machine_id'::uuid \gset
SELECT public.phase083_attach_machine_image(:'machine_id'::uuid,:'image_one'::uuid,:'v0'::bigint);
SELECT row_version AS v1 FROM public.machines WHERE id=:'machine_id'::uuid \gset
SELECT public.phase083_attach_machine_image(:'machine_id'::uuid,:'image_two'::uuid,:'v1'::bigint);
SELECT row_version AS v2 FROM public.machines WHERE id=:'machine_id'::uuid \gset
SELECT public.phase083_set_machine_main_image(:'machine_id'::uuid,:'image_two'::uuid,:'v2'::bigint);
SELECT row_version AS v3 FROM public.machines WHERE id=:'machine_id'::uuid \gset
SELECT public.phase083_reorder_machine_gallery(:'machine_id'::uuid,ARRAY[:'image_two'::uuid,:'image_one'::uuid],:'v3'::bigint);
DO $$
DECLARE v_machine uuid:=current_setting('phase083.owner_machine')::uuid; v_image uuid; v_version bigint;
BEGIN
 IF (SELECT count(*) FROM public.machine_media WHERE machine_id=v_machine AND deleted_at IS NULL)<>2 OR
    (SELECT count(*) FROM public.machine_media WHERE machine_id=v_machine AND is_main AND deleted_at IS NULL)<>1 OR
    NOT EXISTS(SELECT 1 FROM public.machine_media WHERE machine_id=v_machine AND media_id=current_setting('phase083.image_two')::uuid AND is_main AND sort_order=0) THEN
   RAISE EXCEPTION 'F083-DB-01 gallery attach/main/order invariant failed';
 END IF;
 SELECT row_version INTO v_version FROM public.machines WHERE id=v_machine;
 PERFORM public.phase083_update_machine_image_text(v_machine,current_setting('phase083.image_two')::uuid,v_version,'{"bg-BG":"Синтетичен алтернативен текст"}'::jsonb,'{"bg-BG":"Проверка на локализирано описание"}'::jsonb);
 IF NOT EXISTS(SELECT 1 FROM public.machine_media WHERE machine_id=v_machine AND media_id=current_setting('phase083.image_two')::uuid AND alt_text_by_locale->>'bg-BG'='Синтетичен алтернативен текст') THEN RAISE EXCEPTION 'F083-DB-02 localized gallery metadata failed'; END IF;
 RAISE NOTICE 'PASS F083-DB-01 attach, aggregate version, single main image and persistent order';
 RAISE NOTICE 'PASS F083-DB-02 localized alt text and caption metadata';
END $$;
RESET ROLE;
SELECT set_config('phase083.image_one',:'image_one',false);
SELECT set_config('phase083.image_two',:'image_two',false);

-- A second association reuses the same physical asset; retiring it is denied until every active association is removed.
SET ROLE authenticated;
SELECT machine_id FROM public.phase081_save_machine_dossier(NULL,NULL,jsonb_build_object(
 'catalog_number','P083-OWNER-SHARED','category_id','00000000-0000-4000-8000-000000000201','condition','unknown','title','Shared asset target','offerings','[]'::jsonb)) AS created \gset
SELECT row_version AS v FROM public.machines WHERE id=:'machine_id'::uuid \gset
SELECT set_config('phase083.v',:'v',false);
SELECT public.phase083_attach_machine_image(:'machine_id'::uuid,:'image_one'::uuid,:'v'::bigint);
SELECT set_config('phase083.shared_machine',:'machine_id',false);
SELECT row_version AS v FROM public.machines WHERE id=current_setting('phase083.owner_machine')::uuid \gset
SELECT public.phase083_remove_machine_image(current_setting('phase083.owner_machine')::uuid,current_setting('phase083.image_one')::uuid,:'v'::bigint);
DO $$
DECLARE v_denied boolean:=false;
BEGIN
 BEGIN PERFORM public.phase083_retire_unassociated_machine_image(current_setting('phase083.image_one')::uuid);
 EXCEPTION WHEN foreign_key_violation THEN v_denied:=true; END;
 IF NOT v_denied OR NOT EXISTS(SELECT 1 FROM public.machine_media WHERE machine_id=current_setting('phase083.shared_machine')::uuid AND media_id=current_setting('phase083.image_one')::uuid AND deleted_at IS NULL) THEN
   RAISE EXCEPTION 'F083-DB-03 shared asset reference protection failed';
 END IF;
 RAISE NOTICE 'PASS F083-DB-03 shared asset remains while another active association exists';
END $$;
SELECT row_version AS v FROM public.machines WHERE id=current_setting('phase083.shared_machine')::uuid \gset
SELECT public.phase083_remove_machine_image(current_setting('phase083.shared_machine')::uuid,current_setting('phase083.image_one')::uuid,:'v'::bigint);
SELECT public.phase083_retire_unassociated_machine_image(current_setting('phase083.image_one')::uuid);
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.media_assets WHERE id=current_setting('phase083.image_one')::uuid AND deleted_at IS NOT NULL) THEN RAISE EXCEPTION 'F083-DB-04 controlled orphan retirement did not tombstone image'; END IF;
 RAISE NOTICE 'PASS F083-DB-04 controlled unassociated retirement keeps media identity and tombstones assets';
END $$;
SELECT gen_random_uuid() AS failed_image_id \gset
SELECT public.phase083_register_machine_image(current_setting('phase083.owner_machine')::uuid,jsonb_build_object(
 'id',:'failed_image_id'::uuid,'media_kind','image','variant_name','original','storage_bucket','media-originals',
 'storage_key',current_setting('phase083.owner_machine')||'/'||:'failed_image_id'||'/'||repeat(md5('failed-original'),2)||'.png',
 'sha256',repeat(md5('failed-original'),2),'mime_type','image/png','byte_size',1024,
 'original_filename','failed-original.png','width_px',320,'height_px',240,
 'ingest_recovery_status','source_preserved',
 'source_provenance',jsonb_build_object('entity_kind','machine','entity_id',current_setting('phase083.owner_machine'),'uploaded_by',auth.uid()))) AS incomplete_image \gset
SELECT set_config('phase083.incomplete_image',:'incomplete_image',false);
SELECT public.phase083_set_machine_image_processing_status(current_setting('phase083.incomplete_image')::uuid,'processing');
SELECT public.phase083_set_machine_image_processing_status(current_setting('phase083.incomplete_image')::uuid,'failed');
DO $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.phase083_list_unassociated_machine_images(current_setting('phase083.owner_machine')::uuid) WHERE asset_id=current_setting('phase083.incomplete_image')::uuid AND processing_status='failed') THEN RAISE EXCEPTION 'F083-DB-09 failed original was not exposed to the authorized reconciliation list'; END IF;
 RAISE NOTICE 'PASS F083-DB-09 failed original is listed only in its draft reconciliation scope';
END $$;
SELECT public.phase083_retire_unassociated_machine_image(current_setting('phase083.incomplete_image')::uuid);
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.media_assets WHERE id=current_setting('phase083.incomplete_image')::uuid AND deleted_at IS NOT NULL) THEN RAISE EXCEPTION 'F083-DB-10 controlled failed-original retirement did not tombstone metadata'; END IF;
 RAISE NOTICE 'PASS F083-DB-10 failed original is reconciled through controlled retirement without hard deletion';
END $$;
RESET ROLE;

-- Editor can upload and use only their own image on an editable draft; published content remains immutable.
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000103',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000103","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
SELECT machine_id FROM public.phase081_save_machine_dossier(NULL,NULL,jsonb_build_object(
 'catalog_number','P083-EDITOR-GALLERY','category_id','00000000-0000-4000-8000-000000000201','condition','unknown','title','Editor gallery draft','offerings','[]'::jsonb)) AS created \gset
SELECT set_config('phase083.editor_machine',:'machine_id',false);
SELECT row_version AS v FROM public.machines WHERE id=:'machine_id'::uuid \gset
SELECT set_config('phase083.v',:'v',false);
DO $$
DECLARE v_denied boolean:=false;
BEGIN
 BEGIN PERFORM public.phase083_attach_machine_image(current_setting('phase083.editor_machine')::uuid,current_setting('phase083.image_two')::uuid,current_setting('phase083.v')::bigint);
 EXCEPTION WHEN insufficient_privilege THEN v_denied:=true; END;
 IF NOT v_denied THEN RAISE EXCEPTION 'F083-DB-05 Editor attached another user media'; END IF;
 RAISE NOTICE 'PASS F083-DB-05 Editor cannot use another uploader media';
END $$;
SELECT pg_temp.phase083_make_test_image(current_setting('phase083.editor_machine')::uuid,'editor-owned-image') AS editor_image \gset
SELECT set_config('phase083.editor_image',:'editor_image',false);
SELECT row_version AS v FROM public.machines WHERE id=current_setting('phase083.editor_machine')::uuid \gset
SELECT public.phase083_attach_machine_image(current_setting('phase083.editor_machine')::uuid,:'editor_image'::uuid,:'v'::bigint);
DO $$
DECLARE v_denied boolean:=false; v_machine_version bigint;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.machine_media WHERE machine_id=current_setting('phase083.editor_machine')::uuid AND media_id=current_setting('phase083.editor_image')::uuid AND deleted_at IS NULL) THEN RAISE EXCEPTION 'F083-DB-06 Editor-owned draft image upload/attach failed'; END IF;
 SELECT row_version INTO v_machine_version FROM public.machines WHERE id='00000000-0000-4000-8000-000000000401';
 BEGIN PERFORM public.phase083_attach_machine_image('00000000-0000-4000-8000-000000000401'::uuid,current_setting('phase083.editor_image')::uuid,v_machine_version);
 EXCEPTION WHEN object_not_in_prerequisite_state THEN v_denied:=true; END;
 IF NOT v_denied THEN RAISE EXCEPTION 'F083-DB-07 published machine accepted new image association'; END IF;
 BEGIN DELETE FROM public.media_assets WHERE id=current_setting('phase083.editor_image')::uuid; RAISE EXCEPTION 'F083-DB-08 direct media deletion unexpectedly succeeded'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'PASS F083-DB-06 Editor can manage own image on draft machine';
 RAISE NOTICE 'PASS F083-DB-07 published image association is blocked';
 RAISE NOTICE 'PASS F083-DB-08 direct media deletion is blocked';
END $$;
RESET ROLE;
