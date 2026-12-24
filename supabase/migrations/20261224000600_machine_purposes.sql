BEGIN;

-- Changes only the selected machine, under an optimistic version check.
-- Existing listings and their references are retained.
CREATE FUNCTION public.admin_set_machine_purposes(
 p_machine_id uuid, p_expected_version bigint, p_rental boolean, p_sale boolean, p_confirm_archive boolean
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE
 m public.machines%ROWTYPE;
 l public.listings%ROWTYPE;
 k public.listing_kind;
 wanted boolean;
 new_id uuid;
 title_text text;
 code_text text;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
   RAISE EXCEPTION 'verified administrator required' USING ERRCODE='42501';
 END IF;
 IF p_expected_version IS NULL OR p_expected_version<1 OR p_rental IS NULL OR p_sale IS NULL OR p_confirm_archive IS NULL THEN
   RAISE EXCEPTION 'explicit selections required' USING ERRCODE='22023';
 END IF;
 SELECT * INTO m FROM public.machines WHERE id=p_machine_id AND deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND OR m.row_version<>p_expected_version THEN
   RAISE EXCEPTION 'stale machine version' USING ERRCODE='40001';
 END IF;
 SELECT title INTO title_text FROM public.machine_translations
 WHERE machine_id=m.id AND locale='bg-BG' LIMIT 1;
 title_text:=coalesce(nullif(trim(title_text),''),m.catalog_number);
 FOREACH k IN ARRAY ARRAY['rental'::public.listing_kind,'sale'::public.listing_kind] LOOP
   wanted:=CASE WHEN k='rental' THEN p_rental ELSE p_sale END;
   SELECT * INTO l FROM public.listings WHERE machine_id=m.id AND kind=k FOR UPDATE;
   IF FOUND AND l.deleted_at IS NOT NULL THEN
     IF wanted THEN RAISE EXCEPTION 'deleted listing requires separate recovery' USING ERRCODE='55000'; END IF;
     CONTINUE;
   END IF;
   IF l.id IS NULL THEN
     IF NOT wanted THEN CONTINUE; END IF;
     code_text:=left(m.catalog_number,78)||CASE WHEN k='rental' THEN '-R' ELSE '-S' END;
     INSERT INTO public.listings(machine_id,kind,listing_code,rental_status,sale_status,review_status,publication_status)
     VALUES(m.id,k,code_text,
       CASE WHEN k='rental' THEN 'unknown'::public.rental_state END,
       CASE WHEN k='sale' THEN 'unknown'::public.sale_state END,'draft','draft')
     RETURNING id INTO new_id;
     INSERT INTO public.listing_translations(listing_id,locale,title,review_status,publication_status)
     VALUES(new_id,'bg-BG',title_text,'draft','draft');
   ELSIF wanted AND l.publication_status='archived' THEN
     UPDATE public.listings SET publication_status='draft',review_status='draft',
       row_version=row_version+1,updated_at=now() WHERE id=l.id;
     UPDATE public.listing_translations SET publication_status='draft',review_status='draft',
       row_version=row_version+1,updated_at=now() WHERE listing_id=l.id;
   ELSIF NOT wanted AND l.publication_status<>'archived' THEN
     IF l.publication_status='published' AND NOT private.has_role('owner') THEN
       RAISE EXCEPTION 'owner required to archive published listing' USING ERRCODE='42501';
     END IF;
     IF l.publication_status='published' AND NOT p_confirm_archive THEN
       RAISE EXCEPTION 'archive confirmation required' USING ERRCODE='55000';
     END IF;
     IF k='rental' AND (
       EXISTS(SELECT 1 FROM public.rental_reservations r WHERE r.listing_id=l.id
         AND r.state IN ('confirmed','active') AND coalesce(r.expected_return_date,upper(r.rental_period)-1,'infinity'::date)>=(now() AT TIME ZONE 'Europe/Sofia')::date)
       OR EXISTS(SELECT 1 FROM private.machine_calendar_events e WHERE e.listing_id=l.id
         AND e.status IN ('reserved','rented','repair') AND (e.ends_on IS NULL OR e.ends_on>=(now() AT TIME ZONE 'Europe/Sofia')::date))
     ) THEN
       RAISE EXCEPTION 'active or future rental period exists' USING ERRCODE='55000';
     END IF;
     UPDATE public.listings SET publication_status='archived',row_version=row_version+1,updated_at=now()
       WHERE id=l.id;
   END IF;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.admin_set_machine_purposes(uuid,bigint,boolean,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_machine_purposes(uuid,bigint,boolean,boolean,boolean) TO authenticated;


-- Edit the new draft on an otherwise published machine without changing the
-- published machine or any published listing.
CREATE FUNCTION public.admin_update_machine_purpose_draft(
 p_listing_id uuid, p_expected_version bigint, p_data jsonb
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE
 l public.listings%ROWTYPE;
 v_code text;
 v_title text;
 v_description text;
 v_amount numeric(14,2);
 v_currency text;
 v_mode public.price_mode;
 v_unit text;
 v_vat boolean;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
   RAISE EXCEPTION 'verified administrator required' USING ERRCODE='42501';
 END IF;
 IF p_expected_version IS NULL OR p_expected_version<1 OR jsonb_typeof(p_data) IS DISTINCT FROM 'object' THEN
   RAISE EXCEPTION 'invalid draft' USING ERRCODE='22023';
 END IF;
 SELECT * INTO l FROM public.listings WHERE id=p_listing_id AND deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND OR l.row_version<>p_expected_version OR l.publication_status<>'draft' THEN
   RAISE EXCEPTION 'draft changed or unavailable' USING ERRCODE='40001';
 END IF;
 v_code:=nullif(trim(p_data->>'code'),'');
 v_title:=nullif(trim(p_data->>'title'),'');
 v_description:=nullif(trim(p_data->>'description'),'');
 v_amount:=nullif(p_data->>'amount','')::numeric(14,2);
 v_currency:=nullif(upper(trim(p_data->>'currency')),'');
 v_mode:=nullif(p_data->>'price_mode','')::public.price_mode;
 v_unit:=nullif(trim(p_data->>'price_unit'),'');
 v_vat:=nullif(p_data->>'vat_included','')::boolean;
 IF v_code IS NULL OR length(v_code)>80 OR v_title IS NULL OR length(v_title)>240
    OR length(coalesce(v_description,''))>5000 OR length(coalesce(v_unit,''))>80 THEN
   RAISE EXCEPTION 'invalid draft fields' USING ERRCODE='23514';
 END IF;
 UPDATE public.listings SET listing_code=v_code,amount=v_amount,currency=v_currency,
   price_mode=v_mode,price_unit=v_unit,vat_included=v_vat,review_status='draft',
   row_version=row_version+1,updated_at=now() WHERE id=l.id;
 INSERT INTO public.listing_translations(listing_id,locale,title,description,review_status,publication_status)
 VALUES(l.id,'bg-BG',v_title,v_description,'draft','draft')
 ON CONFLICT(listing_id,locale) DO UPDATE SET title=EXCLUDED.title,description=EXCLUDED.description,
   review_status='draft',publication_status='draft',row_version=listing_translations.row_version+1,updated_at=now();
END $$;
REVOKE ALL ON FUNCTION public.admin_update_machine_purpose_draft(uuid,bigint,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_update_machine_purpose_draft(uuid,bigint,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
