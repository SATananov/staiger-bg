-- Keep Phase 06 Editor draft edits from overwriting Owner/Administrator
-- maintained machine identity and condition values. Editors may continue to
-- edit the fields permitted by the dossier workflow; their payload cannot
-- mutate protected machine attributes.
BEGIN;

CREATE OR REPLACE FUNCTION private.phase081_preserve_editor_machine_values() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, private, auth
AS $$
BEGIN
  IF private.has_role('editor') AND NOT (private.has_role('owner') OR private.has_role('admin')) THEN
    NEW.catalog_number := OLD.catalog_number;
    NEW.category_id := OLD.category_id;
    NEW.manufacturer_id := OLD.manufacturer_id;
    NEW.model := OLD.model;
    NEW.identity_state := OLD.identity_state;
    NEW.condition := OLD.condition;
  END IF;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION private.phase081_preserve_editor_machine_values() FROM PUBLIC, anon, authenticated;
-- Run before other BEFORE triggers so authorization-preserved values, rather
-- than untrusted Editor payload values, reach identity and serial validators.
CREATE TRIGGER phase081_00_preserve_editor_machine_values
  BEFORE UPDATE ON public.machines
  FOR EACH ROW EXECUTE FUNCTION private.phase081_preserve_editor_machine_values();

COMMIT;
