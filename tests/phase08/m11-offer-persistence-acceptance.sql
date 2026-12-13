\set ON_ERROR_STOP on
\echo M11 rollback-only local acceptance: database writes stay inside one transaction

DO $$ BEGIN
  IF current_database() <> 'postgres'
     OR NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version='20261213000400')
     OR to_regprocedure('public.phase11_machine_unresolved_specification_evidence(uuid)') IS NULL THEN
    RAISE EXCEPTION 'FAIL: expected Phase 08 local database and applied M11 migration not found';
  END IF;
END $$;

SELECT count(*)::text AS baseline_machines FROM public.machines
\gset
SELECT count(*)::text AS baseline_listings FROM public.listings
\gset
SELECT count(*)::text AS baseline_m09 FROM public.machines WHERE catalog_number LIKE 'M09-%'
\gset
SELECT set_config('m11.baseline.machines', :'baseline_machines', false);
SELECT set_config('m11.baseline.listings', :'baseline_listings', false);
SELECT set_config('m11.baseline.m09', :'baseline_m09', false);

SELECT id::text AS owner_id FROM auth.users WHERE lower(email)='owner@staiger-bg.test'
\gset
SELECT id::text AS category_id FROM public.categories
 WHERE slug='acceptance-sandbox' AND is_active AND deleted_at IS NULL
\gset
SELECT p.machine_id::text AS evidence_machine_id
  FROM private.phase10_legacy_import_records p
  JOIN private.phase10_legacy_unresolved_specifications e
    ON e.archive_sha256=p.archive_sha256
   AND e.listing_source_id::text=p.source_record_id
 WHERE p.target_kind='machine_listing' AND p.machine_id IS NOT NULL
 LIMIT 1
\gset
SELECT ('M11-TX-'||substr(gen_random_uuid()::text,1,16)) AS catalog_number,
       ('M11-TX-'||substr(gen_random_uuid()::text,1,16)||'-S') AS sale_code,
       ('M11-TX-'||substr(gen_random_uuid()::text,1,16)||'-R') AS rental_code,
       gen_random_uuid()::text AS unprivileged_user_id
\gset

BEGIN;
SELECT set_config('m11.test.owner_id', :'owner_id', true);
SELECT set_config('m11.test.category_id', :'category_id', true);
SELECT set_config('m11.test.evidence_machine_id', :'evidence_machine_id', true);
SELECT set_config('m11.test.catalog_number', :'catalog_number', true);
SELECT set_config('m11.test.sale_code', :'sale_code', true);
SELECT set_config('m11.test.rental_code', :'rental_code', true);
SELECT set_config('m11.test.unprivileged_user_id', :'unprivileged_user_id', true);
SELECT set_config('request.jwt.claim.sub', :'owner_id', true);
SELECT set_config('request.jwt.claims', jsonb_build_object('sub', :'owner_id', 'role', 'authenticated', 'aal', 'aal2')::text, true);
SET LOCAL ROLE authenticated;

-- Create a synthetic machine with a sale offer and Owner-only values.
SELECT machine_id::text AS id, row_version::text AS version
  FROM public.phase081_save_machine_dossier(
    NULL, NULL,
    jsonb_build_object(
      'catalog_number', :'catalog_number',
      'category_id', :'category_id',
      'condition', 'unknown',
      'model', 'M11 persistence fixture model',
      'title', 'M11 persistence fixture machine',
      'description', 'M11 persistence fixture description',
      'serial_action', 'set',
      'serial_number', 'M11-SYNTHETIC-CONFIDENTIAL',
      'offerings', jsonb_build_array(jsonb_build_object(
        'kind', 'sale', 'listing_code', :'sale_code',
        'title', 'Synthetic sale original',
        'commercial_action', 'update', 'amount', 1234.50,
        'currency', 'EUR', 'price_mode', 'fixed',
        'price_unit', 'machine', 'vat_included', true,
        'availability_status', 'available'))))
