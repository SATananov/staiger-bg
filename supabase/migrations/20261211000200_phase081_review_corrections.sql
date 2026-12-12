-- Phase 08.1 independent review corrections. Forward-only; never rewrite
-- previously applied Phase 04-06 or Phase 08.1 migrations.
BEGIN;

-- Catalog mutation APIs must pass through the optimistic-concurrency dossier
-- RPC. Reads remain available under existing RLS; there is no hard-delete API.
REVOKE INSERT, UPDATE, DELETE ON public.machines, public.machine_translations,
  public.listings, public.listing_translations FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON private.machine_confidential_details
  FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS phase081_serial_owner_write ON private.machine_confidential_details;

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
  v_serial_action text;
  v_commercial_action text;
  v_amount numeric(14,2);
  v_currency text;
  v_price_mode public.price_mode;
  v_price_unit text;
  v_vat_included boolean;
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
  v_serial_action := COALESCE(p_dossier->>'serial_action','unchanged');
  IF v_serial_action NOT IN ('unchanged','set','clear') THEN
    RAISE EXCEPTION 'invalid confidential serial action' USING ERRCODE='22023';
  END IF;
  IF v_catalog_number IS NULL OR length(v_catalog_number) > 80 OR v_category IS NULL THEN
    RAISE EXCEPTION 'catalog number and category are required' USING ERRCODE='23514';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.id=v_category AND c.deleted_at IS NULL) THEN
    RAISE EXCEPTION 'category not found' USING ERRCODE='23503';
  END IF;
  IF v_manufacturer IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.manufacturers m WHERE m.id=v_manufacturer) THEN
    RAISE EXCEPTION 'manufacturer not found' USING ERRCODE='23503';
  END IF;
  IF v_serial_action <> 'unchanged' AND NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'confidential serial information is owner-only' USING ERRCODE='42501';
  END IF;
  IF v_serial_action='set' AND jsonb_typeof(p_dossier->'serial_number') <> 'string' THEN
    RAISE EXCEPTION 'replacement serial must be an explicit string' USING ERRCODE='22023';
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

  IF private.has_role('owner') AND v_serial_action IN ('set','clear') THEN
    INSERT INTO private.machine_confidential_details(machine_id,serial_number)
      VALUES(v_machine_id,CASE WHEN v_serial_action='clear' THEN NULL ELSE p_dossier->>'serial_number' END)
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
    v_commercial_action := COALESCE(v_offering->>'commercial_action','unchanged');
    IF v_commercial_action NOT IN ('unchanged','update') THEN
      RAISE EXCEPTION 'invalid commercial data action' USING ERRCODE='22023';
    END IF;
    IF v_commercial_action='update' THEN
      IF NOT (private.has_role('owner') OR private.has_role('admin')) THEN
        RAISE EXCEPTION 'Administrator or Owner required for prices and availability' USING ERRCODE='42501';
      END IF;
      v_amount := NULLIF(v_offering->>'amount','')::numeric;
      v_currency := NULLIF(upper(trim(v_offering->>'currency')),'');
      v_price_mode := NULLIF(v_offering->>'price_mode','')::public.price_mode;
      v_price_unit := NULLIF(trim(v_offering->>'price_unit'),'');
      v_vat_included := CASE WHEN v_offering->>'vat_included' IN ('true','false')
        THEN (v_offering->>'vat_included')::boolean ELSE NULL END;
      IF v_kind='rental' THEN
        UPDATE public.listings SET amount=v_amount,currency=v_currency,price_mode=v_price_mode,
          price_unit=v_price_unit,vat_included=v_vat_included,
          rental_status=COALESCE(NULLIF(v_offering->>'availability_status','')::public.rental_state,'unknown'::public.rental_state)
          WHERE id=v_listing_id AND publication_status='draft';
      ELSE
        UPDATE public.listings SET amount=v_amount,currency=v_currency,price_mode=v_price_mode,
          price_unit=v_price_unit,vat_included=v_vat_included,
          sale_status=COALESCE(NULLIF(v_offering->>'availability_status','')::public.sale_state,'unknown'::public.sale_state)
          WHERE id=v_listing_id AND publication_status='draft';
      END IF;
    END IF;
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
  RETURN QUERY SELECT v_machine_id,m.row_version FROM public.machines AS m WHERE m.id=v_machine_id;
END $$;

-- Related draft specifications and Phase 06 associations are permitted write
-- surfaces. Their changes invalidate any open dossier version token.
CREATE OR REPLACE FUNCTION private.phase081_bump_machine_version() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  v_ids uuid[] := ARRAY[]::uuid[];
  v_seen uuid[] := ARRAY[]::uuid[];
  v_machine uuid;
  v_listing uuid;
