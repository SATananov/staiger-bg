BEGIN;

CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA public TO anon, authenticated;
REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated;

CREATE TYPE public.locale_code AS ENUM ('bg-BG','en-GB','el-GR','sr-Latn-RS');
CREATE TYPE public.review_state AS ENUM ('draft','in_review','approved','rejected');
CREATE TYPE public.publication_state AS ENUM ('draft','published','archived');
CREATE TYPE public.machine_condition AS ENUM ('unknown','operational','maintenance','retired');
CREATE TYPE public.listing_kind AS ENUM ('rental','sale');
CREATE TYPE public.rental_state AS ENUM ('unknown','available','reserved','rented','unavailable');
CREATE TYPE public.sale_state AS ENUM ('unknown','available','reserved','sold','withdrawn');
CREATE TYPE public.price_mode AS ENUM ('fixed','from','on_request');
CREATE TYPE public.reservation_state AS ENUM ('requested','confirmed','active','completed','cancelled');
CREATE TYPE public.user_role AS ENUM ('owner','admin','editor');

CREATE OR REPLACE FUNCTION private.touch_updated_at() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid REFERENCES public.categories(id) ON DELETE RESTRICT,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  sort_order integer NOT NULL DEFAULT 0,
  review_status public.review_state NOT NULL DEFAULT 'draft',
  publication_status public.publication_state NOT NULL DEFAULT 'draft',
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (parent_id IS NULL OR parent_id <> id)
);
CREATE TABLE public.category_translations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  locale public.locale_code NOT NULL, name text NOT NULL CHECK (length(trim(name)) > 0), description text,
  review_status public.review_state NOT NULL DEFAULT 'draft', publication_status public.publication_state NOT NULL DEFAULT 'draft',
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(category_id, locale)
);
CREATE TABLE public.manufacturers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text NOT NULL UNIQUE,
  name text NOT NULL, source_provenance jsonb NOT NULL DEFAULT '{}'::jsonb,
  review_status public.review_state NOT NULL DEFAULT 'draft', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.specification_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  stable_key text NOT NULL, value_kind text NOT NULL CHECK(value_kind IN ('text','integer','decimal','boolean')),
  unit_code text, sort_order integer NOT NULL DEFAULT 0,
  review_status public.review_state NOT NULL DEFAULT 'draft', UNIQUE(category_id, stable_key), UNIQUE(id,category_id)
);
CREATE TABLE public.specification_definition_translations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), definition_id uuid NOT NULL REFERENCES public.specification_definitions(id) ON DELETE RESTRICT,
  locale public.locale_code NOT NULL, label text NOT NULL, UNIQUE(definition_id,locale)
);
CREATE TABLE public.machines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), catalog_number text NOT NULL UNIQUE,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  manufacturer_id uuid REFERENCES public.manufacturers(id) ON DELETE RESTRICT,
  model text, serial_number text, identity_state text NOT NULL DEFAULT 'unverified'
    CHECK(identity_state IN ('unverified','provisional','confirmed','rejected')),
  condition public.machine_condition NOT NULL DEFAULT 'unknown', review_status public.review_state NOT NULL DEFAULT 'draft',
  publication_status public.publication_state NOT NULL DEFAULT 'draft', deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(id,category_id)
);
CREATE UNIQUE INDEX machines_confirmed_serial_unique ON public.machines(manufacturer_id,serial_number)
  WHERE identity_state='confirmed' AND serial_number IS NOT NULL AND deleted_at IS NULL;
