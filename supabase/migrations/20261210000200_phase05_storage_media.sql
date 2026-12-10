BEGIN;

-- All buckets stay private. Public delivery is through a short-lived URL minted
-- by a trusted server after it has resolved an approved derivative.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('machine-images', 'machine-images', false, 20971520, ARRAY['image/jpeg','image/png','image/webp']),
  ('machine-documents', 'machine-documents', false, 26214400, ARRAY['application/pdf']),
  ('category-images', 'category-images', false, 12582912, ARRAY['image/jpeg','image/png','image/webp']),
  ('company-assets', 'company-assets', false, 10485760, ARRAY['image/jpeg','image/png','image/webp']),
  ('project-images', 'project-images', false, 20971520, ARRAY['image/jpeg','image/png','image/webp']),
  ('media-originals', 'media-originals', false, 26214400, ARRAY['image/jpeg','image/png','image/webp','application/pdf']),
  ('private-documents', 'private-documents', false, 26214400, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

ALTER TABLE public.media_assets
  ADD COLUMN IF NOT EXISTS storage_bucket text,
  ADD COLUMN IF NOT EXISTS original_filename text,
  ADD COLUMN IF NOT EXISTS width_px integer,
  ADD COLUMN IF NOT EXISTS height_px integer,
  ADD COLUMN IF NOT EXISTS processing_status text NOT NULL DEFAULT 'queued',
  ADD COLUMN IF NOT EXISTS variant_name text NOT NULL DEFAULT 'original',
  ADD COLUMN IF NOT EXISTS source_provenance jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_by uuid;

ALTER TABLE public.media_assets
  ADD CONSTRAINT media_assets_storage_bucket_check CHECK (storage_bucket IS NULL OR storage_bucket IN (
    'machine-images','machine-documents','category-images','company-assets',
    'project-images','media-originals','private-documents')),
  ADD CONSTRAINT media_assets_media_bucket_match_check CHECK (
    storage_bucket IS NULL OR
    (variant_name = 'original' AND (
      (media_kind = 'private_document' AND storage_bucket = 'private-documents') OR
      (media_kind = 'document' AND storage_bucket = 'machine-documents') OR
      (media_kind IN ('image','company','project','category') AND storage_bucket = 'media-originals')
    )) OR
    (variant_name IN ('main','thumbnail') AND mime_type = 'image/webp' AND (
      (media_kind = 'image' AND storage_bucket = 'machine-images') OR
      (media_kind = 'category' AND storage_bucket = 'category-images') OR
      (media_kind = 'company' AND storage_bucket = 'company-assets') OR
      (media_kind = 'project' AND storage_bucket = 'project-images')
    ))),
  ADD CONSTRAINT media_assets_public_variant_check CHECK (
    NOT is_public_approved OR
    (variant_name IN ('main','thumbnail') AND processing_status = 'ready'
      AND storage_bucket IN ('machine-images','category-images','company-assets','project-images'))) NOT VALID,
  ADD CONSTRAINT media_assets_mime_check CHECK (
    mime_type IS NULL OR mime_type IN ('image/jpeg','image/png','image/webp','application/pdf')) NOT VALID,
  ADD CONSTRAINT media_assets_file_size_phase05_check CHECK (byte_size IS NULL OR byte_size BETWEEN 1 AND 26214400) NOT VALID,
  ADD CONSTRAINT media_assets_filename_safe_check CHECK (
    original_filename IS NULL OR
    (length(original_filename) BETWEEN 1 AND 255 AND original_filename NOT IN ('.','..')
      AND original_filename !~ '[[:cntrl:]/]' AND position(chr(92) in original_filename) = 0)),
  ADD CONSTRAINT media_assets_dimensions_check CHECK (
    (width_px IS NULL AND height_px IS NULL) OR
    (width_px BETWEEN 1 AND 20000 AND height_px BETWEEN 1 AND 20000
      AND width_px::bigint * height_px::bigint <= 40000000)),
  ADD CONSTRAINT media_assets_processing_status_check CHECK (
    processing_status IN ('queued','processing','review','ready','failed')),
  ADD CONSTRAINT media_assets_variant_name_check CHECK (
    variant_name IN ('original','main','thumbnail')),
  ADD CONSTRAINT media_assets_provenance_object_check CHECK (jsonb_typeof(source_provenance) = 'object'),
  ADD CONSTRAINT media_assets_key_safe_check CHECK (
    storage_key !~ '(^/|(^|/)\.\.?(/|$)|[[:cntrl:]])'
      AND position(chr(92) in storage_key) = 0);

CREATE UNIQUE INDEX media_assets_one_variant_idx
  ON public.media_assets(original_asset_id, variant_name)
  WHERE original_asset_id IS NOT NULL;
CREATE INDEX media_assets_storage_lookup_idx
  ON public.media_assets(storage_bucket, storage_key)
  WHERE storage_bucket IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX media_assets_review_queue_idx
  ON public.media_assets(processing_status, created_at)
  WHERE deleted_at IS NULL;

ALTER TABLE public.machine_media
  ADD COLUMN IF NOT EXISTS id uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS alt_text_by_locale jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS caption_by_locale jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS is_main boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD CONSTRAINT machine_media_alt_text_object_check CHECK (jsonb_typeof(alt_text_by_locale) = 'object'),
  ADD CONSTRAINT machine_media_caption_object_check CHECK (jsonb_typeof(caption_by_locale) = 'object');

CREATE INDEX machine_media_gallery_order_idx
  ON public.machine_media(machine_id, sort_order, media_id)
  WHERE deleted_at IS NULL;

ALTER TABLE public.category_media
  ADD COLUMN IF NOT EXISTS id uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS alt_text_by_locale jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS caption_by_locale jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS is_main boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD CONSTRAINT category_media_alt_text_object_check CHECK (jsonb_typeof(alt_text_by_locale) = 'object'),
  ADD CONSTRAINT category_media_caption_object_check CHECK (jsonb_typeof(caption_by_locale) = 'object');

CREATE INDEX category_media_gallery_order_idx
  ON public.category_media(category_id, sort_order, media_id)
  WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX category_media_one_main_idx
  ON public.category_media(category_id) WHERE is_main AND deleted_at IS NULL;

CREATE TRIGGER phase05_media_assets_touch
  BEFORE UPDATE ON public.media_assets
  FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();

CREATE TABLE public.company_media (
  id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  company_id uuid NOT NULL REFERENCES public.company_profile(id) ON DELETE RESTRICT,
  media_id uuid NOT NULL REFERENCES public.media_assets(id) ON DELETE RESTRICT,
  sort_order integer NOT NULL DEFAULT 0,
  is_main boolean NOT NULL DEFAULT false,
  alt_text_by_locale jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(alt_text_by_locale) = 'object'),
  caption_by_locale jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(caption_by_locale) = 'object'),
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id, media_id)
);
CREATE UNIQUE INDEX company_media_one_main_idx ON public.company_media(company_id) WHERE is_main AND deleted_at IS NULL;
CREATE INDEX company_media_gallery_order_idx ON public.company_media(company_id, sort_order, media_id) WHERE deleted_at IS NULL;
ALTER TABLE public.company_media ENABLE ROW LEVEL SECURITY;
CREATE POLICY phase05_company_media_staff_read ON public.company_media FOR SELECT TO authenticated
  USING (private.has_role('editor') OR private.has_role('admin') OR private.has_role('owner'));
