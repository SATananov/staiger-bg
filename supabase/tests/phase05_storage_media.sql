-- Run only against an isolated local Supabase database after PHASE 04 and 05.
BEGIN;

DO $$
DECLARE bucket_count integer;
BEGIN
  SELECT count(*) INTO bucket_count FROM storage.buckets
  WHERE id IN ('machine-images','machine-documents','category-images','company-assets',
    'project-images','media-originals','private-documents') AND public = false;
  IF bucket_count <> 7 THEN RAISE EXCEPTION 'expected seven private PHASE 05 buckets, got %', bucket_count; END IF;

  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.company_media'::regclass)
    OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.project_media'::regclass) THEN
    RAISE EXCEPTION 'new media relations must have RLS enabled';
  END IF;
  IF has_table_privilege('anon','private.approved_media_variants','SELECT')
    OR has_table_privilege('authenticated','private.approved_media_variants','SELECT') THEN
    RAISE EXCEPTION 'approved object-key view is exposed to API clients';
  END IF;
  IF has_table_privilege('anon','public.company_media','INSERT')
    OR has_table_privilege('authenticated','public.company_media','INSERT') THEN
    RAISE EXCEPTION 'browser media relation insert privilege was granted';
  END IF;

  IF (SELECT count(*) FROM pg_policies
      WHERE schemaname='storage' AND tablename='objects'
        AND policyname IN ('phase05_deny_anon_insert','phase05_deny_anon_update','phase05_deny_anon_delete',
          'phase05_deny_auth_insert','phase05_deny_auth_update','phase05_deny_auth_delete',
          'phase05_deny_anon_select','phase05_auth_storage_read_guard')
        AND permissive='RESTRICTIVE') <> 8 THEN
    RAISE EXCEPTION 'missing restrictive Storage boundary policies';
  END IF;

  IF (SELECT count(*) FROM storage.buckets
      WHERE id IN ('machine-images','machine-documents','category-images','company-assets',
        'project-images','media-originals','private-documents')
        AND file_size_limit > 0 AND cardinality(allowed_mime_types) > 0) <> 7 THEN
    RAISE EXCEPTION 'a Storage bucket is missing MIME or size limits';
  END IF;
END $$;

-- Exercise metadata constraints without leaving a row behind.
DO $$
DECLARE media_id uuid := gen_random_uuid();
BEGIN
  INSERT INTO public.media_assets(id,storage_key,media_kind,sha256,mime_type,byte_size,
    storage_bucket,original_filename,width_px,height_px,processing_status,variant_name,source_provenance)
  VALUES(media_id, '11111111-1111-4111-8111-111111111111/' || media_id::text || '/' || repeat('a',64) || '.jpg',
    'image', repeat('a',64), 'image/jpeg', 1024, 'media-originals','machine.jpg',1200,900,'queued','original','{"source":"test"}');

  BEGIN
    INSERT INTO public.media_assets(storage_key,media_kind,storage_bucket,original_filename)
    VALUES('bad/path','image','media-originals','..\\escape.jpg');
    RAISE EXCEPTION 'unsafe filename unexpectedly accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  BEGIN
    INSERT INTO public.media_assets(storage_key,media_kind,storage_bucket,variant_name,mime_type,original_asset_id)
    VALUES('bad/key','image','media-originals','main','image/png',media_id);
    RAISE EXCEPTION 'mismatched derivative bucket/MIME unexpectedly accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END $$;

-- Exercise direct Storage/API boundaries with synthetic staff and file rows.
INSERT INTO private.profiles(user_id,display_name) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','phase05 admin'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','phase05 owner');
INSERT INTO private.user_roles(user_id,role) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','admin'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','owner');

INSERT INTO public.media_assets(id,storage_key,media_kind,sha256,mime_type,byte_size,
  storage_bucket,original_filename,width_px,height_px,processing_status,variant_name,source_provenance)