CREATE TABLE public.machine_translations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), machine_id uuid NOT NULL REFERENCES public.machines(id) ON DELETE RESTRICT,
  locale public.locale_code NOT NULL, title text NOT NULL, description text,
  review_status public.review_state NOT NULL DEFAULT 'draft', publication_status public.publication_state NOT NULL DEFAULT 'draft',
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(machine_id,locale)
);
CREATE TABLE public.listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), machine_id uuid NOT NULL REFERENCES public.machines(id) ON DELETE RESTRICT,
  kind public.listing_kind NOT NULL, listing_code text NOT NULL UNIQUE,
  rental_status public.rental_state, sale_status public.sale_state,
  publication_status public.publication_state NOT NULL DEFAULT 'draft', review_status public.review_state NOT NULL DEFAULT 'draft',
  price_mode public.price_mode, amount numeric(14,2), currency char(3), price_unit text, vat_included boolean,
  deleted_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(machine_id,kind),
  CHECK ((kind='rental' AND sale_status IS NULL) OR (kind='sale' AND rental_status IS NULL)),
  CHECK (amount IS NULL OR amount >= 0),
  CHECK ((amount IS NULL AND currency IS NULL) OR (amount IS NOT NULL AND currency ~ '^[A-Z]{3}$')),
  CHECK (price_mode IS DISTINCT FROM 'on_request' OR amount IS NULL)
);
CREATE TABLE public.listing_translations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE RESTRICT,
  locale public.locale_code NOT NULL, title text NOT NULL, description text,
  review_status public.review_state NOT NULL DEFAULT 'draft', publication_status public.publication_state NOT NULL DEFAULT 'draft',
  UNIQUE(listing_id,locale)
);
CREATE TABLE public.machine_specifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), machine_id uuid NOT NULL, category_id uuid NOT NULL,
  definition_id uuid NOT NULL REFERENCES public.specification_definitions(id) ON DELETE RESTRICT,
  text_value text, integer_value bigint, decimal_value numeric(18,6), boolean_value boolean,
  review_status public.review_state NOT NULL DEFAULT 'draft',
  FOREIGN KEY(machine_id,category_id) REFERENCES public.machines(id,category_id) ON DELETE RESTRICT,
  FOREIGN KEY(definition_id,category_id) REFERENCES public.specification_definitions(id,category_id) ON DELETE RESTRICT,
  UNIQUE(machine_id,definition_id),
  CHECK (num_nonnulls(text_value,integer_value,decimal_value,boolean_value)=1)
);

CREATE TABLE public.rental_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE RESTRICT,
  rental_period daterange NOT NULL, state public.reservation_state NOT NULL DEFAULT 'requested',
  expected_return_date date, actual_return_at timestamptz, private_note text,
  created_by uuid, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT isempty(rental_period) AND lower_inc(rental_period) AND NOT upper_inc(rental_period)),
  CHECK (expected_return_date IS NULL OR expected_return_date >= lower(rental_period)),
  CHECK (actual_return_at IS NULL OR state IN ('completed','cancelled'))
);
ALTER TABLE public.rental_reservations ADD CONSTRAINT rental_reservations_no_confirmed_overlap
  EXCLUDE USING gist (listing_id WITH =, rental_period WITH &&)
  WHERE (state IN ('confirmed','active')) DEFERRABLE INITIALLY IMMEDIATE;
CREATE TABLE public.maintenance_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), machine_id uuid NOT NULL REFERENCES public.machines(id) ON DELETE RESTRICT,
  starts_at timestamptz NOT NULL, ends_at timestamptz, description text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), CHECK (ends_at IS NULL OR ends_at >= starts_at)
);
CREATE TABLE public.availability_exceptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE RESTRICT,
  exception_period daterange NOT NULL, reason text NOT NULL, verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(), CHECK(NOT isempty(exception_period))
);
CREATE TABLE public.sales_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), listing_id uuid NOT NULL UNIQUE REFERENCES public.listings(id) ON DELETE RESTRICT,
  sold_at timestamptz, amount numeric(14,2), currency char(3), source_provenance jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(), CHECK(amount IS NULL OR amount >= 0)
);

CREATE TABLE public.media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), storage_key text NOT NULL UNIQUE, sha256 char(64), mime_type text,
  byte_size bigint CHECK(byte_size IS NULL OR byte_size>=0), media_kind text NOT NULL CHECK(media_kind IN ('image','document','private_document','company','project','category')),
  original_asset_id uuid REFERENCES public.media_assets(id) ON DELETE RESTRICT,
  review_status public.review_state NOT NULL DEFAULT 'draft', is_public_approved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK(sha256 IS NULL OR sha256 ~ '^[0-9a-f]{64}$'), CHECK(NOT is_public_approved OR review_status='approved')
);
CREATE TABLE public.machine_media (
  machine_id uuid NOT NULL REFERENCES public.machines(id) ON DELETE RESTRICT,
  media_id uuid NOT NULL REFERENCES public.media_assets(id) ON DELETE RESTRICT,
  sort_order integer NOT NULL DEFAULT 0, is_main boolean NOT NULL DEFAULT false,
  PRIMARY KEY(machine_id,media_id)
);
CREATE UNIQUE INDEX machine_media_one_main ON public.machine_media(machine_id) WHERE is_main;
CREATE TABLE public.listing_documents (
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE RESTRICT,
  media_id uuid NOT NULL REFERENCES public.media_assets(id) ON DELETE RESTRICT,
  document_role text NOT NULL DEFAULT 'technical', PRIMARY KEY(listing_id,media_id)
);
CREATE TABLE public.category_media (
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  media_id uuid NOT NULL REFERENCES public.media_assets(id) ON DELETE RESTRICT,
  sort_order integer NOT NULL DEFAULT 0, PRIMARY KEY(category_id,media_id)
);