CREATE POLICY phase05_company_media_public_read ON public.company_media FOR SELECT TO anon, authenticated
  USING (deleted_at IS NULL AND EXISTS (
    SELECT 1 FROM public.company_profile cp
    WHERE cp.id = company_id AND cp.publication_status = 'published' AND cp.review_status = 'approved'
  ));
REVOKE ALL ON public.company_media FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.company_media TO anon, authenticated;

CREATE TABLE public.project_media (
  id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE RESTRICT,
  media_id uuid NOT NULL REFERENCES public.media_assets(id) ON DELETE RESTRICT,
  sort_order integer NOT NULL DEFAULT 0,
  is_main boolean NOT NULL DEFAULT false,
  alt_text_by_locale jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(alt_text_by_locale) = 'object'),
  caption_by_locale jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(caption_by_locale) = 'object'),
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, media_id)
);
CREATE UNIQUE INDEX project_media_one_main_idx ON public.project_media(project_id) WHERE is_main AND deleted_at IS NULL;
CREATE INDEX project_media_gallery_order_idx ON public.project_media(project_id, sort_order, media_id) WHERE deleted_at IS NULL;
ALTER TABLE public.project_media ENABLE ROW LEVEL SECURITY;
CREATE POLICY phase05_project_media_staff_read ON public.project_media FOR SELECT TO authenticated
  USING (private.has_role('editor') OR private.has_role('admin') OR private.has_role('owner'));