VALUES
  ('11111111-1111-4111-8111-111111111111','11111111-1111-4111-8111-111111111111/11111111-1111-4111-8111-111111111111/' || repeat('1',64) || '.jpg',
    'image',repeat('1',64),'image/jpeg',2048,'media-originals','machine.jpg',1200,900,'review','original','{"source":"test"}'),
  ('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111/11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/main-' || repeat('2',64) || '.webp',
    'image',repeat('2',64),'image/webp',1024,'machine-images','approved.webp',1600,1200,'ready','main','{"source":"test"}'),
  ('33333333-3333-4333-8333-333333333333','33333333-3333-4333-8333-333333333333/33333333-3333-4333-8333-333333333333/' || repeat('3',64) || '.pdf',
    'private_document',repeat('3',64),'application/pdf',2048,'private-documents','private.pdf',NULL,NULL,'review','original','{"source":"test"}');
UPDATE public.media_assets SET original_asset_id='11111111-1111-4111-8111-111111111111',
  review_status='approved',is_public_approved=true
  WHERE id='22222222-2222-4222-8222-222222222222';
INSERT INTO storage.objects(bucket_id,name,metadata) VALUES
  ('media-originals',(SELECT storage_key FROM public.media_assets WHERE id='11111111-1111-4111-8111-111111111111'),'{}'),
  ('machine-images',(SELECT storage_key FROM public.media_assets WHERE id='22222222-2222-4222-8222-222222222222'),'{}'),
  ('private-documents',(SELECT storage_key FROM public.media_assets WHERE id='33333333-3333-4333-8333-333333333333'),'{}');

SET LOCAL request.jwt.claim.sub = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
SET LOCAL ROLE anon;
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM storage.objects;
  IF n <> 0 THEN RAISE EXCEPTION 'anonymous direct Storage read returned % rows', n; END IF;
  SELECT count(*) INTO n FROM public.media_assets;
  IF n <> 0 THEN RAISE EXCEPTION 'anonymous metadata lookup exposed % media rows', n; END IF;
  BEGIN
    INSERT INTO storage.objects(bucket_id,name) VALUES('machine-images','unauthorized/test.webp');
    RAISE EXCEPTION 'anonymous Storage upload unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

RESET ROLE;
SET LOCAL request.jwt.claim.sub = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
SET LOCAL ROLE authenticated;
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM storage.objects;
  IF n <> 0 THEN RAISE EXCEPTION 'ordinary authenticated Storage read returned % rows', n; END IF;
  BEGIN
    INSERT INTO storage.objects(bucket_id,name) VALUES('machine-images','unauthorized/test.webp');
    RAISE EXCEPTION 'ordinary authenticated Storage upload unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

RESET ROLE;
SET LOCAL request.jwt.claim.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
SET LOCAL ROLE authenticated;
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM storage.objects WHERE bucket_id='machine-images';
  IF n <> 1 THEN RAISE EXCEPTION 'admin registered-image read expected 1 row, got %', n; END IF;
  SELECT count(*) INTO n FROM storage.objects WHERE bucket_id='private-documents';
  IF n <> 0 THEN RAISE EXCEPTION 'admin must not read owner-only private documents'; END IF;
  UPDATE storage.objects SET name='replacement.webp' WHERE bucket_id='machine-images';
  DELETE FROM storage.objects WHERE bucket_id='machine-images';
  SELECT count(*) INTO n FROM storage.objects WHERE bucket_id='machine-images';
  IF n <> 1 THEN RAISE EXCEPTION 'admin direct overwrite/delete unexpectedly changed object'; END IF;
END $$;

RESET ROLE;
SET LOCAL request.jwt.claim.sub = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
SET LOCAL ROLE authenticated;
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM storage.objects WHERE bucket_id='private-documents';
  IF n <> 1 THEN RAISE EXCEPTION 'owner private-document read expected 1 row, got %', n; END IF;
END $$;
RESET ROLE;

ROLLBACK;
SELECT 'PHASE_05_STORAGE_MEDIA_SQL_PASS' AS result;
