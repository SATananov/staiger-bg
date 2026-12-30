BEGIN;

CREATE OR REPLACE FUNCTION private.staff_v12_machine_allowed(p_key text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, private, auth
AS $function$
 SELECT auth.uid() IS NOT NULL
 AND coalesce(auth.jwt()->>'aal','') = 'aal2'
 AND cardinality(public.phase06_current_staff_roles()) > 0
 AND public.staff_photo_only_current() IS FALSE
 AND p_key = ANY(ARRAY[
   'machines.read','machines.create','machines.edit',
   'machines.media','machines.publish','machines.archive'
 ]::text[])
 AND (
   private.user_has_role(auth.uid(),'owner')
   OR NOT EXISTS (
     SELECT 1 FROM private.staff_v12_machine_access a
     WHERE a.user_id = auth.uid()
       AND ('machines.read' = ANY(a.denied) OR p_key = ANY(a.denied))
   )
 )
$function$;

CREATE OR REPLACE FUNCTION private.staff_v13_document_allowed(p_key text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, private, auth
AS $function$
 SELECT auth.uid() IS NOT NULL
 AND coalesce(auth.jwt()->>'aal','') = 'aal2'
 AND cardinality(public.phase06_current_staff_roles()) > 0
 AND public.staff_photo_only_current() IS FALSE
 AND p_key = ANY(ARRAY[
   'documents.read','documents.upload','documents.edit',
   'documents.associate','documents.archive','documents.extract'
 ]::text[])
 AND (
   private.user_has_role(auth.uid(),'owner')
   OR NOT EXISTS (
     SELECT 1 FROM private.staff_v13_document_access a
     WHERE a.user_id = auth.uid()
       AND ('documents.read' = ANY(a.denied) OR p_key = ANY(a.denied))
   )
 )
$function$;

REVOKE ALL ON FUNCTION private.staff_v12_machine_allowed(text)
FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION private.staff_v13_document_allowed(text)
FROM PUBLIC, anon, authenticated, service_role;

COMMIT;