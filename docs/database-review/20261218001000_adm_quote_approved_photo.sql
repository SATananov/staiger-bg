-- Capture references to an approved public main photograph. Never expose storage keys.
BEGIN;
DO $$ BEGIN
 IF to_regprocedure('private.hf15_catalog_gallery_rows(uuid)') IS NULL OR
    to_regclass('private.adm_client_quotes') IS NULL THEN
  RAISE EXCEPTION 'Quotation and public gallery migrations are required';
 END IF;
END $$;
CREATE FUNCTION private.adm_quote_photo_ref(p_listing uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('photo_listing_id',p_listing,'photo_asset_id',g.asset_id)
 FROM private.hf15_catalog_gallery_rows(p_listing) g
 JOIN public.machine_media mm ON mm.id=g.link_id AND mm.deleted_at IS NULL
 JOIN public.media_assets a ON a.id=mm.media_id
 WHERE g.is_main AND lower(replace(replace(coalesce(
   a.source_provenance->>'source_media_classification',
   a.source_provenance->>'content_role',a.source_provenance->>'media_classification',''),'-','_'),' ','_'))
   IN ('machine_photo','machine_photograph','full_machine_photo','equipment_photo')
 ORDER BY g.sort_order,g.asset_id LIMIT 1
$$;
REVOKE ALL ON FUNCTION private.adm_quote_photo_ref(uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.adm_quote_photo_insert() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE photo jsonb;
BEGIN
 photo:=private.adm_quote_photo_ref(NEW.listing_id);
 IF photo IS NOT NULL AND jsonb_typeof(NEW.snapshot->'machine')='object' THEN
  NEW.snapshot:=jsonb_set(NEW.snapshot,'{machine}',(NEW.snapshot->'machine')||photo);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.adm_quote_photo_insert() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER adm_quote_photo_insert BEFORE INSERT ON private.adm_client_quotes
 FOR EACH ROW EXECUTE FUNCTION private.adm_quote_photo_insert();
WITH photos AS (
 SELECT id,private.adm_quote_photo_ref(listing_id) AS photo
 FROM private.adm_client_quotes WHERE state='draft'
)
UPDATE private.adm_client_quotes q SET
 snapshot=jsonb_set(q.snapshot,'{machine}',(q.snapshot->'machine')||p.photo),
 version=q.version+1,updated_at=now()
FROM photos p WHERE q.id=p.id AND p.photo IS NOT NULL
 AND jsonb_typeof(q.snapshot->'machine')='object';
NOTIFY pgrst,'reload schema';
COMMIT;
