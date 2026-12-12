-- Phase 08.2 targeted acceptance corrections: exact unit comparison, complete dimensions,
-- completeness feedback support, and explicit published-category review errors.
BEGIN;

-- Only these explicitly listed, dimensionally compatible units convert to one another.
-- All other units compare only to themselves; no inferred/M09 conversions are added.
CREATE TABLE private.phase082_approved_unit_conversions (
  unit_code text PRIMARY KEY,
  physical_dimension text NOT NULL,
  canonical_unit text NOT NULL,
  factor_to_canonical numeric NOT NULL CHECK (factor_to_canonical > 0),
  CHECK (length(unit_code) BETWEEN 1 AND 32)
);
INSERT INTO private.phase082_approved_unit_conversions(unit_code,physical_dimension,canonical_unit,factor_to_canonical) VALUES
  ('m','length','m',1),
  ('mm','length','m',0.001),
  ('kg','mass','kg',1),
  ('t','mass','kg',1000),
  ('bar','pressure','bar',1),
  ('kPa','pressure','bar',0.01);
REVOKE ALL ON private.phase082_approved_unit_conversions FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.phase082_convert_unit_value(
  p_value numeric,p_source_unit text,p_target_unit text
) RETURNS numeric
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, private AS $$
DECLARE v_factor numeric;
BEGIN
  IF p_value IS NULL OR p_source_unit IS NULL OR p_target_unit IS NULL THEN RETURN NULL; END IF;
  IF p_source_unit=p_target_unit THEN RETURN p_value; END IF;
  SELECT source.factor_to_canonical/target.factor_to_canonical INTO v_factor
  FROM private.phase082_approved_unit_conversions source
  JOIN private.phase082_approved_unit_conversions target
    ON target.physical_dimension=source.physical_dimension
   AND target.canonical_unit=source.canonical_unit
  WHERE source.unit_code=p_source_unit AND target.unit_code=p_target_unit;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN p_value*v_factor;
