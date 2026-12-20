BEGIN;
CREATE TABLE private.machine_calendar_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 machine_id uuid NOT NULL REFERENCES public.machines(id) ON DELETE RESTRICT,
 listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE RESTRICT,
 quote_id uuid UNIQUE,
 status text NOT NULL CHECK(status IN ('planned','reserved','rented','repair','sold','available','closed')),
 starts_on date NOT NULL,
 ends_on date,
 created_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(ends_on IS NULL OR ends_on >= starts_on),
 CHECK(status NOT IN ('planned','reserved','rented') OR ends_on IS NOT NULL)
);
CREATE TABLE private.machine_calendar_quotes (
 quote_id uuid PRIMARY KEY,
 listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE RESTRICT
);
REVOKE ALL ON private.machine_calendar_events, private.machine_calendar_quotes FROM PUBLIC,anon,authenticated;
CREATE INDEX machine_calendar_machine_idx ON private.machine_calendar_events(machine_id,starts_on);
CREATE FUNCTION private.calendar_staff() RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,auth AS $$
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','aal1')<>'aal2'
 OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
 RAISE EXCEPTION 'verified administrator required' USING ERRCODE='42501';
 END IF;
END $$;
REVOKE ALL ON FUNCTION private.calendar_staff() FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.admin_calendar_link_quote(p_quote uuid,p_listing uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
 PERFORM private.calendar_staff();
 IF NOT EXISTS(SELECT 1 FROM public.listings WHERE id=p_listing AND deleted_at IS NULL) THEN
 RAISE EXCEPTION 'listing unavailable' USING ERRCODE='22023'; END IF;
 INSERT INTO private.machine_calendar_quotes VALUES(p_quote,p_listing)
 ON CONFLICT(quote_id) DO NOTHING;
END $$;
CREATE FUNCTION public.admin_calendar_plan_quote(p_quote uuid,p_start date,p_end date) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE l public.listings%ROWTYPE;
BEGIN
 PERFORM private.calendar_staff();
 SELECT x.* INTO l FROM public.listings x JOIN private.machine_calendar_quotes q ON q.listing_id=x.id
 WHERE q.quote_id=p_quote AND x.deleted_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'quote listing not linked' USING ERRCODE='22023'; END IF;
 IF l.kind='sale' THEN p_start := (now() AT TIME ZONE 'Europe/Sofia')::date; p_end := p_start; END IF;
 IF p_start IS NULL OR p_end IS NULL OR p_end<p_start THEN RAISE EXCEPTION 'invalid period' USING ERRCODE='22023'; END IF;
 INSERT INTO private.machine_calendar_events(machine_id,listing_id,quote_id,status,starts_on,ends_on,created_by)
 VALUES(l.machine_id,l.id,p_quote,'planned',p_start,p_end,auth.uid())
 ON CONFLICT(quote_id) DO NOTHING;
END $$;
CREATE FUNCTION public.admin_calendar_event(p_listing uuid,p_status text,p_start date,p_end date,p_event uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE l public.listings%ROWTYPE; e private.machine_calendar_events%ROWTYPE; result uuid;
BEGIN
 PERFORM private.calendar_staff();
 IF p_status NOT IN ('reserved','rented','repair','sold','available','closed') OR p_status IS NULL
 OR p_start IS NULL OR (p_end IS NOT NULL AND p_end<p_start)
 OR (p_status IN ('reserved','rented') AND p_end IS NULL) THEN
 RAISE EXCEPTION 'invalid event' USING ERRCODE='22023'; END IF;
 SELECT * INTO l FROM public.listings WHERE id=p_listing AND deleted_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'listing unavailable' USING ERRCODE='22023'; END IF;
 IF p_status IN ('sold','available') THEN p_end:=NULL; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(l.machine_id::text,0));
 IF p_event IS NOT NULL THEN
 SELECT * INTO e FROM private.machine_calendar_events WHERE id=p_event AND machine_id=l.machine_id FOR UPDATE;
 IF NOT FOUND OR e.status='closed' THEN RAISE EXCEPTION 'event unavailable' USING ERRCODE='22023'; END IF;
 END IF;
 IF p_status IN ('reserved','rented','repair','sold') AND (
 EXISTS(SELECT 1 FROM public.rental_reservations r JOIN public.listings x ON x.id=r.listing_id
 WHERE x.machine_id=l.machine_id AND r.state IN ('confirmed','active')
 AND r.rental_period && daterange(p_start,p_end,'[]'))
 OR EXISTS(SELECT 1 FROM public.maintenance_events m WHERE m.machine_id=l.machine_id
 AND daterange((m.starts_at AT TIME ZONE 'Europe/Sofia')::date,(m.ends_at AT TIME ZONE 'Europe/Sofia')::date,'[]') && daterange(p_start,p_end,'[]'))
 OR EXISTS(SELECT 1 FROM public.sales_records s JOIN public.listings x ON x.id=s.listing_id WHERE x.machine_id=l.machine_id AND s.sold_at IS NOT NULL)
 ) THEN RAISE EXCEPTION 'overlapping existing register' USING ERRCODE='23P01'; END IF;
 IF p_status IN ('reserved','rented','repair','sold') AND EXISTS(
 SELECT 1 FROM private.machine_calendar_events x WHERE x.machine_id=l.machine_id
 AND x.id IS DISTINCT FROM p_event AND x.status IN ('reserved','rented','repair','sold')
 AND daterange(x.starts_on,x.ends_on,'[]') && daterange(p_start,p_end,'[]')) THEN
 RAISE EXCEPTION 'overlapping event' USING ERRCODE='23P01'; END IF;
 IF p_event IS NULL THEN
 INSERT INTO private.machine_calendar_events(machine_id,listing_id,status,starts_on,ends_on,created_by)
 VALUES(l.machine_id,l.id,p_status,p_start,p_end,auth.uid()) RETURNING id INTO result;
 ELSE
 UPDATE private.machine_calendar_events SET status=p_status,starts_on=p_start,ends_on=p_end,updated_at=now()
 WHERE id=p_event RETURNING id INTO result;
 END IF;
 RETURN result;
END $$;
CREATE FUNCTION public.admin_calendar_list() RETURNS TABLE(id uuid,listing_id uuid,code text,status text,starts_on date,ends_on date,quote_id uuid,source text)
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
 SELECT s.id,s.listing_id,l.listing_code::text,'sold',coalesce((s.sold_at AT TIME ZONE 'Europe/Sofia')::date,(s.created_at AT TIME ZONE 'Europe/Sofia')::date),NULL::date,NULL::uuid,'sale'::text
 FROM public.sales_records s JOIN public.listings l ON l.id=s.listing_id WHERE l.deleted_at IS NULL AND s.sold_at IS NOT NULL
 UNION ALL
 SELECT m.id,l.id,l.listing_code::text,'repair',(m.starts_at AT TIME ZONE 'Europe/Sofia')::date,
 (m.ends_at AT TIME ZONE 'Europe/Sofia')::date,NULL::uuid,'maintenance'::text
 FROM public.maintenance_events m JOIN public.listings l ON l.machine_id=m.machine_id AND l.deleted_at IS NULL
 ORDER BY 5,1;
END $$;
CREATE FUNCTION public.public_machine_calendar() RETURNS TABLE(listing_id uuid,status text,ends_on date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private AS $$
 WITH today AS (SELECT (now() AT TIME ZONE 'Europe/Sofia')::date AS d),
 events AS (
 SELECT e.machine_id,e.status,e.starts_on,e.ends_on FROM private.machine_calendar_events e,today
 WHERE e.status IN ('reserved','rented','repair','sold','available') AND e.starts_on<=today.d
 AND (e.ends_on IS NULL OR e.ends_on>=today.d OR e.status IN ('rented','repair','sold'))
 UNION ALL
 SELECT l.machine_id,CASE WHEN r.state='active' THEN 'rented' ELSE 'reserved' END,
 lower(r.rental_period),coalesce(r.expected_return_date,upper(r.rental_period)-1)
 FROM public.rental_reservations r JOIN public.listings l ON l.id=r.listing_id,today
 WHERE r.state IN ('confirmed','active') AND lower(r.rental_period)<=today.d
 AND (r.state='active' OR upper(r.rental_period)>today.d)
 UNION ALL
 SELECT m.machine_id,'repair',(m.starts_at AT TIME ZONE 'Europe/Sofia')::date,(m.ends_at AT TIME ZONE 'Europe/Sofia')::date
 FROM public.maintenance_events m,today WHERE (m.starts_at AT TIME ZONE 'Europe/Sofia')::date<=today.d
 AND (m.ends_at IS NULL OR (m.ends_at AT TIME ZONE 'Europe/Sofia')::date>=today.d)
 UNION ALL
 SELECT l.machine_id,'sold',coalesce((s.sold_at AT TIME ZONE 'Europe/Sofia')::date,(s.created_at AT TIME ZONE 'Europe/Sofia')::date),NULL::date
 FROM public.sales_records s JOIN public.listings l ON l.id=s.listing_id WHERE s.sold_at IS NOT NULL
 UNION ALL
 SELECT l.machine_id,'sold',today.d,NULL::date FROM public.listings l,today
 WHERE l.kind='sale' AND l.sale_status='sold' AND l.deleted_at IS NULL
 UNION ALL
 SELECT l.machine_id,CASE l.rental_status WHEN 'rented' THEN 'rented' WHEN 'reserved' THEN 'reserved' ELSE 'available' END,
 today.d,NULL::date FROM public.listings l,today
 WHERE l.kind='rental' AND l.rental_status IN ('rented','reserved','available') AND l.deleted_at IS NULL
 )
 SELECT DISTINCT ON (l.id) l.id,e.status,e.ends_on
 FROM public.listings l JOIN public.machines m ON m.id=l.machine_id
 JOIN events e ON e.machine_id=m.id
 WHERE l.review_status='approved' AND l.publication_status='published' AND l.deleted_at IS NULL
 AND m.review_status='approved' AND m.publication_status='published' AND m.deleted_at IS NULL
 ORDER BY l.id,CASE e.status WHEN 'sold' THEN 0 WHEN 'repair' THEN 1 WHEN 'rented' THEN 2 WHEN 'reserved' THEN 3 ELSE 4 END,
 e.starts_on DESC;
$$;
REVOKE ALL ON FUNCTION public.admin_calendar_link_quote(uuid,uuid),public.admin_calendar_plan_quote(uuid,date,date),
 public.admin_calendar_event(uuid,text,date,date,uuid),public.admin_calendar_list() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_calendar_link_quote(uuid,uuid),public.admin_calendar_plan_quote(uuid,date,date),
 public.admin_calendar_event(uuid,text,date,date,uuid),public.admin_calendar_list() TO authenticated;
REVOKE ALL ON FUNCTION public.public_machine_calendar() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_machine_calendar() TO anon,authenticated;
COMMIT;
