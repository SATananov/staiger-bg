-- Synthetic Phase 08.3 targeted correction acceptance.
-- Run after the complete Phase 04-08.3 migration sequence and Phase 08.3 base matrix.
\set ON_ERROR_STOP on
SET client_min_messages=notice;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;

CREATE FUNCTION pg_temp.phase083_final_fixture_image(p_machine uuid,p_tag text) RETURNS uuid
LANGUAGE plpgsql AS $$
DECLARE v_root uuid:=gen_random_uuid(); v_main uuid:=gen_random_uuid(); v_thumb uuid:=gen_random_uuid();
  v_hash text:=repeat(md5(p_tag),2); v_main_hash text:=repeat(md5(p_tag||'-main'),2); v_thumb_hash text:=repeat(md5(p_tag||'-thumb'),2);
BEGIN
  PERFORM public.phase083_register_machine_image(p_machine,jsonb_build_object('id',v_root,'media_kind','image','variant_name','original','storage_bucket','media-originals','storage_key',p_machine||'/'||v_root||'/'||v_hash||'.png','sha256',v_hash,'mime_type','image/png','byte_size',1024,'original_filename',p_tag||'.png','width_px',320,'height_px',240,'source_provenance',jsonb_build_object('entity_kind','machine','entity_id',p_machine,'uploaded_by',auth.uid())));
  PERFORM public.phase083_set_machine_image_processing_status(v_root,'processing');
  PERFORM public.phase083_set_machine_image_recovery_status(v_root,'source_preserved');
  PERFORM public.phase083_register_machine_image(p_machine,jsonb_build_object('id',v_main,'original_asset_id',v_root,'media_kind','image','variant_name','main','storage_bucket','machine-images','storage_key',format('%s/%s/%s/main-%s.webp',p_machine,v_root,v_main,v_main_hash),'sha256',v_main_hash,'mime_type','image/webp','byte_size',512,'original_filename',p_tag||'-main.webp','width_px',320,'height_px',240,'source_provenance',jsonb_build_object('entity_kind','machine','entity_id',p_machine,'uploaded_by',auth.uid())));
  PERFORM public.phase083_set_machine_image_processing_status(v_main,'processing');
  PERFORM public.phase083_set_machine_image_processing_status(v_main,'review');
  PERFORM public.phase083_register_machine_image(p_machine,jsonb_build_object('id',v_thumb,'original_asset_id',v_root,'media_kind','image','variant_name','thumbnail','storage_bucket','machine-images','storage_key',format('%s/%s/%s/thumbnail-%s.webp',p_machine,v_root,v_thumb,v_thumb_hash),'sha256',v_thumb_hash,'mime_type','image/webp','byte_size',128,'original_filename',p_tag||'-thumbnail.webp','width_px',160,'height_px',120,'source_provenance',jsonb_build_object('entity_kind','machine','entity_id',p_machine,'uploaded_by',auth.uid())));
  PERFORM public.phase083_set_machine_image_processing_status(v_thumb,'processing');
  PERFORM public.phase083_set_machine_image_processing_status(v_thumb,'review');
  PERFORM public.phase083_set_machine_image_processing_status(v_root,'review');
  PERFORM public.phase083_set_machine_image_recovery_status(v_root,'ready');
  RETURN v_root;
END $$;

-- Mixed-uploader gallery: Editors mutate only their owned image rows and order slots.
SELECT id AS machine_id FROM public.machines WHERE catalog_number='P083-OWNER-GALLERY' \gset
SELECT media_id AS owner_one FROM public.machine_media mm JOIN public.media_assets a ON a.id=mm.media_id
  WHERE mm.machine_id=:'machine_id'::uuid AND a.original_filename='owner-image-two.png' AND mm.deleted_at IS NULL \gset
SELECT set_config('f083final.owner_one',:'owner_one',false);
SELECT sort_order AS owner_one_slot FROM public.machine_media WHERE machine_id=:'machine_id'::uuid AND media_id=:'owner_one'::uuid \gset
SELECT set_config('f083final.owner_one_slot',:'owner_one_slot',false);
SELECT row_version AS editor_start_version FROM public.machines WHERE id=:'machine_id'::uuid \gset
SELECT set_config('f083final.machine',:'machine_id',false);
SELECT set_config('f083final.editor_start_version',:'editor_start_version',false);
SELECT pg_temp.phase083_final_fixture_image(:'machine_id'::uuid,'f083-owner-two') AS owner_two \gset
SELECT set_config('f083final.owner_two',:'owner_two',false);
SELECT row_version AS add_owner_version FROM public.machines WHERE id=:'machine_id'::uuid \gset
SELECT public.phase083_attach_machine_image(:'machine_id'::uuid,:'owner_two'::uuid,:'add_owner_version'::bigint);
SELECT sort_order AS owner_two_slot FROM public.machine_media WHERE machine_id=:'machine_id'::uuid AND media_id=:'owner_two'::uuid \gset
SELECT set_config('f083final.owner_two_slot',:'owner_two_slot',false);

SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000103',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000103","role":"authenticated","aal":"aal2"}',false);
SELECT pg_temp.phase083_final_fixture_image(current_setting('f083final.machine')::uuid,'f083-editor-one') AS editor_one \gset
SELECT pg_temp.phase083_final_fixture_image(current_setting('f083final.machine')::uuid,'f083-editor-two') AS editor_two \gset
SELECT set_config('f083final.editor_one',:'editor_one',false);
SELECT set_config('f083final.editor_two',:'editor_two',false);
SELECT row_version AS editor_v0 FROM public.machines WHERE id=current_setting('f083final.machine')::uuid \gset
SELECT public.phase083_attach_machine_image(current_setting('f083final.machine')::uuid,:'editor_one'::uuid,:'editor_v0'::bigint);
SELECT row_version AS editor_v1 FROM public.machines WHERE id=current_setting('f083final.machine')::uuid \gset
SELECT public.phase083_attach_machine_image(current_setting('f083final.machine')::uuid,:'editor_two'::uuid,:'editor_v1'::bigint);
SELECT row_version AS editor_v2 FROM public.machines WHERE id=current_setting('f083final.machine')::uuid \gset
SELECT public.phase083_reorder_machine_gallery(current_setting('f083final.machine')::uuid,ARRAY[:'editor_two'::uuid,:'editor_one'::uuid],:'editor_v2'::bigint);
DO $$
DECLARE v_denied boolean:=false; v_version bigint;
BEGIN
  SELECT row_version INTO v_version FROM public.machines WHERE id=current_setting('f083final.machine')::uuid;
  IF v_version<=current_setting('f083final.editor_start_version')::bigint THEN RAISE EXCEPTION 'F083-DB-12 gallery change did not advance aggregate version'; END IF;
  BEGIN PERFORM public.phase083_set_machine_main_image(current_setting('f083final.machine')::uuid,current_setting('f083final.editor_one')::uuid,v_version);
  EXCEPTION WHEN SQLSTATE 'P0831' THEN v_denied:=true; END;
  IF NOT v_denied THEN RAISE EXCEPTION 'F083-DB-11 Editor replaced another uploader main image'; END IF;
  v_denied:=false;
  BEGIN PERFORM public.phase083_remove_machine_image(current_setting('f083final.machine')::uuid,current_setting('f083final.owner_one')::uuid,v_version);
  EXCEPTION WHEN insufficient_privilege THEN v_denied:=true; END;
  IF NOT v_denied THEN RAISE EXCEPTION 'F083-DB-11 Editor removed another uploader image'; END IF;
  v_denied:=false;
  BEGIN PERFORM public.phase083_update_machine_image_text(current_setting('f083final.machine')::uuid,current_setting('f083final.owner_one')::uuid,v_version,'{}'::jsonb,'{}'::jsonb);
  EXCEPTION WHEN insufficient_privilege THEN v_denied:=true; END;
  IF NOT v_denied THEN RAISE EXCEPTION 'F083-DB-11 Editor edited another uploader image text'; END IF;
  RAISE NOTICE 'PASS F083-DB-11 Editor owns only their associations, main selection, metadata, and movable order slots';
  RAISE NOTICE 'PASS F083-DB-12 machine aggregate version advances on gallery association/order writes';
END $$;
RESET ROLE;
DO $$
BEGIN
  IF (SELECT sort_order FROM public.machine_media WHERE machine_id=current_setting('f083final.machine')::uuid AND media_id=current_setting('f083final.owner_one')::uuid)<>current_setting('f083final.owner_one_slot')::integer OR
     (SELECT sort_order FROM public.machine_media WHERE machine_id=current_setting('f083final.machine')::uuid AND media_id=current_setting('f083final.owner_two')::uuid)<>current_setting('f083final.owner_two_slot')::integer THEN
    RAISE EXCEPTION 'F083-DB-11 Editor reorder changed another uploader slots';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.machine_media WHERE machine_id=current_setting('f083final.machine')::uuid AND media_id=current_setting('f083final.editor_two')::uuid AND sort_order<
    (SELECT sort_order FROM public.machine_media WHERE machine_id=current_setting('f083final.machine')::uuid AND media_id=current_setting('f083final.editor_one')::uuid)) THEN
    RAISE EXCEPTION 'F083-DB-11 Editor order did not permute owned images';
  END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
