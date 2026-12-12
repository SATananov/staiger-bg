-- Preserve the existing Phase 04/06 Owner, Administrator and Editor RLS
-- operations while making direct row updates participate in version checks.
-- Forward-only; no previously applied migration is changed.
BEGIN;

ALTER TABLE public.machine_translations
  ADD COLUMN IF NOT EXISTS row_version bigint NOT NULL DEFAULT 1;
ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS row_version bigint NOT NULL DEFAULT 1;
ALTER TABLE public.listing_translations
  ADD COLUMN IF NOT EXISTS row_version bigint NOT NULL DEFAULT 1;
ALTER TABLE public.machine_specifications
  ADD COLUMN IF NOT EXISTS row_version bigint NOT NULL DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.machine_translations'::regclass AND conname='machine_translations_row_version_positive') THEN
    ALTER TABLE public.machine_translations ADD CONSTRAINT machine_translations_row_version_positive CHECK(row_version>0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.listings'::regclass AND conname='listings_row_version_positive') THEN
    ALTER TABLE public.listings ADD CONSTRAINT listings_row_version_positive CHECK(row_version>0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.listing_translations'::regclass AND conname='listing_translations_row_version_positive') THEN
    ALTER TABLE public.listing_translations ADD CONSTRAINT listing_translations_row_version_positive CHECK(row_version>0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.machine_specifications'::regclass AND conname='machine_specifications_row_version_positive') THEN
    ALTER TABLE public.machine_specifications ADD CONSTRAINT machine_specifications_row_version_positive CHECK(row_version>0);
  END IF;
END $$;

-- Re-enable the existing authorized INSERT/UPDATE surfaces from Phase 04.
-- RLS policies remain authoritative, and every UPDATE must advance its version.
GRANT INSERT, UPDATE ON public.machines, public.machine_translations,
  public.listings, public.listing_translations TO authenticated;
REVOKE DELETE ON public.machines, public.machine_translations, public.listings,
  public.listing_translations, public.machine_specifications, public.machine_media,
  public.listing_documents FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.phase081_require_next_row_version() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE v_function_owner text;
BEGIN
  SELECT pg_get_userbyid(p.proowner) INTO v_function_owner FROM pg_proc p
    WHERE p.oid='private.phase081_require_next_row_version()'::regprocedure;
  IF current_user=v_function_owner THEN
    -- Trusted SECURITY DEFINER dossier RPCs advance the row inside the
    -- transaction; direct RLS-authorized callers must submit the next token.
    NEW.row_version := OLD.row_version+1;
  ELSIF NEW.row_version IS DISTINCT FROM OLD.row_version+1 THEN
    RAISE EXCEPTION 'row version must advance exactly once; reload before retrying' USING ERRCODE='40001';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.phase081_require_next_row_version() FROM PUBLIC,anon,authenticated;

CREATE TRIGGER phase081_machine_version_guard BEFORE UPDATE ON public.machines
  FOR EACH ROW EXECUTE FUNCTION private.phase081_require_next_row_version();
CREATE TRIGGER phase081_machine_translation_version_guard BEFORE UPDATE ON public.machine_translations
  FOR EACH ROW EXECUTE FUNCTION private.phase081_require_next_row_version();
CREATE TRIGGER phase081_listing_version_guard BEFORE UPDATE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION private.phase081_require_next_row_version();
CREATE TRIGGER phase081_listing_translation_version_guard BEFORE UPDATE ON public.listing_translations
  FOR EACH ROW EXECUTE FUNCTION private.phase081_require_next_row_version();
CREATE TRIGGER phase081_specification_version_guard BEFORE UPDATE ON public.machine_specifications
  FOR EACH ROW EXECUTE FUNCTION private.phase081_require_next_row_version();

CREATE OR REPLACE FUNCTION private.phase081_bump_machine_version() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  v_ids uuid[] := ARRAY[]::uuid[];
  v_seen uuid[] := ARRAY[]::uuid[];
  v_machine uuid;
  v_listing uuid;
BEGIN
  IF TG_TABLE_NAME IN ('machine_translations','machine_specifications','machine_media') THEN
    IF TG_OP <> 'INSERT' THEN v_ids := array_append(v_ids,OLD.machine_id); END IF;
    IF TG_OP <> 'DELETE' THEN v_ids := array_append(v_ids,NEW.machine_id); END IF;
  ELSIF TG_TABLE_NAME='listings' THEN
    IF TG_OP <> 'INSERT' THEN v_ids := array_append(v_ids,OLD.machine_id); END IF;
    IF TG_OP <> 'DELETE' THEN v_ids := array_append(v_ids,NEW.machine_id); END IF;
  ELSE
    IF TG_OP <> 'INSERT' THEN
      v_listing := OLD.listing_id;
      SELECT l.machine_id INTO v_machine FROM public.listings l WHERE l.id=v_listing;
      v_ids := array_append(v_ids,v_machine);
    END IF;
    IF TG_OP <> 'DELETE' THEN
      v_listing := NEW.listing_id;
      SELECT l.machine_id INTO v_machine FROM public.listings l WHERE l.id=v_listing;
      v_ids := array_append(v_ids,v_machine);
    END IF;
  END IF;
  FOREACH v_machine IN ARRAY v_ids LOOP
    IF v_machine IS NOT NULL AND NOT (v_machine=ANY(v_seen)) THEN
      UPDATE public.machines SET row_version=row_version+1,updated_at=now() WHERE id=v_machine;
      v_seen := array_append(v_seen,v_machine);
    END IF;
  END LOOP;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.phase081_bump_machine_version() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER phase081_machine_translation_aggregate_version AFTER INSERT OR UPDATE OR DELETE ON public.machine_translations
  FOR EACH ROW EXECUTE FUNCTION private.phase081_bump_machine_version();
CREATE TRIGGER phase081_listing_aggregate_version AFTER INSERT OR UPDATE OR DELETE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION private.phase081_bump_machine_version();
CREATE TRIGGER phase081_listing_translation_aggregate_version AFTER INSERT OR UPDATE OR DELETE ON public.listing_translations
  FOR EACH ROW EXECUTE FUNCTION private.phase081_bump_machine_version();

CREATE OR REPLACE FUNCTION private.phase081_owner_archive_restore_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, private, auth AS $$
BEGIN
  IF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at AND
    (NOT private.has_role('owner') OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2') THEN
    RAISE EXCEPTION 'Owner with verified MFA required for archive or restore' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.phase081_owner_archive_restore_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER phase081_owner_archive_restore_guard BEFORE UPDATE ON public.machines
  FOR EACH ROW EXECUTE FUNCTION private.phase081_owner_archive_restore_guard();

CREATE OR REPLACE FUNCTION private.phase081_no_offering_delete() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN
    RAISE EXCEPTION 'offering deletion is not available in the dossier workflow' USING ERRCODE='55000';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.phase081_no_offering_delete() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER phase081_no_offering_delete BEFORE UPDATE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION private.phase081_no_offering_delete();

COMMIT;
