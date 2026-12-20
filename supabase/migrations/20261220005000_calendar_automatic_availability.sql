BEGIN;
CREATE TABLE private.machine_calendar_overrides (
 machine_id uuid PRIMARY KEY REFERENCES public.machines(id) ON DELETE RESTRICT,
 listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE RESTRICT,
 status text NOT NULL CHECK(status IN ('available','reserved','rented','repair','sold')),
 starts_on date NOT NULL,
 ends_on date,
 enabled boolean NOT NULL DEFAULT true,
 changed_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(ends_on IS NULL OR ends_on>=starts_on)
);
REVOKE ALL ON private.machine_calendar_overrides FROM PUBLIC,anon,authenticated;
CREATE FUNCTION private.calendar_effective_status(p_status text,p_end date,p_today date)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT CASE WHEN p_status IN ('reserved','rented','repair') AND p_end IS NOT NULL AND p_end<p_today
 THEN 'available' ELSE p_status END
$$;
REVOKE ALL ON FUNCTION private.calendar_effective_status(text,date,date) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.admin_calendar_override(p_listing uuid,p_status text,p_start date,p_end date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE mid uuid;
BEGIN
 PERFORM private.calendar_staff();
 SELECT machine_id INTO mid FROM public.listings WHERE id=p_listing AND deleted_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'listing unavailable' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(mid::text,0));
 IF p_status='closed' THEN
  UPDATE private.machine_calendar_overrides SET enabled=false,changed_by=auth.uid(),updated_at=now() WHERE machine_id=mid;
  RETURN;
 END IF;
 IF p_status IS NULL OR p_status NOT IN ('available','reserved','rented','repair','sold')
 OR p_start IS NULL OR (p_end IS NOT NULL AND p_end<p_start) THEN
 RAISE EXCEPTION 'invalid override' USING ERRCODE='22023'; END IF;
 INSERT INTO private.machine_calendar_overrides(machine_id,listing_id,status,starts_on,ends_on,changed_by)
 VALUES(mid,p_listing,p_status,p_start,CASE WHEN p_status='sold' THEN NULL ELSE p_end END,auth.uid())
 ON CONFLICT(machine_id) DO UPDATE SET listing_id=excluded.listing_id,status=excluded.status,
 starts_on=excluded.starts_on,ends_on=excluded.ends_on,enabled=true,changed_by=excluded.changed_by,updated_at=now();
