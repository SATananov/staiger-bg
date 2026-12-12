-- Phase 08.2 database acceptance; synthetic identities only.
-- Run after the complete Phase 04-08.2 migration sequence on a disposable DB.
\set ON_ERROR_STOP on
SET client_min_messages=notice;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;

-- Owner creates the localized active category and all six supported value shapes.
SELECT public.phase082_save_category(NULL,'phase082-synthetic-cranes',true,20,
  '[{"locale":"bg-BG","name":"Синтетични кранове"},{"locale":"en-GB","name":"Synthetic cranes"},{"locale":"el-GR","name":"Συνθετικοί γερανοί"},{"locale":"sr-Latn-RS","name":"Sintetičke dizalice"}]'::jsonb) AS category_id \gset
SELECT set_config('phase082.category',:'category_id',false);
SELECT public.phase082_save_specification_definition(NULL,:'category_id'::uuid,'notes','text',NULL,true,true,1,ARRAY[]::text[],ARRAY[]::text[],NULL,NULL,'[{"locale":"bg-BG","label":"Бележки"},{"locale":"en-GB","label":"Notes"},{"locale":"el-GR","label":"Σημειώσεις"},{"locale":"sr-Latn-RS","label":"Napomene"}]'::jsonb) AS text_definition \gset
SELECT public.phase082_save_specification_definition(NULL,:'category_id'::uuid,'capacity','integer','kg',false,true,2,ARRAY[]::text[],ARRAY['kg','t']::text[],0,1000,'[{"locale":"bg-BG","label":"Товароподемност"}]'::jsonb) AS integer_definition \gset
SELECT public.phase082_save_specification_definition(NULL,:'category_id'::uuid,'pressure','decimal','bar',false,true,3,ARRAY[]::text[],ARRAY['bar','kPa']::text[],0,500,'[{"locale":"bg-BG","label":"Налягане"}]'::jsonb) AS decimal_definition \gset
SELECT public.phase082_save_specification_definition(NULL,:'category_id'::uuid,'remote_control','boolean',NULL,false,true,4,ARRAY[]::text[],ARRAY[]::text[],NULL,NULL,'[{"locale":"bg-BG","label":"Дистанционно управление"}]'::jsonb) AS boolean_definition \gset
SELECT public.phase082_save_specification_definition(NULL,:'category_id'::uuid,'power','enum',NULL,false,true,5,ARRAY['diesel','electric']::text[],ARRAY[]::text[],NULL,NULL,'[{"locale":"bg-BG","label":"Задвижване"}]'::jsonb) AS enum_definition \gset
SELECT public.phase082_save_specification_definition(NULL,:'category_id'::uuid,'dimensions','dimensions','m',true,true,6,ARRAY[]::text[],ARRAY['mm','m']::text[],0,50,'[{"locale":"bg-BG","label":"Размери"}]'::jsonb) AS dimensions_definition \gset
SELECT set_config('phase082.text_definition',:'text_definition',false);
SELECT set_config('phase082.integer_definition',:'integer_definition',false);
SELECT set_config('phase082.decimal_definition',:'decimal_definition',false);
SELECT set_config('phase082.boolean_definition',:'boolean_definition',false);
SELECT set_config('phase082.enum_definition',:'enum_definition',false);
SELECT set_config('phase082.dimensions_definition',:'dimensions_definition',false);
SELECT public.phase082_save_specification_definition(NULL,:'category_id'::uuid,'reach','decimal','m',true,true,7,ARRAY[]::text[],ARRAY['m']::text[],0,100,'[{"locale":"bg-BG","label":"Обсег"}]'::jsonb) AS missing_definition \gset
SELECT machine_id FROM public.phase081_save_machine_dossier(NULL,NULL,jsonb_build_object(
  'catalog_number','P082-SYNTH-001','category_id',:'category_id'::uuid,'manufacturer_id',NULL,
  'model','Synthetic model','condition','unknown','title','Synthetic dossier','offerings','[]'::jsonb
)) AS created \gset
SELECT set_config('phase082.machine',:'machine_id',false);
SELECT row_version AS machine_version FROM public.machines WHERE id=:'machine_id'::uuid \gset
SELECT set_config('phase082.initial_version',:'machine_version',false);

