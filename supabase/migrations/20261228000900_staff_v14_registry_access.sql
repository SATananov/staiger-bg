-- STAIGER BG: individual registry restrictions V14.
BEGIN;
CREATE TABLE private.staff_v14_registry_access (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 denied text[] NOT NULL DEFAULT '{}', version integer NOT NULL DEFAULT 0 CHECK(version>=0),
 updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid
);
ALTER TABLE private.staff_v14_registry_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v14_registry_access FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE private.staff_v14_registry_access_log (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, target uuid NOT NULL, actor uuid NOT NULL,
 before_denied text[] NOT NULL, after_denied text[] NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.staff_v14_registry_access_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v14_registry_access_log FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v14_registry_allowed(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth AS $$
 SELECT auth.uid() IS NOT NULL AND coalesce(auth.jwt()->>'aal','')='aal2'
 AND p_key=ANY(ARRAY['registry.read','registry.create','registry.assign','registry.status']::text[])
 AND (private.user_has_role(auth.uid(),'owner') OR NOT EXISTS (
 SELECT 1 FROM private.staff_v14_registry_access a WHERE a.user_id=auth.uid()
 AND ('registry.read'=ANY(a.denied) OR p_key=ANY(a.denied))))
$$;
REVOKE ALL ON FUNCTION private.staff_v14_registry_allowed(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v14_registry_assert(p_key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private AS $$
BEGIN
 IF private.staff_v14_registry_allowed(p_key) IS NOT TRUE THEN
 RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
END $$;
REVOKE ALL ON FUNCTION private.staff_v14_registry_assert(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.staff_v14_registry_check(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private AS $$
 SELECT coalesce(private.staff_v14_registry_allowed(p_key),false)
$$;
REVOKE ALL ON FUNCTION public.staff_v14_registry_check(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v14_registry_check(text) TO authenticated;
-- Preserve the installed implementations. Refuse ambiguous or unsupported signatures.
-- Preserve the installed implementations and their return types.
-- Preserve existing authorization inside each original function.
-- Preserve the installed implementations and their existing authorization.
DO $preflight$
DECLARE sig text; f oid; base_name text;
BEGIN
 FOREACH sig IN ARRAY ARRAY[
  'admin_v3_register_create(text,text,date,text,uuid)',
  'admin_v3_register_list()',
  'admin_v3_register_update(uuid,text,uuid,integer)',
  'admin_v3_registry_assignees()'
 ] LOOP
  f:=to_regprocedure('public.'||sig);
  IF f IS NULL OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND prosecdef AND prokind='f') THEN
   RAISE EXCEPTION 'Missing or unexpected function %',sig;
  END IF;
  base_name:='staff_r14_'||split_part(sig,'(',1)||'_base';
  IF EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public' AND p.proname=base_name) THEN
   RAISE EXCEPTION 'Existing base function %',base_name;
  END IF;
 END LOOP;
 FOREACH sig IN ARRAY ARRAY[
  'admin_v3_register_create(text,text,date,text,uuid)',
  'admin_v3_register_list()',
  'admin_v3_register_update(uuid,text,uuid,integer)',
  'admin_v3_registry_assignees()'
 ] LOOP
  EXECUTE format('ALTER FUNCTION public.%s RENAME TO %I',sig,'staff_r14_'||split_part(sig,'(',1)||'_base');
  EXECUTE format('REVOKE ALL ON FUNCTION public.%I(%s) FROM PUBLIC,anon,authenticated,service_role',
   'staff_r14_'||split_part(sig,'(',1)||'_base',split_part(split_part(sig,'(',2),')',1));
 END LOOP;
END $preflight$;
CREATE FUNCTION public.admin_v3_register_list()
RETURNS TABLE(id uuid,direction text,number text,document_date date,subject text,status text,assigned_to uuid,assignee text,version integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
BEGIN
 PERFORM private.staff_v14_registry_assert('registry.read');
 RETURN QUERY SELECT * FROM public.staff_r14_admin_v3_register_list_base();
END $$;
CREATE FUNCTION public.admin_v3_registry_assignees()
RETURNS TABLE(user_id uuid,label text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
BEGIN
 PERFORM private.staff_v14_registry_assert('registry.read');
 PERFORM private.staff_v14_registry_assert('registry.assign');
 RETURN QUERY SELECT * FROM public.staff_r14_admin_v3_registry_assignees_base();
END $$;
CREATE FUNCTION public.admin_v3_register_create(p_direction text,p_number text,p_date date,p_subject text,p_assigned_to uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
BEGIN
 PERFORM private.staff_v14_registry_assert('registry.read');
 PERFORM private.staff_v14_registry_assert('registry.create');
 IF p_assigned_to IS NOT NULL THEN PERFORM private.staff_v14_registry_assert('registry.assign'); END IF;
 RETURN public.staff_r14_admin_v3_register_create_base(p_direction,p_number,p_date,p_subject,p_assigned_to);
END $$;
CREATE FUNCTION public.admin_v3_register_update(p_id uuid,p_status text,p_assigned_to uuid,p_version integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE current_row record;
BEGIN
 PERFORM private.staff_v14_registry_assert('registry.read');
 SELECT * INTO current_row FROM public.staff_r14_admin_v3_register_list_base() r WHERE r.id=p_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Record unavailable' USING ERRCODE='42501'; END IF;
 IF current_row.version IS DISTINCT FROM p_version THEN
  RAISE EXCEPTION 'Version conflict' USING ERRCODE='40001'; END IF;
 IF current_row.status IS DISTINCT FROM p_status THEN
  PERFORM private.staff_v14_registry_assert('registry.status'); END IF;
 IF current_row.assigned_to IS DISTINCT FROM p_assigned_to THEN
  PERFORM private.staff_v14_registry_assert('registry.assign'); END IF;
 IF current_row.status IS NOT DISTINCT FROM p_status AND current_row.assigned_to IS NOT DISTINCT FROM p_assigned_to THEN RETURN; END IF;
 PERFORM public.staff_r14_admin_v3_register_update_base(p_id,p_status,p_assigned_to,p_version);
END $$;
REVOKE ALL ON FUNCTION public.admin_v3_register_list(),public.admin_v3_registry_assignees(),
 public.admin_v3_register_create(text,text,date,text,uuid),public.admin_v3_register_update(uuid,text,uuid,integer)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v3_register_list(),public.admin_v3_registry_assignees(),
 public.admin_v3_register_create(text,text,date,text,uuid),public.admin_v3_register_update(uuid,text,uuid,integer)
 TO authenticated;
CREATE FUNCTION public.staff_v14_registry_get(p_target uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE r private.staff_v14_registry_access%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.profiles WHERE user_id=p_target) THEN
  RAISE EXCEPTION 'Unknown profile' USING ERRCODE='22023'; END IF;
 IF private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RETURN jsonb_build_object('protected',true,'denied','[]'::jsonb,'version',0); END IF;
 SELECT * INTO r FROM private.staff_v14_registry_access WHERE user_id=p_target;
 RETURN jsonb_build_object('protected',false,'denied',coalesce(to_jsonb(r.denied),'[]'::jsonb),'version',coalesce(r.version,0));
END $$;
REVOKE ALL ON FUNCTION public.staff_v14_registry_get(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v14_registry_get(uuid) TO authenticated;
CREATE FUNCTION public.staff_v14_registry_save(p_target uuid,p_version integer,p_denied text[]) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE old_denied text[]; old_version integer;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM private.profiles WHERE user_id=p_target FOR UPDATE;
 IF NOT FOUND OR private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RAISE EXCEPTION 'Protected or unknown profile' USING ERRCODE='42501'; END IF;
 IF p_denied IS NULL OR cardinality(p_denied)>4 OR array_position(p_denied,NULL) IS NOT NULL
 OR NOT p_denied <@ ARRAY['registry.read','registry.create','registry.assign','registry.status']::text[] THEN RAISE EXCEPTION 'Invalid permissions' USING ERRCODE='22023'; END IF;
 SELECT denied,version INTO old_denied,old_version FROM private.staff_v14_registry_access WHERE user_id=p_target;
 old_denied:=coalesce(old_denied,ARRAY[]::text[]); old_version:=coalesce(old_version,0);
 IF p_version IS DISTINCT FROM old_version OR old_version>=2147483646 THEN
  RAISE EXCEPTION 'Version conflict' USING ERRCODE='40001'; END IF;
 INSERT INTO private.staff_v14_registry_access(user_id,denied,version,updated_by) VALUES(p_target,p_denied,old_version+1,auth.uid())
 ON CONFLICT(user_id) DO UPDATE SET denied=excluded.denied,version=excluded.version,updated_by=excluded.updated_by,updated_at=now();
 INSERT INTO private.staff_v14_registry_access_log(target,actor,before_denied,after_denied) VALUES(p_target,auth.uid(),old_denied,p_denied);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.staff_v14_registry_save(uuid,integer,text[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v14_registry_save(uuid,integer,text[]) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
