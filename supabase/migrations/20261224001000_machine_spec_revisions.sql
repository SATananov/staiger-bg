BEGIN;
CREATE TABLE private.machine_specification_drafts (
 machine_id uuid PRIMARY KEY REFERENCES public.machines(id),
 base_version bigint NOT NULL, draft_version bigint NOT NULL DEFAULT 1,
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='array'),
 editor_id uuid NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.machine_specification_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.machine_specification_drafts FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.apply_published_machine_specifications(
  p_machine_id uuid,p_expected_version bigint,p_values jsonb
) RETURNS TABLE(machine_id uuid,row_version bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, private, auth AS $$
DECLARE m public.machines%ROWTYPE; item jsonb; d public.specification_definitions%ROWTYPE;
  v_text text; v_integer bigint; v_decimal numeric; v_boolean boolean; v_enum text; v_dimensions jsonb; v_unit text; v_raw text;
  v_revision integer; v_changed boolean := false; v_rows integer; v_snapshot jsonb;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR
     NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'verified staff access required' USING ERRCODE='42501'; END IF;
  IF jsonb_typeof(p_values) IS DISTINCT FROM 'array' OR jsonb_array_length(p_values)>200 THEN RAISE EXCEPTION 'invalid specification payload' USING ERRCODE='22023'; END IF;
  SELECT * INTO m FROM public.machines WHERE id=p_machine_id FOR UPDATE;
  IF NOT FOUND OR m.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'machine missing or archived' USING ERRCODE='23503'; END IF;
  IF m.row_version<>p_expected_version THEN RAISE EXCEPTION 'stale machine dossier version' USING ERRCODE='40001'; END IF;
  IF m.publication_status<>'published' THEN RAISE EXCEPTION 'published content requires the review workflow' USING ERRCODE='55000'; END IF;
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
    VALUES(m.id,m.category_id,d.id,v_text,v_integer,v_decimal,v_boolean,v_enum,v_dimensions,v_unit,v_raw,'approved')
    ON CONFLICT ON CONSTRAINT machine_specifications_machine_id_definition_id_key DO UPDATE SET text_value=EXCLUDED.text_value,integer_value=EXCLUDED.integer_value,
      decimal_value=EXCLUDED.decimal_value,boolean_value=EXCLUDED.boolean_value,enum_value=EXCLUDED.enum_value,
      dimensions_value=COALESCE(public.machine_specifications.dimensions_value,'{}'::jsonb) || EXCLUDED.dimensions_value,value_unit=EXCLUDED.value_unit,raw_value=EXCLUDED.raw_value,review_status='approved'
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
REVOKE ALL ON FUNCTION private.apply_published_machine_specifications(uuid,bigint,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.admin_machine_spec_revision(p_machine_id uuid)
RETURNS TABLE(base_version bigint,draft_version bigint,payload jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','aal1')<>'aal2'
 OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN
  RAISE EXCEPTION 'verified content staff required' USING ERRCODE='42501';
 END IF;
 RETURN QUERY SELECT d.base_version,d.draft_version,d.payload FROM private.machine_specification_drafts d WHERE d.machine_id=p_machine_id;
END $$;

CREATE FUNCTION public.admin_save_machine_spec_revision(p_machine_id uuid,p_base_version bigint,p_draft_version bigint,p_values jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE m public.machines%ROWTYPE; d private.machine_specification_drafts%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','aal1')<>'aal2'
 OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN
  RAISE EXCEPTION 'verified content staff required' USING ERRCODE='42501';
 END IF;
 IF jsonb_typeof(p_values) IS DISTINCT FROM 'array' OR jsonb_array_length(p_values)>200 THEN
  RAISE EXCEPTION 'invalid payload' USING ERRCODE='22023'; END IF;
 SELECT * INTO m FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND OR m.publication_status<>'published' OR m.row_version IS DISTINCT FROM p_base_version THEN
  RAISE EXCEPTION 'machine changed' USING ERRCODE='40001'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_values) x GROUP BY x->>'definition_id' HAVING count(*)>1)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_values) x WHERE NOT EXISTS(
  SELECT 1 FROM public.specification_definitions f WHERE f.id::text=x->>'definition_id'
   AND f.category_id=m.category_id AND f.is_active)) THEN
  RAISE EXCEPTION 'invalid definition' USING ERRCODE='22023'; END IF;
 SELECT * INTO d FROM private.machine_specification_drafts WHERE machine_id=m.id FOR UPDATE;
 IF FOUND THEN
  IF d.draft_version IS DISTINCT FROM p_draft_version OR d.base_version<>m.row_version THEN
   RAISE EXCEPTION 'draft changed or stale' USING ERRCODE='40001'; END IF;
  UPDATE private.machine_specification_drafts SET payload=p_values,draft_version=draft_version+1,
   editor_id=auth.uid(),updated_at=now() WHERE machine_id=m.id;
 ELSE
  IF p_draft_version IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'draft changed' USING ERRCODE='40001'; END IF;
  INSERT INTO private.machine_specification_drafts(machine_id,base_version,draft_version,payload,editor_id)
   VALUES(m.id,m.row_version,1,p_values,auth.uid());
 END IF;
END $$;

CREATE FUNCTION public.admin_finish_machine_spec_revision(p_machine_id uuid,p_draft_version bigint,p_publish boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE m public.machines%ROWTYPE; d private.machine_specification_drafts%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','aal1')<>'aal2'
 OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor'))
 OR p_publish IS NULL OR (p_publish AND NOT private.has_role('owner')) THEN
  RAISE EXCEPTION 'verified authority required' USING ERRCODE='42501'; END IF;
 SELECT * INTO m FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'machine unavailable' USING ERRCODE='40001'; END IF;
 SELECT * INTO d FROM private.machine_specification_drafts WHERE machine_id=m.id FOR UPDATE;
 IF NOT FOUND OR d.draft_version IS DISTINCT FROM p_draft_version THEN
  RAISE EXCEPTION 'draft changed' USING ERRCODE='40001'; END IF;
 IF p_publish THEN
  IF m.publication_status<>'published' OR m.row_version<>d.base_version THEN
   RAISE EXCEPTION 'machine changed' USING ERRCODE='40001'; END IF;
  PERFORM private.apply_published_machine_specifications(m.id,d.base_version,d.payload);
 END IF;
 DELETE FROM private.machine_specification_drafts WHERE machine_id=m.id;
END $$;
REVOKE ALL ON FUNCTION public.admin_machine_spec_revision(uuid),
 public.admin_save_machine_spec_revision(uuid,bigint,bigint,jsonb),
 public.admin_finish_machine_spec_revision(uuid,bigint,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_machine_spec_revision(uuid),
 public.admin_save_machine_spec_revision(uuid,bigint,bigint,jsonb),
 public.admin_finish_machine_spec_revision(uuid,bigint,boolean) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