SELECT machine_id,row_version FROM public.phase082_save_machine_specifications(:'machine_id'::uuid,:'machine_version'::bigint,jsonb_build_array(
  jsonb_build_object('definition_id',:'text_definition'::uuid,'text_value','Source note stays exact'),
  jsonb_build_object('definition_id',:'integer_definition'::uuid,'integer_value','1','value_unit','t'),
  jsonb_build_object('definition_id',:'decimal_definition'::uuid,'decimal_value','2.50','value_unit','bar'),
  jsonb_build_object('definition_id',:'boolean_definition'::uuid,'boolean_value','false'),
  jsonb_build_object('definition_id',:'enum_definition'::uuid,'enum_value','diesel'),
  jsonb_build_object('definition_id',:'dimensions_definition'::uuid,'dimensions_value',jsonb_build_object(
    'length',jsonb_build_object('value','12000.00','unit','mm'),
    'width',jsonb_build_object('value','2500.0','unit','mm'),
    'height',jsonb_build_object('value','3900','unit','mm')))
)) AS saved \gset
SELECT set_config('phase082.saved_version',:'row_version',false);
DO $$
DECLARE v_machine uuid:=current_setting('phase082.machine')::uuid; v_version bigint:=current_setting('phase082.saved_version')::bigint;
BEGIN
  IF v_version<=1 OR (SELECT count(*) FROM public.machine_specifications WHERE machine_id=v_machine)<>6 THEN RAISE EXCEPTION 'DB82-01 typed save or aggregate version failed'; END IF;
  IF (SELECT integer_value FROM public.machine_specifications WHERE machine_id=v_machine AND definition_id=current_setting('phase082.integer_definition')::uuid)<>1 OR
     (SELECT value_unit FROM public.machine_specifications WHERE machine_id=v_machine AND definition_id=current_setting('phase082.integer_definition')::uuid)<>'t' THEN RAISE EXCEPTION 'DB82-01 integer/unit persistence failed'; END IF;
  IF (SELECT dimensions_value->'length'->>'value' FROM public.machine_specifications WHERE machine_id=v_machine AND definition_id=current_setting('phase082.dimensions_definition')::uuid)<>'12000.00' OR
     (SELECT dimensions_value->'width'->>'value' FROM public.machine_specifications WHERE machine_id=v_machine AND definition_id=current_setting('phase082.dimensions_definition')::uuid)<>'2500.0' THEN RAISE EXCEPTION 'DB82-01 compound dimension fidelity failed'; END IF;
  RAISE NOTICE 'PASS DB82-01 typed values, exact compound dimensions and aggregate version';
END $$;
RESET ROLE;
DO $$
DECLARE v_machine uuid:=current_setting('phase082.machine')::uuid;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM private.content_revisions WHERE entity_type='machine_specifications' AND entity_id=v_machine AND payload->'specifications' IS NOT NULL) THEN RAISE EXCEPTION 'DB82-01 revision snapshot missing'; END IF;
  IF NOT EXISTS(SELECT 1 FROM private.audit_events WHERE entity_type='public.machine_specifications') THEN RAISE EXCEPTION 'DB82-01 specification audit missing'; END IF;
  RAISE NOTICE 'PASS DB82-01 specification audit and full revision snapshot retained';
END $$;
SET ROLE authenticated;
DO $$
DECLARE r record;
BEGIN
  SELECT * INTO r FROM public.phase082_machine_specification_completeness WHERE machine_id=current_setting('phase082.machine')::uuid;
  IF r.required_count<>3 OR r.completed_required_count<>2 OR jsonb_array_length(r.missing_required)<>1 THEN RAISE EXCEPTION 'DB82-02 required-field completeness incorrect'; END IF;
  RAISE NOTICE 'PASS DB82-02 incomplete draft retained with explicit required-field completeness';
END $$;
DO $$
DECLARE v_failed boolean:=false;
BEGIN
  BEGIN PERFORM public.phase082_save_machine_specifications(current_setting('phase082.machine')::uuid,current_setting('phase082.initial_version')::bigint,'[]'::jsonb);
  EXCEPTION WHEN serialization_failure THEN v_failed:=true; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'DB82-08 stale aggregate version was accepted'; END IF;
  RAISE NOTICE 'PASS DB82-08 stale aggregate version is rejected';
END $$;

