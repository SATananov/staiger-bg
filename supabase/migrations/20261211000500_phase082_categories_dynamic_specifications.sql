-- Phase 08.2: extend the existing category/definition/value model.
-- Forward-only; values remain attached to their original category and type.
BEGIN;

ALTER TABLE public.categories
  ADD COLUMN is_active boolean NOT NULL DEFAULT true;
ALTER TABLE public.specification_definitions
  ADD COLUMN is_required boolean NOT NULL DEFAULT false,
  ADD COLUMN is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN allowed_values text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN allowed_units text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN minimum_value numeric,
  ADD COLUMN maximum_value numeric;
ALTER TABLE public.specification_definitions
  DROP CONSTRAINT specification_definitions_value_kind_check,
  ADD CONSTRAINT specification_definitions_value_kind_check
    CHECK (value_kind IN ('text','integer','decimal','boolean','enum','dimensions')),
  ADD CONSTRAINT specification_definitions_value_range_check
    CHECK (minimum_value IS NULL OR maximum_value IS NULL OR minimum_value <= maximum_value),
  ADD CONSTRAINT specification_definitions_enum_options_check
    CHECK (value_kind <> 'enum' OR cardinality(allowed_values) > 0);
UPDATE public.specification_definitions
  SET allowed_units=ARRAY[unit_code]
  WHERE unit_code IS NOT NULL AND cardinality(allowed_units)=0;

ALTER TABLE public.machine_specifications
  ADD COLUMN enum_value text,
  ADD COLUMN dimensions_value jsonb,
  ADD COLUMN value_unit text,
  ADD COLUMN raw_value text;
ALTER TABLE public.machine_specifications
  DROP CONSTRAINT machine_specifications_check,
  ADD CONSTRAINT machine_specifications_one_typed_value
    CHECK (num_nonnulls(text_value,integer_value,decimal_value,boolean_value,enum_value,dimensions_value)=1);

CREATE OR REPLACE FUNCTION private.phase082_default_definition_units() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF cardinality(NEW.allowed_units)=0 AND NEW.unit_code IS NOT NULL THEN NEW.allowed_units:=ARRAY[NEW.unit_code]; END IF;
  IF NEW.unit_code IS NOT NULL AND NOT (NEW.unit_code=ANY(NEW.allowed_units)) THEN
    RAISE EXCEPTION 'base unit must be in allowed units' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.phase082_default_definition_units() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER phase082_default_definition_units BEFORE INSERT OR UPDATE OF unit_code,allowed_units ON public.specification_definitions
  FOR EACH ROW EXECUTE FUNCTION private.phase082_default_definition_units();
