-- Phase 08.6 local SQL/RLS/RPC acceptance. Storage is represented by the existing
-- minimal SQL compatibility stub; this is not Storage API or Auth API acceptance.
BEGIN;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE f uuid; v uuid; v_run_id uuid; duplicate uuid; v_definition_id uuid; v_candidate_id uuid; cmp jsonb; v_machine_version bigint; v_candidate_version bigint; v_status text; page jsonb; sha text:=repeat('d',64); asset uuid:='00000000-0000-4000-8000-000000000861'; owner_doc uuid; secret_asset uuid:='00000000-0000-4000-8000-000000000862'; secret_version uuid; secret_family uuid; secret_run uuid; secret_candidate uuid;
BEGIN
 SELECT family_id,version_id INTO f,v FROM public.phase085_register_library_document(
  jsonb_build_object('id',asset,'sha256',sha,'storage_key','document-library/'||asset||'/'||sha||'.pdf','mime_type','application/pdf','byte_size',600,'variant_name','original','original_filename','phase086-native-text.pdf','storage_bucket','machine-documents','media_kind','document'),
  jsonb_build_object('classification','technical_datasheet','document_language','en-GB','title_by_locale',jsonb_build_object('en-GB','Phase 08.6 Synthetic Datasheet'),'description_by_locale','{}'::jsonb,'access_classification','internal'),NULL);
 PERFORM public.phase085_set_library_ingest_status(asset,'processing','source_preserved');PERFORM public.phase085_set_library_ingest_status(asset,'review','ready');
 IF NOT EXISTS(SELECT 1 FROM public.phase085_library_document_object(v)) THEN RAISE EXCEPTION 'exact immutable document version is unavailable';END IF;
 v_run_id:=public.phase086_start_extraction(v,'pdfjs-native','6.5.438',jsonb_build_object('native_text_only',true));
 BEGIN duplicate:=public.phase086_start_extraction(v,'pdfjs-native','6.5.438','{}'::jsonb);RAISE EXCEPTION 'active duplicate was accepted';EXCEPTION WHEN unique_violation THEN NULL;END;
 IF NOT public.phase086_claim_extraction(v_run_id) OR public.phase086_claim_extraction(v_run_id) THEN RAISE EXCEPTION 'queued operation claim is not idempotent';END IF;
 page:=jsonb_build_array(jsonb_build_object('page',1,'text','Operating weight 1750 kg','lines',jsonb_build_array(jsonb_build_object('id','p1-l1','text','Operating weight 1750 kg','bbox',jsonb_build_object('x',72,'y',720,'width',140,'height',12)))));
 IF public.phase086_complete_extraction(v_run_id,page)->>'result_class'<>'native_text' THEN RAISE EXCEPTION 'native PDF text did not complete';END IF;
 IF (SELECT source_sha256 FROM public.document_extraction_runs WHERE id=v_run_id)<>sha THEN RAISE EXCEPTION 'source SHA-256 provenance was not preserved';END IF;
 IF (SELECT page_text FROM public.document_extracted_pages p WHERE p.run_id=v_run_id AND page_number=1)<>'Operating weight 1750 kg' THEN RAISE EXCEPTION 'page evidence was not persisted';END IF;
 v_definition_id:=public.phase082_save_specification_definition(NULL,'00000000-0000-4000-8000-000000000201','operating_weight','decimal','kg',false,true,1,ARRAY[]::text[],ARRAY['kg','t']::text[],0,10000,jsonb_build_array(jsonb_build_object('locale','bg-BG','label','Работна маса')));
 v_candidate_id:=public.phase086_create_specification_candidate(v_run_id,1,'p1-l1','Operating weight 1750 kg','Operating weight','1750','kg',v_definition_id,jsonb_build_object('decimal_value',1750),'kg','00000000-0000-4000-8000-000000000402','Exact model and configuration are documented in the selected source. Verify the match before applying.',true);
 cmp:=public.phase086_compare_specification_candidate(v_candidate_id);IF cmp->>'state'<>'missing' THEN RAISE EXCEPTION 'missing specification comparison failed: %',cmp;END IF;
 v_candidate_version:=public.phase086_review_specification_candidate(v_candidate_id,1,'confirm',NULL,NULL,false);
 SELECT row_version INTO v_machine_version FROM public.machines WHERE id='00000000-0000-4000-8000-000000000402';
 v_machine_version:=public.phase086_apply_specification_candidate(v_candidate_id,v_candidate_version,v_machine_version,false);
 IF NOT EXISTS(SELECT 1 FROM public.machine_specifications ms WHERE ms.machine_id='00000000-0000-4000-8000-000000000402' AND ms.definition_id=v_definition_id AND decimal_value=1750 AND value_unit='kg' AND raw_value='1750') THEN RAISE EXCEPTION 'candidate was not applied through typed specification validation';END IF;
 IF (SELECT status FROM public.technical_specification_candidates tc WHERE tc.id=v_candidate_id)<>'applied' OR NOT EXISTS(SELECT 1 FROM public.technical_specification_candidate_events ce WHERE ce.candidate_id=v_candidate_id AND event_type='applied') THEN RAISE EXCEPTION 'application decision history is missing';END IF;
 -- A scanned/image-only synthetic PDF result is explicitly classified without OCR.
 SELECT family_id,version_id INTO f,v FROM public.phase085_register_library_document(jsonb_build_object('id','00000000-0000-4000-8000-000000000863','sha256',repeat('e',64),'storage_key','document-library/00000000-0000-4000-8000-000000000863/'||repeat('e',64)||'.pdf','mime_type','application/pdf','byte_size',300,'variant_name','original','original_filename','phase086-no-text.pdf','storage_bucket','machine-documents','media_kind','document'),jsonb_build_object('classification','technical_datasheet','document_language','en-GB','title_by_locale',jsonb_build_object('en-GB','No native text'),'description_by_locale','{}'::jsonb,'access_classification','internal'),NULL);
 PERFORM public.phase085_set_library_ingest_status('00000000-0000-4000-8000-000000000863','processing','source_preserved');PERFORM public.phase085_set_library_ingest_status('00000000-0000-4000-8000-000000000863','review','ready');
 duplicate:=public.phase086_start_extraction(v,'pdfjs-native','6.5.438','{}'::jsonb);PERFORM public.phase086_claim_extraction(duplicate);
 IF public.phase086_complete_extraction(duplicate,jsonb_build_array(jsonb_build_object('page',1,'text','','lines','[]'::jsonb)))->>'result_class'<>'no_native_text' THEN RAISE EXCEPTION 'empty native text result was misclassified';END IF;
 -- Owner-only source is readable to Owner but hidden from Administrator and Editor.
 SELECT family_id,version_id INTO secret_family,secret_version FROM public.phase085_register_library_document(jsonb_build_object('id',secret_asset,'sha256',repeat('f',64),'storage_key','document-library/'||secret_asset||'/'||repeat('f',64)||'.pdf','mime_type','application/pdf','byte_size',100,'variant_name','original','original_filename','phase086-owner-only.pdf','storage_bucket','private-documents','media_kind','private_document'),jsonb_build_object('classification','technical_datasheet','document_language','en-GB','title_by_locale',jsonb_build_object('en-GB','Owner Only'),'description_by_locale','{}'::jsonb,'access_classification','owner_only'),NULL);
 PERFORM public.phase085_set_library_ingest_status(secret_asset,'processing','source_preserved');PERFORM public.phase085_set_library_ingest_status(secret_asset,'review','ready');
 v_run_id:=public.phase086_start_extraction(secret_version,'pdfjs-native','6.5.438','{}'::jsonb);PERFORM public.phase086_cancel_extraction(v_run_id);
 IF (SELECT status FROM public.document_extraction_runs WHERE id=v_run_id)<>'cancelled' THEN RAISE EXCEPTION 'queued cancellation failed';END IF;
 SELECT family_id,version_id INTO f,v FROM public.phase085_register_library_document(jsonb_build_object('id','00000000-0000-4000-8000-000000000864','sha256',repeat('1',64),'storage_key','document-library/00000000-0000-4000-8000-000000000864/'||repeat('1',64)||'.pdf','mime_type','application/pdf','byte_size',100,'variant_name','original','original_filename','phase086-failure.pdf','storage_bucket','machine-documents','media_kind','document'),jsonb_build_object('classification','technical_datasheet','document_language','en-GB','title_by_locale',jsonb_build_object('en-GB','Failure'),'description_by_locale','{}'::jsonb,'access_classification','internal'),NULL);
 PERFORM public.phase085_set_library_ingest_status('00000000-0000-4000-8000-000000000864','processing','source_preserved');PERFORM public.phase085_set_library_ingest_status('00000000-0000-4000-8000-000000000864','review','ready');
 v_run_id:=public.phase086_start_extraction(v,'pdfjs-native','6.5.438','{}'::jsonb);v_status:=public.phase086_fail_extraction(v_run_id,'unsupported_pdf');IF v_status<>'failed' THEN RAISE EXCEPTION 'failure state was not retained';END IF;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000102',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
DO $$DECLARE secret_version uuid:='00000000-0000-4000-8000-000000000862'; v_run_id uuid;BEGIN
 IF private.phase086_can_access_family((SELECT family_id FROM public.technical_document_versions WHERE id=secret_version)) THEN RAISE EXCEPTION 'Administrator read Owner-only source extraction';END IF;
 BEGIN v_run_id:=public.phase086_start_extraction(secret_version,'pdfjs-native','6.5.438','{}'::jsonb);RAISE EXCEPTION 'Administrator started Owner-only extraction';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 IF EXISTS(SELECT 1 FROM public.technical_specification_candidates c JOIN public.technical_document_families f ON f.id=c.document_family_id WHERE f.access_classification='owner_only') OR EXISTS(SELECT 1 FROM public.document_extracted_pages p JOIN public.document_extraction_runs r ON r.id=p.run_id JOIN public.technical_document_families f ON f.id=r.document_family_id WHERE f.access_classification='owner_only') THEN RAISE EXCEPTION 'Owner-only extracted evidence escaped RLS';END IF;
END $$;
RESET ROLE;
ROLLBACK;
