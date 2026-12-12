-- Synthetic records for the Phase 08.1 migration preservation test.
-- Run only after Phase 04-06 and before Phase 08.1 in a disposable database.
BEGIN;

INSERT INTO auth.users(id, email, confirmed_at, created_at, updated_at)
VALUES
  ('00000000-0000-4000-8000-000000000101','phase081-owner@example.invalid',now(),now(),now()),
  ('00000000-0000-4000-8000-000000000102','phase081-admin@example.invalid',now(),now(),now()),
  ('00000000-0000-4000-8000-000000000103','phase081-editor@example.invalid',now(),now(),now());

INSERT INTO private.profiles(user_id, display_name) VALUES
  ('00000000-0000-4000-8000-000000000101','Synthetic Owner'),
  ('00000000-0000-4000-8000-000000000102','Synthetic Administrator'),
  ('00000000-0000-4000-8000-000000000103','Synthetic Editor');
INSERT INTO private.user_roles(user_id, role) VALUES
  ('00000000-0000-4000-8000-000000000101','owner'),
  ('00000000-0000-4000-8000-000000000102','admin'),
  ('00000000-0000-4000-8000-000000000103','editor');

INSERT INTO public.categories(id, slug, review_status, publication_status)
VALUES ('00000000-0000-4000-8000-000000000201','phase081-acceptance','approved','published');
INSERT INTO public.manufacturers(id, slug, name, review_status)
VALUES ('00000000-0000-4000-8000-000000000301','phase081-test-manufacturer','Synthetic Manufacturer','approved');

INSERT INTO public.machines(id, catalog_number, category_id, manufacturer_id, model, serial_number,
                            identity_state, condition, review_status, publication_status)
VALUES
  ('00000000-0000-4000-8000-000000000401','P081-LEGACY-PUBLIC',
   '00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000301',
   'Synthetic Model', '  ' || repeat('S',180) || '  ', 'confirmed','operational','approved','published'),
  ('00000000-0000-4000-8000-000000000402','P081-LEGACY-MISSING-MANUFACTURER',
   '00000000-0000-4000-8000-000000000201',NULL,NULL,'LEGACY-WHITESPACE-02 ',
   'provisional','unknown','draft','draft');

INSERT INTO public.machine_translations(machine_id, locale, title, description, review_status, publication_status)
VALUES
  ('00000000-0000-4000-8000-000000000401','bg-BG','Synthetic public machine','Synthetic description','approved','published'),
  ('00000000-0000-4000-8000-000000000402','bg-BG','Synthetic draft machine','Draft description','draft','draft');

INSERT INTO public.listings(id, machine_id, kind, listing_code, sale_status, publication_status,
                            review_status, price_mode, amount, currency, vat_included)
VALUES
  ('00000000-0000-4000-8000-000000000501','00000000-0000-4000-8000-000000000401',
   'sale','P081-LEGACY-SALE','available','published','approved','fixed',875.20,'EUR',true),
  ('00000000-0000-4000-8000-000000000502','00000000-0000-4000-8000-000000000402',
   'rental','P081-LEGACY-RENTAL',NULL,'draft','draft',NULL,NULL,NULL,NULL);
INSERT INTO public.listing_translations(listing_id, locale, title, description, review_status, publication_status)
VALUES
  ('00000000-0000-4000-8000-000000000501','bg-BG','Synthetic historical sale offer','Public offer','approved','published'),
  ('00000000-0000-4000-8000-000000000502','bg-BG','Synthetic rental offer','Draft offer','draft','draft');

COMMIT;