CREATE TABLE public.company_profile (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), stable_key text NOT NULL UNIQUE,
  review_status public.review_state NOT NULL DEFAULT 'draft',
  publication_status public.publication_state NOT NULL DEFAULT 'draft', updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.company_translations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES public.company_profile(id) ON DELETE RESTRICT,
  locale public.locale_code NOT NULL, name text NOT NULL, description text,
  review_status public.review_state NOT NULL DEFAULT 'draft', publication_status public.publication_state NOT NULL DEFAULT 'draft',
  UNIQUE(company_id,locale)
);
CREATE TABLE public.company_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), stable_key text NOT NULL UNIQUE, contact_value text NOT NULL,
  contact_kind text NOT NULL CHECK(contact_kind IN ('phone','email','address')), is_public boolean NOT NULL DEFAULT false,
  review_status public.review_state NOT NULL DEFAULT 'draft'
);
CREATE TABLE public.services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text NOT NULL UNIQUE, sort_order integer NOT NULL DEFAULT 0,
  review_status public.review_state NOT NULL DEFAULT 'draft', publication_status public.publication_state NOT NULL DEFAULT 'draft'
);
CREATE TABLE public.service_translations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE RESTRICT,
  locale public.locale_code NOT NULL, title text NOT NULL, description text,
  review_status public.review_state NOT NULL DEFAULT 'draft', publication_status public.publication_state NOT NULL DEFAULT 'draft', UNIQUE(service_id,locale)
);
CREATE TABLE public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text NOT NULL UNIQUE, sort_order integer NOT NULL DEFAULT 0,
  review_status public.review_state NOT NULL DEFAULT 'draft', publication_status public.publication_state NOT NULL DEFAULT 'draft', deleted_at timestamptz
);
CREATE TABLE public.project_translations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE RESTRICT,
  locale public.locale_code NOT NULL, title text NOT NULL, description text,
  review_status public.review_state NOT NULL DEFAULT 'draft', publication_status public.publication_state NOT NULL DEFAULT 'draft', UNIQUE(project_id,locale)
);
CREATE TABLE public.hero_slides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), media_id uuid REFERENCES public.media_assets(id) ON DELETE RESTRICT,
  destination_path text, sort_order integer NOT NULL DEFAULT 0, review_status public.review_state NOT NULL DEFAULT 'draft',
  publication_status public.publication_state NOT NULL DEFAULT 'draft'
);
CREATE TABLE public.hero_slide_translations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slide_id uuid NOT NULL REFERENCES public.hero_slides(id) ON DELETE RESTRICT,
  locale public.locale_code NOT NULL, title text NOT NULL, description text,
  review_status public.review_state NOT NULL DEFAULT 'draft', publication_status public.publication_state NOT NULL DEFAULT 'draft', UNIQUE(slide_id,locale)
);
CREATE TABLE public.seo_metadata (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entity_kind text NOT NULL, entity_id uuid NOT NULL,
  locale public.locale_code NOT NULL, title text, description text, canonical_path text,
  UNIQUE(entity_kind,entity_id,locale)
);
CREATE TABLE public.site_settings (
  setting_key text PRIMARY KEY, value_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_public boolean NOT NULL DEFAULT false,
  review_status public.review_state NOT NULL DEFAULT 'draft', publication_status public.publication_state NOT NULL DEFAULT 'draft'
);

CREATE TABLE public.inquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), listing_id uuid REFERENCES public.listings(id) ON DELETE RESTRICT,
  service_id uuid REFERENCES public.services(id) ON DELETE RESTRICT, contact_name text, contact_value text NOT NULL,
  message text NOT NULL, channel text NOT NULL CHECK(channel IN ('web','phone','manual')),
  state text NOT NULL DEFAULT 'new' CHECK(state IN ('new','in_progress','quoted','confirmed','closed','declined')),
  assigned_to uuid, created_at timestamptz NOT NULL DEFAULT now(), CHECK(listing_id IS NOT NULL OR service_id IS NOT NULL)
);