-- A blank input is a no-op; it must not erase the existing typed value.
SELECT row_version AS before_blank FROM public.machines WHERE id=:'machine_id'::uuid \gset
SELECT machine_id,row_version FROM public.phase082_save_machine_specifications(:'machine_id'::uuid,:'before_blank'::bigint,
  jsonb_build_array(jsonb_build_object('definition_id',:'text_definition'::uuid,'text_value',NULL))) AS blank_saved \gset
DO $$ BEGIN
  IF (SELECT text_value FROM public.machine_specifications WHERE machine_id=current_setting('phase082.machine')::uuid AND definition_id=current_setting('phase082.text_definition')::uuid)<>'Source note stays exact' THEN RAISE EXCEPTION 'DB82-03 blank value erased existing value'; END IF;
  RAISE NOTICE 'PASS DB82-03 missing-value preservation';
END $$;

-- Invalid unit, range, enum and dimension payloads fail at the database boundary.
DO $$
DECLARE v_machine uuid:=current_setting('phase082.machine')::uuid; v_version bigint; v_failed boolean;
BEGIN
  SELECT row_version INTO v_version FROM public.machines WHERE id=v_machine;
  v_failed:=false; BEGIN PERFORM public.phase082_save_machine_specifications(v_machine,v_version,jsonb_build_array(jsonb_build_object('definition_id',current_setting('phase082.integer_definition')::uuid,'integer_value','5','value_unit','mile'))); EXCEPTION WHEN check_violation THEN v_failed:=true; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'DB82-04 invalid unit was accepted'; END IF;
  SELECT row_version INTO v_version FROM public.machines WHERE id=v_machine;
  v_failed:=false; BEGIN PERFORM public.phase082_save_machine_specifications(v_machine,v_version,jsonb_build_array(jsonb_build_object('definition_id',current_setting('phase082.integer_definition')::uuid,'integer_value','1001','value_unit','kg'))); EXCEPTION WHEN check_violation THEN v_failed:=true; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'DB82-04 out of range value was accepted'; END IF;
  SELECT row_version INTO v_version FROM public.machines WHERE id=v_machine;
  v_failed:=false; BEGIN PERFORM public.phase082_save_machine_specifications(v_machine,v_version,jsonb_build_array(jsonb_build_object('definition_id',current_setting('phase082.enum_definition')::uuid,'enum_value','steam'))); EXCEPTION WHEN check_violation THEN v_failed:=true; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'DB82-04 unlisted enum was accepted'; END IF;
  SELECT row_version INTO v_version FROM public.machines WHERE id=v_machine;
  v_failed:=false; BEGIN PERFORM public.phase082_save_machine_specifications(v_machine,v_version,jsonb_build_array(jsonb_build_object('definition_id',current_setting('phase082.dimensions_definition')::uuid,'dimensions_value',jsonb_build_object('diameter',jsonb_build_object('value','8','unit','mm'))))); EXCEPTION WHEN check_violation THEN v_failed:=true; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'DB82-04 unsupported compound dimension key was accepted'; END IF;
  RAISE NOTICE 'PASS DB82-04 invalid units, range, enum and dimension rejected';
END $$;

-- A draft category change with existing specifications is rejected and leaves the assignment intact.
SELECT public.phase082_save_category(NULL,'phase082-other-active',true,30,'[{"locale":"bg-BG","name":"Друга категория"}]'::jsonb) AS other_category \gset
SELECT set_config('phase082.other_category',:'other_category',false);
DO $$
DECLARE v_machine uuid:=current_setting('phase082.machine')::uuid; v_version bigint; v_failed boolean;
BEGIN
  SELECT row_version INTO v_version FROM public.machines WHERE id=v_machine; v_failed:=false;
  BEGIN PERFORM public.phase081_save_machine_dossier(v_machine,v_version,jsonb_build_object('catalog_number','P082-SYNTH-001','category_id',current_setting('phase082.other_category')::uuid,'condition','unknown','title','Changed category','offerings','[]'::jsonb));
  EXCEPTION WHEN check_violation THEN v_failed:=true; END;
  IF NOT v_failed OR (SELECT category_id FROM public.machines WHERE id=v_machine)<>current_setting('phase082.category')::uuid THEN RAISE EXCEPTION 'DB82-05 unsafe category change was not blocked'; END IF;
  RAISE NOTICE 'PASS DB82-05 category change blocked without dropping existing values';