\gset machine_
SELECT set_config('m11.test.machine_id', :'machine_id', true);
SELECT set_config('m11.test.machine_version', :'machine_version', true);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.listings l JOIN public.machines m ON m.id=l.machine_id
      WHERE m.id=current_setting('m11.test.machine_id')::uuid AND l.kind='sale'
        AND l.listing_code=current_setting('m11.test.sale_code') AND l.amount=1234.50
        AND l.currency='EUR' AND l.sale_status='available') THEN
    RAISE EXCEPTION 'FAIL: sale offer creation and Owner commercial values did not persist';
  END IF;
  IF public.phase081_machine_serial(current_setting('m11.test.machine_id')::uuid)
       IS DISTINCT FROM 'M11-SYNTHETIC-CONFIDENTIAL' THEN
    RAISE EXCEPTION 'FAIL: Owner confidential value did not persist';
  END IF;
END $$;
\echo PASS: sale offer creation and Owner-only values persisted

-- Create the rental offer in a separate dossier-save operation; leave sale intact.
SELECT machine_id::text AS id, row_version::text AS version
  FROM public.phase081_save_machine_dossier(
    current_setting('m11.test.machine_id')::uuid,
    current_setting('m11.test.machine_version')::bigint,
    jsonb_build_object(
      'catalog_number', current_setting('m11.test.catalog_number'),
      'category_id', current_setting('m11.test.category_id')::uuid,
      'condition', 'unknown', 'model', 'M11 persistence fixture model',
      'title', 'M11 persistence fixture machine',
      'description', 'M11 persistence fixture description',
      'serial_action', 'unchanged',
      'offerings', jsonb_build_array(jsonb_build_object(
        'kind', 'rental', 'listing_code', current_setting('m11.test.rental_code'),
        'title', 'Synthetic rental original'))))
\gset machine_
SELECT set_config('m11.test.machine_version', :'machine_version', true);
DO $$ BEGIN
  IF (SELECT count(*) FROM public.listings WHERE machine_id=current_setting('m11.test.machine_id')::uuid)<>2
     OR NOT EXISTS (SELECT 1 FROM public.listings WHERE machine_id=current_setting('m11.test.machine_id')::uuid
       AND kind='sale' AND amount=1234.50 AND sale_status='available')
     OR NOT EXISTS (SELECT 1 FROM public.listings WHERE machine_id=current_setting('m11.test.machine_id')::uuid
       AND kind='rental' AND rental_status='unknown') THEN
    RAISE EXCEPTION 'FAIL: rental creation did not preserve the sale and create an unknown-status rental';
  END IF;
END $$;
\echo PASS: rental offer creation retained the separate sale offer

-- Edit sale only. Verify rental and non-offer machine values remain unchanged.
SELECT machine_id::text AS id, row_version::text AS version
  FROM public.phase081_save_machine_dossier(
    current_setting('m11.test.machine_id')::uuid,
    current_setting('m11.test.machine_version')::bigint,
    jsonb_build_object(
      'catalog_number', current_setting('m11.test.catalog_number'),
      'category_id', current_setting('m11.test.category_id')::uuid,
      'condition', 'unknown', 'model', 'M11 persistence fixture model',
      'title', 'M11 persistence fixture machine',
      'description', 'M11 persistence fixture description',
      'serial_action', 'unchanged',
      'offerings', jsonb_build_array(jsonb_build_object(
        'kind', 'sale', 'listing_code', current_setting('m11.test.sale_code'),
        'title', 'Synthetic sale edited'))))
