\set ON_ERROR_STOP on
INSERT INTO public.categories(id,slug,review_status,publication_status)
VALUES ('10000000-0000-0000-0000-000000000001','lifts','approved','published');
INSERT INTO public.category_translations(category_id,locale,name,review_status,publication_status)
VALUES ('10000000-0000-0000-0000-000000000001','bg-BG','Подемна техника','approved','published');
INSERT INTO public.manufacturers(id,slug,name) VALUES ('90000000-0000-0000-0000-000000000001','test-maker','Test maker');
INSERT INTO public.machines(id,catalog_number,category_id,manufacturer_id,model,serial_number,identity_state,review_status,publication_status)
VALUES ('20000000-0000-0000-0000-000000000001','SBG-TEST-001','10000000-0000-0000-0000-000000000001','90000000-0000-0000-0000-000000000001','MX','SER-1','confirmed','approved','published');
INSERT INTO public.machine_translations(machine_id,locale,title,review_status,publication_status)
VALUES ('20000000-0000-0000-0000-000000000001','bg-BG','Тестова машина','approved','published');
INSERT INTO public.listings(id,machine_id,kind,listing_code,rental_status,publication_status,review_status)
VALUES ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','rental','TEST-RENT','unknown','published','approved');
INSERT INTO public.listings(id,machine_id,kind,listing_code,sale_status,publication_status,review_status)
VALUES ('30000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','sale','TEST-SALE','unknown','published','approved');
UPDATE public.listings SET publication_status='draft',review_status='draft'
WHERE id='30000000-0000-0000-0000-000000000002';
INSERT INTO public.listing_translations(listing_id,locale,title,review_status,publication_status)
VALUES ('30000000-0000-0000-0000-000000000001','bg-BG','Наем','approved','published');
INSERT INTO public.media_assets(id,storage_key,media_kind,review_status,is_public_approved)
VALUES ('40000000-0000-0000-0000-000000000001','test/public.webp','image','approved',true),
       ('40000000-0000-0000-0000-000000000002','test/private.pdf','private_document','approved',true);
INSERT INTO public.machine_media(machine_id,media_id,is_main)
VALUES ('20000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001',true);
INSERT INTO public.listing_documents(listing_id,media_id,document_role)
VALUES ('30000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002','private');
INSERT INTO public.inquiries(id,listing_id,contact_value,message,channel)
VALUES ('50000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','private@example.test','private inquiry','manual');
INSERT INTO public.specification_definitions(id,category_id,stable_key,value_kind,review_status)
VALUES ('60000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','working_height','decimal','approved');
INSERT INTO public.machine_specifications(machine_id,category_id,definition_id,decimal_value,review_status)
VALUES ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000001',12.500000,'approved');
INSERT INTO public.rental_reservations(id,listing_id,rental_period,state)
VALUES ('70000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','[2030-01-01,2030-01-10)','confirmed');
INSERT INTO private.profiles(user_id) VALUES
 ('80000000-0000-0000-0000-000000000001'),('80000000-0000-0000-0000-000000000002'),('80000000-0000-0000-0000-000000000003');
INSERT INTO private.user_roles(user_id,role) VALUES
 ('80000000-0000-0000-0000-000000000001','owner'),
 ('80000000-0000-0000-0000-000000000002','admin'),
 ('80000000-0000-0000-0000-000000000003','editor');

DO $$ BEGIN
  IF has_schema_privilege('anon','public','CREATE') OR has_schema_privilege('authenticated','public','CREATE') THEN
    RAISE EXCEPTION 'API role can create objects in the exposed public schema';
  END IF;
  IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind='r' AND NOT c.relrowsecurity)<>0 THEN
    RAISE EXCEPTION 'an exposed public application table has RLS disabled';
  END IF;
END $$;
INSERT INTO private.import_batches(id,source_name,source_digest,state)
VALUES ('a0000000-0000-0000-0000-000000000001','synthetic-M09','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','validated');
INSERT INTO private.import_record_provenance(batch_id,source_entity,source_record_id,source_payload,source_sha256,resolution_state)
VALUES ('a0000000-0000-0000-0000-000000000001','provisional_machine_identities','legacy-machine-1','{"legacy_id":"legacy-machine-1"}',
  'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','unresolved');

DO $$ DECLARE affected integer; BEGIN
  BEGIN
    INSERT INTO public.machines(catalog_number,category_id,identity_state) VALUES
      ('SBG-TEST-001','10000000-0000-0000-0000-000000000001','confirmed');
    RAISE EXCEPTION 'expected duplicate catalog number rejection';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.machines(catalog_number,category_id,manufacturer_id,serial_number,identity_state) VALUES
      ('SBG-TEST-002','10000000-0000-0000-0000-000000000001','90000000-0000-0000-0000-000000000001','SER-1','confirmed');
    RAISE EXCEPTION 'expected duplicate confirmed identity rejection';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.machines(catalog_number,category_id,identity_state) VALUES
      ('SBG-TEST-BAD-FK','ffffffff-ffff-ffff-ffff-ffffffffffff','unverified');
    RAISE EXCEPTION 'expected foreign key rejection';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.categories(id,parent_id,slug) VALUES
      ('10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','child');
    UPDATE public.categories SET parent_id='10000000-0000-0000-0000-000000000002' WHERE id='10000000-0000-0000-0000-000000000001';
    RAISE EXCEPTION 'expected category cycle rejection';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.machine_specifications(machine_id,category_id,definition_id,integer_value)
    VALUES ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000001',12);
    RAISE EXCEPTION 'expected specification type rejection';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.category_translations(category_id,locale,name)
    VALUES ('10000000-0000-0000-0000-000000000001','bg-BG','duplicate locale');
    RAISE EXCEPTION 'expected locale uniqueness rejection';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.rental_reservations(listing_id,rental_period,state)
    VALUES ('30000000-0000-0000-0000-000000000001','[2030-01-09,2030-01-12)','confirmed');
    RAISE EXCEPTION 'expected reservation overlap rejection';
  EXCEPTION WHEN exclusion_violation THEN NULL; END;
  IF (SELECT count(*) FROM public.listings WHERE machine_id='20000000-0000-0000-0000-000000000001')<>2 THEN
    RAISE EXCEPTION 'one physical machine must support rental and sale listings';
  END IF;
  IF (SELECT rental_status FROM public.listings WHERE kind='rental')<>'unknown' THEN
    RAISE EXCEPTION 'availability must remain unknown until verified';
  END IF;
  IF (SELECT count(*) FROM private.import_record_provenance WHERE resolution_state='unresolved')<>1 THEN
    RAISE EXCEPTION 'unresolved source identity was not preserved for review';
  END IF;
