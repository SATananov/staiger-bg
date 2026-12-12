BEGIN;

-- PHASE 04 installed the generic updated_at trigger on listing_translations,
-- but its table definition omitted the column that trigger writes.
ALTER TABLE public.listing_translations
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- Protect serials at the column boundary: row-level policies cannot hide one
-- column from anonymous SELECT on public.machines.
CREATE TABLE private.machine_confidential_details (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  machine_id uuid NOT NULL UNIQUE REFERENCES public.machines(id) ON DELETE RESTRICT,
  serial_number text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO private.machine_confidential_details(machine_id, serial_number)
SELECT id, serial_number FROM public.machines WHERE serial_number IS NOT NULL;

ALTER TABLE public.machines DROP COLUMN serial_number;
ALTER TABLE public.machines ADD COLUMN row_version bigint NOT NULL DEFAULT 1 CHECK(row_version > 0);

CREATE TRIGGER phase081_machine_confidential_touch
  BEFORE UPDATE ON private.machine_confidential_details
  FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();
CREATE TRIGGER phase081_machine_confidential_audit
  AFTER INSERT OR UPDATE OR DELETE ON private.machine_confidential_details
  FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();

-- Preserve the existing partial uniqueness rule after serials leave machines.
CREATE OR REPLACE FUNCTION private.phase081_validate_confirmed_serial() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, private AS $$
DECLARE
  v_machine_id uuid;
  v_manufacturer_id uuid;
  v_identity_state text;
  v_serial text;
  v_deleted boolean;
BEGIN
  IF TG_TABLE_NAME='machines' THEN
    v_machine_id := NEW.id;
    v_manufacturer_id := NEW.manufacturer_id;
    v_identity_state := NEW.identity_state;
    v_deleted := NEW.deleted_at IS NOT NULL;
    SELECT serial_number INTO v_serial FROM private.machine_confidential_details WHERE machine_id=v_machine_id;
  ELSE
    v_machine_id := NEW.machine_id;
    SELECT manufacturer_id,identity_state,(deleted_at IS NOT NULL) INTO v_manufacturer_id,v_identity_state,v_deleted
      FROM public.machines WHERE id=v_machine_id;
    v_serial := NEW.serial_number;
  END IF;
  IF v_identity_state='confirmed' AND NOT v_deleted AND v_manufacturer_id IS NOT NULL AND v_serial IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext(v_manufacturer_id::text),hashtext(v_serial));
    IF EXISTS (
      SELECT 1 FROM private.machine_confidential_details d
      JOIN public.machines m ON m.id=d.machine_id
      WHERE m.id<>v_machine_id AND m.manufacturer_id=v_manufacturer_id
        AND m.identity_state='confirmed' AND m.deleted_at IS NULL AND d.serial_number=v_serial
    ) THEN
      RAISE EXCEPTION 'confirmed serial number already exists for this manufacturer' USING ERRCODE='23505';
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.phase081_validate_confirmed_serial() FROM PUBLIC;
CREATE TRIGGER phase081_confirmed_serial_machine_guard BEFORE INSERT OR UPDATE OF manufacturer_id,identity_state,deleted_at ON public.machines
  FOR EACH ROW EXECUTE FUNCTION private.phase081_validate_confirmed_serial();
CREATE TRIGGER phase081_confirmed_serial_detail_guard BEFORE INSERT OR UPDATE OF machine_id,serial_number ON private.machine_confidential_details
  FOR EACH ROW EXECUTE FUNCTION private.phase081_validate_confirmed_serial();

CREATE OR REPLACE FUNCTION private.phase081_block_published_machine_edits() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF OLD.publication_status='published' AND (
    NEW.catalog_number IS DISTINCT FROM OLD.catalog_number OR NEW.category_id IS DISTINCT FROM OLD.category_id OR
    NEW.manufacturer_id IS DISTINCT FROM OLD.manufacturer_id OR NEW.model IS DISTINCT FROM OLD.model OR
    NEW.identity_state IS DISTINCT FROM OLD.identity_state OR NEW.condition IS DISTINCT FROM OLD.condition OR
    NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
  ) THEN
    RAISE EXCEPTION 'published machine edits require a reviewed revision' USING ERRCODE='55000';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER phase081_published_machine_guard BEFORE UPDATE ON public.machines
  FOR EACH ROW EXECUTE FUNCTION private.phase081_block_published_machine_edits();