END $$;

-- Administrator receives the same category and definition management capability as Owner.
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000102',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
SELECT public.phase082_save_category(NULL,'phase082-admin-category',true,25,'[{"locale":"bg-BG","name":"Категория от администратор"}]'::jsonb) AS admin_category \gset
SELECT set_config('phase082.admin_category',:'admin_category',false);
SELECT public.phase082_save_specification_definition(NULL,:'admin_category'::uuid,'admin_text','text',NULL,false,true,1,ARRAY[]::text[],ARRAY[]::text[],NULL,NULL,'[{"locale":"bg-BG","label":"Текст от администратор"}]'::jsonb) AS admin_definition \gset
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.categories WHERE id=current_setting('phase082.admin_category')::uuid AND is_active) THEN RAISE EXCEPTION 'DB82-05 Administrator category creation failed'; END IF;
 RAISE NOTICE 'PASS DB82-05 Administrator can manage categories and definitions'; END $$;
-- Editor may edit draft machine values, but cannot create or edit global definitions.
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000103',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000103","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
DO $$
DECLARE v_failed boolean:=false; v_machine uuid:=current_setting('phase082.machine')::uuid; v_version bigint;
BEGIN
  BEGIN PERFORM public.phase082_save_specification_definition(current_setting('phase082.text_definition')::uuid,current_setting('phase082.category')::uuid,'notes','text',NULL,true,true,1,ARRAY[]::text[],ARRAY[]::text[],NULL,NULL,'[{"locale":"bg-BG","label":"Изменени бележки"}]'::jsonb);
  EXCEPTION WHEN insufficient_privilege THEN v_failed:=true; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'DB82-06 Editor changed a global definition'; END IF;
  SELECT row_version INTO v_version FROM public.machines WHERE id=v_machine;
  PERFORM public.phase082_save_machine_specifications(v_machine,v_version,jsonb_build_array(jsonb_build_object('definition_id',current_setting('phase082.text_definition')::uuid,'text_value','Editor draft note')));
  RAISE NOTICE 'PASS DB82-06 Editor denied global definition write and allowed draft specification write';
END $$;
DO $$
DECLARE v_failed boolean:=false;
BEGIN
  BEGIN INSERT INTO public.categories(slug) VALUES('editor-must-not-create-category'); EXCEPTION WHEN insufficient_privilege THEN v_failed:=true; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'DB82-06 Editor inserted a global category'; END IF;
  RAISE NOTICE 'PASS DB82-06 Editor direct global-category DML denied';
END $$;
RESET ROLE;

-- F082-01: compare supported units in canonical units, preserve exact entered values,
-- and reject unsupported conversions and range violations.
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
DO $$
DECLARE m uuid:=current_setting('phase082.machine')::uuid; d uuid:=current_setting('phase082.integer_definition')::uuid; v bigint; failed boolean;
BEGIN
  SELECT row_version INTO v FROM public.machines WHERE id=m;
  PERFORM * FROM public.phase082_save_machine_specifications(m,v,jsonb_build_array(jsonb_build_object('definition_id',d,'integer_value','1000','value_unit','kg')));
  SELECT row_version INTO v FROM public.machines WHERE id=m;
  IF NOT EXISTS(SELECT 1 FROM public.machine_specifications WHERE machine_id=m AND definition_id=d AND integer_value=1000 AND value_unit='kg') THEN RAISE EXCEPTION 'F082-01 entered kg value/unit changed'; END IF;
  PERFORM * FROM public.phase082_save_machine_specifications(m,v,jsonb_build_array(jsonb_build_object('definition_id',d,'integer_value','1','value_unit','t')));
  SELECT row_version INTO v FROM public.machines WHERE id=m;
  failed:=false;
  BEGIN PERFORM * FROM public.phase082_save_machine_specifications(m,v,jsonb_build_array(jsonb_build_object('definition_id',d,'integer_value','1001','value_unit','kg'))); EXCEPTION WHEN check_violation THEN failed:=true; END;
  IF NOT failed THEN RAISE EXCEPTION 'F082-01 capacity upper boundary did not reject 1001kg'; END IF;
  IF private.phase082_convert_unit_value(100000,'kPa','bar')<>1000 OR private.phase082_convert_unit_value(1,'kg','bar') IS NOT NULL THEN RAISE EXCEPTION 'F082-01 pressure conversion or incompatible-unit rejection failed'; END IF;
  failed:=false;
  BEGIN PERFORM public.phase082_save_specification_definition(NULL,current_setting('phase082.category')::uuid,'unsupported_unit','decimal','m',false,true,12,ARRAY[]::text[],ARRAY['m','inch']::text[],0,2,'[{"locale":"bg-BG","label":"Невалидна единица"}]'::jsonb); EXCEPTION WHEN check_violation THEN failed:=true; END;
  IF NOT failed THEN RAISE EXCEPTION 'F082-01 unsupported conversion pair was accepted'; END IF;
  RAISE NOTICE 'PASS F082-01 approved unit equivalence, range boundary, incompatible units and entered values';