END $$;
REVOKE ALL ON FUNCTION private.phase082_convert_unit_value(numeric,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.phase082_convert_unit_value(numeric,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION private.phase082_validate_definition_units() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public, private AS $$
DECLARE v_unit text;
BEGIN
  IF NEW.value_kind NOT IN ('integer','decimal','dimensions') THEN RETURN NEW; END IF;
  IF (NEW.minimum_value IS NOT NULL OR NEW.maximum_value IS NOT NULL) AND NEW.unit_code IS NULL THEN
    RAISE EXCEPTION 'numeric specification bounds require an explicit base unit' USING ERRCODE='23514';
  END IF;
  IF cardinality(NEW.allowed_units)>1 AND NEW.unit_code IS NULL THEN
    RAISE EXCEPTION 'multiple numeric units require an explicit base unit' USING ERRCODE='23514';
  END IF;
  IF NEW.unit_code IS NOT NULL THEN
    IF cardinality(NEW.allowed_units)=0 OR NOT COALESCE(NEW.unit_code=ANY(NEW.allowed_units),false) THEN
      RAISE EXCEPTION 'base unit must be one of the permitted units' USING ERRCODE='23514';
    END IF;
    FOREACH v_unit IN ARRAY NEW.allowed_units LOOP
      IF private.phase082_convert_unit_value(1,v_unit,NEW.unit_code) IS NULL THEN
        RAISE EXCEPTION 'permitted numeric units must have an explicit compatible conversion to the base unit' USING ERRCODE='23514';
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.phase082_validate_definition_units() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER phase082_unit_definition_guard BEFORE INSERT OR UPDATE ON public.specification_definitions
  FOR EACH ROW EXECUTE FUNCTION private.phase082_validate_definition_units();

CREATE OR REPLACE FUNCTION private.phase082_validate_machine_specification() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public, private AS $$
DECLARE
  d public.specification_definitions%ROWTYPE;
  v_number numeric;
  v_part_number numeric;
  part record;
  v_dimension_count integer := 0;
BEGIN
  SELECT * INTO d FROM public.specification_definitions
    WHERE id=NEW.definition_id AND category_id=NEW.category_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'specification definition/category mismatch' USING ERRCODE='23503'; END IF;
  IF NOT d.is_active THEN RAISE EXCEPTION 'inactive specification definition cannot be changed' USING ERRCODE='23514'; END IF;
  IF (NEW.text_value IS NOT NULL AND d.value_kind <> 'text') OR
     (NEW.integer_value IS NOT NULL AND d.value_kind <> 'integer') OR
     (NEW.decimal_value IS NOT NULL AND d.value_kind <> 'decimal') OR
     (NEW.boolean_value IS NOT NULL AND d.value_kind <> 'boolean') OR
     (NEW.enum_value IS NOT NULL AND d.value_kind <> 'enum') OR
     (NEW.dimensions_value IS NOT NULL AND d.value_kind <> 'dimensions') THEN
    RAISE EXCEPTION 'specification value type does not match definition' USING ERRCODE='23514';
  END IF;
  NEW.value_unit := COALESCE(NEW.value_unit,d.unit_code);
  IF cardinality(d.allowed_units)>0 AND NEW.value_unit IS NULL THEN
    RAISE EXCEPTION 'a measurement unit is required' USING ERRCODE='23514';
  END IF;
  IF NEW.value_unit IS NOT NULL AND NOT COALESCE(NEW.value_unit=ANY(d.allowed_units),false) THEN
    RAISE EXCEPTION 'unit is not allowed for specification' USING ERRCODE='23514';
  END IF;

  IF d.value_kind IN ('integer','decimal') THEN
    v_number := COALESCE(NEW.integer_value::numeric,NEW.decimal_value);
    IF (d.minimum_value IS NOT NULL OR d.maximum_value IS NOT NULL) AND d.unit_code IS NULL THEN
      RAISE EXCEPTION 'numeric range has no base unit' USING ERRCODE='23514';
    END IF;
    IF d.unit_code IS NOT NULL THEN
      v_number := private.phase082_convert_unit_value(v_number,NEW.value_unit,d.unit_code);
      IF v_number IS NULL THEN
        RAISE EXCEPTION 'unit has no approved dimensionally compatible conversion to the base unit' USING ERRCODE='23514';
      END IF;
    END IF;
    IF (d.minimum_value IS NOT NULL AND v_number < d.minimum_value) OR
       (d.maximum_value IS NOT NULL AND v_number > d.maximum_value) THEN
      RAISE EXCEPTION 'specification value is outside the configured base-unit range' USING ERRCODE='23514';
    END IF;
  ELSIF d.value_kind='enum' THEN
    IF NEW.enum_value IS NULL OR NOT COALESCE(NEW.enum_value=ANY(d.allowed_values),false) THEN
      RAISE EXCEPTION 'enumerated value is not permitted' USING ERRCODE='23514';
    END IF;
  ELSIF d.value_kind='dimensions' THEN
    IF jsonb_typeof(NEW.dimensions_value) IS DISTINCT FROM 'object' OR NEW.dimensions_value='{}'::jsonb THEN
      RAISE EXCEPTION 'dimensions must be a non-empty object' USING ERRCODE='23514';
    END IF;
    IF (d.minimum_value IS NOT NULL OR d.maximum_value IS NOT NULL) AND d.unit_code IS NULL THEN
      RAISE EXCEPTION 'dimension range has no base unit' USING ERRCODE='23514';
    END IF;
    FOR part IN SELECT key,value FROM jsonb_each(NEW.dimensions_value) LOOP
      v_dimension_count := v_dimension_count+1;
      IF part.key NOT IN ('length','width','height','depth') OR
         jsonb_typeof(part.value) IS DISTINCT FROM 'object' OR
         NOT (part.value ? 'value') OR NOT (part.value ? 'unit') OR
         (part.value - ARRAY['value','unit']::text[]) <> '{}'::jsonb OR
         jsonb_typeof(part.value->'value') NOT IN ('number','string') OR
         (part.value->>'value') !~ '^-?[0-9]+(?:[.][0-9]+)?$' OR
         jsonb_typeof(part.value->'unit') IS DISTINCT FROM 'string' OR
         NULLIF(btrim(part.value->>'unit'),'') IS NULL THEN
        RAISE EXCEPTION 'each dimension component requires one numeric value and one explicit unit' USING ERRCODE='23514';
      END IF;
      IF NOT COALESCE((part.value->>'unit')=ANY(d.allowed_units),false) THEN
        RAISE EXCEPTION 'dimension unit is not allowed for specification' USING ERRCODE='23514';
      END IF;
      v_part_number := (part.value->>'value')::numeric;
      IF d.unit_code IS NOT NULL THEN
        v_part_number := private.phase082_convert_unit_value(v_part_number,part.value->>'unit',d.unit_code);
        IF v_part_number IS NULL THEN
          RAISE EXCEPTION 'dimension unit has no approved compatible conversion to the base unit' USING ERRCODE='23514';
        END IF;
      END IF;
      IF (d.minimum_value IS NOT NULL AND v_part_number < d.minimum_value) OR
         (d.maximum_value IS NOT NULL AND v_part_number > d.maximum_value) THEN
        RAISE EXCEPTION 'dimension value is outside the configured base-unit range' USING ERRCODE='23514';
      END IF;
    END LOOP;
    IF v_dimension_count=0 THEN RAISE EXCEPTION 'dimensions are empty' USING ERRCODE='23514'; END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.phase082_validate_machine_specification() FROM PUBLIC,anon,authenticated;
DROP TRIGGER phase082_machine_specification_type ON public.machine_specifications;
CREATE TRIGGER phase082_machine_specification_type BEFORE INSERT OR UPDATE ON public.machine_specifications
  FOR EACH ROW EXECUTE FUNCTION private.phase082_validate_machine_specification();

-- The range stored on a definition is expressed in unit_code. A published category
-- translation or description change must fail instead of succeeding as a no-op.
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
      SELECT 1 FROM public.category_translations t
      WHERE t.category_id=p_category_id AND EXISTS(
        SELECT 1 FROM jsonb_array_elements(p_translations) e
        WHERE e->>'locale'=t.locale::text AND (
          e->>'name' IS DISTINCT FROM t.name OR
          NULLIF(e->>'description','') IS DISTINCT FROM t.description
        )
      )
    ) THEN RAISE EXCEPTION 'published category translation or description requires the review workflow' USING ERRCODE='55000'; END IF;
    IF v_status='published' AND EXISTS(SELECT 1 FROM jsonb_array_elements(p_translations) e WHERE NOT EXISTS(
      SELECT 1 FROM public.category_translations t WHERE t.category_id=p_category_id AND t.locale::text=e->>'locale')) THEN
      RAISE EXCEPTION 'published category translation requires the review workflow' USING ERRCODE='55000'; END IF;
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

-- A required value counts as complete only when its typed field contains usable data.
-- In particular, whitespace-only text and an empty dimensions object remain missing.
CREATE OR REPLACE VIEW public.phase082_machine_specification_completeness WITH (security_invoker=true) AS
WITH completeness AS (
  SELECT m.id AS machine_id,m.category_id,d.id AS definition_id,d.stable_key,d.is_required,d.sort_order,
    CASE d.value_kind
      WHEN 'text' THEN NULLIF(btrim(s.text_value),'') IS NOT NULL
      WHEN 'integer' THEN s.integer_value IS NOT NULL
      WHEN 'decimal' THEN s.decimal_value IS NOT NULL
      WHEN 'boolean' THEN s.boolean_value IS NOT NULL
      WHEN 'enum' THEN NULLIF(btrim(s.enum_value),'') IS NOT NULL
      WHEN 'dimensions' THEN s.dimensions_value IS NOT NULL AND jsonb_typeof(s.dimensions_value)='object' AND s.dimensions_value<>'{}'::jsonb
      ELSE false
    END AS value_complete
  FROM public.machines m
  LEFT JOIN public.specification_definitions d ON d.category_id=m.category_id AND d.is_active
  LEFT JOIN public.machine_specifications s ON s.machine_id=m.id AND s.definition_id=d.id
)
SELECT machine_id,category_id,
  count(definition_id) FILTER (WHERE is_required) AS required_count,
  count(definition_id) FILTER (WHERE is_required AND value_complete) AS completed_required_count,
  COALESCE(jsonb_agg(jsonb_build_object('definition_id',definition_id,'stable_key',stable_key)
    ORDER BY sort_order,stable_key) FILTER (WHERE is_required AND NOT COALESCE(value_complete,false)),'[]'::jsonb) AS missing_required
FROM completeness
GROUP BY machine_id,category_id;

COMMIT;