CREATE OR REPLACE FUNCTION private.phase081_block_published_translation_edits() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF OLD.publication_status='published' AND (
    NEW.title IS DISTINCT FROM OLD.title OR NEW.description IS DISTINCT FROM OLD.description OR
    NEW.locale IS DISTINCT FROM OLD.locale OR
    to_jsonb(NEW)->'machine_id' IS DISTINCT FROM to_jsonb(OLD)->'machine_id' OR
    to_jsonb(NEW)->'listing_id' IS DISTINCT FROM to_jsonb(OLD)->'listing_id'
  ) THEN
    RAISE EXCEPTION 'published translation edits require a reviewed revision' USING ERRCODE='55000';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER phase081_published_machine_translation_guard BEFORE UPDATE ON public.machine_translations
  FOR EACH ROW EXECUTE FUNCTION private.phase081_block_published_translation_edits();
CREATE TRIGGER phase081_published_listing_translation_guard BEFORE UPDATE ON public.listing_translations
  FOR EACH ROW EXECUTE FUNCTION private.phase081_block_published_translation_edits();

CREATE OR REPLACE FUNCTION private.phase081_block_published_listing_edits() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF OLD.publication_status='published' AND (
    NEW.listing_code IS DISTINCT FROM OLD.listing_code OR NEW.amount IS DISTINCT FROM OLD.amount OR
    NEW.currency IS DISTINCT FROM OLD.currency OR NEW.price_mode IS DISTINCT FROM OLD.price_mode OR
    NEW.price_unit IS DISTINCT FROM OLD.price_unit OR NEW.vat_included IS DISTINCT FROM OLD.vat_included OR
    NEW.rental_status IS DISTINCT FROM OLD.rental_status OR NEW.sale_status IS DISTINCT FROM OLD.sale_status OR
    NEW.deleted_at IS DISTINCT FROM OLD.deleted_at OR NEW.kind IS DISTINCT FROM OLD.kind OR NEW.machine_id IS DISTINCT FROM OLD.machine_id
  ) THEN
    RAISE EXCEPTION 'published offering edits require a reviewed revision' USING ERRCODE='55000';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER phase081_published_listing_guard BEFORE UPDATE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION private.phase081_block_published_listing_edits();

CREATE OR REPLACE FUNCTION private.phase081_owner_initial_publication() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, private, auth AS $$
DECLARE requires_owner boolean;
BEGIN
  IF TG_OP='INSERT' THEN
    requires_owner := NEW.publication_status='published';
  ELSE
    requires_owner := NEW.publication_status='published' AND (
      OLD.publication_status IS DISTINCT FROM 'published' OR
      (NEW.review_status='approved' AND OLD.review_status IS DISTINCT FROM 'approved'));
  END IF;
  IF requires_owner AND (NOT private.has_role('owner') OR COALESCE(auth.jwt()->>'aal','aal1') <> 'aal2'
    OR NEW.review_status <> 'approved') THEN
    RAISE EXCEPTION 'initial publication requires approved content and Owner with verified MFA' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.phase081_block_published_machine_edits() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.phase081_block_published_translation_edits() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.phase081_block_published_listing_edits() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.phase081_owner_initial_publication() FROM PUBLIC;
CREATE TRIGGER phase081_owner_machine_publication BEFORE INSERT OR UPDATE ON public.machines
  FOR EACH ROW EXECUTE FUNCTION private.phase081_owner_initial_publication();
CREATE TRIGGER phase081_owner_listing_publication BEFORE INSERT OR UPDATE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION private.phase081_owner_initial_publication();
CREATE TRIGGER phase081_owner_machine_translation_publication BEFORE INSERT OR UPDATE ON public.machine_translations
  FOR EACH ROW EXECUTE FUNCTION private.phase081_owner_initial_publication();
CREATE TRIGGER phase081_owner_listing_translation_publication BEFORE INSERT OR UPDATE ON public.listing_translations
  FOR EACH ROW EXECUTE FUNCTION private.phase081_owner_initial_publication();

REVOKE ALL ON private.machine_confidential_details FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON private.machine_confidential_details TO authenticated;
ALTER TABLE private.machine_confidential_details ENABLE ROW LEVEL SECURITY;
CREATE POLICY phase081_serial_owner_read ON private.machine_confidential_details
  FOR SELECT TO authenticated USING (private.has_role('owner'));
CREATE POLICY phase081_serial_owner_write ON private.machine_confidential_details
  FOR ALL TO authenticated USING (private.has_role('owner')) WITH CHECK (private.has_role('owner'));