SELECT row_version AS owner_v0 FROM public.machines WHERE id=current_setting('f083final.machine')::uuid \gset
SELECT public.phase083_set_machine_main_image(current_setting('f083final.machine')::uuid,current_setting('f083final.editor_one')::uuid,:'owner_v0'::bigint);
SELECT row_version AS owner_v1 FROM public.machines WHERE id=current_setting('f083final.machine')::uuid \gset
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000103',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000103","role":"authenticated","aal":"aal2"}',false);
SELECT row_version AS editor_v3 FROM public.machines WHERE id=current_setting('f083final.machine')::uuid \gset
SELECT public.phase083_set_machine_main_image(current_setting('f083final.machine')::uuid,:'editor_two'::uuid,:'editor_v3'::bigint);
SELECT row_version AS editor_v4 FROM public.machines WHERE id=current_setting('f083final.machine')::uuid \gset
SELECT public.phase083_update_machine_image_text(current_setting('f083final.machine')::uuid,:'editor_two'::uuid,:'editor_v4'::bigint,'{"bg-BG":"Собствено изображение"}'::jsonb,'{}'::jsonb);
SELECT row_version AS editor_v5 FROM public.machines WHERE id=current_setting('f083final.machine')::uuid \gset
SELECT public.phase083_remove_machine_image(current_setting('f083final.machine')::uuid,:'editor_one'::uuid,:'editor_v5'::bigint);
RESET ROLE;
DO $$
BEGIN
  IF EXISTS(SELECT 1 FROM public.machine_media WHERE machine_id=current_setting('f083final.machine')::uuid AND media_id=current_setting('f083final.editor_one')::uuid AND deleted_at IS NULL) THEN RAISE EXCEPTION 'F083-DB-11 Editor-owned association removal failed'; END IF;
  IF (SELECT sort_order FROM public.machine_media WHERE machine_id=current_setting('f083final.machine')::uuid AND media_id=current_setting('f083final.owner_one')::uuid)<>current_setting('f083final.owner_one_slot')::integer OR
     (SELECT sort_order FROM public.machine_media WHERE machine_id=current_setting('f083final.machine')::uuid AND media_id=current_setting('f083final.owner_two')::uuid)<>current_setting('f083final.owner_two_slot')::integer THEN RAISE EXCEPTION 'F083-DB-11 Editor removal changed another uploader order'; END IF;
  RAISE NOTICE 'PASS F083-DB-11 mixed-uploader gallery ownership and order consistency';
END $$;

-- Durable synthetic reconciliation: stale attempts become explicitly unknown; recent attempts remain untouched.
RESET ROLE;
CREATE TEMP TABLE f083_recovery_assets(id uuid,tag text,created timestamptz);
INSERT INTO f083_recovery_assets VALUES
  (gen_random_uuid(),'f083-stale-unknown',now()-interval '16 minutes'),
  (gen_random_uuid(),'f083-recent-pending',now());
INSERT INTO public.media_assets(id,storage_key,sha256,mime_type,byte_size,media_kind,review_status,is_public_approved,
  storage_bucket,original_filename,width_px,height_px,processing_status,variant_name,source_provenance,ingest_recovery_status,created_at)
SELECT id,format('%s/%s/%s.png',current_setting('f083final.machine'),id,repeat(md5(tag),2)),repeat(md5(tag),2),'image/png',1024,'image','draft',false,
  'media-originals',tag||'.png',320,240,'queued','original',jsonb_build_object('entity_kind','machine','entity_id',current_setting('f083final.machine'),'uploaded_by','00000000-0000-4000-8000-000000000101'),'upload_pending',created
FROM f083_recovery_assets;
GRANT SELECT ON f083_recovery_assets TO authenticated;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
DO $$
DECLARE v_old uuid; v_recent uuid; v_denied boolean:=false;
BEGIN
  SELECT id INTO v_old FROM f083_recovery_assets WHERE tag='f083-stale-unknown';
  SELECT id INTO v_recent FROM f083_recovery_assets WHERE tag='f083-recent-pending';
  PERFORM public.phase083_classify_stale_machine_image_recovery(v_old);
  BEGIN PERFORM public.phase083_classify_stale_machine_image_recovery(v_recent);
  EXCEPTION WHEN SQLSTATE 'P0832' THEN v_denied:=true; END;
  IF NOT v_denied THEN RAISE EXCEPTION 'F083-DB-13 recent upload attempt was classified stale'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.media_assets WHERE id=v_old AND processing_status='failed' AND ingest_recovery_status='source_outcome_unknown') THEN RAISE EXCEPTION 'F083-DB-13 stale recovery state inaccurate'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.media_assets WHERE id=v_recent AND processing_status='queued' AND ingest_recovery_status='upload_pending') THEN RAISE EXCEPTION 'F083-DB-13 recent recovery state changed'; END IF;
  PERFORM public.phase083_retire_unassociated_machine_image(v_old);
  IF NOT EXISTS(SELECT 1 FROM public.media_assets WHERE id=v_old AND deleted_at IS NOT NULL) THEN RAISE EXCEPTION 'F083-DB-13 metadata retirement was not recorded'; END IF;
  RAISE NOTICE 'PASS F083-DB-13 stale reconciliation records unknown outcome and retirement only tombstones metadata';
