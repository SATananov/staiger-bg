BEGIN;

CREATE FUNCTION public.admin_service_machine_history(p_listing_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,public,auth AS $$
DECLARE
  mid uuid;
  result jsonb;
BEGIN
  IF auth.uid() IS NULL
     OR coalesce(auth.jwt()->>'aal','')<>'aal2'
     OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
  END IF;

  SELECT machine_id INTO mid
  FROM public.listings WHERE id=p_listing_id;

  IF mid IS NULL THEN
    RAISE EXCEPTION 'Machine not found' USING ERRCODE='P0002';
  END IF;

  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'id',s.id,
      'number',s.number,
      'details',s.details,
      'checklist',s.checklist,
      'technicians',s.technicians,
      'machine_name',s.machine_name,
      'machine_code',s.machine_code
    ) ORDER BY nullif(s.details->>'actual_end','') DESC NULLS LAST,
      s.updated_at DESC
  ),'[]'::jsonb)
  INTO result
  FROM private.adm_service_orders s
  JOIN public.listings l ON l.id=s.listing_id
  WHERE l.machine_id=mid AND s.state='completed';

  RETURN result;
END $$;

REVOKE ALL ON FUNCTION public.admin_service_machine_history(uuid)
FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_service_machine_history(uuid)
TO authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;