CREATE OR REPLACE FUNCTION private.phase082_validate_machine_specification() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE d public.specification_definitions%ROWTYPE; v_number numeric; part record; v_dimension_count integer := 0;
BEGIN
  SELECT * INTO d FROM public.specification_definitions
    WHERE id=NEW.definition_id AND category_id=NEW.category_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'specification definition/category mismatch' USING ERRCODE='23503'; END IF;
  IF NOT d.is_active THEN RAISE EXCEPTION 'inactive specification definition cannot be changed' USING ERRCODE='23514'; END IF;
  IF NEW.text_value IS NOT NULL AND d.value_kind <> 'text' OR
     NEW.integer_value IS NOT NULL AND d.value_kind <> 'integer' OR
     NEW.decimal_value IS NOT NULL AND d.value_kind <> 'decimal' OR
     NEW.boolean_value IS NOT NULL AND d.value_kind <> 'boolean' OR
     NEW.enum_value IS NOT NULL AND d.value_kind <> 'enum' OR
     NEW.dimensions_value IS NOT NULL AND d.value_kind <> 'dimensions' THEN
    RAISE EXCEPTION 'specification value type does not match definition' USING ERRCODE='23514';
  END IF;
  NEW.value_unit := COALESCE(NEW.value_unit,d.unit_code);
  IF NEW.value_unit IS NOT NULL AND (cardinality(d.allowed_units)=0 OR NOT (NEW.value_unit=ANY(d.allowed_units))) THEN
    RAISE EXCEPTION 'unit is not allowed for specification' USING ERRCODE='23514';
  END IF;
  IF d.value_kind IN ('integer','decimal') THEN
    v_number := COALESCE(NEW.integer_value::numeric,NEW.decimal_value);
    IF d.minimum_value IS NOT NULL AND v_number < d.minimum_value OR
       d.maximum_value IS NOT NULL AND v_number > d.maximum_value THEN
      RAISE EXCEPTION 'specification value is outside the configured range' USING ERRCODE='23514';
    END IF;
  ELSIF d.value_kind='enum' THEN
    IF NEW.enum_value IS NULL OR NOT (NEW.enum_value=ANY(d.allowed_values)) THEN
      RAISE EXCEPTION 'enumerated value is not permitted' USING ERRCODE='23514';
    END IF;
  ELSIF d.value_kind='dimensions' THEN
    IF jsonb_typeof(NEW.dimensions_value)<>'object' OR NEW.dimensions_value='{}'::jsonb THEN
      RAISE EXCEPTION 'dimensions must be a non-empty object' USING ERRCODE='23514';
    END IF;
    FOR part IN SELECT key,value FROM jsonb_each(NEW.dimensions_value) LOOP
      v_dimension_count := v_dimension_count+1;
      IF part.key NOT IN ('length','width','height','depth') OR jsonb_typeof(part.value)<>'object'
         OR jsonb_typeof(part.value->'value') NOT IN ('number','string') OR (part.value->>'value') !~ '^-?[0-9]+(?:[.][0-9]+)?$' OR jsonb_typeof(part.value->'unit')<>'string' THEN
        RAISE EXCEPTION 'dimension components require numeric value and unit' USING ERRCODE='23514';
      END IF;
      v_number := (part.value->>'value')::numeric;
      IF d.minimum_value IS NOT NULL AND v_number < d.minimum_value OR
         d.maximum_value IS NOT NULL AND v_number > d.maximum_value THEN
        RAISE EXCEPTION 'dimension value is outside the configured range' USING ERRCODE='23514';
      END IF;
      IF cardinality(d.allowed_units)=0 OR NOT ((part.value->>'unit')=ANY(d.allowed_units)) THEN
        RAISE EXCEPTION 'dimension unit is not allowed for specification' USING ERRCODE='23514';
      END IF;
    END LOOP;
    IF v_dimension_count=0 THEN RAISE EXCEPTION 'dimensions are empty' USING ERRCODE='23514'; END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.phase082_validate_machine_specification() FROM PUBLIC,anon,authenticated;
DROP TRIGGER machine_specification_type ON public.machine_specifications;
CREATE TRIGGER phase082_machine_specification_type BEFORE INSERT OR UPDATE ON public.machine_specifications
  FOR EACH ROW EXECUTE FUNCTION private.phase082_validate_machine_specification();

CREATE OR REPLACE FUNCTION private.phase082_machine_category_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF TG_OP='UPDATE' AND NEW.category_id IS DISTINCT FROM OLD.category_id AND
    EXISTS(SELECT 1 FROM public.machine_specifications WHERE machine_id=OLD.id) THEN
    RAISE EXCEPTION 'category change blocked while specifications exist; values must be reviewed and mapped first' USING ERRCODE='23514';
  END IF;
  IF (TG_OP='INSERT' OR NEW.category_id IS DISTINCT FROM OLD.category_id) AND NOT EXISTS (
    SELECT 1 FROM public.categories c WHERE c.id=NEW.category_id AND c.deleted_at IS NULL AND c.is_active
  ) THEN
    RAISE EXCEPTION 'new machine category must be active' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.phase082_machine_category_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER phase082_machine_category_guard BEFORE INSERT OR UPDATE OF category_id ON public.machines
  FOR EACH ROW EXECUTE FUNCTION private.phase082_machine_category_guard();

CREATE OR REPLACE FUNCTION private.phase082_specification_identity_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF NEW.machine_id IS DISTINCT FROM OLD.machine_id OR NEW.category_id IS DISTINCT FROM OLD.category_id OR
     NEW.definition_id IS DISTINCT FROM OLD.definition_id THEN
    RAISE EXCEPTION 'machine specification identity is immutable' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.phase082_specification_identity_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER phase082_specification_identity_guard BEFORE UPDATE ON public.machine_specifications
  FOR EACH ROW EXECUTE FUNCTION private.phase082_specification_identity_guard();