\gset machine_
SELECT set_config('m11.test.machine_version', :'machine_version', true);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.listing_translations t JOIN public.listings l ON l.id=t.listing_id
      WHERE l.machine_id=current_setting('m11.test.machine_id')::uuid AND l.kind='sale'
        AND t.title='Synthetic sale edited')
     OR NOT EXISTS (SELECT 1 FROM public.listing_translations t JOIN public.listings l ON l.id=t.listing_id
      WHERE l.machine_id=current_setting('m11.test.machine_id')::uuid AND l.kind='rental'
        AND t.title='Synthetic rental original')
     OR NOT EXISTS (SELECT 1 FROM public.listings WHERE machine_id=current_setting('m11.test.machine_id')::uuid
      AND kind='sale' AND amount=1234.50 AND currency='EUR' AND sale_status='available')
     OR NOT EXISTS (SELECT 1 FROM public.machines WHERE id=current_setting('m11.test.machine_id')::uuid
      AND model='M11 persistence fixture model' AND condition='unknown'
      AND catalog_number=current_setting('m11.test.catalog_number')) THEN
    RAISE EXCEPTION 'FAIL: sale edit changed rental, commercial, or unrelated machine fields';
  END IF;
END $$;
\echo PASS: sale edit persisted independently and preserved rental, price, availability, model and condition

-- Edit rental only. Verify sale and machine fields remain unchanged.
SELECT machine_id::text AS id, row_version::text AS version
  FROM public.phase081_save_machine_dossier(
    current_setting('m11.test.machine_id')::uuid,
    current_setting('m11.test.machine_version')::bigint,
    jsonb_build_object(
      'catalog_number', current_setting('m11.test.catalog_number'),
      'category_id', current_setting('m11.test.category_id')::uuid,
      'condition', 'unknown', 'model', 'M11 persistence fixture model',
      'title', 'M11 persistence fixture machine',
      'description', 'M11 persistence fixture description',
      'serial_action', 'unchanged',
      'offerings', jsonb_build_array(jsonb_build_object(
        'kind', 'rental', 'listing_code', current_setting('m11.test.rental_code'),
        'title', 'Synthetic rental edited'))))
\gset machine_
SELECT set_config('m11.test.machine_version', :'machine_version', true);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.listing_translations t JOIN public.listings l ON l.id=t.listing_id
      WHERE l.machine_id=current_setting('m11.test.machine_id')::uuid AND l.kind='rental'
        AND t.title='Synthetic rental edited')
     OR NOT EXISTS (SELECT 1 FROM public.listing_translations t JOIN public.listings l ON l.id=t.listing_id
      WHERE l.machine_id=current_setting('m11.test.machine_id')::uuid AND l.kind='sale'
        AND t.title='Synthetic sale edited')
     OR NOT EXISTS (SELECT 1 FROM public.listings WHERE machine_id=current_setting('m11.test.machine_id')::uuid
      AND kind='sale' AND amount=1234.50 AND currency='EUR' AND sale_status='available')
     OR NOT EXISTS (SELECT 1 FROM public.machines WHERE id=current_setting('m11.test.machine_id')::uuid
      AND model='M11 persistence fixture model' AND condition='unknown') THEN
    RAISE EXCEPTION 'FAIL: rental edit changed sale, commercial, or unrelated machine fields';
  END IF;
END $$;
\echo PASS: rental edit persisted independently and preserved sale and unrelated machine fields

-- An identity with no granted role cannot change commercial or confidential values.
SELECT set_config('request.jwt.claim.sub', current_setting('m11.test.unprivileged_user_id'), true);
SELECT set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('m11.test.unprivileged_user_id'), 'role', 'authenticated', 'aal', 'aal2')::text, true);
DO $$
DECLARE v_denied boolean := false;
BEGIN
  BEGIN
    PERFORM * FROM public.phase081_save_machine_dossier(
      current_setting('m11.test.machine_id')::uuid,
      current_setting('m11.test.machine_version')::bigint,
      jsonb_build_object(
        'catalog_number', current_setting('m11.test.catalog_number'),
        'category_id', current_setting('m11.test.category_id')::uuid,
        'condition', 'operational', 'model', 'Unprivileged overwrite',
        'title', 'Unprivileged overwrite',
        'serial_action', 'set', 'serial_number', 'SHOULD-NEVER-PERSIST',
        'offerings', jsonb_build_array(jsonb_build_object(
          'kind', 'sale', 'listing_code', current_setting('m11.test.sale_code'),
          'title', 'Unprivileged overwrite', 'commercial_action', 'update',
          'amount', 1, 'currency', 'BGN', 'availability_status', 'sold'))));
  EXCEPTION WHEN insufficient_privilege THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL: unprivileged offer mutation was accepted'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub', current_setting('m11.test.owner_id'), true);
