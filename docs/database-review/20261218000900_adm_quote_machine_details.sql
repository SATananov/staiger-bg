-- Store machine identity with the quotation. Finalized quotations remain unchanged.
BEGIN;
CREATE FUNCTION private.adm_quote_machine_details() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public AS $$
DECLARE details jsonb;
BEGIN
 SELECT jsonb_build_object('model',m.model,'manufacturer',maker.name,'catalog_number',m.catalog_number)
 INTO details
 FROM public.listings l JOIN public.machines m ON m.id=l.machine_id
 LEFT JOIN public.manufacturers maker ON maker.id=m.manufacturer_id
 WHERE l.id=NEW.listing_id;
 IF details IS NOT NULL THEN
  NEW.snapshot:=jsonb_set(NEW.snapshot,'{machine}',coalesce(NEW.snapshot->'machine','{}'::jsonb)||details);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.adm_quote_machine_details() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER adm_quote_machine_details BEFORE INSERT ON private.adm_client_quotes
 FOR EACH ROW EXECUTE FUNCTION private.adm_quote_machine_details();
-- Enrich only existing drafts, preserving their recorded title and offer code.
UPDATE private.adm_client_quotes q SET
 snapshot=jsonb_set(q.snapshot,'{machine}',(q.snapshot->'machine')||
   jsonb_build_object('model',m.model,'manufacturer',maker.name,'catalog_number',m.catalog_number)),
 version=q.version+1,updated_at=now()
FROM public.listings l JOIN public.machines m ON m.id=l.machine_id
LEFT JOIN public.manufacturers maker ON maker.id=m.manufacturer_id
WHERE q.listing_id=l.id AND q.state='draft' AND jsonb_typeof(q.snapshot->'machine')='object';
NOTIFY pgrst,'reload schema';
COMMIT;