END $$;

-- Anonymous sees approved/published catalog only and cannot read customer or provenance data.
SET request.jwt.claim.sub='';
SET ROLE anon;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.listings)<>1 THEN RAISE EXCEPTION 'public listing visibility failed'; END IF;
  IF (SELECT count(*) FROM public.media_assets)<>1 THEN RAISE EXCEPTION 'private media leaked or public media hidden'; END IF;
  IF (SELECT count(*) FROM public.listing_documents)<>0 THEN RAISE EXCEPTION 'private document reference leaked'; END IF;
  BEGIN PERFORM * FROM public.inquiries; RAISE EXCEPTION 'anonymous inquiry access unexpectedly allowed';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM * FROM private.import_record_provenance; RAISE EXCEPTION 'private provenance access unexpectedly allowed';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;

-- Editor can work on draft content but cannot publish or change prices/statuses.
SET request.jwt.claim.sub='80000000-0000-0000-0000-000000000003';
SET ROLE authenticated;
DO $$ DECLARE affected integer; BEGIN
  INSERT INTO public.categories(slug) VALUES ('editor-draft');
  BEGIN
    UPDATE public.categories SET publication_status='published',review_status='approved' WHERE slug='editor-draft';
    RAISE EXCEPTION 'editor publish unexpectedly allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    UPDATE public.category_translations SET name='unauthorized edit' WHERE category_id='10000000-0000-0000-0000-000000000001';
    RAISE EXCEPTION 'editor changed published translation unexpectedly';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  UPDATE public.listings SET sale_status='available' WHERE id='30000000-0000-0000-0000-000000000002';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected<>0 THEN RAISE EXCEPTION 'editor availability change unexpectedly allowed'; END IF;
  BEGIN
    INSERT INTO public.inquiries(listing_id,contact_value,message,channel)
    VALUES ('30000000-0000-0000-0000-000000000001','x@example.test','web inquiry','web');
    RAISE EXCEPTION 'editor created inquiry unexpectedly';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM * FROM private.audit_events; RAISE EXCEPTION 'editor audit read unexpectedly allowed';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  IF (SELECT count(*) FROM public.inquiries)<>0 THEN RAISE EXCEPTION 'editor can read private customer inquiries'; END IF;
END $$;
RESET ROLE;

-- Admin may publish and edit commercial status; change history/audit is server-written.
SET request.jwt.claim.sub='80000000-0000-0000-0000-000000000002';
SET ROLE authenticated;
UPDATE public.listings SET rental_status='available' WHERE id='30000000-0000-0000-0000-000000000001';
UPDATE public.categories SET publication_status='published',review_status='approved' WHERE slug='editor-draft';
UPDATE public.machines SET condition='maintenance' WHERE id='20000000-0000-0000-0000-000000000001';
DO $$ BEGIN
 IF (SELECT count(*) FROM public.inquiries)<>1 THEN RAISE EXCEPTION 'admin cannot read private inquiries'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
  IF (SELECT count(*) FROM private.machine_status_history)<>1 THEN RAISE EXCEPTION 'machine history missing'; END IF;
  IF NOT EXISTS (SELECT 1 FROM private.audit_events WHERE entity_type='public.machines' AND metadata->'changed_columns' ? 'condition') THEN
    RAISE EXCEPTION 'audit event missing changed field metadata';
  END IF;
END $$;

-- A non-owner cannot add an owner role through the only role-management interface.
SET request.jwt.claim.sub='80000000-0000-0000-0000-000000000002';
SET ROLE authenticated;
DO $$ BEGIN
  BEGIN PERFORM private.assign_app_role('80000000-0000-0000-0000-000000000003','owner');
    RAISE EXCEPTION 'admin role escalation unexpectedly allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;

-- Owner-only role provisioning is audited and cannot be done by an editor or admin.
SET request.jwt.claim.sub='80000000-0000-0000-0000-000000000001';
SET ROLE authenticated;
SELECT private.assign_app_role('80000000-0000-0000-0000-000000000004','editor');
SELECT private.revoke_app_role('80000000-0000-0000-0000-000000000004','editor');
RESET ROLE;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM private.audit_events WHERE action IN ('role_assigned','role_revoked')) THEN
   RAISE EXCEPTION 'role management action was not audited';
 END IF;
END $$;

SELECT 'PHASE04_POSTGRES_ACCEPTANCE_PASS' AS result,
       (SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE') AS public_tables,
       (SELECT count(*) FROM information_schema.tables WHERE table_schema='private' AND table_type='BASE TABLE') AS private_tables,
       (SELECT count(*) FROM pg_policies WHERE schemaname='public') AS rls_policies,
       (SELECT count(*) FROM pg_indexes WHERE schemaname IN ('public','private')) AS indexes,
       (SELECT count(*) FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname IN ('public','private')) AS constraints;