-- Phase 04 audits categories but did not attach audit triggers to translations or specification rows.
CREATE TRIGGER phase082_category_translation_audit AFTER INSERT OR UPDATE OR DELETE ON public.category_translations
  FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
CREATE TRIGGER phase082_specification_definition_audit AFTER INSERT OR UPDATE OR DELETE ON public.specification_definitions
  FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
CREATE TRIGGER phase082_specification_translation_audit AFTER INSERT OR UPDATE OR DELETE ON public.specification_definition_translations
  FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
CREATE TRIGGER phase082_machine_specification_audit AFTER INSERT OR UPDATE OR DELETE ON public.machine_specifications
  FOR EACH ROW EXECUTE FUNCTION private.audit_row_change();
-- The accepted Phase 08.1 phase081_spec_version trigger already bumps machine row_version for specification writes; reuse it without a duplicate trigger.
REVOKE INSERT,UPDATE,DELETE ON public.categories,public.category_translations,public.specification_definitions,public.specification_definition_translations FROM PUBLIC,anon,authenticated;

DROP POLICY IF EXISTS staff_write ON public.categories;
DROP POLICY IF EXISTS admin_owner_write ON public.categories;
DROP POLICY IF EXISTS staff_write ON public.category_translations;
DROP POLICY IF EXISTS admin_owner_write ON public.category_translations;
DROP POLICY IF EXISTS staff_write ON public.specification_definitions;
DROP POLICY IF EXISTS admin_owner_write ON public.specification_definitions;
DROP POLICY IF EXISTS staff_write ON public.specification_definition_translations;
DROP POLICY IF EXISTS admin_owner_write ON public.specification_definition_translations;
CREATE POLICY phase082_category_admin_write ON public.categories FOR ALL TO authenticated
  USING (COALESCE(auth.jwt()->>'aal','aal1')='aal2' AND (private.has_role('owner') OR private.has_role('admin')))
  WITH CHECK (COALESCE(auth.jwt()->>'aal','aal1')='aal2' AND (private.has_role('owner') OR private.has_role('admin')));
CREATE POLICY phase082_category_translation_admin_write ON public.category_translations FOR ALL TO authenticated
  USING (COALESCE(auth.jwt()->>'aal','aal1')='aal2' AND (private.has_role('owner') OR private.has_role('admin')))
  WITH CHECK (COALESCE(auth.jwt()->>'aal','aal1')='aal2' AND (private.has_role('owner') OR private.has_role('admin')));
CREATE POLICY phase082_spec_definition_admin_write ON public.specification_definitions FOR ALL TO authenticated
  USING (COALESCE(auth.jwt()->>'aal','aal1')='aal2' AND (private.has_role('owner') OR private.has_role('admin')))
  WITH CHECK (COALESCE(auth.jwt()->>'aal','aal1')='aal2' AND (private.has_role('owner') OR private.has_role('admin')));
CREATE POLICY phase082_spec_translation_admin_write ON public.specification_definition_translations FOR ALL TO authenticated
  USING (COALESCE(auth.jwt()->>'aal','aal1')='aal2' AND (private.has_role('owner') OR private.has_role('admin')))
  WITH CHECK (COALESCE(auth.jwt()->>'aal','aal1')='aal2' AND (private.has_role('owner') OR private.has_role('admin')));
