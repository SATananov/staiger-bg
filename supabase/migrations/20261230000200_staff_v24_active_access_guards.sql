BEGIN;

DO $guard$
DECLARE
  target text;
  fn record;
  definition text;
  needle text := 'SELECT auth.uid() IS NOT NULL';
  replacement text :=
    'SELECT auth.uid() IS NOT NULL
     AND cardinality(public.phase06_current_staff_roles()) > 0
     AND public.staff_photo_only_current() IS FALSE';
BEGIN
  FOREACH target IN ARRAY ARRAY[
    'staff_v6_site_allowed',
    'staff_v7_rental_allowed',
    'staff_v8_calendar_allowed',
    'staff_v9_service_allowed',
    'staff_v10_quote_allowed',
    'staff_v11_customer_allowed',
    'staff_v14_registry_allowed',
    'staff_v16_email_allowed',
    'staff_v17_inquiries_allowed',
    'staff_v18_notifications_allowed',
    'staff_v19_settings_allowed',
    'staff_v20_pages_allowed',
    'staff_v21_dashboard_allowed'
  ]
  LOOP
    SELECT p.oid, p.prosecdef, p.provolatile
      INTO fn
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'private'
      AND p.proname = target
      AND p.proargtypes = '25'::oidvector
      AND p.prokind = 'f';

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Missing function: %', target;
    END IF;

    IF NOT fn.prosecdef OR fn.provolatile <> 's' THEN
      RAISE EXCEPTION 'Unexpected function settings: %', target;
    END IF;

    definition := pg_get_functiondef(fn.oid);

    IF strpos(definition, needle) = 0
       OR strpos(definition, 'phase06_current_staff_roles') > 0
       OR strpos(definition, 'staff_photo_only_current') > 0 THEN
      RAISE EXCEPTION 'Unexpected function body: %', target;
    END IF;

    IF length(definition) - length(replace(definition, needle, ''))
       <> length(needle) THEN
      RAISE EXCEPTION 'Ambiguous function body: %', target;
    END IF;

    EXECUTE replace(definition, needle, replacement);
  END LOOP;
END
$guard$;

COMMIT;