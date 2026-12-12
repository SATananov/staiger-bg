-- Synthetic setup for database-phase083-gallery-race.ps1; requires one accepted gallery test run.
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
DO $$
DECLARE v_machine uuid; v_root uuid:=gen_random_uuid(); v_thumb uuid:=gen_random_uuid(); v_hash text:=repeat(md5('concurrency-root'),2); v_thumb_hash text:=repeat(md5('concurrency-thumb'),2); v_version bigint;
BEGIN
 SELECT id,row_version INTO v_machine,v_version FROM public.machines WHERE catalog_number='P083-OWNER-GALLERY' AND publication_status='draft';
 IF v_machine IS NULL THEN RAISE EXCEPTION 'synthetic Owner gallery machine missing'; END IF;
 PERFORM public.phase083_register_machine_image(v_machine,jsonb_build_object('id',v_root,'media_kind','image','variant_name','original','storage_bucket','media-originals','storage_key',v_machine||'/'||v_root||'/'||v_hash||'.png','sha256',v_hash,'mime_type','image/png','byte_size',1024,'original_filename','race.png','width_px',320,'height_px',240,'source_provenance',jsonb_build_object('entity_kind','machine','entity_id',v_machine,'uploaded_by',auth.uid())));
 PERFORM public.phase083_set_machine_image_processing_status(v_root,'processing');
 PERFORM public.phase083_set_machine_image_recovery_status(v_root,'source_preserved');
 PERFORM public.phase083_set_machine_image_processing_status(v_root,'review');
 PERFORM public.phase083_register_machine_image(v_machine,jsonb_build_object('id',v_thumb,'original_asset_id',v_root,'media_kind','image','variant_name','thumbnail','storage_bucket','machine-images','storage_key',format('%s/%s/%s/thumbnail-%s.webp',v_machine,v_root,v_thumb,v_thumb_hash),'sha256',v_thumb_hash,'mime_type','image/webp','byte_size',128,'original_filename','race-thumbnail.webp','width_px',160,'height_px',120,'source_provenance',jsonb_build_object('entity_kind','machine','entity_id',v_machine,'uploaded_by',auth.uid())));
 PERFORM public.phase083_set_machine_image_processing_status(v_thumb,'processing');
 PERFORM public.phase083_set_machine_image_processing_status(v_thumb,'review');
 PERFORM public.phase083_set_machine_image_recovery_status(v_root,'ready');
 PERFORM public.phase083_attach_machine_image(v_machine,v_root,v_version);
END $$;
RESET ROLE;
