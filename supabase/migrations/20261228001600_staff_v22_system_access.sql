-- STAIGER BG: individual staff restrictions V22.
BEGIN;
CREATE TABLE private.staff_v22_staff_access (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 denied text[] NOT NULL DEFAULT '{}', version integer NOT NULL DEFAULT 0 CHECK(version>=0),
 updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid
);
ALTER TABLE private.staff_v22_staff_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v22_staff_access FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE private.staff_v22_staff_access_log (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, target uuid NOT NULL, actor uuid NOT NULL,
 before_denied text[] NOT NULL, after_denied text[] NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.staff_v22_staff_access_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v22_staff_access_log FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v22_staff_allowed(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth AS $$
 SELECT auth.uid() IS NOT NULL AND coalesce(auth.jwt()->>'aal','')='aal2'
 AND p_key=ANY(ARRAY['staff.read','staff.profile','staff.roles','staff.suspend','staff.invite','staff.history']::text[])
 AND private.user_has_role(auth.uid(),'owner')
 AND (private.is_super_admin_identity(auth.uid()) OR NOT EXISTS (
 SELECT 1 FROM private.staff_v22_staff_access a WHERE a.user_id=auth.uid()
 AND ('staff.read'=ANY(a.denied) OR p_key=ANY(a.denied))))
$$;
REVOKE ALL ON FUNCTION private.staff_v22_staff_allowed(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v22_staff_assert(p_key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private AS $$
BEGIN
 IF private.staff_v22_staff_allowed(p_key) IS NOT TRUE THEN
 RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
END $$;
REVOKE ALL ON FUNCTION private.staff_v22_staff_assert(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.staff_v22_staff_check(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private AS $$
 SELECT coalesce(private.staff_v22_staff_allowed(p_key),false)
$$;
REVOKE ALL ON FUNCTION public.staff_v22_staff_check(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v22_staff_check(text) TO authenticated;
CREATE FUNCTION public.staff_v22_staff_get(p_target uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE r private.staff_v22_staff_access%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.is_super_admin_identity(auth.uid()) OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.profiles WHERE user_id=p_target) THEN
  RAISE EXCEPTION 'Unknown profile' USING ERRCODE='22023'; END IF;
 IF p_target=auth.uid() OR private.is_super_admin_identity(p_target) THEN
  RETURN jsonb_build_object('protected',true,'denied','[]'::jsonb,'version',0); END IF;
 SELECT * INTO r FROM private.staff_v22_staff_access WHERE user_id=p_target;
 RETURN jsonb_build_object('protected',false,'denied',coalesce(to_jsonb(r.denied),'[]'::jsonb),'version',coalesce(r.version,0));
END $$;
REVOKE ALL ON FUNCTION public.staff_v22_staff_get(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v22_staff_get(uuid) TO authenticated;
CREATE FUNCTION public.staff_v22_staff_save(p_target uuid,p_version integer,p_denied text[]) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE old_denied text[]; old_version integer;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.is_super_admin_identity(auth.uid()) OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM private.profiles WHERE user_id=p_target FOR UPDATE;
 IF NOT FOUND OR p_target=auth.uid() OR private.is_super_admin_identity(p_target) THEN
  RAISE EXCEPTION 'Protected or unknown profile' USING ERRCODE='42501'; END IF;
 IF p_denied IS NULL OR cardinality(p_denied)>6 OR array_position(p_denied,NULL) IS NOT NULL
 OR NOT p_denied <@ ARRAY['staff.read','staff.profile','staff.roles','staff.suspend','staff.invite','staff.history']::text[] THEN RAISE EXCEPTION 'Invalid permissions' USING ERRCODE='22023'; END IF;
 SELECT denied,version INTO old_denied,old_version FROM private.staff_v22_staff_access WHERE user_id=p_target;
 old_denied:=coalesce(old_denied,ARRAY[]::text[]); old_version:=coalesce(old_version,0);
 IF p_version IS DISTINCT FROM old_version OR old_version>=2147483646 THEN
  RAISE EXCEPTION 'Version conflict' USING ERRCODE='40001'; END IF;
 INSERT INTO private.staff_v22_staff_access(user_id,denied,version,updated_by) VALUES(p_target,p_denied,old_version+1,auth.uid())
 ON CONFLICT(user_id) DO UPDATE SET denied=excluded.denied,version=excluded.version,updated_by=excluded.updated_by,updated_at=now();
 INSERT INTO private.staff_v22_staff_access_log(target,actor,before_denied,after_denied) VALUES(p_target,auth.uid(),old_denied,p_denied);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.staff_v22_staff_save(uuid,integer,text[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v22_staff_save(uuid,integer,text[]) TO authenticated;








DO $preflight$
BEGIN
 IF to_regprocedure('public.admin_v3_staff_list()') IS NULL OR NOT EXISTS(
  SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.admin_v3_staff_list()') AND prosecdef AND prokind='f'
 ) OR to_regprocedure('public.staff_s22_admin_v3_staff_list_base()') IS NOT NULL THEN
  RAISE EXCEPTION 'Missing or unexpected admin_v3_staff_list';
 END IF;
 ALTER FUNCTION public.admin_v3_staff_list() RENAME TO staff_s22_admin_v3_staff_list_base;
 REVOKE ALL ON FUNCTION public.staff_s22_admin_v3_staff_list_base() FROM PUBLIC,anon,authenticated,service_role;
END $preflight$;
CREATE FUNCTION public.admin_v3_staff_list() RETURNS TABLE(user_id uuid, display_name text, email text, roles public.user_role[], disabled_at timestamptz, is_system_admin boolean, online boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$

BEGIN
 PERFORM private.staff_v22_staff_assert('staff.read');
 RETURN QUERY SELECT * FROM public.staff_s22_admin_v3_staff_list_base();
END $$;
REVOKE ALL ON FUNCTION public.admin_v3_staff_list() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v3_staff_list() TO authenticated;

DO $preflight$
BEGIN
 IF to_regprocedure('public.admin_v31_profile_details(uuid)') IS NULL OR NOT EXISTS(
  SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.admin_v31_profile_details(uuid)') AND prosecdef AND prokind='f'
 ) OR to_regprocedure('public.staff_s22_admin_v31_profile_details_base(uuid)') IS NOT NULL THEN
  RAISE EXCEPTION 'Missing or unexpected admin_v31_profile_details';
 END IF;
 ALTER FUNCTION public.admin_v31_profile_details(uuid) RENAME TO staff_s22_admin_v31_profile_details_base;
 REVOKE ALL ON FUNCTION public.staff_s22_admin_v31_profile_details_base(uuid) FROM PUBLIC,anon,authenticated,service_role;
END $preflight$;
CREATE FUNCTION public.admin_v31_profile_details(p_user_id uuid) RETURNS TABLE(user_id uuid, full_name text, job_title text, work_phone text, version integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$

BEGIN
 IF p_user_id IS DISTINCT FROM auth.uid() THEN PERFORM private.staff_v22_staff_assert('staff.read'); END IF;
 RETURN QUERY SELECT * FROM public.staff_s22_admin_v31_profile_details_base(p_user_id);
END $$;
REVOKE ALL ON FUNCTION public.admin_v31_profile_details(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v31_profile_details(uuid) TO authenticated;

DO $preflight$
BEGIN
 IF to_regprocedure('public.admin_v31_invitation_list()') IS NULL OR NOT EXISTS(
  SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.admin_v31_invitation_list()') AND prosecdef AND prokind='f'
 ) OR to_regprocedure('public.staff_s22_admin_v31_invitation_list_base()') IS NOT NULL THEN
  RAISE EXCEPTION 'Missing or unexpected admin_v31_invitation_list';
 END IF;
 ALTER FUNCTION public.admin_v31_invitation_list() RENAME TO staff_s22_admin_v31_invitation_list_base;
 REVOKE ALL ON FUNCTION public.staff_s22_admin_v31_invitation_list_base() FROM PUBLIC,anon,authenticated,service_role;
END $preflight$;
CREATE FUNCTION public.admin_v31_invitation_list() RETURNS TABLE(invitation_id uuid, email text, requested_role public.user_role, status text, expires_at timestamptz, created_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$

BEGIN
 PERFORM private.staff_v22_staff_assert('staff.invite');
 RETURN QUERY SELECT * FROM public.staff_s22_admin_v31_invitation_list_base();
END $$;
REVOKE ALL ON FUNCTION public.admin_v31_invitation_list() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v31_invitation_list() TO authenticated;

DO $preflight$
BEGIN
 IF to_regprocedure('public.admin_v31_invitation_pending_count()') IS NULL OR NOT EXISTS(
  SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.admin_v31_invitation_pending_count()') AND prosecdef AND prokind='f'
 ) OR to_regprocedure('public.staff_s22_admin_v31_invitation_pending_count_base()') IS NOT NULL THEN
  RAISE EXCEPTION 'Missing or unexpected admin_v31_invitation_pending_count';
 END IF;
 ALTER FUNCTION public.admin_v31_invitation_pending_count() RENAME TO staff_s22_admin_v31_invitation_pending_count_base;
 REVOKE ALL ON FUNCTION public.staff_s22_admin_v31_invitation_pending_count_base() FROM PUBLIC,anon,authenticated,service_role;
END $preflight$;
CREATE FUNCTION public.admin_v31_invitation_pending_count() RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$

BEGIN
 PERFORM private.staff_v22_staff_assert('staff.invite');
 RETURN public.staff_s22_admin_v31_invitation_pending_count_base();
END $$;
REVOKE ALL ON FUNCTION public.admin_v31_invitation_pending_count() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v31_invitation_pending_count() TO authenticated;

DO $preflight$
BEGIN
 IF to_regprocedure('public.admin_v32_dossier(uuid)') IS NULL OR NOT EXISTS(
  SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.admin_v32_dossier(uuid)') AND prosecdef AND prokind='f'
 ) OR to_regprocedure('public.staff_s22_admin_v32_dossier_base(uuid)') IS NOT NULL THEN
  RAISE EXCEPTION 'Missing or unexpected admin_v32_dossier';
 END IF;
 ALTER FUNCTION public.admin_v32_dossier(uuid) RENAME TO staff_s22_admin_v32_dossier_base;
 REVOKE ALL ON FUNCTION public.staff_s22_admin_v32_dossier_base(uuid) FROM PUBLIC,anon,authenticated,service_role;
END $preflight$;
CREATE FUNCTION public.admin_v32_dossier(p_target uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$

BEGIN
 IF p_target IS DISTINCT FROM auth.uid() THEN PERFORM private.staff_v22_staff_assert('staff.read'); END IF;
 RETURN public.staff_s22_admin_v32_dossier_base(p_target);
END $$;
REVOKE ALL ON FUNCTION public.admin_v32_dossier(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v32_dossier(uuid) TO authenticated;

DO $preflight$
BEGIN
 IF to_regprocedure('public.admin_v33_dossier_history(uuid,integer,integer)') IS NULL OR NOT EXISTS(
  SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.admin_v33_dossier_history(uuid,integer,integer)') AND prosecdef AND prokind='f'
 ) OR to_regprocedure('public.staff_s22_admin_v33_dossier_history_base(uuid,integer,integer)') IS NOT NULL THEN
  RAISE EXCEPTION 'Missing or unexpected admin_v33_dossier_history';
 END IF;
 ALTER FUNCTION public.admin_v33_dossier_history(uuid,integer,integer) RENAME TO staff_s22_admin_v33_dossier_history_base;
 REVOKE ALL ON FUNCTION public.staff_s22_admin_v33_dossier_history_base(uuid,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
END $preflight$;
CREATE FUNCTION public.admin_v33_dossier_history(p_target uuid,p_offset integer,p_limit integer) RETURNS TABLE(event_id bigint, occurred_at timestamptz, actor_label text, action_label text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$

BEGIN
 IF p_target IS DISTINCT FROM auth.uid() THEN PERFORM private.staff_v22_staff_assert('staff.read'); PERFORM private.staff_v22_staff_assert('staff.history'); END IF;
 RETURN QUERY SELECT * FROM public.staff_s22_admin_v33_dossier_history_base(p_target,p_offset,p_limit);
END $$;
REVOKE ALL ON FUNCTION public.admin_v33_dossier_history(uuid,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v33_dossier_history(uuid,integer,integer) TO authenticated;

DO $preflight$
BEGIN
 IF to_regprocedure('public.admin_v31_change_roles(uuid,text,public.user_role,public.user_role[],boolean)') IS NULL OR NOT EXISTS(
  SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.admin_v31_change_roles(uuid,text,public.user_role,public.user_role[],boolean)') AND prosecdef AND prokind='f'
 ) OR to_regprocedure('public.staff_s22_admin_v31_change_roles_base(uuid,text,public.user_role,public.user_role[],boolean)') IS NOT NULL THEN
  RAISE EXCEPTION 'Missing or unexpected admin_v31_change_roles';
 END IF;
 ALTER FUNCTION public.admin_v31_change_roles(uuid,text,public.user_role,public.user_role[],boolean) RENAME TO staff_s22_admin_v31_change_roles_base;
 REVOKE ALL ON FUNCTION public.staff_s22_admin_v31_change_roles_base(uuid,text,public.user_role,public.user_role[],boolean) FROM PUBLIC,anon,authenticated,service_role;
END $preflight$;
CREATE FUNCTION public.admin_v31_change_roles(p_user_id uuid,p_operation text,p_role public.user_role,p_expected_roles public.user_role[],p_expected_disabled boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$

BEGIN
 PERFORM private.staff_v22_staff_assert('staff.roles');
 PERFORM public.staff_s22_admin_v31_change_roles_base(p_user_id,p_operation,p_role,p_expected_roles,p_expected_disabled);
END $$;
REVOKE ALL ON FUNCTION public.admin_v31_change_roles(uuid,text,public.user_role,public.user_role[],boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v31_change_roles(uuid,text,public.user_role,public.user_role[],boolean) TO authenticated;

DO $preflight$
BEGIN
 IF to_regprocedure('public.admin_v31_set_suspended(uuid,boolean,boolean,public.user_role[])') IS NULL OR NOT EXISTS(
  SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.admin_v31_set_suspended(uuid,boolean,boolean,public.user_role[])') AND prosecdef AND prokind='f'
 ) OR to_regprocedure('public.staff_s22_admin_v31_set_suspended_base(uuid,boolean,boolean,public.user_role[])') IS NOT NULL THEN
  RAISE EXCEPTION 'Missing or unexpected admin_v31_set_suspended';
 END IF;
 ALTER FUNCTION public.admin_v31_set_suspended(uuid,boolean,boolean,public.user_role[]) RENAME TO staff_s22_admin_v31_set_suspended_base;
 REVOKE ALL ON FUNCTION public.staff_s22_admin_v31_set_suspended_base(uuid,boolean,boolean,public.user_role[]) FROM PUBLIC,anon,authenticated,service_role;
END $preflight$;
CREATE FUNCTION public.admin_v31_set_suspended(p_user_id uuid,p_suspended boolean,p_expected_disabled boolean,p_expected_roles public.user_role[]) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$

BEGIN
 PERFORM private.staff_v22_staff_assert('staff.suspend');
 PERFORM public.staff_s22_admin_v31_set_suspended_base(p_user_id,p_suspended,p_expected_disabled,p_expected_roles);
END $$;
REVOKE ALL ON FUNCTION public.admin_v31_set_suspended(uuid,boolean,boolean,public.user_role[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v31_set_suspended(uuid,boolean,boolean,public.user_role[]) TO authenticated;

DO $preflight$
BEGIN
 IF to_regprocedure('public.admin_v31_update_profile(uuid,text,text,text,integer)') IS NULL OR NOT EXISTS(
  SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.admin_v31_update_profile(uuid,text,text,text,integer)') AND prosecdef AND prokind='f'
 ) OR to_regprocedure('public.staff_s22_admin_v31_update_profile_base(uuid,text,text,text,integer)') IS NOT NULL THEN
  RAISE EXCEPTION 'Missing or unexpected admin_v31_update_profile';
 END IF;
 ALTER FUNCTION public.admin_v31_update_profile(uuid,text,text,text,integer) RENAME TO staff_s22_admin_v31_update_profile_base;
 REVOKE ALL ON FUNCTION public.staff_s22_admin_v31_update_profile_base(uuid,text,text,text,integer) FROM PUBLIC,anon,authenticated,service_role;
END $preflight$;
CREATE FUNCTION public.admin_v31_update_profile(p_user_id uuid,p_full_name text,p_job_title text,p_work_phone text,p_expected_version integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$

BEGIN
 IF p_user_id IS DISTINCT FROM auth.uid() THEN PERFORM private.staff_v22_staff_assert('staff.profile'); END IF;
 PERFORM public.staff_s22_admin_v31_update_profile_base(p_user_id,p_full_name,p_job_title,p_work_phone,p_expected_version);
END $$;
REVOKE ALL ON FUNCTION public.admin_v31_update_profile(uuid,text,text,text,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v31_update_profile(uuid,text,text,text,integer) TO authenticated;

DO $preflight$
BEGIN
 IF to_regprocedure('public.admin_v32_save_avatar(uuid,text,integer)') IS NULL OR NOT EXISTS(
  SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.admin_v32_save_avatar(uuid,text,integer)') AND prosecdef AND prokind='f'
 ) OR to_regprocedure('public.staff_s22_admin_v32_save_avatar_base(uuid,text,integer)') IS NOT NULL THEN
  RAISE EXCEPTION 'Missing or unexpected admin_v32_save_avatar';
 END IF;
 ALTER FUNCTION public.admin_v32_save_avatar(uuid,text,integer) RENAME TO staff_s22_admin_v32_save_avatar_base;
 REVOKE ALL ON FUNCTION public.staff_s22_admin_v32_save_avatar_base(uuid,text,integer) FROM PUBLIC,anon,authenticated,service_role;
END $preflight$;
CREATE FUNCTION public.admin_v32_save_avatar(p_target uuid,p_image text,p_expected_version integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$

BEGIN
 IF p_target IS DISTINCT FROM auth.uid() THEN PERFORM private.staff_v22_staff_assert('staff.profile'); END IF;
 PERFORM public.staff_s22_admin_v32_save_avatar_base(p_target,p_image,p_expected_version);
END $$;
REVOKE ALL ON FUNCTION public.admin_v32_save_avatar(uuid,text,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v32_save_avatar(uuid,text,integer) TO authenticated;

DO $preflight$
BEGIN
 IF to_regprocedure('public.phase06_request_staff_invitation(text,public.user_role)') IS NULL OR NOT EXISTS(
  SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.phase06_request_staff_invitation(text,public.user_role)') AND prosecdef AND prokind='f'
 ) OR to_regprocedure('public.staff_s22_phase06_request_staff_invitation_base(text,public.user_role)') IS NOT NULL THEN
  RAISE EXCEPTION 'Missing or unexpected phase06_request_staff_invitation';
 END IF;
 ALTER FUNCTION public.phase06_request_staff_invitation(text,public.user_role) RENAME TO staff_s22_phase06_request_staff_invitation_base;
 REVOKE ALL ON FUNCTION public.staff_s22_phase06_request_staff_invitation_base(text,public.user_role) FROM PUBLIC,anon,authenticated,service_role;
END $preflight$;
CREATE FUNCTION public.phase06_request_staff_invitation(p_email text,p_role public.user_role) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$

BEGIN
 PERFORM private.staff_v22_staff_assert('staff.invite');
 RETURN public.staff_s22_phase06_request_staff_invitation_base(p_email,p_role);
END $$;
REVOKE ALL ON FUNCTION public.phase06_request_staff_invitation(text,public.user_role) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.phase06_request_staff_invitation(text,public.user_role) TO authenticated;

DO $preflight$
BEGIN
 IF to_regprocedure('public.phase06_cancel_staff_invitation(uuid)') IS NULL OR NOT EXISTS(
  SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.phase06_cancel_staff_invitation(uuid)') AND prosecdef AND prokind='f'
 ) OR to_regprocedure('public.staff_s22_phase06_cancel_staff_invitation_base(uuid)') IS NOT NULL THEN
  RAISE EXCEPTION 'Missing or unexpected phase06_cancel_staff_invitation';
 END IF;
 ALTER FUNCTION public.phase06_cancel_staff_invitation(uuid) RENAME TO staff_s22_phase06_cancel_staff_invitation_base;
 REVOKE ALL ON FUNCTION public.staff_s22_phase06_cancel_staff_invitation_base(uuid) FROM PUBLIC,anon,authenticated,service_role;
END $preflight$;
CREATE FUNCTION public.phase06_cancel_staff_invitation(p_invitation_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$

BEGIN
 PERFORM private.staff_v22_staff_assert('staff.invite');
 PERFORM public.staff_s22_phase06_cancel_staff_invitation_base(p_invitation_id);
END $$;
REVOKE ALL ON FUNCTION public.phase06_cancel_staff_invitation(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.phase06_cancel_staff_invitation(uuid) TO authenticated;

DO $preflight$
BEGIN
 IF to_regprocedure('public.phase06_set_staff_role(uuid,public.user_role,boolean)') IS NULL OR NOT EXISTS(
  SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.phase06_set_staff_role(uuid,public.user_role,boolean)') AND prosecdef AND prokind='f'
 ) OR to_regprocedure('public.staff_s22_phase06_set_staff_role_base(uuid,public.user_role,boolean)') IS NOT NULL THEN
  RAISE EXCEPTION 'Missing or unexpected phase06_set_staff_role';
 END IF;
 ALTER FUNCTION public.phase06_set_staff_role(uuid,public.user_role,boolean) RENAME TO staff_s22_phase06_set_staff_role_base;
 REVOKE ALL ON FUNCTION public.staff_s22_phase06_set_staff_role_base(uuid,public.user_role,boolean) FROM PUBLIC,anon,authenticated,service_role;
END $preflight$;
CREATE FUNCTION public.phase06_set_staff_role(p_user_id uuid,p_role public.user_role,p_grant boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE disabled boolean; roles public.user_role[];
BEGIN
 PERFORM private.staff_v22_staff_assert('staff.roles');
 IF p_grant IS NULL OR p_user_id IS NULL OR p_role IS NULL THEN RAISE EXCEPTION 'Invalid operation' USING ERRCODE='22023'; END IF;
 LOCK TABLE private.profiles,private.user_roles IN SHARE ROW EXCLUSIVE MODE;
 SELECT p.disabled_at IS NOT NULL INTO disabled FROM private.profiles p WHERE p.user_id=p_user_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Missing profile' USING ERRCODE='P0002'; END IF;
 SELECT ARRAY(SELECT r.role FROM private.user_roles r WHERE r.user_id=p_user_id ORDER BY r.role) INTO roles;
 PERFORM public.admin_v31_change_roles(p_user_id,CASE WHEN p_grant THEN 'add' ELSE 'remove' END,p_role,roles,disabled);
END $$;
REVOKE ALL ON FUNCTION public.phase06_set_staff_role(uuid,public.user_role,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.phase06_set_staff_role(uuid,public.user_role,boolean) TO authenticated;

DO $preflight$
BEGIN
 IF to_regprocedure('public.phase06_set_staff_suspended(uuid,boolean)') IS NULL OR NOT EXISTS(
  SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.phase06_set_staff_suspended(uuid,boolean)') AND prosecdef AND prokind='f'
 ) OR to_regprocedure('public.staff_s22_phase06_set_staff_suspended_base(uuid,boolean)') IS NOT NULL THEN
  RAISE EXCEPTION 'Missing or unexpected phase06_set_staff_suspended';
 END IF;
 ALTER FUNCTION public.phase06_set_staff_suspended(uuid,boolean) RENAME TO staff_s22_phase06_set_staff_suspended_base;
 REVOKE ALL ON FUNCTION public.staff_s22_phase06_set_staff_suspended_base(uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
END $preflight$;
CREATE FUNCTION public.phase06_set_staff_suspended(p_user_id uuid,p_suspended boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE disabled boolean; roles public.user_role[];
BEGIN
 PERFORM private.staff_v22_staff_assert('staff.suspend');
 IF p_user_id IS NULL OR p_suspended IS NULL THEN RAISE EXCEPTION 'Invalid operation' USING ERRCODE='22023'; END IF;
 LOCK TABLE private.profiles,private.user_roles IN SHARE ROW EXCLUSIVE MODE;
 SELECT p.disabled_at IS NOT NULL INTO disabled FROM private.profiles p WHERE p.user_id=p_user_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Missing profile' USING ERRCODE='P0002'; END IF;
 SELECT ARRAY(SELECT r.role FROM private.user_roles r WHERE r.user_id=p_user_id ORDER BY r.role) INTO roles;
 PERFORM public.admin_v31_set_suspended(p_user_id,p_suspended,disabled,roles);
END $$;
REVOKE ALL ON FUNCTION public.phase06_set_staff_suspended(uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.phase06_set_staff_suspended(uuid,boolean) TO authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