CREATE POLICY phase05_project_media_public_read ON public.project_media FOR SELECT TO anon, authenticated
  USING (deleted_at IS NULL AND EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.id = project_id AND p.publication_status = 'published' AND p.review_status = 'approved' AND p.deleted_at IS NULL
  ));
REVOKE ALL ON public.project_media FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.project_media TO anon, authenticated;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['machine_media','category_media','company_media','project_media'] LOOP
    EXECUTE format('CREATE TRIGGER phase05_%I_touch BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at()',t,t);
    EXECUTE format('CREATE TRIGGER phase05_%I_audit AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.audit_row_change()',t,t);
  END LOOP;
END $$;

-- The view deliberately returns only approved, generated image variants. Its
-- security-invoker semantics preserve PHASE 04 RLS on every source relation.
CREATE OR REPLACE VIEW private.approved_media_variants
WITH (security_invoker = true) AS
SELECT
  derivative.id AS variant_id,
  derivative.original_asset_id AS asset_id,
  derivative.variant_name,
  derivative.storage_bucket,
  derivative.storage_key,
  derivative.mime_type,
  derivative.byte_size,
  derivative.width_px,
  derivative.height_px,
  derivative.created_at
FROM public.media_assets AS derivative
WHERE derivative.variant_name IN ('main','thumbnail')
  AND derivative.media_kind IN ('image','company','project','category')
  AND derivative.storage_bucket IN ('machine-images','category-images','company-assets','project-images')
  AND derivative.processing_status = 'ready'
  AND derivative.review_status = 'approved'
  AND derivative.is_public_approved
  AND derivative.deleted_at IS NULL
  AND (
    EXISTS (
      SELECT 1 FROM public.machine_media mm
      JOIN public.machines m ON m.id = mm.machine_id
      WHERE mm.media_id = derivative.original_asset_id AND mm.deleted_at IS NULL
        AND m.publication_status = 'published' AND m.review_status = 'approved'
        AND m.deleted_at IS NULL
    )
    OR EXISTS (
      SELECT 1 FROM public.category_media cm
      JOIN public.categories c ON c.id = cm.category_id
      WHERE cm.media_id = derivative.original_asset_id AND cm.deleted_at IS NULL
        AND c.publication_status = 'published' AND c.review_status = 'approved'
    )
    OR EXISTS (
      SELECT 1 FROM public.company_media cm
      JOIN public.company_profile cp ON cp.id = cm.company_id
      WHERE cm.media_id = derivative.original_asset_id AND cm.deleted_at IS NULL
        AND cp.publication_status = 'published' AND cp.review_status = 'approved'
    )
    OR EXISTS (
      SELECT 1 FROM public.project_media pm
      JOIN public.projects p ON p.id = pm.project_id
      WHERE pm.media_id = derivative.original_asset_id AND pm.deleted_at IS NULL
        AND p.publication_status = 'published' AND p.review_status = 'approved' AND p.deleted_at IS NULL
    )
    OR EXISTS (
      SELECT 1 FROM public.hero_slides hs
      WHERE hs.media_id = derivative.original_asset_id
        AND hs.publication_status = 'published' AND hs.review_status = 'approved'
    )
  );

REVOKE ALL ON private.approved_media_variants FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO service_role;
GRANT SELECT ON public.media_assets, public.machine_media, public.category_media,
  public.company_media, public.project_media, public.machines, public.categories,
  public.company_profile, public.projects, public.hero_slides TO service_role;
GRANT SELECT ON private.approved_media_variants TO service_role;

-- Restrictive guards prevent older or future permissive Phase 04 policies from
-- exposing source/original metadata to public or ordinary authenticated users.
CREATE POLICY phase05_public_media_metadata_guard
  ON public.media_assets AS RESTRICTIVE FOR SELECT TO anon
  USING (false);
