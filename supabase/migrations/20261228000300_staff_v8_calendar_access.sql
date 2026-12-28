-- STAIGER BG: individual calendar restrictions V8.
BEGIN;
CREATE TABLE private.staff_v8_calendar_access (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 denied text[] NOT NULL DEFAULT '{}', version integer NOT NULL DEFAULT 0 CHECK(version>=0),
 updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid
);
ALTER TABLE private.staff_v8_calendar_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v8_calendar_access FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE private.staff_v8_calendar_access_log (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, target uuid NOT NULL, actor uuid NOT NULL,
 before_denied text[] NOT NULL, after_denied text[] NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.staff_v8_calendar_access_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v8_calendar_access_log FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v8_calendar_allowed(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth AS $$
 SELECT auth.uid() IS NOT NULL AND coalesce(auth.jwt()->>'aal','')='aal2'
 AND p_key=ANY(ARRAY['calendar.read','calendar.manage','calendar.complete','calendar.bulk']::text[])
 AND (private.user_has_role(auth.uid(),'owner') OR NOT EXISTS (
 SELECT 1 FROM private.staff_v8_calendar_access a WHERE a.user_id=auth.uid()
 AND (p_key=ANY(a.denied) OR 'calendar.read'=ANY(a.denied))))
$$;
REVOKE ALL ON FUNCTION private.staff_v8_calendar_allowed(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v8_calendar_assert(p_key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private AS $$
BEGIN
 IF private.staff_v8_calendar_allowed(p_key) IS NOT TRUE THEN
 RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
END $$;
REVOKE ALL ON FUNCTION private.staff_v8_calendar_assert(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.staff_v8_calendar_check(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private AS $$
 SELECT coalesce(private.staff_v8_calendar_allowed(p_key),false)
$$;
REVOKE ALL ON FUNCTION public.staff_v8_calendar_check(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v8_calendar_check(text) TO authenticated;
DO $check$ BEGIN
 IF to_regprocedure('public.admin_calendar_event(uuid,text,date,date,uuid)') IS NULL OR
 (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('public.admin_calendar_event(uuid,text,date,date,uuid)')) IS DISTINCT FROM '5e07ec7d5504e653538523cf18ec05e1' THEN
 RAISE EXCEPTION 'Unexpected definition for public.admin_calendar_event(uuid,text,date,date,uuid); review migration before applying'; END IF;
END $check$;
DO $check$ BEGIN
 IF to_regprocedure('public.admin_calendar_list()') IS NULL OR
 (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('public.admin_calendar_list()')) IS DISTINCT FROM 'b66e0d96441c7aafa207396d62acaf12' THEN
 RAISE EXCEPTION 'Unexpected definition for public.admin_calendar_list(); review migration before applying'; END IF;
END $check$;
DO $check$ BEGIN
 IF to_regprocedure('public.admin_calendar_override(uuid,text,date,date)') IS NULL OR
 (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('public.admin_calendar_override(uuid,text,date,date)')) IS DISTINCT FROM '4fe8dde9eb7306b1f8cf6cb58c50ef51' THEN
 RAISE EXCEPTION 'Unexpected definition for public.admin_calendar_override(uuid,text,date,date); review migration before applying'; END IF;
END $check$;
DO $check$ BEGIN
 IF to_regprocedure('public.admin_calendar_overview()') IS NULL OR
 (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('public.admin_calendar_overview()')) IS DISTINCT FROM '9b8acee2c1ac965c2125e331ad5724ad' THEN
 RAISE EXCEPTION 'Unexpected definition for public.admin_calendar_overview(); review migration before applying'; END IF;
END $check$;
DO $check$ BEGIN
 IF to_regprocedure('public.admin_calendar_complete(uuid,uuid,text)') IS NULL OR
 (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('public.admin_calendar_complete(uuid,uuid,text)')) IS DISTINCT FROM '88201692bd82b11ce0f1d496b204c0bd' THEN
 RAISE EXCEPTION 'Unexpected definition for public.admin_calendar_complete(uuid,uuid,text); review migration before applying'; END IF;
END $check$;
DO $check$ BEGIN
 IF to_regprocedure('public.admin_calendar_save_checked(uuid,text,date,date,uuid,boolean)') IS NULL OR
 (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('public.admin_calendar_save_checked(uuid,text,date,date,uuid,boolean)')) IS DISTINCT FROM '6d45bd2b34b1e4494a428415ac289073' THEN
 RAISE EXCEPTION 'Unexpected definition for public.admin_calendar_save_checked(uuid,text,date,date,uuid,boolean); review migration before applying'; END IF;
END $check$;
DO $check$ BEGIN
 IF to_regprocedure('public.admin_calendar_inventory_views()') IS NULL OR
 (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('public.admin_calendar_inventory_views()')) IS DISTINCT FROM '08f8f8d4efc3a879b356b29a1a0f2889' THEN
 RAISE EXCEPTION 'Unexpected definition for public.admin_calendar_inventory_views(); review migration before applying'; END IF;
END $check$;
DO $check$ BEGIN
 IF to_regprocedure('public.admin_calendar_bulk_available(uuid[])') IS NULL OR
 (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('public.admin_calendar_bulk_available(uuid[])')) IS DISTINCT FROM '1a1da59b7b258716998a8ef2b5e78490' THEN
 RAISE EXCEPTION 'Unexpected definition for public.admin_calendar_bulk_available(uuid[]); review migration before applying'; END IF;
END $check$;
CREATE OR REPLACE FUNCTION public.admin_calendar_event(p_listing uuid,p_status text,p_start date,p_end date,p_event uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE l public.listings%ROWTYPE; e private.machine_calendar_events%ROWTYPE; result uuid;
BEGIN
 PERFORM private.calendar_staff();
 PERFORM private.staff_v8_calendar_assert('calendar.manage');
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
CREATE OR REPLACE FUNCTION public.admin_calendar_list()
RETURNS TABLE(id uuid,listing_id uuid,code text,status text,starts_on date,ends_on date,quote_id uuid,source text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
 PERFORM private.calendar_staff();
 PERFORM private.staff_v8_calendar_assert('calendar.read');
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
 FROM public.maintenance_events m JOIN public.listings l ON l.machine_id=m.machine_id AND l.deleted_at IS NULL WHERE NOT EXISTS(SELECT 1 FROM private.calendar_completions c WHERE c.source='maintenance' AND c.entry_id=m.id)
 UNION ALL
 SELECT o.machine_id,o.listing_id,l.listing_code::text,o.status,o.starts_on,o.ends_on,NULL::uuid,'override'::text
 FROM private.machine_calendar_overrides o JOIN public.listings l ON l.id=o.listing_id WHERE o.enabled
 ORDER BY 5,1;
END $$;
CREATE OR REPLACE FUNCTION public.admin_calendar_override(p_listing uuid,p_status text,p_start date,p_end date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE mid uuid;
BEGIN
 PERFORM private.calendar_staff();
 PERFORM private.staff_v8_calendar_assert('calendar.manage');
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
CREATE OR REPLACE FUNCTION public.admin_calendar_overview()
RETURNS TABLE(machine_id uuid,listing_id uuid,listing_ids uuid[],code text,title text,status text,ends_on date,source text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
 PERFORM private.calendar_staff();
 PERFORM private.staff_v8_calendar_assert('calendar.read');
 RETURN QUERY
 WITH today AS (SELECT (now() AT TIME ZONE 'Europe/Sofia')::date AS d),
 published AS MATERIALIZED (SELECT * FROM public.public_machine_calendar()),
 chosen AS (
  SELECT DISTINCT ON(l.machine_id) l.machine_id,l.id,l.listing_code
  FROM public.listings l WHERE l.deleted_at IS NULL
  ORDER BY l.machine_id,CASE l.kind WHEN 'rental' THEN 0 ELSE 1 END,l.listing_code
 )
 SELECT m.id,c.id,ARRAY(SELECT l.id FROM public.listings l WHERE l.machine_id=m.id AND l.deleted_at IS NULL),
 coalesce(c.listing_code::text,m.catalog_number::text),
 coalesce((SELECT t.title::text FROM public.machine_translations t WHERE t.machine_id=m.id AND t.locale='bg-BG' LIMIT 1),m.model::text,m.catalog_number::text),
 coalesce(p.status,'unknown'),p.ends_on,
 CASE WHEN o.enabled AND o.starts_on<=today.d AND (o.ends_on IS NULL OR o.ends_on>=today.d) THEN 'override'
      WHEN p.status='available' AND EXISTS(SELECT 1 FROM private.machine_calendar_events e
       WHERE e.machine_id=m.id AND e.status IN ('rented','reserved','repair') AND e.ends_on<today.d) THEN 'automatic'
      ELSE 'calendar' END
 FROM public.machines m CROSS JOIN today
 LEFT JOIN chosen c ON c.machine_id=m.id
 LEFT JOIN published p ON p.listing_id=c.id
 LEFT JOIN private.machine_calendar_overrides o ON o.machine_id=m.id
 WHERE m.deleted_at IS NULL
 ORDER BY coalesce(c.listing_code::text,m.catalog_number::text);
END $$;
CREATE OR REPLACE FUNCTION public.admin_calendar_complete(p_listing uuid,p_id uuid,p_source text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE mid uuid; today date := (now() AT TIME ZONE 'Europe/Sofia')::date;
BEGIN
 PERFORM private.calendar_staff();
 PERFORM private.staff_v8_calendar_assert('calendar.complete');
 SELECT machine_id INTO mid FROM public.listings WHERE id=p_listing AND deleted_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'listing unavailable' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(mid::text,0));
 IF p_source='calendar' THEN
  UPDATE private.machine_calendar_events SET status='closed',updated_at=now()
  WHERE id=p_id AND listing_id=p_listing AND machine_id=mid
  AND status IN ('rented','reserved','repair') AND starts_on<=today;
 ELSIF p_source='reservation' THEN
  UPDATE public.rental_reservations SET state='completed',actual_return_at=now(),updated_at=now()
  WHERE id=p_id AND listing_id=p_listing AND state='active' AND lower(rental_period)<=today;
 ELSIF p_source='maintenance' THEN
  INSERT INTO private.calendar_completions(source,entry_id,completed_by)
  SELECT 'maintenance',id,auth.uid() FROM public.maintenance_events
  WHERE id=p_id AND machine_id=mid AND (starts_at AT TIME ZONE 'Europe/Sofia')::date<=today
  ON CONFLICT DO NOTHING;
 ELSE RAISE EXCEPTION 'invalid source' USING ERRCODE='22023'; END IF;
 IF NOT FOUND THEN RAISE EXCEPTION 'entry unavailable' USING ERRCODE='22023'; END IF;
END $$;
CREATE OR REPLACE FUNCTION public.admin_calendar_save_checked(
 p_listing uuid,p_status text,p_start date,p_end date,p_event uuid,p_manual boolean
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE mid uuid; period daterange;
BEGIN
 PERFORM private.calendar_staff();
 PERFORM private.staff_v8_calendar_assert('calendar.manage');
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
CREATE OR REPLACE FUNCTION public.admin_calendar_inventory_views()
RETURNS TABLE(machine_id uuid,listings jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
 PERFORM private.calendar_staff();
 PERFORM private.staff_v8_calendar_assert('calendar.read');
 RETURN QUERY
 WITH calendar AS MATERIALIZED (SELECT * FROM public.public_machine_calendar())
 SELECT m.id,coalesce(jsonb_agg(jsonb_build_object(
   'id',l.id,'kind',l.kind::text,'code',l.listing_code::text,
   'review_status',l.review_status::text,'publication_status',l.publication_status::text,
   'is_public',coalesce(m.review_status='approved' AND m.publication_status='published'
     AND l.review_status='approved' AND l.publication_status='published',false),
   'rental_status',l.rental_status::text,'sale_status',l.sale_status::text,
   'calendar_status',c.status,'ends_on',c.ends_on
  ) ORDER BY
   CASE WHEN m.review_status='approved' AND m.publication_status='published'
     AND l.review_status='approved' AND l.publication_status='published' THEN 0 ELSE 1 END,
   l.listing_code,l.id) FILTER (WHERE l.id IS NOT NULL),'[]'::jsonb)
 FROM public.machines m
 LEFT JOIN public.listings l ON l.machine_id=m.id AND l.deleted_at IS NULL AND l.kind IN ('rental','sale')
 LEFT JOIN calendar c ON c.listing_id=l.id
 WHERE m.deleted_at IS NULL
 GROUP BY m.id;
END $$;
CREATE OR REPLACE FUNCTION public.admin_calendar_bulk_available(p_listings uuid[])
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE item record; n integer:=0; today date:=(now() AT TIME ZONE 'Europe/Sofia')::date;
BEGIN
 PERFORM private.calendar_staff();
 PERFORM private.staff_v8_calendar_assert('calendar.bulk');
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
CREATE FUNCTION public.staff_v8_calendar_get(p_target uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE r private.staff_v8_calendar_access%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.profiles WHERE user_id=p_target) THEN
  RAISE EXCEPTION 'Unknown profile' USING ERRCODE='22023'; END IF;
 IF private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RETURN jsonb_build_object('protected',true,'denied','[]'::jsonb,'version',0); END IF;
 SELECT * INTO r FROM private.staff_v8_calendar_access WHERE user_id=p_target;
 RETURN jsonb_build_object('protected',false,'denied',coalesce(to_jsonb(r.denied),'[]'::jsonb),'version',coalesce(r.version,0));
END $$;
REVOKE ALL ON FUNCTION public.staff_v8_calendar_get(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v8_calendar_get(uuid) TO authenticated;
CREATE FUNCTION public.staff_v8_calendar_save(p_target uuid,p_version integer,p_denied text[]) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE old_denied text[]; old_version integer;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM private.profiles WHERE user_id=p_target FOR UPDATE;
 IF NOT FOUND OR private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RAISE EXCEPTION 'Protected or unknown profile' USING ERRCODE='42501'; END IF;
 IF p_denied IS NULL OR cardinality(p_denied)>4 OR array_position(p_denied,NULL) IS NOT NULL
 OR NOT p_denied <@ ARRAY['calendar.read','calendar.manage','calendar.complete','calendar.bulk']::text[] THEN RAISE EXCEPTION 'Invalid permissions' USING ERRCODE='22023'; END IF;
 SELECT denied,version INTO old_denied,old_version FROM private.staff_v8_calendar_access WHERE user_id=p_target;
 old_denied:=coalesce(old_denied,ARRAY[]::text[]); old_version:=coalesce(old_version,0);
 IF p_version IS DISTINCT FROM old_version OR old_version>=2147483646 THEN
  RAISE EXCEPTION 'Version conflict' USING ERRCODE='40001'; END IF;
 INSERT INTO private.staff_v8_calendar_access(user_id,denied,version,updated_by) VALUES(p_target,p_denied,old_version+1,auth.uid())
 ON CONFLICT(user_id) DO UPDATE SET denied=excluded.denied,version=excluded.version,updated_by=excluded.updated_by,updated_at=now();
 INSERT INTO private.staff_v8_calendar_access_log(target,actor,before_denied,after_denied) VALUES(p_target,auth.uid(),old_denied,p_denied);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.staff_v8_calendar_save(uuid,integer,text[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v8_calendar_save(uuid,integer,text[]) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
