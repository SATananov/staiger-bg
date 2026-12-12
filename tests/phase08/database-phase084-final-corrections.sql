DO $$
DECLARE
  v_machine uuid; v_listing uuid; v_family uuid; v_old_version uuid; v_new_version uuid;
  v_int_a uuid; v_int_b uuid; v_pub uuid; v_asset uuid; v_row bigint; v_count integer; v_id uuid;
  v_ids uuid[]; v_model text; v_manufacturer uuid; v_title jsonb; v_after bigint;
  c_manufacturer constant uuid := '00000000-0000-4000-8000-000000000840';
BEGIN
  SELECT id INTO v_machine FROM public.machines WHERE catalog_number='P081-ADMIN-001';
  SELECT id INTO v_listing FROM public.listings WHERE machine_id=v_machine AND kind='sale' AND deleted_at IS NULL LIMIT 1;
  SELECT family_id,id INTO v_family,v_old_version FROM public.technical_document_versions WHERE media_asset_id='00000000-0000-4000-8000-000000000841';
  IF v_machine IS NULL OR v_listing IS NULL OR v_family IS NULL THEN RAISE EXCEPTION 'Phase 08.4 acceptance fixtures missing'; END IF;
  INSERT INTO public.manufacturers(id,slug,name) VALUES(c_manufacturer,'f084-correction-fixture','F084 Synthetic') ON CONFLICT(id) DO NOTHING;
  UPDATE public.technical_document_families SET manufacturer_id=c_manufacturer,applicable_model='Synthetic Model' WHERE id=v_family;

  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
  SET LOCAL ROLE authenticated;
  SELECT row_version INTO v_row FROM public.machines WHERE id=v_machine;
  PERFORM public.phase084_update_document_metadata(v_machine,v_family,v_row,
    jsonb_build_object('description_by_locale',jsonb_build_object('bg-BG','Patched while preserving omitted values')));
  SELECT manufacturer_id,applicable_model,title_by_locale INTO v_manufacturer,v_model,v_title FROM public.technical_document_families WHERE id=v_family;
  IF v_manufacturer<>c_manufacturer OR v_model<>'Synthetic Model' OR v_title->>'bg-BG'<>'Ръководство' THEN RAISE EXCEPTION 'F084-01 omitted metadata was not preserved'; END IF;
  SELECT row_version INTO v_row FROM public.machines WHERE id=v_machine;
  PERFORM public.phase084_update_document_metadata(v_machine,v_family,v_row,jsonb_build_object('manufacturer_id',NULL,'applicable_model',''));
  IF EXISTS(SELECT 1 FROM public.technical_document_families WHERE id=v_family AND (manufacturer_id IS NOT NULL OR applicable_model IS NOT NULL)) THEN RAISE EXCEPTION 'F084-01 explicit clear was not applied'; END IF;

  -- Register two internal documents, associate them as Editor-manageable, and keep the Owner-only fixture between them.
  FOREACH v_asset IN ARRAY ARRAY['00000000-0000-4000-8000-000000000842'::uuid,'00000000-0000-4000-8000-000000000843'::uuid] LOOP
    SELECT version_id INTO v_new_version FROM public.phase084_register_document_asset(v_machine,
      jsonb_build_object('id',v_asset,'sha256',repeat(CASE WHEN v_asset::text LIKE '%842' THEN 'b' ELSE 'c' END,64),
        'storage_key',v_machine||'/'||v_asset||'/'||repeat(CASE WHEN v_asset::text LIKE '%842' THEN 'b' ELSE 'c' END,64)||'.pdf',
        'mime_type','application/pdf','byte_size',1024,'variant_name','original','original_filename','internal.pdf',
        'storage_bucket','machine-documents','media_kind','document'),
      jsonb_build_object('classification','operating_manual','document_language','bg-BG','title_by_locale',jsonb_build_object('bg-BG','Internal fixture'),
        'description_by_locale','{}'::jsonb,'access_classification','internal'),NULL);
    PERFORM public.phase084_set_document_ingest_status(v_asset,'processing','source_preserved');
    PERFORM public.phase084_set_document_ingest_status(v_asset,'review','ready');
    SELECT row_version INTO v_row FROM public.machines WHERE id=v_machine;
    PERFORM public.phase084_attach_machine_document(v_machine,v_new_version,v_row,true);
  END LOOP;
  SELECT array_agg((d.document->>'version_id')::uuid ORDER BY d.document->>'original_filename') INTO v_ids
    FROM public.phase084_machine_documents(v_machine) d(document) WHERE d.document->>'access_classification'='internal';
  IF cardinality(v_ids)<>2 THEN RAISE EXCEPTION 'F084-02 internal fixture coverage missing'; END IF;
  SELECT row_version INTO v_row FROM public.machines WHERE id=v_machine;
  PERFORM public.phase084_reorder_machine_documents(v_machine,ARRAY[v_ids[2],v_old_version,v_ids[1]],v_row);
  -- Administrator and Editor order only their authorized subset. The Owner-only document keeps its middle slot.
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000102',false);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal2"}',false);
  SELECT row_version INTO v_row FROM public.machines WHERE id=v_machine;
  PERFORM public.phase084_reorder_machine_documents(v_machine,ARRAY[v_ids[1],v_ids[2]],v_row);
  IF (SELECT sort_order FROM public.machine_documents WHERE document_version_id=v_old_version)<>1 THEN RAISE EXCEPTION 'F084-02 Administrator changed hidden Owner-only position'; END IF;
  RESET ROLE;
  -- The historical acceptance fixture leaves this draft approved; restore a synthetic draft review state for the Editor mutation boundary.
  UPDATE public.machines SET review_status='draft' WHERE id=v_machine AND publication_status='draft';
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000103',false);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000103","role":"authenticated","aal":"aal2"}',false);
  SET LOCAL ROLE authenticated;
  SELECT row_version INTO v_row FROM public.machines WHERE id=v_machine;
  PERFORM public.phase084_reorder_machine_documents(v_machine,ARRAY[v_ids[2],v_ids[1]],v_row);
  IF (SELECT sort_order FROM public.machine_documents WHERE document_version_id=v_old_version)<>1 THEN RAISE EXCEPTION 'F084-02 Editor changed hidden Owner-only position'; END IF;
  -- Editor cannot create a public-intended family.
  BEGIN
    PERFORM * FROM public.phase084_register_document_asset(v_machine,
      jsonb_build_object('id','00000000-0000-4000-8000-000000000845','sha256',repeat('d',64),'storage_key',v_machine||'/00000000-0000-4000-8000-000000000845/'||repeat('d',64)||'.pdf',
        'mime_type','application/pdf','byte_size',1024,'variant_name','original','original_filename','forbidden.pdf','storage_bucket','machine-documents','media_kind','document'),
      jsonb_build_object('classification','operating_manual','document_language','bg-BG','title_by_locale',jsonb_build_object('bg-BG','Denied fixture'),
        'description_by_locale','{}'::jsonb,'access_classification','public_intended'),NULL);
    RAISE EXCEPTION 'F084-04 Editor public-intended creation unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RESET ROLE;

  -- Owner may choose public_intended, but no upload action approves it or exposes it through listing RLS.
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
  SET LOCAL ROLE authenticated;
  v_asset:='00000000-0000-4000-8000-000000000846';
  SELECT family_id,version_id INTO v_pub,v_new_version FROM public.phase084_register_document_asset(v_machine,
      jsonb_build_object('id',v_asset,'sha256',repeat('f',64),'storage_key',v_machine||'/'||v_asset||'/'||repeat('f',64)||'.pdf',
        'mime_type','application/pdf','byte_size',1024,'variant_name','original','original_filename','public-intended.pdf',
        'storage_bucket','machine-documents','media_kind','document'),
      jsonb_build_object('classification','operating_manual','document_language','bg-BG','title_by_locale',jsonb_build_object('bg-BG','Not yet public'),
        'description_by_locale','{}'::jsonb,'access_classification','public_intended'),NULL);
  PERFORM public.phase084_set_document_ingest_status(v_asset,'processing','source_preserved');
  PERFORM public.phase084_set_document_ingest_status(v_asset,'review','ready');
  SELECT row_version INTO v_row FROM public.machines WHERE id=v_machine;
  PERFORM public.phase084_attach_listing_document(v_machine,v_listing,v_new_version,v_row);
  IF NOT EXISTS(SELECT 1 FROM public.media_assets WHERE id=v_asset AND storage_bucket='machine-documents'
    AND media_kind='document' AND is_public_approved=false AND review_status='draft' AND ingest_recovery_status='ready') THEN
    RAISE EXCEPTION 'F084-04 public_intended upload was approved or stored inconsistently'; END IF;
  SELECT row_version INTO v_row FROM public.machines WHERE id=v_machine;
  PERFORM public.phase084_update_document_metadata(v_machine,v_pub,v_row,
    jsonb_build_object('description_by_locale',jsonb_build_object('bg-BG','Offering-only metadata patch')));
  SELECT row_version INTO v_after FROM public.machines WHERE id=v_machine;
  IF v_after<=v_row THEN RAISE EXCEPTION 'F084-04 offering-only metadata edit did not advance aggregate dossier version'; END IF;
  v_row:=v_after;
  BEGIN
    PERFORM public.phase084_update_document_metadata(v_machine,v_pub,v_row,jsonb_build_object('access_classification','internal'));
    RAISE EXCEPTION 'F084-04 visibility transition unexpectedly succeeded';
  EXCEPTION WHEN SQLSTATE 'P0844' THEN NULL; END;
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub','',false);
  PERFORM set_config('request.jwt.claims','{"role":"anon","aal":"aal1"}',false);
  SET LOCAL ROLE anon;
  SELECT count(*) INTO v_count FROM public.listing_documents WHERE listing_id=v_listing AND media_id=v_asset;
  IF v_count<>0 THEN RAISE EXCEPTION 'F084-04 unapproved public_intended association leaked to anon'; END IF;
  RESET ROLE;

  -- Failed new version is retired independently; the previously associated version remains intact.
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
  SET LOCAL ROLE authenticated;
  v_asset:='00000000-0000-4000-8000-000000000844';
  SELECT version_id INTO v_new_version FROM public.phase084_register_document_asset(v_machine,
      jsonb_build_object('id',v_asset,'sha256',repeat('e',64),'storage_key',v_machine||'/'||v_asset||'/'||repeat('e',64)||'.pdf',
        'mime_type','application/pdf','byte_size',1024,'variant_name','original','original_filename','failed-revision.pdf',
        'storage_bucket','private-documents','media_kind','private_document'),
      jsonb_build_object('version_label','failed revision'),v_family);
  PERFORM public.phase084_set_document_ingest_status(v_asset,'failed','source_outcome_unknown');
  PERFORM public.phase084_retire_incomplete_document(v_asset);
  IF NOT EXISTS(SELECT 1 FROM public.media_assets WHERE id=v_asset AND deleted_at IS NOT NULL AND storage_key IS NOT NULL)
    OR NOT EXISTS(SELECT 1 FROM public.media_assets WHERE id='00000000-0000-4000-8000-000000000841' AND deleted_at IS NULL)
    OR NOT EXISTS(SELECT 1 FROM public.machine_documents WHERE document_version_id=v_old_version AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'F084-03 version-scoped retirement damaged prior version or association'; END IF;
  RESET ROLE;
END $$;
SELECT 'PASS F084-01 omitted metadata preservation and explicit nullable clearing' AS result;
SELECT 'PASS F084-02 Owner/Admin/Editor authorized ordering preserves Owner-only position' AS result;
SELECT 'PASS F084-03 failed version retirement leaves earlier active version and bytes metadata intact' AS result;
SELECT 'PASS F084-04 public_intended is Owner-selected, private and unapproved; offering-only metadata advances the aggregate; transitions are rejected and anon listing references remain hidden' AS result;