END $$;
RESET ROLE;

-- Database and UI share a 200-active-image association/reorder ceiling.
SELECT machine_id FROM public.phase081_save_machine_dossier(NULL,NULL,jsonb_build_object(
 'catalog_number','P083-FINAL-LIMIT','category_id','00000000-0000-4000-8000-000000000201','condition','unknown','title','Gallery limit fixture','offerings','[]'::jsonb)) AS created \gset
SELECT set_config('f083final.limit_machine',:'machine_id',false);
CREATE TEMP TABLE f083_limit_assets(id uuid,hash text,position integer);
INSERT INTO f083_limit_assets SELECT gen_random_uuid(),repeat(md5('limit-'||g),2),g FROM generate_series(1,200) g;
INSERT INTO public.media_assets(id,storage_key,sha256,mime_type,byte_size,media_kind,review_status,is_public_approved,
  storage_bucket,original_filename,width_px,height_px,processing_status,variant_name,source_provenance,ingest_recovery_status)
SELECT id,format('%s/%s/%s.png',current_setting('f083final.limit_machine'),id,hash),hash,'image/png',1024,'image','draft',false,
  'media-originals','limit-'||position||'.png',320,240,'review','original',jsonb_build_object('entity_kind','machine','entity_id',current_setting('f083final.limit_machine'),'uploaded_by','00000000-0000-4000-8000-000000000101'),'ready'
FROM f083_limit_assets;
INSERT INTO public.machine_media(machine_id,media_id,sort_order,is_main,deleted_at)
SELECT current_setting('f083final.limit_machine')::uuid,id,position-1,false,NULL FROM f083_limit_assets;
SELECT pg_temp.phase083_final_fixture_image(current_setting('f083final.limit_machine')::uuid,'f083-over-limit-candidate') AS over_limit_image \gset
SELECT row_version AS limit_version FROM public.machines WHERE id=current_setting('f083final.limit_machine')::uuid \gset
SELECT set_config('f083final.over_limit_image',:'over_limit_image',false);
SELECT set_config('f083final.limit_version',:'limit_version',false);
DO $$
DECLARE v_denied boolean:=false; v_ids uuid[];
BEGIN
  BEGIN PERFORM public.phase083_attach_machine_image(current_setting('f083final.limit_machine')::uuid,current_setting('f083final.over_limit_image')::uuid,current_setting('f083final.limit_version')::bigint);
  EXCEPTION WHEN SQLSTATE '54000' THEN v_denied:=true; END;
  IF NOT v_denied THEN RAISE EXCEPTION 'F083-DB-14 201st gallery association was accepted'; END IF;
  SELECT array_agg(media_id ORDER BY sort_order) INTO v_ids FROM public.machine_media WHERE machine_id=current_setting('f083final.limit_machine')::uuid AND deleted_at IS NULL;
  PERFORM public.phase083_reorder_machine_gallery(current_setting('f083final.limit_machine')::uuid,v_ids,current_setting('f083final.limit_version')::bigint);
  v_denied:=false;
  BEGIN PERFORM public.phase083_reorder_machine_gallery(current_setting('f083final.limit_machine')::uuid,array(SELECT gen_random_uuid() FROM generate_series(1,201)),current_setting('f083final.limit_version')::bigint);
  EXCEPTION WHEN SQLSTATE '22023' THEN v_denied:=true; END;
  IF NOT v_denied THEN RAISE EXCEPTION 'F083-DB-14 201-item gallery order was accepted'; END IF;
  RAISE NOTICE 'PASS F083-DB-14 200 active associations and 200-item order accepted; 201st association/order rejected';
END $$;

-- Unassociated ready files for both lock-order outcomes in the two-session race runner.
SELECT machine_id FROM public.phase081_save_machine_dossier(NULL,NULL,jsonb_build_object(
 'catalog_number','P083-FINAL-RACE','category_id','00000000-0000-4000-8000-000000000201','condition','unknown','title','Gallery race fixture','offerings','[]'::jsonb)) AS created \gset
SELECT set_config('f083final.race_machine',:'machine_id',false);
SELECT pg_temp.phase083_final_fixture_image(current_setting('f083final.race_machine')::uuid,'f083-race-retire-first');
SELECT pg_temp.phase083_final_fixture_image(current_setting('f083final.race_machine')::uuid,'f083-race-attach-first');
RESET ROLE;
