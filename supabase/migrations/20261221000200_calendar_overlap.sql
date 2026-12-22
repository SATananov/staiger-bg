BEGIN;
CREATE FUNCTION public.admin_calendar_save_checked(
 p_listing uuid,p_status text,p_start date,p_end date,p_event uuid,p_manual boolean
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE mid uuid; period daterange;
BEGIN
 PERFORM private.calendar_staff();
 SELECT machine_id INTO mid FROM public.listings WHERE id=p_listing AND deleted_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'listing unavailable' USING ERRCODE='22023'; END IF;
 IF p_start IS NULL OR (p_end IS NOT NULL AND p_end<p_start)
 OR p_status NOT IN ('available','reserved','rented','repair','sold','closed') OR p_status IS NULL
 OR (p_status IN ('reserved','rented') AND p_end IS NULL) THEN
  RAISE EXCEPTION 'invalid period' USING ERRCODE='22023';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(mid::text,0));
 IF p_status IN ('reserved','rented','repair') THEN
  period:=daterange(p_start,p_end,'[]');
  IF EXISTS(SELECT 1 FROM private.machine_calendar_events e
    WHERE e.machine_id=mid AND e.id IS DISTINCT FROM p_event
    AND e.status IN ('reserved','rented','repair','sold')
    AND daterange(e.starts_on,e.ends_on,'[]') && period)
  OR EXISTS(SELECT 1 FROM public.rental_reservations r JOIN public.listings l ON l.id=r.listing_id
    WHERE l.machine_id=mid AND r.state IN ('confirmed','active') AND r.rental_period && period)
  OR EXISTS(SELECT 1 FROM public.maintenance_events m WHERE m.machine_id=mid
    AND NOT EXISTS(SELECT 1 FROM private.calendar_completions c WHERE c.source='maintenance' AND c.entry_id=m.id)
    AND daterange((m.starts_at AT TIME ZONE 'Europe/Sofia')::date,(m.ends_at AT TIME ZONE 'Europe/Sofia')::date,'[]') && period)
  OR EXISTS(SELECT 1 FROM private.machine_calendar_overrides o WHERE o.machine_id=mid AND o.enabled
    AND o.status IN ('reserved','rented','repair','sold')
    AND daterange(o.starts_on,o.ends_on,'[]') && period)
  OR EXISTS(SELECT 1 FROM public.sales_records s JOIN public.listings l ON l.id=s.listing_id
    WHERE l.machine_id=mid AND s.sold_at IS NOT NULL
    AND (s.sold_at AT TIME ZONE 'Europe/Sofia')::date<=coalesce(p_end,'infinity'::date))
  THEN RAISE EXCEPTION 'machine period overlaps' USING ERRCODE='23P01'; END IF;
 END IF;
 IF p_manual AND p_status NOT IN ('available','closed') AND EXISTS(
  SELECT 1 FROM private.machine_calendar_overrides WHERE machine_id=mid AND enabled
 ) THEN RAISE EXCEPTION 'clear existing manual override first' USING ERRCODE='23P01'; END IF;
 IF p_manual AND p_status<>'available' AND p_status<>'closed' THEN
  PERFORM public.admin_calendar_override(p_listing,p_status,p_start,p_end);
 ELSE
  PERFORM public.admin_calendar_event(p_listing,p_status,p_start,p_end,p_event);
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.admin_calendar_save_checked(uuid,text,date,date,uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_calendar_save_checked(uuid,text,date,date,uuid,boolean) TO authenticated;
COMMIT;