END $$;
REVOKE ALL ON FUNCTION public.admin_calendar_override(uuid,text,date,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_calendar_override(uuid,text,date,date) TO authenticated;
CREATE OR REPLACE FUNCTION public.public_machine_calendar() RETURNS TABLE(listing_id uuid,status text,ends_on date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private AS $$
 WITH today AS (SELECT (now() AT TIME ZONE 'Europe/Sofia')::date AS d),
 raw AS (
 SELECT e.machine_id,e.status,e.starts_on,e.ends_on,1 AS priority
 FROM private.machine_calendar_events e,today
 WHERE e.status IN ('reserved','rented','repair','sold','available') AND e.starts_on<=today.d
 UNION ALL
 SELECT l.machine_id,CASE WHEN r.state='active' THEN 'rented' ELSE 'reserved' END,
 lower(r.rental_period),coalesce(r.expected_return_date,upper(r.rental_period)-1),2
 FROM public.rental_reservations r JOIN public.listings l ON l.id=r.listing_id,today
 WHERE r.state IN ('confirmed','active') AND lower(r.rental_period)<=today.d AND l.deleted_at IS NULL
 UNION ALL
 SELECT m.machine_id,'repair',(m.starts_at AT TIME ZONE 'Europe/Sofia')::date,
 (m.ends_at AT TIME ZONE 'Europe/Sofia')::date,2
 FROM public.maintenance_events m,today WHERE (m.starts_at AT TIME ZONE 'Europe/Sofia')::date<=today.d
 UNION ALL
 SELECT l.machine_id,'sold',(s.sold_at AT TIME ZONE 'Europe/Sofia')::date,NULL::date,2
 FROM public.sales_records s JOIN public.listings l ON l.id=s.listing_id WHERE s.sold_at IS NOT NULL AND l.deleted_at IS NULL
 UNION ALL
 SELECT l.machine_id,'sold',today.d,NULL::date,2 FROM public.listings l,today
 WHERE l.kind='sale' AND l.sale_status='sold' AND l.deleted_at IS NULL
 UNION ALL
 SELECT l.machine_id,CASE l.rental_status WHEN 'rented' THEN 'rented' WHEN 'reserved' THEN 'reserved' ELSE 'available' END,
 today.d,NULL::date,3 FROM public.listings l,today
 WHERE l.kind='rental' AND l.rental_status IN ('rented','reserved','available') AND l.deleted_at IS NULL
 AND NOT EXISTS(SELECT 1 FROM private.machine_calendar_events e WHERE e.machine_id=l.machine_id)
 AND NOT EXISTS(SELECT 1 FROM public.rental_reservations r JOIN public.listings x ON x.id=r.listing_id WHERE x.machine_id=l.machine_id)
 AND NOT EXISTS(SELECT 1 FROM public.maintenance_events m WHERE m.machine_id=l.machine_id)
 ),
 effective AS (
 SELECT r.machine_id,private.calendar_effective_status(r.status,r.ends_on,today.d) AS status,
 r.starts_on,CASE WHEN r.ends_on<today.d THEN NULL::date ELSE r.ends_on END AS ends_on,r.priority
 FROM raw r,today
 UNION ALL
 SELECT o.machine_id,o.status,o.starts_on,o.ends_on,0 FROM private.machine_calendar_overrides o,today
 WHERE o.enabled AND o.starts_on<=today.d AND (o.ends_on IS NULL OR o.ends_on>=today.d)
 )
 SELECT DISTINCT ON(l.id) l.id,e.status,e.ends_on
 FROM public.listings l JOIN public.machines m ON m.id=l.machine_id JOIN effective e ON e.machine_id=m.id
 WHERE l.review_status='approved' AND l.publication_status='published' AND l.deleted_at IS NULL
 AND m.review_status='approved' AND m.publication_status='published' AND m.deleted_at IS NULL
 ORDER BY l.id,CASE WHEN e.priority=0 THEN 0 WHEN e.status='sold' THEN 1 WHEN e.status='repair' THEN 2
 WHEN e.status='rented' THEN 3 WHEN e.status='reserved' THEN 4 ELSE 5 END,e.starts_on DESC,e.priority;
$$;
CREATE OR REPLACE FUNCTION public.admin_calendar_list()
RETURNS TABLE(id uuid,listing_id uuid,code text,status text,starts_on date,ends_on date,quote_id uuid,source text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
 PERFORM private.calendar_staff();
 RETURN QUERY
 SELECT e.id,e.listing_id,l.listing_code::text,e.status,e.starts_on,e.ends_on,e.quote_id,'calendar'::text
 FROM private.machine_calendar_events e JOIN public.listings l ON l.id=e.listing_id WHERE e.status<>'closed'
 UNION ALL
 SELECT r.id,r.listing_id,l.listing_code::text,CASE WHEN r.state='active' THEN 'rented' ELSE 'reserved' END,
 lower(r.rental_period),coalesce(r.expected_return_date,upper(r.rental_period)-1),NULL::uuid,'reservation'::text
 FROM public.rental_reservations r JOIN public.listings l ON l.id=r.listing_id WHERE r.state IN ('confirmed','active') AND l.deleted_at IS NULL
 UNION ALL
 SELECT s.id,s.listing_id,l.listing_code::text,'sold',(s.sold_at AT TIME ZONE 'Europe/Sofia')::date,NULL::date,NULL::uuid,'sale'::text
 FROM public.sales_records s JOIN public.listings l ON l.id=s.listing_id WHERE l.deleted_at IS NULL AND s.sold_at IS NOT NULL
 UNION ALL
 SELECT m.id,l.id,l.listing_code::text,'repair',(m.starts_at AT TIME ZONE 'Europe/Sofia')::date,
 (m.ends_at AT TIME ZONE 'Europe/Sofia')::date,NULL::uuid,'maintenance'::text
 FROM public.maintenance_events m JOIN public.listings l ON l.machine_id=m.machine_id AND l.deleted_at IS NULL
 UNION ALL
 SELECT o.machine_id,o.listing_id,l.listing_code::text,o.status,o.starts_on,o.ends_on,NULL::uuid,'override'::text
 FROM private.machine_calendar_overrides o JOIN public.listings l ON l.id=o.listing_id WHERE o.enabled
 ORDER BY 5,1;
END $$;
COMMIT;
