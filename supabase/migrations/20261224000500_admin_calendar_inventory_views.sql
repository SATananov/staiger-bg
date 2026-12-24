BEGIN;
CREATE FUNCTION public.admin_calendar_inventory_views()
RETURNS TABLE(machine_id uuid,listings jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
 PERFORM private.calendar_staff();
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
REVOKE ALL ON FUNCTION public.admin_calendar_inventory_views() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_calendar_inventory_views() TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
