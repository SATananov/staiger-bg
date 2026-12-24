BEGIN;
CREATE FUNCTION public.admin_machine_dossier_event_details(p_machine_id uuid)
RETURNS TABLE(event_id bigint,occurred_at timestamptz,action text,entity_type text,
              actor_label text,changed_columns jsonb)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
   RAISE EXCEPTION 'verified administrator required' USING ERRCODE='42501';
 END IF;
 RETURN QUERY
 SELECT e.id,e.occurred_at,e.action,e.entity_type,
   CASE WHEN e.actor_id IS NULL THEN NULL ELSE u.email::text END,
   coalesce(e.metadata->'changed_columns','[]'::jsonb)
 FROM public.admin_machine_dossier_events(p_machine_id) d
 JOIN private.audit_events e ON e.id=d.event_id
 LEFT JOIN auth.users u ON u.id=e.actor_id
 ORDER BY e.occurred_at DESC,e.id DESC;
END $$;
REVOKE ALL ON FUNCTION public.admin_machine_dossier_event_details(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_machine_dossier_event_details(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