SELECT set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('m11.test.owner_id'), 'role', 'authenticated', 'aal', 'aal2')::text, true);
DO $$ BEGIN
  IF public.phase081_machine_serial(current_setting('m11.test.machine_id')::uuid)
      IS DISTINCT FROM 'M11-SYNTHETIC-CONFIDENTIAL'
     OR NOT EXISTS (SELECT 1 FROM public.listings WHERE machine_id=current_setting('m11.test.machine_id')::uuid
        AND kind='sale' AND amount=1234.50 AND currency='EUR' AND sale_status='available')
     OR NOT EXISTS (SELECT 1 FROM public.machines WHERE id=current_setting('m11.test.machine_id')::uuid
        AND model='M11 persistence fixture model' AND condition='unknown') THEN
    RAISE EXCEPTION 'FAIL: confidential or role-restricted values changed after denied mutation';
  END IF;
END $$;
\echo PASS: denied role-restricted edit left price, availability, confidential serial and machine fields unchanged

-- Actual Owner/AAL2 read and negative RPC tests against imported source evidence.
SELECT count(*)::text AS evidence_count FROM public.phase11_machine_unresolved_specification_evidence(
  current_setting('m11.test.evidence_machine_id')::uuid)
\gset
SELECT set_config('m11.test.evidence_count', :'evidence_count', true);
DO $$ BEGIN
  IF current_setting('m11.test.evidence_count')::integer < 1 THEN
    RAISE EXCEPTION 'FAIL: Owner/AAL2 could not read unresolved source evidence';
  END IF;
END $$;
\echo PASS: authorized Owner/AAL2 read returned unresolved source evidence

SELECT set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('m11.test.owner_id'), 'role', 'authenticated', 'aal', 'aal1')::text, true);
DO $$
DECLARE v_denied boolean := false;
BEGIN
  BEGIN
    PERFORM * FROM public.phase11_machine_unresolved_specification_evidence(
      current_setting('m11.test.evidence_machine_id')::uuid);
  EXCEPTION WHEN insufficient_privilege THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL: AAL1 source-evidence read was accepted'; END IF;
END $$;
\echo PASS: source-evidence RPC denied Owner at AAL1

SELECT set_config('request.jwt.claim.sub', current_setting('m11.test.unprivileged_user_id'), true);
SELECT set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('m11.test.unprivileged_user_id'), 'role', 'authenticated', 'aal', 'aal2')::text, true);
DO $$
DECLARE v_denied boolean := false;
BEGIN
  BEGIN
    PERFORM * FROM public.phase11_machine_unresolved_specification_evidence(
      current_setting('m11.test.evidence_machine_id')::uuid);
  EXCEPTION WHEN insufficient_privilege THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL: unassigned authenticated source-evidence read was accepted'; END IF;
END $$;
\echo PASS: source-evidence RPC denied authenticated user without Owner/Admin role

RESET ROLE;
ROLLBACK;

DO $$ BEGIN
  IF (SELECT count(*) FROM public.machines)<>current_setting('m11.baseline.machines')::bigint
     OR (SELECT count(*) FROM public.listings)<>current_setting('m11.baseline.listings')::bigint
     OR (SELECT count(*) FROM public.machines WHERE catalog_number LIKE 'M09-%')<>current_setting('m11.baseline.m09')::bigint
     OR EXISTS (SELECT 1 FROM public.machines WHERE catalog_number LIKE 'M11-TX-%') THEN
    RAISE EXCEPTION 'FAIL: rollback-only test changed the local catalog baseline';
  END IF;
END $$;
\echo PASS: ROLLBACK restored all catalog and M09 baseline counts; no M11-TX test dossiers remain
