-- Focused F086 correction SQL acceptance. Run only on a fresh synthetic full-chain database.
-- Storage is the minimal compatibility stub; this is actual PostgreSQL, not Storage/Auth API acceptance.
\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE f uuid; v uuid; f2 uuid; v2 uuid; run_id uuid; fail_run uuid; asset uuid:='00000000-0000-4000-8000-000000000881'; fail_asset uuid:='00000000-0000-4000-8000-000000000882'; sha text:=repeat('a',64); page jsonb;
BEGIN
 SELECT family_id,version_id INTO f,v FROM public.phase085_register_library_document(
  jsonb_build_object('id',asset,'sha256',sha,'storage_key','document-library/'||asset||'/'||sha||'.pdf','mime_type','application/pdf','byte_size',600,'variant_name','original','original_filename','f086-correction.pdf','storage_bucket','machine-documents','media_kind','document'),
  jsonb_build_object('classification','technical_datasheet','document_language','en-GB','title_by_locale',jsonb_build_object('en-GB','F086 correction synthetic'),'description_by_locale','{}'::jsonb,'access_classification','internal'),NULL);
 PERFORM public.phase085_set_library_ingest_status(asset,'processing','source_preserved');PERFORM public.phase085_set_library_ingest_status(asset,'review','ready');
 run_id:=public.phase086_start_extraction(v,'pdfjs-native','6.5.438','{}'::jsonb);PERFORM public.phase086_claim_extraction(run_id);
 page:=jsonb_build_array(jsonb_build_object('page',1,'text','Operating weight 1750 kg','lines',jsonb_build_array(jsonb_build_object('id','p1-l1','text','Operating weight 1750 kg','bbox',jsonb_build_object('x',72,'y',720,'width',140,'height',12)))));
 BEGIN PERFORM public.phase086_complete_extraction(run_id,page);RAISE EXCEPTION 'authenticated direct result write succeeded';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM public.phase086_fail_extraction(run_id,'processing_failed');RAISE EXCEPTION 'authenticated direct failure write succeeded';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM public.phase086_complete_extraction(run_id,jsonb_build_array(jsonb_build_object('page',1,'text','x','lines',jsonb_build_array(jsonb_build_object('id','bad','text','x','bbox',jsonb_build_object('x','NaN','y',0,'width',1,'height',1))))));RAISE EXCEPTION 'malformed evidence payload accepted';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 SELECT family_id,version_id INTO f2,v2 FROM public.phase085_register_library_document(jsonb_build_object('id',fail_asset,'sha256',repeat('b',64),'storage_key','document-library/'||fail_asset||'/'||repeat('b',64)||'.pdf','mime_type','application/pdf','byte_size',400,'variant_name','original','original_filename','f086-failure.pdf','storage_bucket','machine-documents','media_kind','document'),jsonb_build_object('classification','technical_datasheet','document_language','en-GB','title_by_locale',jsonb_build_object('en-GB','F086 failure'),'description_by_locale','{}'::jsonb,'access_classification','internal'),NULL);
 PERFORM public.phase085_set_library_ingest_status(fail_asset,'processing','source_preserved');PERFORM public.phase085_set_library_ingest_status(fail_asset,'review','ready');
 fail_run:=public.phase086_start_extraction(v2,'pdfjs-native','6.5.438','{}'::jsonb);PERFORM public.phase086_claim_extraction(fail_run);
 PERFORM set_config('test.f086.run_id',run_id::text,true);PERFORM set_config('test.f086.fail_run_id',fail_run::text,true);PERFORM set_config('test.f086.version_id',v::text,true);
 RAISE NOTICE 'PASS F086-01 authenticated result-write denial, immutable run queue and source binding retained';
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"service_role","aal":"aal2"}',true);
SET LOCAL ROLE service_role;
DO $$DECLARE r uuid:=current_setting('test.f086.run_id')::uuid;f uuid:=current_setting('test.f086.fail_run_id')::uuid;result jsonb;BEGIN
 BEGIN PERFORM public.phase086_complete_extraction(r,jsonb_build_array(jsonb_build_object('page',1,'text','x','lines',jsonb_build_array(jsonb_build_object('id','bad','text','x','bbox',jsonb_build_object('x','NaN','y',0,'width',1,'height',1))))));RAISE EXCEPTION 'malformed service evidence accepted';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
 result:=public.phase086_complete_extraction(r,jsonb_build_array(jsonb_build_object('page',1,'text','Operating weight 1750 kg','lines',jsonb_build_array(jsonb_build_object('id','p1-l1','text','Operating weight 1750 kg','bbox',jsonb_build_object('x',72,'y',720,'width',140,'height',12))))));
 IF result->>'status'<>'completed' THEN RAISE EXCEPTION 'trusted evidence persistence failed';END IF;
 IF public.phase086_fail_extraction(f,'unsupported_pdf')<>'failed' THEN RAISE EXCEPTION 'trusted failure result was not persisted';END IF;
 RAISE NOTICE 'PASS F086-01 service-role result writes reject malformed evidence and persist completion/failure';