CREATE TABLE private.profiles (
  user_id uuid PRIMARY KEY, display_name text, disabled_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE private.user_roles (
  user_id uuid NOT NULL REFERENCES private.profiles(user_id) ON DELETE RESTRICT,
  role public.user_role NOT NULL, granted_by uuid, granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,role)
);
CREATE TABLE private.audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_id uuid, action text NOT NULL,
  entity_type text NOT NULL, entity_id uuid, occurred_at timestamptz NOT NULL DEFAULT now(), metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE TABLE private.content_revisions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, entity_type text NOT NULL, entity_id uuid NOT NULL,
  locale public.locale_code, revision_no integer NOT NULL CHECK(revision_no>0), payload jsonb NOT NULL,
  editor_id uuid, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(entity_type,entity_id,locale,revision_no)
);
CREATE TABLE private.translation_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entity_type text NOT NULL, entity_id uuid NOT NULL,
  source_locale public.locale_code NOT NULL, target_locale public.locale_code NOT NULL,
  state public.review_state NOT NULL DEFAULT 'draft', provenance jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(), CHECK(source_locale<>target_locale)
);
CREATE TABLE private.import_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), source_name text NOT NULL, source_digest char(64) NOT NULL,
  state text NOT NULL CHECK(state IN ('prepared','validated','accepted','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(), CHECK(source_digest ~ '^[0-9a-f]{64}$')
);
CREATE TABLE private.import_record_provenance (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, batch_id uuid NOT NULL REFERENCES private.import_batches(id) ON DELETE RESTRICT,
  source_entity text NOT NULL, source_record_id text NOT NULL, target_entity text, target_id uuid,
  source_payload jsonb NOT NULL, source_sha256 char(64) NOT NULL, resolution_state text NOT NULL DEFAULT 'unresolved'
    CHECK(resolution_state IN ('unresolved','mapped','rejected','reviewed')),
  review_notes text, UNIQUE(batch_id,source_entity,source_record_id), CHECK(source_sha256 ~ '^[0-9a-f]{64}$')
);
CREATE TABLE private.machine_status_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, machine_id uuid NOT NULL REFERENCES public.machines(id) ON DELETE RESTRICT,
  previous_state public.machine_condition, new_state public.machine_condition NOT NULL,
  changed_by uuid, changed_at timestamptz NOT NULL DEFAULT now(), note text
);

CREATE OR REPLACE FUNCTION private.has_role(required public.user_role) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, private, auth AS $$
  SELECT EXISTS (SELECT 1 FROM private.user_roles ur JOIN private.profiles p USING(user_id)
                 WHERE ur.user_id = auth.uid() AND ur.role = required AND p.disabled_at IS NULL)
