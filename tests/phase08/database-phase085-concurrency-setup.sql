BEGIN;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
DO $$DECLARE f uuid;a uuid:='00000000-0000-4000-8000-000000000861';sha text:=repeat('1',64);BEGIN
 SELECT family_id INTO f FROM public.phase085_register_library_document(jsonb_build_object('id',a,'sha256',sha,'storage_key','document-library/'||a||'/'||sha||'.pdf','mime_type','application/pdf','byte_size',600,'variant_name','original','original_filename','concurrent-edits.pdf','storage_bucket','machine-documents','media_kind','document'),jsonb_build_object('classification','technical_datasheet','document_language','bg-BG','title_by_locale',jsonb_build_object('bg-BG','Concurrency Seed'),'description_by_locale','{}'::jsonb,'access_classification','internal','version_label','Seed'),NULL);
 PERFORM public.phase085_set_library_ingest_status(a,'processing','source_preserved');PERFORM public.phase085_set_library_ingest_status(a,'review','ready');
END $$;
RESET ROLE;
COMMIT;
