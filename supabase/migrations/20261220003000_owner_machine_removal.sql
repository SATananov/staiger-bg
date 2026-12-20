BEGIN;
-- Permit only an Owner with MFA to change archive visibility on published machines.
CREATE OR REPLACE FUNCTION private.phase081_block_published_machine_edits() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public, private, auth AS $$
BEGIN
  IF OLD.publication_status='published' AND NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
     AND auth.uid() IS NOT NULL AND COALESCE(auth.jwt()->>'aal','aal1')='aal2'
     AND private.has_role('owner')
     AND (to_jsonb(NEW)-ARRAY['deleted_at','row_version','updated_at'])
         = (to_jsonb(OLD)-ARRAY['deleted_at','row_version','updated_at']) THEN
    RETURN NEW;
  END IF;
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

CREATE FUNCTION public.owner_set_machine_archived(p_machine_id uuid,p_expected_version bigint,p_archived boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1') <> 'aal2' OR NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'verified owner required' USING ERRCODE='42501';
  END IF;
  IF p_archived IS NULL THEN RAISE EXCEPTION 'archive state required' USING ERRCODE='22023'; END IF;
  UPDATE public.machines SET deleted_at=CASE WHEN p_archived THEN now() ELSE NULL END,
    row_version=row_version+1,updated_at=now()
    WHERE id=p_machine_id AND row_version=p_expected_version
      AND ((p_archived AND deleted_at IS NULL) OR (NOT p_archived AND deleted_at IS NOT NULL));
  IF NOT FOUND THEN RAISE EXCEPTION 'stale dossier' USING ERRCODE='40001'; END IF;
END $$;

CREATE FUNCTION public.owner_purge_archived_machine(p_machine_id uuid,p_expected_version bigint,p_catalog_number text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE m public.machines%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1') <> 'aal2' OR NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'verified owner required' USING ERRCODE='42501';
  END IF;
  SELECT * INTO m FROM public.machines WHERE id=p_machine_id FOR UPDATE;
  IF NOT FOUND OR m.deleted_at IS NULL THEN RAISE EXCEPTION 'archive required' USING ERRCODE='55000'; END IF;
  IF m.row_version IS DISTINCT FROM p_expected_version THEN RAISE EXCEPTION 'stale dossier' USING ERRCODE='40001'; END IF;
  IF p_catalog_number IS DISTINCT FROM m.catalog_number THEN RAISE EXCEPTION 'confirmation mismatch' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM private.machine_status_history WHERE machine_id=m.id)
     OR EXISTS(SELECT 1 FROM public.maintenance_events WHERE machine_id=m.id)
     OR EXISTS(SELECT 1 FROM public.sales_records s JOIN public.listings l ON l.id=s.listing_id WHERE l.machine_id=m.id)
     OR EXISTS(SELECT 1 FROM public.rental_reservations s JOIN public.listings l ON l.id=s.listing_id WHERE l.machine_id=m.id)
     OR EXISTS(SELECT 1 FROM public.listing_documents s JOIN public.listings l ON l.id=s.listing_id WHERE l.machine_id=m.id)
     OR EXISTS(SELECT 1 FROM public.availability_exceptions s JOIN public.listings l ON l.id=s.listing_id WHERE l.machine_id=m.id) THEN
    RAISE EXCEPTION 'retained business history' USING ERRCODE='23503';
  END IF;
  -- Only dossier-owned rows are removed. Stored media objects are never deleted.
  -- Other foreign keys (including legacy provenance and document libraries) abort the transaction.
  DELETE FROM public.listing_translations WHERE listing_id IN (SELECT id FROM public.listings WHERE machine_id=m.id);
  DELETE FROM public.listings WHERE machine_id=m.id;
  DELETE FROM public.machine_media WHERE machine_id=m.id;
  DELETE FROM public.machine_specifications WHERE machine_id=m.id;
  DELETE FROM public.machine_translations WHERE machine_id=m.id;
  DELETE FROM private.machine_confidential_details WHERE machine_id=m.id;
  DELETE FROM public.machines WHERE id=m.id;
  INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id,metadata)
    VALUES(auth.uid(),'purge','public.machines',m.id,jsonb_build_object('catalog_number',m.catalog_number));
END $$;
REVOKE ALL ON FUNCTION public.owner_set_machine_archived(uuid,bigint,boolean),
  public.owner_purge_archived_machine(uuid,bigint,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.owner_set_machine_archived(uuid,bigint,boolean),
  public.owner_purge_archived_machine(uuid,bigint,text) TO authenticated;
COMMIT;