$$;
REVOKE ALL ON FUNCTION private.has_role(public.user_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.has_role(public.user_role) TO authenticated;

CREATE OR REPLACE FUNCTION private.assign_app_role(target_user uuid, target_role public.user_role) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, private, auth AS $$
BEGIN
  IF NOT private.has_role('owner') THEN RAISE EXCEPTION 'owner authority required' USING ERRCODE='42501'; END IF;
  INSERT INTO private.profiles(user_id) VALUES(target_user) ON CONFLICT(user_id) DO NOTHING;
  INSERT INTO private.user_roles(user_id,role,granted_by) VALUES(target_user,target_role,auth.uid())
    ON CONFLICT(user_id,role) DO NOTHING;
  INSERT INTO private.audit_events(actor_id,action,entity_type,metadata)
    VALUES(auth.uid(),'role_assigned','private.user_roles',jsonb_build_object('target_user',target_user,'role',target_role));
END $$;
CREATE OR REPLACE FUNCTION private.revoke_app_role(target_user uuid, target_role public.user_role) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, private, auth AS $$
BEGIN
  IF NOT private.has_role('owner') THEN RAISE EXCEPTION 'owner authority required' USING ERRCODE='42501'; END IF;
  IF target_role='owner' AND (SELECT count(*) FROM private.user_roles WHERE role='owner')<=1 THEN
    RAISE EXCEPTION 'cannot revoke the last owner role' USING ERRCODE='23514';
  END IF;
  DELETE FROM private.user_roles WHERE user_id=target_user AND role=target_role;
  INSERT INTO private.audit_events(actor_id,action,entity_type,metadata)
    VALUES(auth.uid(),'role_revoked','private.user_roles',jsonb_build_object('target_user',target_user,'role',target_role));
END $$;
REVOKE ALL ON FUNCTION private.assign_app_role(uuid,public.user_role) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.revoke_app_role(uuid,public.user_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.assign_app_role(uuid,public.user_role),private.revoke_app_role(uuid,public.user_role) TO authenticated;

CREATE OR REPLACE FUNCTION private.enforce_publication_authority() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, private, auth AS $$
BEGIN
  IF COALESCE(current_setting('role',true),'none') IN ('none','postgres','supabase_admin','service_role') THEN RETURN NEW; END IF;
  IF current_setting('role',true)='authenticated' AND private.has_role('editor')
     AND NOT (private.has_role('owner') OR private.has_role('admin'))
     AND (NEW.publication_status<>'draft' OR NEW.review_status NOT IN ('draft','in_review')) THEN
    RAISE EXCEPTION 'editor may only modify draft or in-review content' USING ERRCODE='42501';
  END IF;
  IF NEW.publication_status='published' THEN
    IF NEW.review_status<>'approved' THEN
      RAISE EXCEPTION 'published content must be approved' USING ERRCODE='23514';
    END IF;
    IF NOT (private.has_role('owner') OR private.has_role('admin')) THEN
      RAISE EXCEPTION 'publishing requires admin or owner authority' USING ERRCODE='42501';
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.enforce_publication_authority() FROM PUBLIC;

CREATE OR REPLACE FUNCTION private.prevent_category_cycle() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE found_cycle boolean;
BEGIN
  IF NEW.parent_id IS NULL THEN RETURN NEW; END IF;
  PERFORM pg_advisory_xact_lock(40404,1);
  WITH RECURSIVE ancestors(id,parent_id) AS (
    SELECT c.id,c.parent_id FROM public.categories c WHERE c.id=NEW.parent_id
    UNION ALL SELECT c.id,c.parent_id FROM public.categories c JOIN ancestors a ON c.id=a.parent_id
  ) SELECT EXISTS(SELECT 1 FROM ancestors WHERE id=NEW.id) INTO found_cycle;
  IF found_cycle THEN RAISE EXCEPTION 'category parent cycle is not allowed' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER categories_no_cycle BEFORE INSERT OR UPDATE OF parent_id ON public.categories
  FOR EACH ROW EXECUTE FUNCTION private.prevent_category_cycle();

CREATE OR REPLACE FUNCTION private.validate_machine_specification() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE expected_kind text;
BEGIN
  SELECT value_kind INTO expected_kind FROM public.specification_definitions
    WHERE id=NEW.definition_id AND category_id=NEW.category_id;
  IF expected_kind IS NULL THEN RAISE EXCEPTION 'specification definition/category mismatch'; END IF;
  IF (expected_kind='text' AND NEW.text_value IS NULL) OR
     (expected_kind='integer' AND NEW.integer_value IS NULL) OR
     (expected_kind='decimal' AND NEW.decimal_value IS NULL) OR
     (expected_kind='boolean' AND NEW.boolean_value IS NULL) THEN
    RAISE EXCEPTION 'specification value type does not match definition' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER machine_specification_type BEFORE INSERT OR UPDATE ON public.machine_specifications
  FOR EACH ROW EXECUTE FUNCTION private.validate_machine_specification();

CREATE OR REPLACE FUNCTION private.guard_listing_edits() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, private, auth AS $$
BEGIN
  IF private.has_role('editor') AND NOT (private.has_role('admin') OR private.has_role('owner')) THEN
    IF NEW.publication_status<>'draft' OR NEW.review_status<>'draft' OR NEW.amount IS NOT NULL OR
       NEW.currency IS NOT NULL OR NEW.price_mode IS NOT NULL OR
       NEW.rental_status IS DISTINCT FROM (CASE WHEN NEW.kind='rental' THEN 'unknown'::public.rental_state ELSE NULL END) OR
       NEW.sale_status IS DISTINCT FROM (CASE WHEN NEW.kind='sale' THEN 'unknown'::public.sale_state ELSE NULL END) THEN
      RAISE EXCEPTION 'editor cannot set listing publication, price, or commercial status' USING ERRCODE='42501';
    END IF;
    IF TG_OP='UPDATE' AND (NEW.amount IS DISTINCT FROM OLD.amount OR NEW.currency IS DISTINCT FROM OLD.currency OR
       NEW.price_mode IS DISTINCT FROM OLD.price_mode OR NEW.rental_status IS DISTINCT FROM OLD.rental_status OR
       NEW.sale_status IS DISTINCT FROM OLD.sale_status) THEN
      RAISE EXCEPTION 'editor cannot modify listing price or commercial status' USING ERRCODE='42501';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER listing_edit_guard BEFORE INSERT OR UPDATE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION private.guard_listing_edits();

CREATE OR REPLACE FUNCTION private.audit_row_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, private, auth AS $$
DECLARE row_id uuid; old_row jsonb; new_row jsonb; changed_columns jsonb;
BEGIN
  IF TG_OP='DELETE' THEN old_row:=to_jsonb(OLD); row_id := (old_row->>'id')::uuid;
  ELSIF TG_OP='INSERT' THEN new_row:=to_jsonb(NEW); row_id := (new_row->>'id')::uuid;
  ELSE old_row:=to_jsonb(OLD); new_row:=to_jsonb(NEW); row_id := (new_row->>'id')::uuid; END IF;
  IF TG_OP='UPDATE' THEN
    SELECT COALESCE(jsonb_agg(k ORDER BY k),'[]'::jsonb) INTO changed_columns FROM
      (SELECT key AS k FROM jsonb_object_keys(old_row||new_row) AS keys(key)
       WHERE old_row->key IS DISTINCT FROM new_row->key) AS diff;
  ELSE changed_columns := '[]'::jsonb; END IF;
  INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id,metadata)
  VALUES(auth.uid(),lower(TG_OP),TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME,row_id,
    jsonb_build_object('transaction_id',txid_current(),'changed_columns',changed_columns));
  IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
REVOKE ALL ON FUNCTION private.audit_row_change() FROM PUBLIC;

CREATE OR REPLACE FUNCTION private.record_machine_condition() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, private, auth AS $$
BEGIN
 IF NEW.condition IS DISTINCT FROM OLD.condition THEN
   INSERT INTO private.machine_status_history(machine_id,previous_state,new_state,changed_by,note)
   VALUES(NEW.id,OLD.condition,NEW.condition,auth.uid(),'condition changed');
 END IF;
 RETURN NEW;
END $$;

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['categories','category_translations','machines','machine_translations','listings','listing_translations','projects','services','company_profile'] LOOP
   EXECUTE format('CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at()',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['categories','machines','listings','media_assets','projects','services','company_profile','inquiries'] LOOP
   EXECUTE format('CREATE TRIGGER audit_change AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.audit_row_change()',t);
 END LOOP;
END $$;
CREATE TRIGGER machine_status_audit AFTER UPDATE OF condition ON public.machines
  FOR EACH ROW EXECUTE FUNCTION private.record_machine_condition();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['categories','category_translations','manufacturers','specification_definitions','specification_definition_translations','machines','machine_translations','listings','listing_translations','machine_specifications','rental_reservations','maintenance_events','availability_exceptions','sales_records','media_assets','machine_media','listing_documents','category_media','company_profile','company_translations','company_contacts','services','service_translations','projects','project_translations','hero_slides','hero_slide_translations','seo_metadata','site_settings','inquiries'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated',t);
    EXECUTE format('CREATE POLICY staff_read ON public.%I FOR SELECT TO authenticated USING (private.has_role(''owner'') OR private.has_role(''admin'') OR private.has_role(''editor''))',t);
    EXECUTE format('CREATE POLICY staff_write ON public.%I FOR ALL TO authenticated USING (private.has_role(''owner'') OR private.has_role(''admin'') OR private.has_role(''editor'')) WITH CHECK (private.has_role(''owner'') OR private.has_role(''admin'') OR private.has_role(''editor''))',t);
  END LOOP;
END $$;

-- Content editors cannot alter identities, pricing, availability, inquiries, or history.
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['manufacturers','specification_definitions','specification_definition_translations','machines',
   'listings','machine_specifications','rental_reservations','maintenance_events','availability_exceptions','sales_records',
   'media_assets','machine_media','listing_documents','category_media','company_contacts','inquiries'] LOOP
   EXECUTE format('DROP POLICY staff_write ON public.%I',t);
   EXECUTE format('CREATE POLICY admin_owner_write ON public.%I FOR ALL TO authenticated USING (private.has_role(''owner'') OR private.has_role(''admin'')) WITH CHECK (private.has_role(''owner'') OR private.has_role(''admin''))',t);
 END LOOP;
END $$;
CREATE POLICY editor_draft_machine_insert ON public.machines FOR INSERT TO authenticated
  WITH CHECK (private.has_role('editor') AND publication_status='draft' AND identity_state='unverified' AND condition='unknown');
CREATE POLICY editor_draft_machine_update ON public.machines FOR UPDATE TO authenticated
  USING (private.has_role('editor') AND publication_status='draft')
  WITH CHECK (private.has_role('editor') AND publication_status='draft' AND identity_state='unverified' AND condition='unknown');
CREATE POLICY editor_draft_listing_insert ON public.listings FOR INSERT TO authenticated
  WITH CHECK (private.has_role('editor') AND publication_status='draft' AND review_status='draft'
    AND amount IS NULL AND currency IS NULL AND price_mode IS NULL
    AND ((kind='rental' AND rental_status='unknown' AND sale_status IS NULL) OR (kind='sale' AND sale_status='unknown' AND rental_status IS NULL)));
CREATE POLICY editor_specification_write ON public.machine_specifications FOR ALL TO authenticated
  USING (private.has_role('editor') AND review_status IN ('draft','in_review'))
  WITH CHECK (private.has_role('editor') AND review_status IN ('draft','in_review'));
CREATE POLICY editor_unapproved_media_insert ON public.media_assets FOR INSERT TO authenticated
  WITH CHECK (private.has_role('editor') AND review_status='draft' AND NOT is_public_approved);

-- Anonymous reads only the approved publication surface; no direct private writes.
CREATE POLICY public_category_read ON public.categories FOR SELECT TO anon, authenticated
  USING (publication_status='published' AND review_status='approved' AND deleted_at IS NULL);
CREATE POLICY public_machine_read ON public.machines FOR SELECT TO anon, authenticated
  USING (publication_status='published' AND review_status='approved' AND deleted_at IS NULL);
CREATE POLICY public_listing_read ON public.listings FOR SELECT TO anon, authenticated
  USING (publication_status='published' AND review_status='approved' AND deleted_at IS NULL
    AND EXISTS (SELECT 1 FROM public.machines m WHERE m.id=machine_id AND m.publication_status='published' AND m.review_status='approved' AND m.deleted_at IS NULL));
CREATE POLICY public_translation_read ON public.category_translations FOR SELECT TO anon, authenticated
  USING (publication_status='published' AND review_status='approved');
CREATE POLICY public_machine_translation_read ON public.machine_translations FOR SELECT TO anon, authenticated
  USING (publication_status='published' AND review_status='approved'
    AND EXISTS (SELECT 1 FROM public.machines m WHERE m.id=machine_id AND m.publication_status='published' AND m.review_status='approved' AND m.deleted_at IS NULL));
CREATE POLICY public_listing_translation_read ON public.listing_translations FOR SELECT TO anon, authenticated
  USING (publication_status='published' AND review_status='approved'
    AND EXISTS (SELECT 1 FROM public.listings l WHERE l.id=listing_id AND l.publication_status='published' AND l.review_status='approved' AND l.deleted_at IS NULL));
CREATE POLICY public_service_read ON public.services FOR SELECT TO anon, authenticated
  USING (publication_status='published' AND review_status='approved');
CREATE POLICY public_project_read ON public.projects FOR SELECT TO anon, authenticated
  USING (publication_status='published' AND review_status='approved' AND deleted_at IS NULL);
CREATE POLICY public_hero_read ON public.hero_slides FOR SELECT TO anon, authenticated
  USING (publication_status='published' AND review_status='approved'
    AND (media_id IS NULL OR EXISTS (SELECT 1 FROM public.media_assets a WHERE a.id=media_id AND a.is_public_approved AND a.review_status='approved' AND a.media_kind<>'private_document')));
CREATE POLICY public_media_read ON public.media_assets FOR SELECT TO anon, authenticated
  USING (is_public_approved AND review_status='approved' AND media_kind<>'private_document');
CREATE POLICY public_project_translation_read ON public.project_translations FOR SELECT TO anon, authenticated
  USING (publication_status='published' AND review_status='approved'
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id=project_id AND p.publication_status='published' AND p.review_status='approved' AND p.deleted_at IS NULL));
CREATE POLICY public_service_translation_read ON public.service_translations FOR SELECT TO anon, authenticated
  USING (publication_status='published' AND review_status='approved'
    AND EXISTS (SELECT 1 FROM public.services s WHERE s.id=service_id AND s.publication_status='published' AND s.review_status='approved'));
CREATE POLICY public_hero_translation_read ON public.hero_slide_translations FOR SELECT TO anon, authenticated
  USING (publication_status='published' AND review_status='approved'
    AND EXISTS (SELECT 1 FROM public.hero_slides s WHERE s.id=slide_id AND s.publication_status='published' AND s.review_status='approved'));
CREATE POLICY public_company_read ON public.company_profile FOR SELECT TO anon, authenticated
  USING (publication_status='published' AND review_status='approved');
CREATE POLICY public_company_translation_read ON public.company_translations FOR SELECT TO anon, authenticated
  USING (publication_status='published' AND review_status='approved'
    AND EXISTS (SELECT 1 FROM public.company_profile c WHERE c.id=company_id AND c.publication_status='published' AND c.review_status='approved'));
CREATE POLICY public_contact_read ON public.company_contacts FOR SELECT TO anon, authenticated
  USING (is_public AND review_status='approved');
CREATE POLICY public_category_media_read ON public.category_media FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.categories c WHERE c.id=category_id AND c.publication_status='published' AND c.review_status='approved')
    AND EXISTS (SELECT 1 FROM public.media_assets a WHERE a.id=media_id AND a.is_public_approved AND a.review_status='approved' AND a.media_kind<>'private_document'));