CREATE POLICY phase05_auth_media_metadata_guard
  ON public.media_assets AS RESTRICTIVE FOR SELECT TO authenticated
  USING (private.has_role('editor') OR private.has_role('admin') OR private.has_role('owner'));

-- Authenticated staff can inspect registered, non-private objects. Private
-- documents require owner. Editors do not receive direct object access.
-- RLS on storage.objects is managed by Supabase.
CREATE POLICY phase05_staff_storage_read
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id IN ('machine-images','machine-documents','category-images','company-assets','project-images','media-originals','private-documents')
    AND
    (private.has_role('admin') OR private.has_role('owner'))
    AND (bucket_id <> 'private-documents' OR private.has_role('owner'))
    AND EXISTS (
      SELECT 1 FROM public.media_assets a
      WHERE a.storage_bucket = storage.objects.bucket_id
        AND a.storage_key = storage.objects.name
        AND a.deleted_at IS NULL
    )
  );

-- Restrictive deny policies make direct browser uploads, overwrites and deletes
-- impossible even if another permissive Storage policy is later added.
CREATE POLICY phase05_deny_anon_insert ON storage.objects AS RESTRICTIVE
  FOR INSERT TO anon WITH CHECK (bucket_id NOT IN ('machine-images','machine-documents','category-images','company-assets','project-images','media-originals','private-documents'));
CREATE POLICY phase05_deny_anon_update ON storage.objects AS RESTRICTIVE
  FOR UPDATE TO anon USING (bucket_id NOT IN ('machine-images','machine-documents','category-images','company-assets','project-images','media-originals','private-documents'))
  WITH CHECK (bucket_id NOT IN ('machine-images','machine-documents','category-images','company-assets','project-images','media-originals','private-documents'));
CREATE POLICY phase05_deny_anon_delete ON storage.objects AS RESTRICTIVE
  FOR DELETE TO anon USING (bucket_id NOT IN ('machine-images','machine-documents','category-images','company-assets','project-images','media-originals','private-documents'));
CREATE POLICY phase05_deny_auth_insert ON storage.objects AS RESTRICTIVE
  FOR INSERT TO authenticated WITH CHECK (bucket_id NOT IN ('machine-images','machine-documents','category-images','company-assets','project-images','media-originals','private-documents'));
CREATE POLICY phase05_deny_auth_update ON storage.objects AS RESTRICTIVE
  FOR UPDATE TO authenticated USING (bucket_id NOT IN ('machine-images','machine-documents','category-images','company-assets','project-images','media-originals','private-documents'))
  WITH CHECK (bucket_id NOT IN ('machine-images','machine-documents','category-images','company-assets','project-images','media-originals','private-documents'));
CREATE POLICY phase05_deny_auth_delete ON storage.objects AS RESTRICTIVE
  FOR DELETE TO authenticated USING (bucket_id NOT IN ('machine-images','machine-documents','category-images','company-assets','project-images','media-originals','private-documents'));

-- Anonymous clients cannot list or directly read the private buckets. A signed
-- URL is issued only by the server-side controlled retrieval interface.
CREATE POLICY phase05_deny_anon_select ON storage.objects AS RESTRICTIVE
  FOR SELECT TO anon USING (bucket_id NOT IN ('machine-images','machine-documents','category-images','company-assets','project-images','media-originals','private-documents'));
CREATE POLICY phase05_auth_storage_read_guard ON storage.objects AS RESTRICTIVE
  FOR SELECT TO authenticated USING (
    bucket_id NOT IN ('machine-images','machine-documents','category-images','company-assets','project-images','media-originals','private-documents')
    OR (
      (private.has_role('admin') OR private.has_role('owner'))
      AND (bucket_id <> 'private-documents' OR private.has_role('owner'))
      AND EXISTS (SELECT 1 FROM public.media_assets a
        WHERE a.storage_bucket = storage.objects.bucket_id AND a.storage_key = storage.objects.name
          AND a.deleted_at IS NULL)
    )
  );

COMMENT ON TABLE public.media_assets IS
  'Metadata for immutable source objects and generated variants; originals stay private and publication is explicit.';
COMMENT ON VIEW private.approved_media_variants IS
  'Trusted server-only projection of approved ready derivatives associated with published entities; never exposes originals to PostgREST clients.';

COMMIT;
