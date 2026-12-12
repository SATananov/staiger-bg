-- Synthetic SQL/RLS/RPC acceptance. PDF bytes and Storage API are not exercised here.
DO $$
DECLARE v_machine uuid; v_listing uuid; v_asset uuid:='00000000-0000-4000-8000-000000000841'; v_family uuid; v_version uuid; v_rows integer;
BEGIN
  SELECT id INTO v_machine FROM public.machines WHERE catalog_number='P081-ADMIN-001';
  IF v_machine IS NULL THEN RAISE EXCEPTION 'Phase 08.1 draft machine fixture missing'; END IF;
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
  SET LOCAL ROLE authenticated;
  SELECT family_id,version_id INTO v_family,v_version FROM public.phase084_register_document_asset(v_machine,
    jsonb_build_object('id',v_asset,'sha256',repeat('a',64),'storage_key',v_machine||'/'||v_asset||'/'||repeat('a',64)||'.pdf',
      'mime_type','application/pdf','byte_size',1024,'variant_name','original','original_filename','manual.pdf',
      'storage_bucket','private-documents','media_kind','private_document'),
    jsonb_build_object('classification','operating_manual','document_language','bg-BG','title_by_locale',jsonb_build_object('bg-BG','Ръководство'),
      'description_by_locale','{}'::jsonb,'access_classification','owner_only','version_label','Rev A'),NULL);
  PERFORM public.phase084_set_document_ingest_status(v_asset,'processing','source_preserved');
  PERFORM public.phase084_set_document_ingest_status(v_asset,'review','ready');
  PERFORM public.phase084_attach_machine_document(v_machine,v_version,(SELECT row_version FROM public.machines WHERE id=v_machine),false);
  IF (SELECT row_version FROM public.machines WHERE id=v_machine)<2 THEN RAISE EXCEPTION 'machine aggregate version did not advance'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.phase084_machine_documents(v_machine) AS d(document) WHERE d.document->>'family_id'=v_family::text) THEN RAISE EXCEPTION 'Owner cannot read own document association'; END IF;
  SELECT id INTO v_listing FROM public.listings WHERE machine_id=v_machine AND kind='sale' LIMIT 1;
  IF v_listing IS NULL THEN RAISE EXCEPTION 'draft sale offering fixture missing'; END IF;
  PERFORM public.phase084_attach_listing_document(v_machine,v_listing,v_version,(SELECT row_version FROM public.machines WHERE id=v_machine));
  IF NOT EXISTS(SELECT 1 FROM public.listing_documents WHERE listing_id=v_listing AND media_id=v_asset) THEN RAISE EXCEPTION 'Owner could not attach shared document version to offering'; END IF;
  IF (SELECT count(*) FROM public.phase084_authorized_listing_document_object(v_machine,v_listing,v_version))<>1 THEN RAISE EXCEPTION 'Owner could not resolve private offering PDF'; END IF;
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000103',false);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000103","role":"authenticated","aal":"aal2"}',false);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO v_rows FROM public.technical_document_families WHERE id=v_family;
  IF v_rows<>0 THEN RAISE EXCEPTION 'Editor read Owner-only family metadata'; END IF;
  SELECT count(*) INTO v_rows FROM public.machine_documents WHERE document_family_id=v_family;
  IF v_rows<>0 THEN RAISE EXCEPTION 'Editor read Owner-only machine-document association'; END IF;
  SELECT count(*) INTO v_rows FROM public.media_assets WHERE id=v_asset;
  IF v_rows<>0 THEN RAISE EXCEPTION 'Editor read Owner-only media metadata'; END IF;
  SELECT count(*) INTO v_rows FROM public.listing_documents WHERE media_id=v_asset;
  IF v_rows<>0 THEN RAISE EXCEPTION 'Editor read Owner-only offering association'; END IF;
  BEGIN
    PERFORM * FROM public.phase084_authorized_document_object(v_machine,v_version);
    RAISE EXCEPTION 'Editor download unexpectedly authorized';
  EXCEPTION WHEN insufficient_privilege OR no_data_found THEN NULL; END;
  BEGIN
    PERFORM * FROM public.phase084_authorized_listing_document_object(v_machine,v_listing,v_version);
    RAISE EXCEPTION 'Editor offering download unexpectedly authorized';
  EXCEPTION WHEN insufficient_privilege OR no_data_found THEN NULL; END;
  BEGIN
    PERFORM * FROM public.phase084_machine_document_recoveries(v_machine);
    RAISE EXCEPTION 'Editor recovery listing unexpectedly authorized';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal1"}',false);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO v_rows FROM public.technical_document_families WHERE id=v_family;
  IF v_rows<>0 THEN RAISE EXCEPTION 'Owner read Owner-only family at AAL1'; END IF;
  SELECT count(*) INTO v_rows FROM public.media_assets WHERE id=v_asset;
  IF v_rows<>0 THEN RAISE EXCEPTION 'Owner read Owner-only media at AAL1'; END IF;
  RESET ROLE;
END $$;

DO $$
DECLARE v_legacy integer; v_mapped integer;
BEGIN
  SELECT count(*) INTO v_legacy FROM public.media_assets WHERE id IN ('00000000-0000-4000-8000-000000000848','00000000-0000-4000-8000-000000000849');
  SELECT count(DISTINCT media_asset_id) INTO v_mapped FROM public.technical_document_versions WHERE media_asset_id IN ('00000000-0000-4000-8000-000000000848','00000000-0000-4000-8000-000000000849');
  IF v_legacy<>2 OR v_mapped<>2 THEN RAISE EXCEPTION 'Legacy document assets were not mapped one-to-one'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.technical_document_families f JOIN public.technical_document_versions v ON v.family_id=f.id
      WHERE v.media_asset_id='00000000-0000-4000-8000-000000000849' AND f.access_classification='owner_only') THEN
    RAISE EXCEPTION 'Legacy private documents lost Owner-only classification'; END IF;
END $$;

SELECT 'PASS PH084-DB-01 register, durable status, machine and offering associations, and aggregate dossier version' AS result;
SELECT 'PASS PH084-DB-02 Owner-only family, machine/offering associations, media metadata and download authorization isolation' AS result;
SELECT 'PASS PH084-DB-03 existing document assets mapped without collapsing family identity' AS result;
SELECT 'PASS PH084-DB-04 Editor recovery denial and Owner AAL1 document read denial' AS result;