END $$;

-- F082-02: partial dimension edits preserve other components; blanks are no-op;
-- invalid supplied pieces reject the whole transaction.
DO $$
DECLARE m uuid:=current_setting('phase082.machine')::uuid; d uuid:=current_setting('phase082.dimensions_definition')::uuid; v bigint; before_blank_version bigint; before_value jsonb; failed boolean;
BEGIN
  SELECT row_version INTO v FROM public.machines WHERE id=m;
  SELECT dimensions_value INTO before_value FROM public.machine_specifications WHERE machine_id=m AND definition_id=d;
  PERFORM * FROM public.phase082_save_machine_specifications(m,v,jsonb_build_array(jsonb_build_object('definition_id',d,'dimensions_value',jsonb_build_object('length',jsonb_build_object('value','50000','unit','mm')))));
  SELECT row_version INTO v FROM public.machines WHERE id=m;
  IF NOT EXISTS(SELECT 1 FROM public.machine_specifications WHERE machine_id=m AND definition_id=d AND dimensions_value->'length'->>'value'='50000' AND dimensions_value->'width'=before_value->'width' AND dimensions_value->'height'=before_value->'height') THEN RAISE EXCEPTION 'F082-02 partial dimension update did not preserve existing components'; END IF;
  before_value:=(SELECT dimensions_value FROM public.machine_specifications WHERE machine_id=m AND definition_id=d);
  before_blank_version:=v;
  PERFORM * FROM public.phase082_save_machine_specifications(m,v,jsonb_build_array(jsonb_build_object('definition_id',d)));
  SELECT row_version INTO v FROM public.machines WHERE id=m;
  IF (SELECT dimensions_value FROM public.machine_specifications WHERE machine_id=m AND definition_id=d) IS DISTINCT FROM before_value OR v<>before_blank_version THEN RAISE EXCEPTION 'F082-02 blank dimension input changed stored components or version'; END IF;
  failed:=false;
  BEGIN PERFORM * FROM public.phase082_save_machine_specifications(m,v,jsonb_build_array(jsonb_build_object('definition_id',d,'dimensions_value',jsonb_build_object('length',jsonb_build_object('value','4'))))); EXCEPTION WHEN check_violation THEN failed:=true; END;
  IF NOT failed THEN RAISE EXCEPTION 'F082-02 incomplete dimension component accepted'; END IF;
  failed:=false;
  BEGIN PERFORM * FROM public.phase082_save_machine_specifications(m,v,jsonb_build_array(jsonb_build_object('definition_id',d,'dimensions_value',jsonb_build_object('length',jsonb_build_object('value','10','unit','m'),'width',jsonb_build_object('value','50001','unit','mm'))))); EXCEPTION WHEN check_violation THEN failed:=true; END;
  IF NOT failed OR (SELECT dimensions_value FROM public.machine_specifications WHERE machine_id=m AND definition_id=d) IS DISTINCT FROM before_value THEN RAISE EXCEPTION 'F082-02 invalid multi-component operation was not atomic'; END IF;
  RAISE NOTICE 'PASS F082-02 component validation, preservation, boundaries, no-op and transaction atomicity';
END $$;