CREATE POLICY public_machine_media_read ON public.machine_media FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.machines m WHERE m.id=machine_id AND m.publication_status='published' AND m.review_status='approved')
    AND EXISTS (SELECT 1 FROM public.media_assets a WHERE a.id=media_id AND a.is_public_approved AND a.review_status='approved' AND a.media_kind<>'private_document'));
CREATE POLICY public_listing_documents_read ON public.listing_documents FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.listings l WHERE l.id=listing_id AND l.publication_status='published' AND l.review_status='approved')
    AND EXISTS (SELECT 1 FROM public.media_assets a WHERE a.id=media_id AND a.is_public_approved AND a.review_status='approved' AND a.media_kind<>'private_document'));
CREATE POLICY public_spec_definition_read ON public.specification_definitions FOR SELECT TO anon, authenticated
  USING (review_status='approved' AND EXISTS (SELECT 1 FROM public.categories c WHERE c.id=category_id AND c.publication_status='published' AND c.review_status='approved'));
CREATE POLICY public_spec_definition_translation_read ON public.specification_definition_translations FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.specification_definitions d WHERE d.id=definition_id AND d.review_status='approved'));
CREATE POLICY public_machine_specification_read ON public.machine_specifications FOR SELECT TO anon, authenticated
  USING (review_status='approved' AND EXISTS (SELECT 1 FROM public.machines m WHERE m.id=machine_id AND m.publication_status='published' AND m.review_status='approved'));