END $$;
RESET ROLE;
DO $$DECLARE r uuid:=current_setting('test.f086.run_id')::uuid;f uuid:=current_setting('test.f086.fail_run_id')::uuid;BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.document_extracted_pages WHERE run_id=r AND page_text='Operating weight 1750 kg') THEN RAISE EXCEPTION 'trusted page evidence missing';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.document_extraction_events WHERE run_id=r AND event_type='completed' AND details->>'processor'='trusted_server' AND actor_id='00000000-0000-4000-8000-000000000101') THEN RAISE EXCEPTION 'trusted processor provenance or initiating actor event missing';END IF;
 IF (SELECT status FROM public.document_extraction_runs WHERE id=f)<>'failed' THEN RAISE EXCEPTION 'trusted failure state missing';END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE run_id uuid:=current_setting('test.f086.run_id')::uuid; v_machine_id uuid:='00000000-0000-4000-8000-000000000402'; def uuid; v_family_id uuid; family_ver bigint; c_valid uuid; c_bad uuid; c_conflict uuid; c_stale uuid; ver bigint; machine_ver bigint; before_ver bigint; result_ver bigint; current_machine public.machines%ROWTYPE;
BEGIN
 def:=public.phase082_save_specification_definition(NULL,'00000000-0000-4000-8000-000000000201','f086_weight','decimal','kg',false,true,1,ARRAY[]::text[],ARRAY['kg','t']::text[],0,10000,jsonb_build_array(jsonb_build_object('locale','bg-BG','label','Маса F086'))); SELECT document_family_id INTO v_family_id FROM public.document_extraction_runs WHERE id=run_id;
 SELECT row_version INTO family_ver FROM public.technical_document_families WHERE id=v_family_id;
 PERFORM public.phase085_update_document_family(v_family_id,family_ver,'{}'::jsonb,ARRAY['00000000-0000-4000-8000-000000000202']::uuid[]);
 BEGIN PERFORM public.phase086_create_specification_candidate(run_id,1,'p1-l1','Operating weight 1750 kg','Operating weight','1750','kg',def,jsonb_build_object('decimal_value',1750),'kg',v_machine_id,'Wrong category applicability is deliberately tested. Human review required.',true);RAISE EXCEPTION 'category-incompatible candidate accepted';EXCEPTION WHEN check_violation THEN NULL;END;
 SELECT row_version INTO family_ver FROM public.technical_document_families WHERE id=v_family_id;
 PERFORM public.phase085_update_document_family(v_family_id,family_ver,'{}'::jsonb,ARRAY['00000000-0000-4000-8000-000000000201']::uuid[]);
 SELECT row_version INTO family_ver FROM public.technical_document_families WHERE id=v_family_id;
 PERFORM public.phase085_update_document_family(v_family_id,family_ver,jsonb_build_object('applicable_model','MODEL-NOT-ON-MACHINE'),NULL);
 BEGIN PERFORM public.phase086_create_specification_candidate(run_id,1,'p1-l1','Operating weight 1750 kg','Operating weight','1750','kg',def,jsonb_build_object('decimal_value',1750),'kg',v_machine_id,'Wrong model applicability is deliberately tested. Human review required.',true);RAISE EXCEPTION 'model-incompatible candidate accepted';EXCEPTION WHEN check_violation THEN NULL;END;
 SELECT row_version INTO family_ver FROM public.technical_document_families WHERE id=v_family_id;
 PERFORM public.phase085_update_document_family(v_family_id,family_ver,jsonb_build_object('applicable_model',''),NULL);
 SELECT row_version INTO before_ver FROM public.machines WHERE id=v_machine_id;
 c_bad:=public.phase086_create_specification_candidate(run_id,1,'p1-l1','Operating weight 1750 kg','Operating weight','1750','kg',def,jsonb_build_object('decimal_value','n/a'),'kg',v_machine_id,'Source and exact model were checked against this configuration. Human review required.',true);
 IF (SELECT validation_state FROM public.technical_specification_candidates WHERE id=c_bad)<>'unresolved' THEN RAISE EXCEPTION 'invalid typed candidate was not left unresolved';END IF;
 BEGIN PERFORM public.phase086_review_specification_candidate(c_bad,1,'confirm',NULL,NULL,false);RAISE EXCEPTION 'unresolved candidate was confirmed';EXCEPTION WHEN check_violation THEN NULL;END;
 ver:=public.phase086_review_specification_candidate(c_bad,1,'correct',jsonb_build_object('decimal_value',1750,'value_unit','kg'),'Verified against source line and machine configuration.',false);
 IF (SELECT validation_state FROM public.technical_specification_candidates WHERE id=c_bad)<>'valid' THEN RAISE EXCEPTION 'corrected typed proposal did not validate';END IF;
 SELECT row_version INTO machine_ver FROM public.machines WHERE id=v_machine_id;
 result_ver:=public.phase086_apply_specification_candidate(c_bad,ver,machine_ver,false);
 IF result_ver<=machine_ver OR (SELECT row_version FROM public.machines WHERE id=v_machine_id)<=before_ver THEN RAISE EXCEPTION 'validated candidate did not apply transactionally';END IF;
 IF (SELECT extraction_method FROM public.technical_specification_candidates WHERE id=c_bad)<>'human_selected_native_pdf_text' OR (SELECT confidence FROM public.technical_specification_candidates WHERE id=c_bad) IS NOT NULL THEN RAISE EXCEPTION 'human proposal was represented as engine-generated candidate confidence';END IF;
 RAISE NOTICE 'PASS F086-03 invalid typed values remain unresolved; corrected proposal uses Phase 08.2 validator; provenance separates human selection';
 c_conflict:=public.phase086_create_specification_candidate(run_id,1,'p1-l1','Operating weight 1750 kg','Operating weight','1750','kg',def,jsonb_build_object('decimal_value',1800),'kg',v_machine_id,'Source applies to the selected configuration. Human review required.',true);
 BEGIN PERFORM public.phase086_review_specification_candidate(c_conflict,1,'confirm',NULL,NULL,false);RAISE EXCEPTION 'conflicting value confirmed without acknowledgement';EXCEPTION WHEN check_violation THEN NULL;END;
 ver:=public.phase086_review_specification_candidate(c_conflict,1,'confirm',NULL,NULL,true);
 SELECT row_version INTO machine_ver FROM public.machines WHERE id=v_machine_id;
 result_ver:=public.phase086_apply_specification_candidate(c_conflict,ver,machine_ver,false);
 IF NOT EXISTS(SELECT 1 FROM public.machine_specifications ms WHERE ms.machine_id=v_machine_id AND ms.definition_id=def AND ms.decimal_value=1800) THEN RAISE EXCEPTION 'acknowledged conflict was not applied';END IF;
 RAISE NOTICE 'PASS F086-02 conflict acknowledgement binds to reviewed proposal and current machine state';
 c_stale:=public.phase086_create_specification_candidate(run_id,1,'p1-l1','Operating weight 1750 kg','Operating weight','1750','kg',def,jsonb_build_object('decimal_value',1750),'kg',v_machine_id,'Source applies to the selected configuration. Human review required.',true);
 ver:=public.phase086_review_specification_candidate(c_stale,1,'confirm',NULL,NULL,true);
 SELECT * INTO current_machine FROM public.machines WHERE id=v_machine_id;
 PERFORM public.phase081_save_machine_dossier(v_machine_id,current_machine.row_version,jsonb_build_object('catalog_number',current_machine.catalog_number,'category_id',current_machine.category_id,'condition',current_machine.condition,'title','Changed after human review','serial_action','unchanged','offerings','[]'::jsonb));
 SELECT row_version INTO machine_ver FROM public.machines WHERE id=v_machine_id;
 BEGIN PERFORM public.phase086_apply_specification_candidate(c_stale,ver,machine_ver,false);RAISE EXCEPTION 'candidate applied after machine changed post-review';EXCEPTION WHEN serialization_failure THEN NULL;END;
 RAISE NOTICE 'PASS F086-02 post-review machine version change requires renewed review';
END $$;
ROLLBACK;