-- F082-03: completeness reflects an actual nonblank typed value, not just a stored row.
DO $$
DECLARE m uuid:=current_setting('phase082.machine')::uuid; d uuid:=current_setting('phase082.text_definition')::uuid; v bigint; r record;
BEGIN
  SELECT row_version INTO v FROM public.machines WHERE id=m;
  PERFORM * FROM public.phase082_save_machine_specifications(m,v,jsonb_build_array(jsonb_build_object('definition_id',d,'text_value','   ')));
  SELECT * INTO r FROM public.phase082_machine_specification_completeness WHERE machine_id=m;
  IF r.completed_required_count<>1 OR NOT r.missing_required @> '[{"stable_key":"notes"}]'::jsonb THEN RAISE EXCEPTION 'F082-03 blank text was counted as complete'; END IF;
  SELECT row_version INTO v FROM public.machines WHERE id=m;
  PERFORM * FROM public.phase082_save_machine_specifications(m,v,jsonb_build_array(jsonb_build_object('definition_id',d,'text_value','Editor draft note')));
  RAISE NOTICE 'PASS F082-03 required/completed/missing completeness excludes blank text while allowing incomplete draft saves';
END $$;

-- F082-04: description-only and translation changes on a published category fail explicitly.
RESET ROLE;
UPDATE public.categories SET publication_status='published',review_status='approved' WHERE id=:'category_id'::uuid;
SET ROLE authenticated;
DO $$
DECLARE failed boolean:=false; c uuid:=current_setting('phase082.category')::uuid;
BEGIN
  BEGIN PERFORM public.phase082_save_category(c,'phase082-synthetic-cranes',true,20,'[{"locale":"bg-BG","name":"Синтетични кранове","description":"Нова версия"},{"locale":"en-GB","name":"Synthetic cranes"},{"locale":"el-GR","name":"Συνθετικοί γερανοί"},{"locale":"sr-Latn-RS","name":"Sintetičke dizalice"}]'::jsonb); EXCEPTION WHEN SQLSTATE '55000' THEN failed:=true; END;
  IF NOT failed THEN RAISE EXCEPTION 'F082-04 published description change silently succeeded'; END IF;
  failed:=false;
  BEGIN PERFORM public.phase082_save_category(c,'phase082-synthetic-cranes',true,20,'[{"locale":"bg-BG","name":"Ново име"},{"locale":"en-GB","name":"Synthetic cranes"},{"locale":"el-GR","name":"Συνθετικοί γερανοί"},{"locale":"sr-Latn-RS","name":"Sintetičke dizalice"}]'::jsonb); EXCEPTION WHEN SQLSTATE '55000' THEN failed:=true; END;
  IF NOT failed OR (SELECT name FROM public.category_translations WHERE category_id=c AND locale='bg-BG')<>'Синтетични кранове' THEN RAISE EXCEPTION 'F082-04 published translation was not protected'; END IF;
  RAISE NOTICE 'PASS F082-04 published category description and translation report review-required without changes';
END $$;

-- Owner publication does not turn the specification RPC into an edit bypass.
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
UPDATE public.machines SET review_status='approved',publication_status='published',row_version=row_version+1 WHERE id=:'machine_id'::uuid;
DO $$
DECLARE v_machine uuid:=current_setting('phase082.machine')::uuid; v_version bigint; v_failed boolean:=false;
BEGIN
  SELECT row_version INTO v_version FROM public.machines WHERE id=v_machine;
  BEGIN PERFORM public.phase082_save_machine_specifications(v_machine,v_version,'[]'::jsonb); EXCEPTION WHEN SQLSTATE '55000' THEN v_failed:=true; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'DB82-07 published machine specifications were editable'; END IF;
  RAISE NOTICE 'PASS DB82-07 published-content specification edit denied';
END $$;

-- AAL1 Owner is denied category management; hard deletion is unavailable.
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal1"}',false);
DO $$
DECLARE v_failed boolean:=false;
BEGIN
  BEGIN PERFORM public.phase082_save_category(NULL,'aal1-denied-category',true,40,'[{"locale":"bg-BG","name":"Denied"}]'::jsonb); EXCEPTION WHEN insufficient_privilege THEN v_failed:=true; END;
  IF NOT v_failed OR has_table_privilege('authenticated','public.categories','DELETE') THEN RAISE EXCEPTION 'DB82-08 AAL1 or delete restriction failed'; END IF;
  RAISE NOTICE 'PASS DB82-08 AAL1 Owner denied and category hard delete unavailable';
END $$;
RESET ROLE;
