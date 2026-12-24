BEGIN;

CREATE FUNCTION public.admin_machine_drafts()
RETURNS TABLE(id uuid,machine_id uuid,kind text,code text,title text,review_status text,updated_at timestamptz,row_version bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN
   RAISE EXCEPTION 'verified content staff required' USING ERRCODE='42501';
 END IF;
 RETURN QUERY
 SELECT x.id,x.machine_id,x.kind,x.code,x.title,x.review_status,x.updated_at,x.row_version
 FROM (
   SELECT m.id,m.id AS machine_id,'machine'::text AS kind,m.catalog_number::text AS code,
     coalesce(mt.title,m.catalog_number::text) AS title,m.review_status::text AS review_status,
     m.updated_at,m.row_version
   FROM public.machines m
   LEFT JOIN public.machine_translations mt ON mt.machine_id=m.id AND mt.locale='bg-BG'
   WHERE m.deleted_at IS NULL AND m.publication_status='draft'
   UNION ALL
   SELECT l.id,m.id,l.kind::text,l.listing_code::text,
     coalesce(lt.title,mt.title,m.catalog_number::text),l.review_status::text,l.updated_at,l.row_version
   FROM public.listings l JOIN public.machines m ON m.id=l.machine_id
   LEFT JOIN public.listing_translations lt ON lt.listing_id=l.id AND lt.locale='bg-BG'
   LEFT JOIN public.machine_translations mt ON mt.machine_id=m.id AND mt.locale='bg-BG'
   WHERE l.deleted_at IS NULL AND m.deleted_at IS NULL
     AND m.publication_status<>'archived' AND l.publication_status='draft'
 ) x ORDER BY x.updated_at DESC,x.id;
END $$;

CREATE FUNCTION public.admin_discard_machine_draft(p_kind text,p_id uuid,p_expected_version bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE
 m public.machines%ROWTYPE;
 l public.listings%ROWTYPE;
 machine_key uuid;
 privileged boolean;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN
   RAISE EXCEPTION 'verified content staff required' USING ERRCODE='42501';
 END IF;
 IF p_kind IS NULL OR p_kind NOT IN ('machine','rental','sale') OR p_id IS NULL
    OR p_expected_version IS NULL OR p_expected_version<1 THEN
   RAISE EXCEPTION 'invalid draft' USING ERRCODE='22023';
 END IF;
 privileged:=private.has_role('owner') OR private.has_role('admin');
 IF p_kind='machine' THEN machine_key:=p_id;
 ELSE
   SELECT machine_id INTO machine_key FROM public.listings WHERE id=p_id;
   IF NOT FOUND THEN RAISE EXCEPTION 'draft unavailable' USING ERRCODE='40001'; END IF;
 END IF;
 SELECT * INTO m FROM public.machines WHERE id=machine_key AND deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND OR m.publication_status='archived' THEN
   RAISE EXCEPTION 'machine unavailable' USING ERRCODE='40001';
 END IF;
 IF p_kind='machine' THEN
   IF m.publication_status<>'draft' OR m.row_version<>p_expected_version THEN
     RAISE EXCEPTION 'machine draft changed' USING ERRCODE='40001';
   END IF;
   IF NOT privileged AND (m.review_status<>'draft' OR m.identity_state<>'unverified' OR m.condition<>'unknown') THEN
     RAISE EXCEPTION 'protected machine draft' USING ERRCODE='42501';
   END IF;
   IF EXISTS(SELECT 1 FROM public.listings x WHERE x.machine_id=m.id AND x.deleted_at IS NULL AND x.publication_status='published') THEN
     RAISE EXCEPTION 'published listing exists' USING ERRCODE='55000';
   END IF;
 ELSE
   SELECT * INTO l FROM public.listings WHERE id=p_id AND machine_id=m.id AND kind::text=p_kind AND deleted_at IS NULL FOR UPDATE;
   IF NOT FOUND OR l.publication_status<>'draft' OR l.row_version<>p_expected_version THEN
     RAISE EXCEPTION 'listing draft changed' USING ERRCODE='40001';
   END IF;
 END IF;
 -- Lock all affected listings before checking their references.
 FOR l IN SELECT * FROM public.listings x WHERE x.machine_id=m.id AND x.deleted_at IS NULL
     AND x.publication_status='draft' AND (p_kind='machine' OR x.id=p_id) FOR UPDATE
 LOOP
   IF NOT privileged AND (l.review_status<>'draft' OR l.amount IS NOT NULL OR l.currency IS NOT NULL
       OR l.price_mode IS NOT NULL OR l.price_unit IS NOT NULL OR l.vat_included IS NOT NULL
       OR coalesce(l.rental_status::text,l.sale_status::text,'unknown')<>'unknown') THEN
     RAISE EXCEPTION 'protected commercial draft' USING ERRCODE='42501';
   END IF;
   IF EXISTS(SELECT 1 FROM public.rental_reservations r WHERE r.listing_id=l.id)
      OR EXISTS(SELECT 1 FROM public.sales_records s WHERE s.listing_id=l.id)
      OR EXISTS(SELECT 1 FROM private.machine_calendar_events e WHERE e.listing_id=l.id) THEN
     RAISE EXCEPTION 'draft has operational history' USING ERRCODE='55000';
   END IF;
   UPDATE public.listings SET publication_status='archived',row_version=row_version+1,updated_at=now() WHERE id=l.id;
 END LOOP;
 IF p_kind='machine' THEN
   UPDATE public.machines SET publication_status='archived',row_version=row_version+1,updated_at=now() WHERE id=m.id;
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.admin_machine_drafts() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.admin_discard_machine_draft(text,uuid,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_machine_drafts() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_discard_machine_draft(text,uuid,bigint) TO authenticated;
NOTIFY pgrst,'reload schema';

CREATE FUNCTION public.admin_edit_listing_draft(p_id uuid,p_expected_version bigint,p_title text,p_description text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE l public.listings%ROWTYPE; machine_key uuid; privileged boolean;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN
   RAISE EXCEPTION 'verified content staff required' USING ERRCODE='42501';
 END IF;
 IF p_expected_version IS NULL OR p_expected_version<1 OR nullif(trim(p_title),'') IS NULL
    OR length(p_title)>240 OR length(coalesce(p_description,''))>5000 THEN
   RAISE EXCEPTION 'invalid draft fields' USING ERRCODE='23514';
 END IF;
 SELECT machine_id INTO machine_key FROM public.listings WHERE id=p_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'draft unavailable' USING ERRCODE='40001'; END IF;
 PERFORM 1 FROM public.machines WHERE id=machine_key AND deleted_at IS NULL AND publication_status<>'archived' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'machine unavailable' USING ERRCODE='40001'; END IF;
 SELECT * INTO l FROM public.listings WHERE id=p_id AND deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND OR l.publication_status<>'draft' OR l.row_version<>p_expected_version THEN
   RAISE EXCEPTION 'draft changed' USING ERRCODE='40001';
 END IF;
 privileged:=private.has_role('owner') OR private.has_role('admin');
 IF NOT privileged AND (l.review_status<>'draft' OR l.amount IS NOT NULL OR l.currency IS NOT NULL
    OR l.price_mode IS NOT NULL OR l.price_unit IS NOT NULL OR l.vat_included IS NOT NULL
    OR coalesce(l.rental_status::text,l.sale_status::text,'unknown')<>'unknown') THEN
   RAISE EXCEPTION 'protected commercial draft' USING ERRCODE='42501';
 END IF;
 UPDATE public.listings SET review_status='draft',row_version=row_version+1,updated_at=now() WHERE id=l.id;
 INSERT INTO public.listing_translations(listing_id,locale,title,description,review_status,publication_status)
 VALUES(l.id,'bg-BG',trim(p_title),nullif(trim(p_description),''),'draft','draft')
 ON CONFLICT(listing_id,locale) DO UPDATE SET title=EXCLUDED.title,description=EXCLUDED.description,
   review_status='draft',publication_status='draft',row_version=listing_translations.row_version+1,updated_at=now();
END $$;
REVOKE ALL ON FUNCTION public.admin_edit_listing_draft(uuid,bigint,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_edit_listing_draft(uuid,bigint,text,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