CREATE POLICY public_site_settings_read ON public.site_settings FOR SELECT TO anon, authenticated
  USING (is_public AND publication_status='published' AND review_status='approved');
DROP POLICY staff_read ON public.inquiries;
CREATE POLICY admin_owner_inquiry_read ON public.inquiries FOR SELECT TO authenticated
  USING (private.has_role('owner') OR private.has_role('admin'));

-- Explicit editor publication guard runs even for direct authenticated SQL.
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['categories','category_translations','machines','machine_translations','listings','listing_translations','services','service_translations','projects','project_translations','hero_slides','hero_slide_translations','company_profile','company_translations','site_settings'] LOOP
   EXECUTE format('CREATE TRIGGER publication_authority BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.enforce_publication_authority()',t);
 END LOOP;
END $$;

CREATE INDEX listings_machine_kind_idx ON public.listings(machine_id,kind);
CREATE INDEX listings_public_idx ON public.listings(kind,publication_status,review_status) WHERE deleted_at IS NULL;
CREATE INDEX reservations_period_idx ON public.rental_reservations USING gist(rental_period);
CREATE INDEX media_assets_sha_idx ON public.media_assets(sha256) WHERE sha256 IS NOT NULL;
CREATE INDEX inquiries_created_idx ON public.inquiries(created_at DESC);
CREATE INDEX import_provenance_source_idx ON private.import_record_provenance(batch_id,source_entity);
CREATE INDEX audit_events_entity_idx ON private.audit_events(entity_type,entity_id,occurred_at DESC);