BEGIN
  IF TG_TABLE_NAME IN ('machine_specifications','machine_media') THEN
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
REVOKE ALL ON FUNCTION private.phase081_bump_machine_version() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER phase081_spec_version AFTER INSERT OR UPDATE OR DELETE ON public.machine_specifications
  FOR EACH ROW EXECUTE FUNCTION private.phase081_bump_machine_version();
CREATE TRIGGER phase081_machine_media_version AFTER INSERT OR UPDATE OR DELETE ON public.machine_media
  FOR EACH ROW EXECUTE FUNCTION private.phase081_bump_machine_version();
CREATE TRIGGER phase081_listing_document_version AFTER INSERT OR UPDATE OR DELETE ON public.listing_documents
  FOR EACH ROW EXECUTE FUNCTION private.phase081_bump_machine_version();

-- Hard deletion has no approved dossier workflow. Archive/restore stays Owner
-- only through the version-checked functions; Phase 08.2 may add a reviewed
-- deletion/detachment workflow with forward-only authorization.
REVOKE DELETE ON public.machine_specifications, public.machine_media, public.listing_documents
  FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE ON public.machine_media, public.listing_documents FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.phase081_attach_media(
  p_entity_kind text,p_entity_id uuid,p_media_id uuid,p_expected_version bigint DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, private, auth AS $$
DECLARE v_machine uuid; v_version bigint;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
    RAISE EXCEPTION 'Administrator or Owner with verified MFA required' USING ERRCODE='42501';
  END IF;
  IF p_entity_kind='machine' THEN
    v_machine := p_entity_id;
  ELSIF p_entity_kind IN ('document','private_document') THEN
    SELECT l.machine_id INTO v_machine FROM public.listings l WHERE l.id=p_entity_id AND l.deleted_at IS NULL;
  END IF;
  IF v_machine IS NOT NULL THEN
    SELECT m.row_version INTO v_version FROM public.machines m
      WHERE m.id=v_machine AND m.deleted_at IS NULL FOR UPDATE;
    IF NOT FOUND OR p_expected_version IS NULL OR v_version<>p_expected_version THEN
      RAISE EXCEPTION 'stale version or machine unavailable' USING ERRCODE='40001';
    END IF;
    UPDATE public.machines SET row_version=row_version+1,updated_at=now()
      WHERE id=v_machine AND row_version=p_expected_version;
    IF NOT FOUND THEN RAISE EXCEPTION 'stale version or machine unavailable' USING ERRCODE='40001'; END IF;
  ELSIF p_entity_kind IN ('machine','document','private_document') THEN
    RAISE EXCEPTION 'machine or offering unavailable' USING ERRCODE='P0002';
  END IF;
  PERFORM public.phase06_attach_media(p_entity_kind,p_entity_id,p_media_id);
END $$;

CREATE OR REPLACE FUNCTION public.phase081_set_main_image(
  p_machine_id uuid,p_media_id uuid,p_expected_version bigint
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, private, auth AS $$
DECLARE v_version bigint;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
    RAISE EXCEPTION 'Administrator or Owner with verified MFA required' USING ERRCODE='42501';
  END IF;
  SELECT m.row_version INTO v_version FROM public.machines m
    WHERE m.id=p_machine_id AND m.deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR v_version<>p_expected_version THEN
    RAISE EXCEPTION 'stale version or machine unavailable' USING ERRCODE='40001';
  END IF;
  UPDATE public.machines SET row_version=row_version+1,updated_at=now()
    WHERE id=p_machine_id AND row_version=p_expected_version;
  IF NOT FOUND THEN RAISE EXCEPTION 'stale version or machine unavailable' USING ERRCODE='40001'; END IF;
  PERFORM public.phase06_set_machine_main_image(p_machine_id,p_media_id);
END $$;

REVOKE ALL ON FUNCTION public.phase06_attach_media(text,uuid,uuid) FROM authenticated;
REVOKE ALL ON FUNCTION public.phase06_set_machine_main_image(uuid,uuid) FROM authenticated;
REVOKE ALL ON FUNCTION public.phase081_attach_media(text,uuid,uuid,bigint),
  public.phase081_set_main_image(uuid,uuid,bigint) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.phase081_attach_media(text,uuid,uuid,bigint),
  public.phase081_set_main_image(uuid,uuid,bigint) TO authenticated;
REVOKE ALL ON FUNCTION public.phase081_save_machine_dossier(uuid,bigint,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.phase081_save_machine_dossier(uuid,bigint,jsonb) TO authenticated;

COMMIT;