CREATE OR REPLACE FUNCTION public.phase081_save_machine_dossier(
  p_machine_id uuid,
  p_expected_version bigint,
  p_dossier jsonb
) RETURNS TABLE(machine_id uuid, row_version bigint)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth
AS $$
DECLARE
  v_machine_id uuid;
  v_version bigint;
  v_category uuid;
  v_catalog_number text;
  v_manufacturer uuid;
  v_model text;
  v_condition public.machine_condition;
  v_offering jsonb;
  v_kind public.listing_kind;
  v_listing_id uuid;
  v_code text;
  v_title text;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1') <> 'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN
    RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501';
  END IF;
  IF jsonb_typeof(p_dossier) <> 'object' OR jsonb_typeof(p_dossier->'offerings') <> 'array' THEN
    RAISE EXCEPTION 'invalid dossier payload' USING ERRCODE='22023';
  END IF;
  v_catalog_number := NULLIF(trim(p_dossier->>'catalog_number'),'');
  v_category := NULLIF(p_dossier->>'category_id','')::uuid;
  v_manufacturer := NULLIF(p_dossier->>'manufacturer_id','')::uuid;
  v_model := NULLIF(trim(p_dossier->>'model'),'');
  v_condition := COALESCE(NULLIF(p_dossier->>'condition','')::public.machine_condition,'unknown');
  IF v_catalog_number IS NULL OR length(v_catalog_number) > 80 OR v_category IS NULL THEN
    RAISE EXCEPTION 'catalog number and category are required' USING ERRCODE='23514';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.id=v_category AND c.deleted_at IS NULL) THEN
    RAISE EXCEPTION 'category not found' USING ERRCODE='23503';
  END IF;
  IF v_manufacturer IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.manufacturers m WHERE m.id=v_manufacturer) THEN
    RAISE EXCEPTION 'manufacturer not found' USING ERRCODE='23503';
  END IF;
  IF NULLIF(trim(p_dossier->>'serial_number'),'') IS NOT NULL AND NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'confidential serial information is owner-only' USING ERRCODE='42501';
  END IF;
  IF private.has_role('editor') AND NOT (private.has_role('admin') OR private.has_role('owner'))
    AND v_condition <> 'unknown' THEN
    RAISE EXCEPTION 'editor may only prepare unverified drafts' USING ERRCODE='42501';
  END IF;

  IF p_machine_id IS NULL THEN
    INSERT INTO public.machines(catalog_number,category_id,manufacturer_id,model,condition,identity_state,review_status,publication_status)
      VALUES(v_catalog_number,v_category,v_manufacturer,v_model,v_condition,'unverified','draft','draft')
      RETURNING id, machines.row_version INTO v_machine_id,v_version;
  ELSE
    UPDATE public.machines AS m SET catalog_number=v_catalog_number,category_id=v_category,
      manufacturer_id=v_manufacturer,model=v_model,condition=v_condition,
      review_status='draft',row_version=m.row_version+1,updated_at=now()
      WHERE m.id=p_machine_id AND m.row_version=p_expected_version
        AND m.publication_status='draft' AND m.deleted_at IS NULL
      RETURNING m.id,m.row_version INTO v_machine_id,v_version;
    IF v_machine_id IS NULL THEN
      IF EXISTS(SELECT 1 FROM public.machines WHERE id=p_machine_id AND publication_status='published') THEN
        RAISE EXCEPTION 'published content requires the revision workflow' USING ERRCODE='55000';
      END IF;
      RAISE EXCEPTION 'stale version or machine not editable' USING ERRCODE='40001';
    END IF;
  END IF;

  INSERT INTO public.machine_translations(machine_id,locale,title,description,review_status,publication_status)
    VALUES(v_machine_id,'bg-BG',COALESCE(NULLIF(trim(p_dossier->>'title'),''),v_catalog_number),
      NULLIF(trim(p_dossier->>'description'),''),'draft','draft')
    ON CONFLICT ON CONSTRAINT machine_translations_machine_id_locale_key DO UPDATE
      SET title=EXCLUDED.title,description=EXCLUDED.description,
      review_status='draft',publication_status='draft',updated_at=now();

  IF private.has_role('owner') THEN
    INSERT INTO private.machine_confidential_details(machine_id,serial_number)
      VALUES(v_machine_id,NULLIF(p_dossier->>'serial_number',''))
      ON CONFLICT ON CONSTRAINT machine_confidential_details_machine_id_key DO UPDATE
        SET serial_number=EXCLUDED.serial_number,updated_at=now();
  END IF;

  FOR v_offering IN SELECT value FROM jsonb_array_elements(p_dossier->'offerings') LOOP
    v_kind := (v_offering->>'kind')::public.listing_kind;
    v_code := NULLIF(trim(v_offering->>'listing_code'),'');
    v_title := NULLIF(trim(v_offering->>'title'),'');
    IF v_code IS NULL OR length(v_code)>80 OR v_title IS NULL OR length(v_title)>240 THEN
      RAISE EXCEPTION 'each offering needs a listing code and title' USING ERRCODE='23514';
    END IF;
    INSERT INTO public.listings(machine_id,kind,listing_code,rental_status,sale_status,review_status,publication_status)
      VALUES(v_machine_id,v_kind,v_code,
        CASE WHEN v_kind='rental' THEN 'unknown'::public.rental_state END,
        CASE WHEN v_kind='sale' THEN 'unknown'::public.sale_state END,'draft','draft')
      ON CONFLICT ON CONSTRAINT listings_machine_id_kind_key DO UPDATE
        SET listing_code=EXCLUDED.listing_code,review_status='draft',updated_at=now()
        WHERE listings.publication_status='draft'
      RETURNING id INTO v_listing_id;
    IF v_listing_id IS NULL THEN RAISE EXCEPTION 'published offering requires the revision workflow' USING ERRCODE='55000'; END IF;
    INSERT INTO public.listing_translations(listing_id,locale,title,description,review_status,publication_status)
      VALUES(v_listing_id,'bg-BG',v_title,NULLIF(trim(v_offering->>'description'),''),'draft','draft')
      ON CONFLICT(listing_id,locale) DO UPDATE SET title=EXCLUDED.title,description=EXCLUDED.description,
      review_status='draft',publication_status='draft';
  END LOOP;
  INSERT INTO private.content_revisions(entity_type,entity_id,locale,revision_no,payload,editor_id)
    SELECT 'machines',v_machine_id,'bg-BG',COALESCE(max(revision_no),0)+1,
      jsonb_build_object('catalog_number',v_catalog_number,'category_id',v_category,
        'manufacturer_id',v_manufacturer,'model',v_model,'condition',v_condition,
        'identity_state','unverified','title',COALESCE(NULLIF(trim(p_dossier->>'title'),''),v_catalog_number),
        'description',NULLIF(trim(p_dossier->>'description'),''),'offerings',p_dossier->'offerings'),auth.uid()
    FROM private.content_revisions WHERE entity_type='machines' AND entity_id=v_machine_id AND locale='bg-BG';
  RETURN QUERY SELECT v_machine_id,v_version;