REVOKE ALL ON ALL TABLES IN SCHEMA private FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.categories,public.category_translations,public.manufacturers,
  public.specification_definitions,public.specification_definition_translations,public.machines,public.machine_translations,
  public.listings,public.listing_translations,public.machine_specifications,public.rental_reservations,public.maintenance_events,
  public.availability_exceptions,public.sales_records,public.media_assets,public.machine_media,public.listing_documents,
  public.category_media,public.company_profile,public.company_translations,public.company_contacts,public.services,
  public.service_translations,public.projects,public.project_translations,public.hero_slides,public.hero_slide_translations,
  public.seo_metadata,public.site_settings,public.inquiries TO authenticated;
GRANT SELECT ON public.categories,public.category_translations,public.machines,public.machine_translations,
  public.listings,public.listing_translations,public.services,public.service_translations,public.projects,
  public.project_translations,public.hero_slides,public.hero_slide_translations,public.media_assets,
  public.machine_media,public.listing_documents,public.category_media,public.company_profile,
  public.company_translations,public.company_contacts,public.site_settings TO anon;
GRANT SELECT ON public.specification_definitions,public.specification_definition_translations,
  public.machine_specifications TO anon;
GRANT SELECT ON public.category_media,public.machine_media,public.listing_documents TO authenticated;
REVOKE INSERT,UPDATE,DELETE ON public.categories,public.category_translations,public.manufacturers,
  public.specification_definitions,public.specification_definition_translations,public.machines,public.machine_translations,
  public.listings,public.listing_translations,public.machine_specifications,public.rental_reservations,public.maintenance_events,
  public.availability_exceptions,public.sales_records,public.media_assets,public.machine_media,public.listing_documents,
  public.category_media,public.company_profile,public.company_translations,public.company_contacts,public.services,
  public.service_translations,public.projects,public.project_translations,public.hero_slides,public.hero_slide_translations,
  public.seo_metadata,public.site_settings,public.inquiries FROM anon;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA private FROM PUBLIC, anon, authenticated;

COMMIT;
