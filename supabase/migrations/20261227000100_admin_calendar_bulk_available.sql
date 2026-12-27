BEGIN;
CREATE FUNCTION public.admin_calendar_bulk_available(p_listings uuid[])
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE item record; n integer:=0; today date:=(now() AT TIME ZONE 'Europe/Sofia')::date;
BEGIN
 PERFORM private.calendar_staff();
 IF p_listings IS NULL OR cardinality(p_listings) NOT BETWEEN 1 AND 100
 OR array_position(p_listings,NULL) IS NOT NULL
 OR (SELECT count(DISTINCT x) FROM unnest(p_listings) x)<>cardinality(p_listings)
 THEN RAISE EXCEPTION 'invalid selection' USING ERRCODE='22023'; END IF;
 FOR item IN SELECT l.id,l.machine_id FROM public.listings l
 WHERE l.id=ANY(p_listings) AND l.kind='rental' AND l.deleted_at IS NULL
 AND l.publication_status='published' AND l.review_status='approved'
 ORDER BY l.machine_id,l.id
 LOOP
  PERFORM pg_advisory_xact_lock(hashtextextended(item.machine_id::text,0));
  IF NOT EXISTS(SELECT 1 FROM public.admin_calendar_overview() v
   WHERE v.machine_id=item.machine_id AND v.listing_id=item.id AND v.status='unknown')
  OR EXISTS(SELECT 1 FROM public.admin_calendar_list() e
   JOIN public.listings l ON l.id=e.listing_id
   WHERE l.machine_id=item.machine_id AND e.status IN ('reserved','rented','repair','sold')
   AND (e.ends_on IS NULL OR e.ends_on>=today))
  OR EXISTS(SELECT 1 FROM public.rental_reservations r JOIN public.listings l ON l.id=r.listing_id
   WHERE l.machine_id=item.machine_id AND (r.state='active' OR (r.state='confirmed' AND upper(r.rental_period)>today)))
  OR EXISTS(SELECT 1 FROM private.machine_calendar_events e
   WHERE e.machine_id=item.machine_id AND e.status IN ('reserved','rented','repair','sold')
   AND (e.ends_on IS NULL OR e.ends_on>=today))
  THEN RAISE EXCEPTION 'machine requires review' USING ERRCODE='23P01'; END IF;
  PERFORM public.admin_calendar_save_checked(item.id,'available',today,NULL,NULL,false);
  n:=n+1;
 END LOOP;
 IF n<>cardinality(p_listings) THEN RAISE EXCEPTION 'listing unavailable' USING ERRCODE='22023'; END IF;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.admin_calendar_bulk_available(uuid[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_calendar_bulk_available(uuid[]) TO authenticated;
COMMIT;