END $$;

CREATE OR REPLACE FUNCTION public.phase081_archive_machine(p_machine_id uuid,p_expected_version bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth
AS $$
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1') <> 'aal2'
    OR NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'owner with verified MFA required' USING ERRCODE='42501';
  END IF;
  UPDATE public.machines SET deleted_at=now(),row_version=row_version+1,updated_at=now()
    WHERE id=p_machine_id AND row_version=p_expected_version AND deleted_at IS NULL AND publication_status<>'published';
  IF NOT FOUND THEN RAISE EXCEPTION 'stale, published or missing machine cannot be archived here' USING ERRCODE='40001'; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.phase081_machine_serial(p_machine_id uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth
AS $$
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1') <> 'aal2' OR NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'owner with verified MFA required' USING ERRCODE='42501';
  END IF;
  RETURN (SELECT serial_number FROM private.machine_confidential_details WHERE machine_id=p_machine_id);
END $$;

CREATE OR REPLACE FUNCTION public.phase081_restore_machine(p_machine_id uuid,p_expected_version bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth
AS $$
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1') <> 'aal2'
    OR NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'owner with verified MFA required' USING ERRCODE='42501';
  END IF;
  UPDATE public.machines SET deleted_at=NULL,row_version=row_version+1,updated_at=now()
    WHERE id=p_machine_id AND row_version=p_expected_version AND deleted_at IS NOT NULL AND publication_status<>'published';
  IF NOT FOUND THEN RAISE EXCEPTION 'stale or missing machine cannot be restored' USING ERRCODE='40001'; END IF;
END $$;

REVOKE ALL ON FUNCTION public.phase081_save_machine_dossier(uuid,bigint,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.phase081_archive_machine(uuid,bigint) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.phase081_machine_serial(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.phase081_restore_machine(uuid,bigint) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.phase081_save_machine_dossier(uuid,bigint,jsonb),public.phase081_archive_machine(uuid,bigint),public.phase081_restore_machine(uuid,bigint),public.phase081_machine_serial(uuid) TO authenticated;

COMMIT;