DROP POLICY IF EXISTS staff_write ON public.machine_specifications;
DROP POLICY IF EXISTS admin_owner_write ON public.machine_specifications;
DROP POLICY IF EXISTS editor_specification_write ON public.machine_specifications;
CREATE POLICY phase082_machine_specification_write ON public.machine_specifications FOR ALL TO authenticated
  USING (COALESCE(auth.jwt()->>'aal','aal1')='aal2' AND
    ((private.has_role('owner') OR private.has_role('admin')) OR
      (private.has_role('editor') AND review_status IN ('draft','in_review') AND EXISTS(
        SELECT 1 FROM public.machines m WHERE m.id=machine_id AND m.publication_status='draft' AND m.deleted_at IS NULL))))
  WITH CHECK (COALESCE(auth.jwt()->>'aal','aal1')='aal2' AND review_status IN ('draft','in_review') AND EXISTS(
    SELECT 1 FROM public.machines m WHERE m.id=machine_id AND m.category_id=public.machine_specifications.category_id AND m.publication_status='draft' AND m.deleted_at IS NULL)
    AND (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')));

CREATE OR REPLACE FUNCTION public.phase082_save_category(
  p_category_id uuid,p_slug text,p_is_active boolean,p_sort_order integer,p_translations jsonb
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth AS $$
DECLARE v_id uuid; v_status public.publication_state; item jsonb; v_locale public.locale_code; v_name text;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR
     NOT (private.has_role('owner') OR private.has_role('admin')) THEN
    RAISE EXCEPTION 'Owner or Administrator with verified MFA required' USING ERRCODE='42501';
  END IF;
  IF p_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' OR length(p_slug)>100 OR p_sort_order IS NULL OR
     jsonb_typeof(p_translations) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'invalid category fields' USING ERRCODE='22023'; END IF;
  IF p_category_id IS NULL THEN
    INSERT INTO public.categories(slug,is_active,sort_order) VALUES(p_slug,p_is_active,p_sort_order) RETURNING id INTO v_id;
  ELSE
    SELECT publication_status INTO v_status FROM public.categories WHERE id=p_category_id AND deleted_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'category missing or archived' USING ERRCODE='23503'; END IF;
    IF v_status='published' AND EXISTS(
      SELECT 1 FROM public.category_translations t WHERE t.category_id=p_category_id
      AND EXISTS(SELECT 1 FROM jsonb_array_elements(p_translations) e WHERE e->>'locale'=t.locale::text AND e->>'name' IS DISTINCT FROM t.name)
    ) THEN RAISE EXCEPTION 'published category text requires the review workflow' USING ERRCODE='55000'; END IF;
    IF v_status='published' AND EXISTS(SELECT 1 FROM jsonb_array_elements(p_translations) e WHERE NOT EXISTS(
      SELECT 1 FROM public.category_translations t WHERE t.category_id=p_category_id AND t.locale::text=e->>'locale')) THEN
      RAISE EXCEPTION 'published category text requires the review workflow' USING ERRCODE='55000'; END IF;
    IF v_status='published' AND p_slug IS DISTINCT FROM (SELECT slug FROM public.categories WHERE id=p_category_id) THEN
      RAISE EXCEPTION 'published category slug requires the review workflow' USING ERRCODE='55000'; END IF;
    UPDATE public.categories SET slug=p_slug,is_active=p_is_active,sort_order=p_sort_order WHERE id=p_category_id;
    v_id:=p_category_id;
  END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(p_translations) LOOP
    v_locale:=(item->>'locale')::public.locale_code; v_name:=item->>'name';
    IF v_name IS NULL OR length(btrim(v_name))=0 OR length(v_name)>160 THEN RAISE EXCEPTION 'category translation needs a name' USING ERRCODE='23514'; END IF;
    INSERT INTO public.category_translations(category_id,locale,name,description)
      VALUES(v_id,v_locale,v_name,NULLIF(item->>'description',''))
      ON CONFLICT(category_id,locale) DO UPDATE SET name=EXCLUDED.name,description=EXCLUDED.description,
        review_status='draft',publication_status='draft',updated_at=now()
      WHERE (SELECT publication_status FROM public.categories WHERE id=v_id)<>'published';
  END LOOP;
  IF NOT EXISTS(SELECT 1 FROM public.category_translations WHERE category_id=v_id AND locale='bg-BG') THEN
    RAISE EXCEPTION 'Bulgarian category name is required' USING ERRCODE='23514'; END IF;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.phase082_save_specification_definition(
  p_definition_id uuid,p_category_id uuid,p_stable_key text,p_value_kind text,p_unit_code text,
  p_is_required boolean,p_is_active boolean,p_sort_order integer,p_allowed_values text[],p_allowed_units text[],
  p_minimum_value numeric,p_maximum_value numeric,p_translations jsonb
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, private, auth AS $$
DECLARE v_id uuid; v_existing_category uuid; v_status public.review_state; item jsonb; v_locale public.locale_code; v_label text; v_allowed_units text[];
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR
     NOT (private.has_role('owner') OR private.has_role('admin')) THEN
    RAISE EXCEPTION 'Owner or Administrator with verified MFA required' USING ERRCODE='42501';
  END IF;
  IF p_category_id IS NULL OR p_value_kind IS NULL OR p_stable_key !~ '^[a-z][a-z0-9_]{0,80}$' OR
     p_value_kind NOT IN ('text','integer','decimal','boolean','enum','dimensions') OR
     p_sort_order IS NULL OR jsonb_typeof(p_translations) IS DISTINCT FROM 'array' OR
     (p_minimum_value IS NOT NULL AND p_maximum_value IS NOT NULL AND p_minimum_value>p_maximum_value) THEN
    RAISE EXCEPTION 'invalid specification definition fields' USING ERRCODE='22023';
  END IF;
  v_allowed_units:=COALESCE(p_allowed_units,ARRAY[]::text[]);
  IF p_unit_code IS NOT NULL AND cardinality(v_allowed_units)=0 THEN v_allowed_units:=ARRAY[p_unit_code]; END IF;
  IF p_unit_code IS NOT NULL AND NOT (p_unit_code=ANY(v_allowed_units)) THEN RAISE EXCEPTION 'base unit must be in allowed units' USING ERRCODE='23514'; END IF;
  IF p_value_kind='enum' AND COALESCE(cardinality(p_allowed_values),0)=0 THEN
    RAISE EXCEPTION 'enumerated definitions require permitted values' USING ERRCODE='23514'; END IF;
  IF p_value_kind='dimensions' AND cardinality(v_allowed_units)=0 THEN
    RAISE EXCEPTION 'dimension definitions require controlled units' USING ERRCODE='23514'; END IF;
  IF p_definition_id IS NULL THEN
    INSERT INTO public.specification_definitions(category_id,stable_key,value_kind,unit_code,is_required,is_active,sort_order,
      allowed_values,allowed_units,minimum_value,maximum_value,review_status)
    VALUES(p_category_id,p_stable_key,p_value_kind,p_unit_code,p_is_required,p_is_active,p_sort_order,
      COALESCE(p_allowed_values,ARRAY[]::text[]),v_allowed_units,p_minimum_value,p_maximum_value,'draft')
    RETURNING id INTO v_id;
  ELSE
    SELECT category_id,review_status INTO v_existing_category,v_status FROM public.specification_definitions WHERE id=p_definition_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'specification definition not found' USING ERRCODE='23503'; END IF;
    IF v_existing_category IS DISTINCT FROM p_category_id AND EXISTS(SELECT 1 FROM public.machine_specifications WHERE definition_id=p_definition_id) THEN
      RAISE EXCEPTION 'definition category change blocked while values exist' USING ERRCODE='23514'; END IF;
    IF EXISTS(SELECT 1 FROM public.machine_specifications WHERE definition_id=p_definition_id) AND (
      p_stable_key IS DISTINCT FROM (SELECT stable_key FROM public.specification_definitions WHERE id=p_definition_id) OR
      p_value_kind IS DISTINCT FROM (SELECT value_kind FROM public.specification_definitions WHERE id=p_definition_id) OR
      p_unit_code IS DISTINCT FROM (SELECT unit_code FROM public.specification_definitions WHERE id=p_definition_id) OR
      COALESCE(p_allowed_values,ARRAY[]::text[]) IS DISTINCT FROM (SELECT allowed_values FROM public.specification_definitions WHERE id=p_definition_id) OR
      v_allowed_units IS DISTINCT FROM (SELECT allowed_units FROM public.specification_definitions WHERE id=p_definition_id) OR
      p_minimum_value IS DISTINCT FROM (SELECT minimum_value FROM public.specification_definitions WHERE id=p_definition_id) OR
      p_maximum_value IS DISTINCT FROM (SELECT maximum_value FROM public.specification_definitions WHERE id=p_definition_id)
    ) THEN RAISE EXCEPTION 'specification type, units or bounds cannot change while values exist' USING ERRCODE='23514'; END IF;
    IF EXISTS(SELECT 1 FROM public.machine_specifications s JOIN public.machines m ON m.id=s.machine_id
      WHERE s.definition_id=p_definition_id AND m.publication_status='published') THEN
      RAISE EXCEPTION 'definition is used by published content and requires the review workflow' USING ERRCODE='55000'; END IF;
    UPDATE public.specification_definitions SET category_id=p_category_id,stable_key=p_stable_key,value_kind=p_value_kind,
      unit_code=p_unit_code,is_required=p_is_required,is_active=p_is_active,sort_order=p_sort_order,
      allowed_values=COALESCE(p_allowed_values,ARRAY[]::text[]),allowed_units=v_allowed_units,
      minimum_value=p_minimum_value,maximum_value=p_maximum_value,review_status='draft' WHERE id=p_definition_id;
    v_id:=p_definition_id;
  END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(p_translations) LOOP
    v_locale:=(item->>'locale')::public.locale_code; v_label:=item->>'label';
    IF v_label IS NULL OR length(btrim(v_label))=0 OR length(v_label)>160 THEN RAISE EXCEPTION 'specification translation needs a label' USING ERRCODE='23514'; END IF;
    INSERT INTO public.specification_definition_translations(definition_id,locale,label) VALUES(v_id,v_locale,v_label)
      ON CONFLICT(definition_id,locale) DO UPDATE SET label=EXCLUDED.label;
  END LOOP;
  IF NOT EXISTS(SELECT 1 FROM public.specification_definition_translations WHERE definition_id=v_id AND locale='bg-BG') THEN
    RAISE EXCEPTION 'Bulgarian specification label is required' USING ERRCODE='23514'; END IF;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.phase082_save_machine_specifications(
  p_machine_id uuid,p_expected_version bigint,p_values jsonb
) RETURNS TABLE(machine_id uuid,row_version bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, private, auth AS $$
DECLARE m public.machines%ROWTYPE; item jsonb; d public.specification_definitions%ROWTYPE;
  v_text text; v_integer bigint; v_decimal numeric; v_boolean boolean; v_enum text; v_dimensions jsonb; v_unit text; v_raw text;
  v_revision integer; v_changed boolean := false; v_rows integer; v_snapshot jsonb;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR
     NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN
    RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501'; END IF;
  IF jsonb_typeof(p_values) IS DISTINCT FROM 'array' OR jsonb_array_length(p_values)>200 THEN RAISE EXCEPTION 'invalid specification payload' USING ERRCODE='22023'; END IF;
  SELECT * INTO m FROM public.machines WHERE id=p_machine_id FOR UPDATE;
  IF NOT FOUND OR m.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'machine missing or archived' USING ERRCODE='23503'; END IF;
  IF m.row_version<>p_expected_version THEN RAISE EXCEPTION 'stale machine dossier version' USING ERRCODE='40001'; END IF;
  IF m.publication_status<>'draft' THEN RAISE EXCEPTION 'published content requires the review workflow' USING ERRCODE='55000'; END IF;
  IF jsonb_array_length(p_values)>0 AND EXISTS(
    SELECT 1 FROM jsonb_array_elements(p_values) x GROUP BY x->>'definition_id' HAVING count(*)>1
  ) THEN RAISE EXCEPTION 'duplicate specification definition' USING ERRCODE='22023'; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(p_values) LOOP
    SELECT * INTO d FROM public.specification_definitions WHERE id=(item->>'definition_id')::uuid
      AND category_id=m.category_id AND is_active FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'definition is missing, inactive or belongs to another category' USING ERRCODE='23503'; END IF;
    v_text:=NULL; v_integer:=NULL; v_decimal:=NULL; v_boolean:=NULL; v_enum:=NULL; v_dimensions:=NULL;
    v_unit:=NULLIF(item->>'value_unit','');
    v_raw:=CASE WHEN item ? 'raw_value' THEN item->>'raw_value' ELSE (SELECT raw_value FROM public.machine_specifications WHERE public.machine_specifications.machine_id=m.id AND public.machine_specifications.definition_id=d.id) END;
    CASE d.value_kind
      WHEN 'text' THEN v_text:=item->>'text_value';
      WHEN 'integer' THEN v_integer:=NULLIF(item->>'integer_value','')::bigint;
      WHEN 'decimal' THEN v_decimal:=NULLIF(item->>'decimal_value','')::numeric;
      WHEN 'boolean' THEN v_boolean:=NULLIF(item->>'boolean_value','')::boolean;
      WHEN 'enum' THEN v_enum:=item->>'enum_value';
      WHEN 'dimensions' THEN v_dimensions:=item->'dimensions_value';
    END CASE;
    IF num_nonnulls(v_text,v_integer,v_decimal,v_boolean,v_enum,v_dimensions)=0 THEN
      CONTINUE; -- Blank form fields preserve any existing source or normalized value.
    END IF;
    INSERT INTO public.machine_specifications(machine_id,category_id,definition_id,text_value,integer_value,decimal_value,
      boolean_value,enum_value,dimensions_value,value_unit,raw_value,review_status)
    VALUES(m.id,m.category_id,d.id,v_text,v_integer,v_decimal,v_boolean,v_enum,v_dimensions,v_unit,v_raw,'draft')
    ON CONFLICT ON CONSTRAINT machine_specifications_machine_id_definition_id_key DO UPDATE SET text_value=EXCLUDED.text_value,integer_value=EXCLUDED.integer_value,
      decimal_value=EXCLUDED.decimal_value,boolean_value=EXCLUDED.boolean_value,enum_value=EXCLUDED.enum_value,
      dimensions_value=COALESCE(public.machine_specifications.dimensions_value,'{}'::jsonb) || EXCLUDED.dimensions_value,value_unit=EXCLUDED.value_unit,raw_value=EXCLUDED.raw_value,review_status='draft'
    WHERE (public.machine_specifications.text_value,public.machine_specifications.integer_value,
      public.machine_specifications.decimal_value,public.machine_specifications.boolean_value,
      public.machine_specifications.enum_value,public.machine_specifications.dimensions_value,
      public.machine_specifications.value_unit,public.machine_specifications.raw_value,public.machine_specifications.review_status)
      IS DISTINCT FROM (EXCLUDED.text_value,EXCLUDED.integer_value,EXCLUDED.decimal_value,EXCLUDED.boolean_value,
      EXCLUDED.enum_value,EXCLUDED.dimensions_value,EXCLUDED.value_unit,EXCLUDED.raw_value,EXCLUDED.review_status);
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows>0 THEN v_changed:=true; END IF;
  END LOOP;
  IF NOT v_changed THEN RETURN QUERY SELECT m.id,(SELECT public.machines.row_version FROM public.machines WHERE public.machines.id=m.id); RETURN; END IF;
  SELECT COALESCE(jsonb_agg(to_jsonb(s) ORDER BY s.definition_id),'[]'::jsonb) INTO v_snapshot FROM public.machine_specifications s WHERE s.machine_id=m.id;
  SELECT COALESCE(max(revision_no),0)+1 INTO v_revision FROM private.content_revisions
    WHERE entity_type='machine_specifications' AND entity_id=m.id AND locale IS NULL;
  INSERT INTO private.content_revisions(entity_type,entity_id,locale,revision_no,payload,editor_id)
    VALUES('machine_specifications',m.id,NULL,v_revision,jsonb_build_object('category_id',m.category_id,'specifications',v_snapshot),auth.uid());
  RETURN QUERY SELECT m.id,(SELECT public.machines.row_version FROM public.machines WHERE public.machines.id=m.id);
END $$;

CREATE OR REPLACE VIEW public.phase082_machine_specification_completeness WITH (security_invoker=true) AS
SELECT m.id AS machine_id,m.category_id,
  count(d.id) FILTER (WHERE d.is_required) AS required_count,
  count(d.id) FILTER (WHERE d.is_required AND s.id IS NOT NULL) AS completed_required_count,
  COALESCE(jsonb_agg(jsonb_build_object('definition_id',d.id,'stable_key',d.stable_key)
    ORDER BY d.sort_order,d.stable_key) FILTER (WHERE d.is_required AND s.id IS NULL),'[]'::jsonb) AS missing_required
FROM public.machines m
LEFT JOIN public.specification_definitions d ON d.category_id=m.category_id AND d.is_active
LEFT JOIN public.machine_specifications s ON s.machine_id=m.id AND s.definition_id=d.id
GROUP BY m.id,m.category_id;

REVOKE ALL ON FUNCTION public.phase082_save_category(uuid,text,boolean,integer,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.phase082_save_specification_definition(uuid,uuid,text,text,text,boolean,boolean,integer,text[],text[],numeric,numeric,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.phase082_save_machine_specifications(uuid,bigint,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.phase082_save_category(uuid,text,boolean,integer,jsonb),
  public.phase082_save_specification_definition(uuid,uuid,text,text,text,boolean,boolean,integer,text[],text[],numeric,numeric,jsonb),
  public.phase082_save_machine_specifications(uuid,bigint,jsonb) TO authenticated;
GRANT SELECT ON public.phase082_machine_specification_completeness TO authenticated;

COMMIT;