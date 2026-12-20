BEGIN;
CREATE FUNCTION public.admin_calendar_overview()
RETURNS TABLE(machine_id uuid,listing_id uuid,listing_ids uuid[],code text,title text,status text,ends_on date,source text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
 PERFORM private.calendar_staff();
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
REVOKE ALL ON FUNCTION public.admin_calendar_overview() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_calendar_overview() TO authenticated;
COMMIT;
