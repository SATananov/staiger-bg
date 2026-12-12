\set ON_ERROR_STOP on
BEGIN;
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  v_machine uuid;
  v_version bigint;
  v_initial_version bigint;
  v_before jsonb;
  v_after jsonb;
  v_serial_before text;
  v_serial_after text;
  v_spec integer;
  v_raw text;
  v_unit text;
  v_definition_change_denied boolean := false;
BEGIN
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',true);

  SELECT id,row_version INTO v_machine,v_version
    FROM public.machines WHERE catalog_number='P081-CORR-PROTECTED' AND publication_status='draft' AND deleted_at IS NULL;
  IF v_machine IS NULL THEN RAISE EXCEPTION 'CORR-DB-09 spec-preservation fixture is unavailable'; END IF;
  v_initial_version:=v_version;
  IF EXISTS(SELECT 1 FROM public.machine_specifications WHERE machine_id=v_machine) THEN
    RAISE EXCEPTION 'CORR-DB-09 spec-preservation fixture is not clean';
  END IF;
  SELECT jsonb_build_object('catalog_number',m.catalog_number,'category_id',m.category_id,
      'manufacturer_id',m.manufacturer_id,'model',m.model,'identity_state',m.identity_state,'condition',m.condition,
      'sale_amount',l.amount,'sale_currency',l.currency,'sale_price_mode',l.price_mode,'sale_price_unit',l.price_unit,
      'sale_vat_included',l.vat_included,'sale_status',l.sale_status,'sale_review_status',l.review_status,
      'sale_publication_status',l.publication_status)
    INTO v_before FROM public.machines m JOIN public.listings l ON l.machine_id=m.id AND l.kind='sale'
    WHERE m.id=v_machine;
  IF v_before IS NULL THEN RAISE EXCEPTION 'CORR-DB-09 commercial preservation fixture is unavailable'; END IF;
  v_serial_before:=public.phase081_machine_serial(v_machine);
  IF v_serial_before IS NULL THEN RAISE EXCEPTION 'CORR-DB-09 confidential serial fixture is unavailable'; END IF;

  PERFORM * FROM public.phase082_save_machine_specifications(v_machine,v_version,
    jsonb_build_array(jsonb_build_object('definition_id','00000000-0000-4000-8000-000000000601',
      'integer_value',229,'value_unit','V','raw_value','229 V')));
  SELECT row_version INTO v_version FROM public.machines WHERE id=v_machine;

  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000103',true);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000103","role":"authenticated","aal":"aal2"}',true);
  PERFORM * FROM public.phase082_save_machine_specifications(v_machine,v_version,
    jsonb_build_array(jsonb_build_object('definition_id','00000000-0000-4000-8000-000000000601',
      'integer_value',230,'value_unit','V')));
  SELECT row_version INTO v_version FROM public.machines WHERE id=v_machine;

  SELECT row_version INTO v_version FROM public.phase081_save_machine_dossier(v_machine,v_version,
    jsonb_build_object('catalog_number','EDITOR-MUST-NOT-REPLACE','category_id','00000000-0000-4000-8000-000000000202',
      'manufacturer_id',NULL,'model','Editor attempted model change','condition','unknown',
      'title','Editor permitted title update','serial_action','unchanged','offerings','[]'::jsonb));

  PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);
  PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',true);
  BEGIN
    PERFORM public.phase082_save_specification_definition(
      '00000000-0000-4000-8000-000000000601','00000000-0000-4000-8000-000000000201',
      'correction_voltage','integer','V',false,true,0,ARRAY[]::text[],ARRAY['V','kV']::text[],NULL,NULL,
      '[{"locale":"bg-BG","label":"Напрежение"}]'::jsonb);
  EXCEPTION WHEN check_violation THEN v_definition_change_denied := true;
  END;
  IF NOT v_definition_change_denied THEN RAISE EXCEPTION 'CORR-DB-09 failed: definition units changed while stored values exist'; END IF;
  SELECT public.phase081_machine_serial(v_machine) INTO v_serial_after;
  SELECT jsonb_build_object('catalog_number',m.catalog_number,'category_id',m.category_id,
      'manufacturer_id',m.manufacturer_id,'model',m.model,'identity_state',m.identity_state,'condition',m.condition,
      'sale_amount',l.amount,'sale_currency',l.currency,'sale_price_mode',l.price_mode,'sale_price_unit',l.price_unit,
      'sale_vat_included',l.vat_included,'sale_status',l.sale_status,'sale_review_status',l.review_status,
      'sale_publication_status',l.publication_status)
    INTO v_after FROM public.machines m JOIN public.listings l ON l.machine_id=m.id AND l.kind='sale'
    WHERE m.id=v_machine;
  SELECT integer_value,raw_value,value_unit INTO v_spec,v_raw,v_unit
    FROM public.machine_specifications WHERE machine_id=v_machine
      AND definition_id='00000000-0000-4000-8000-000000000601';

  IF v_after IS DISTINCT FROM v_before THEN RAISE EXCEPTION 'CORR-DB-09 failed: protected machine or commercial values changed'; END IF;
  IF v_serial_after IS DISTINCT FROM v_serial_before THEN RAISE EXCEPTION 'CORR-DB-09 failed: confidential serial changed'; END IF;
  IF v_spec<>230 OR v_raw<>'229 V' OR v_unit<>'V' THEN RAISE EXCEPTION 'CORR-DB-09 failed: typed specification edit or raw provenance was not preserved'; END IF;
  IF v_version<=v_initial_version THEN RAISE EXCEPTION 'CORR-DB-09 failed: aggregate version did not advance'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.machine_translations WHERE machine_id=v_machine AND locale='bg-BG' AND title='Editor permitted title update') THEN
    RAISE EXCEPTION 'CORR-DB-09 failed: permitted Editor draft content change was blocked';
  END IF;
  RAISE NOTICE 'PASS CORR-DB-09 Phase 08.2 spec edit plus permitted Editor draft edit preserve machine identity, condition, commercial values and confidential serial; raw value and aggregate version retained';
END $$;

ROLLBACK;
\echo PASS targeted CORR-DB-09 transaction rolled back cleanly
