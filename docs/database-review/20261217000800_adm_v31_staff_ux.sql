-- ADM-V3.1 candidate. Apply only after ADM-V3 acceptance, first on test DB.
-- Additive, does not assign roles or edit existing profiles/invitations on installation.
BEGIN;
DO $$ BEGIN
 IF to_regprocedure('private.is_super_admin()') IS NULL OR
    to_regprocedure('public.admin_v3_staff_list()') IS NULL THEN
   RAISE EXCEPTION 'ADM-V3 and Cloud Foundation required';
 END IF;
END $$;

-- Distinct, explicit atomic role operations. Protected identity cannot be targeted
-- through these routine management functions, including by its own session.
CREATE FUNCTION public.admin_v31_change_roles(
 p_user_id uuid,p_operation text,p_role public.user_role,p_expected_roles public.user_role[],p_expected_disabled boolean
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,auth,public AS $$
DECLARE v_before public.user_role[]; v_after public.user_role[];
 v_expected public.user_role[]; v_disabled boolean; v_system boolean;
BEGIN
 IF NOT private.has_role('owner') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_user_id IS NULL OR p_role IS NULL OR p_operation IS NULL OR p_operation NOT IN ('add','remove','replace')
 OR p_expected_roles IS NULL OR p_expected_disabled IS NULL THEN RAISE EXCEPTION 'Invalid operation' USING ERRCODE='22023'; END IF;
 LOCK TABLE private.profiles,private.user_roles IN SHARE ROW EXCLUSIVE MODE;
 IF NOT private.has_role('owner') OR private.is_super_admin_identity(p_user_id) THEN
   RAISE EXCEPTION 'Protected or unauthorized' USING ERRCODE='42501';
 END IF;
 SELECT p.disabled_at IS NOT NULL INTO v_disabled FROM private.profiles p
 JOIN auth.users u ON u.id=p.user_id WHERE p.user_id=p_user_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Missing profile' USING ERRCODE='P0002'; END IF;
 SELECT ARRAY(SELECT r.role FROM private.user_roles r WHERE r.user_id=p_user_id ORDER BY r.role) INTO v_before;
 SELECT ARRAY(SELECT DISTINCT x FROM unnest(p_expected_roles) x ORDER BY x) INTO v_expected;
 IF v_before IS DISTINCT FROM v_expected OR v_disabled IS DISTINCT FROM p_expected_disabled THEN
   RAISE EXCEPTION 'Profile changed' USING ERRCODE='40001';
 END IF;
 IF p_operation='add' THEN
   SELECT ARRAY(SELECT DISTINCT x FROM unnest(v_before || ARRAY[p_role]) x ORDER BY x) INTO v_after;
 ELSIF p_operation='remove' THEN
   SELECT array_remove(v_before,p_role) INTO v_after;
 ELSE
   v_after := ARRAY[p_role];
 END IF;
 IF v_before=v_after THEN RAISE EXCEPTION 'No role change' USING ERRCODE='22023'; END IF;
 v_system := private.is_super_admin();
 -- Only verified, active, pre-existing protected identity may manage the last
 -- ordinary owner. Ordinary owners keep the original continuity safeguard.
 IF NOT v_disabled AND 'owner'=ANY(v_before) AND NOT ('owner'=ANY(v_after))
 AND NOT v_system AND NOT EXISTS (
   SELECT 1 FROM private.user_roles r JOIN private.profiles p USING(user_id) JOIN auth.users u ON u.id=p.user_id
   WHERE r.role='owner' AND p.disabled_at IS NULL AND r.user_id<>p_user_id
 ) THEN RAISE EXCEPTION 'Last active ordinary owner' USING ERRCODE='23514'; END IF;
 -- Never delete unchanged roles/grant provenance. All writes and audit atomically.
 DELETE FROM private.user_roles r WHERE r.user_id=p_user_id AND NOT (r.role=ANY(v_after));
 INSERT INTO private.user_roles(user_id,role,granted_by)
 SELECT p_user_id,x,auth.uid() FROM unnest(v_after) x WHERE NOT (x=ANY(v_before))
 ON CONFLICT(user_id,role) DO NOTHING;
 INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id,metadata)
 VALUES(auth.uid(),'staff_roles_changed','private.profiles',p_user_id,
 jsonb_build_object('operation',p_operation,'role',p_role,'before',v_before,'after',v_after));
END $$;

CREATE FUNCTION public.admin_v31_set_suspended(p_user_id uuid,p_suspended boolean,p_expected_disabled boolean,p_expected_roles public.user_role[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE v_disabled boolean; v_roles public.user_role[]; v_expected public.user_role[];
BEGIN
 IF NOT private.has_role('owner') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_user_id IS NULL OR p_suspended IS NULL OR p_expected_disabled IS NULL OR p_expected_roles IS NULL THEN
 RAISE EXCEPTION 'Invalid operation' USING ERRCODE='22023'; END IF;
 LOCK TABLE private.profiles,private.user_roles IN SHARE ROW EXCLUSIVE MODE;
 IF NOT private.has_role('owner') OR private.is_super_admin_identity(p_user_id) THEN
 RAISE EXCEPTION 'Protected or unauthorized' USING ERRCODE='42501'; END IF;
 SELECT p.disabled_at IS NOT NULL INTO v_disabled FROM private.profiles p
 JOIN auth.users u ON u.id=p.user_id WHERE p.user_id=p_user_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Missing profile' USING ERRCODE='P0002'; END IF;
 SELECT ARRAY(SELECT r.role FROM private.user_roles r WHERE r.user_id=p_user_id ORDER BY r.role) INTO v_roles;
 SELECT ARRAY(SELECT DISTINCT x FROM unnest(p_expected_roles) x ORDER BY x) INTO v_expected;
 IF v_disabled IS DISTINCT FROM p_expected_disabled OR v_roles IS DISTINCT FROM v_expected THEN
 RAISE EXCEPTION 'Profile changed' USING ERRCODE='40001'; END IF;
 IF v_disabled=p_suspended THEN RAISE EXCEPTION 'No status change' USING ERRCODE='22023'; END IF;
 IF p_suspended AND 'owner'=ANY(v_roles) AND NOT private.is_super_admin() AND NOT EXISTS (
   SELECT 1 FROM private.user_roles r JOIN private.profiles p USING(user_id) JOIN auth.users u ON u.id=p.user_id
   WHERE r.role='owner' AND p.disabled_at IS NULL AND r.user_id<>p_user_id
 ) THEN RAISE EXCEPTION 'Last active ordinary owner' USING ERRCODE='23514'; END IF;
 UPDATE private.profiles SET disabled_at=CASE WHEN p_suspended THEN now() ELSE NULL END WHERE user_id=p_user_id;
 INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id)
 VALUES(auth.uid(),CASE WHEN p_suspended THEN 'staff_suspended' ELSE 'staff_reactivated' END,'private.profiles',p_user_id);
END $$;

-- Read-only invitation history, current open invitations first. No tokens.
CREATE FUNCTION public.admin_v31_invitation_list()
RETURNS TABLE(invitation_id uuid,email text,requested_role public.user_role,status text,expires_at timestamptz,created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
BEGIN
 IF NOT private.has_role('owner') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT i.id,i.email,i.requested_role,i.status,i.expires_at,i.created_at
 FROM private.staff_invitations i ORDER BY (i.status IN ('preparing','sent') AND i.expires_at>now()) DESC,i.created_at DESC,i.id
 LIMIT 500;
END $$;
CREATE FUNCTION public.admin_v31_invitation_pending_count()
RETURNS bigint LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
BEGIN
 IF NOT private.has_role('owner') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 RETURN (SELECT count(*) FROM private.staff_invitations i WHERE i.status IN ('preparing','sent') AND i.expires_at>now());
END $$;

-- Staff metadata separated from authorization, no direct access.
CREATE TABLE private.adm_v31_profile_details (
 user_id uuid PRIMARY KEY REFERENCES private.profiles(user_id) ON DELETE CASCADE,
 full_name text NOT NULL DEFAULT '' CHECK(length(full_name)<=140),
 job_title text NOT NULL DEFAULT '' CHECK(length(job_title)<=120),
 work_phone text NOT NULL DEFAULT '' CHECK(length(work_phone)<=40),
 version integer NOT NULL DEFAULT 1 CHECK(version>0)
);
ALTER TABLE private.adm_v31_profile_details ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.adm_v31_profile_details FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.admin_v31_profile_details(p_user_id uuid)
RETURNS TABLE(user_id uuid,full_name text,job_title text,work_phone text,version integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.adm_v3_active_staff(auth.uid())
 OR (p_user_id IS DISTINCT FROM auth.uid() AND NOT private.has_role('owner')) THEN
 RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 -- Owners may list metadata for ordinary profiles, not protected identity details.
 RETURN QUERY SELECT p.user_id,coalesce(d.full_name,''),coalesce(d.job_title,''),coalesce(d.work_phone,''),coalesce(d.version,0)
 FROM private.profiles p LEFT JOIN private.adm_v31_profile_details d ON d.user_id=p.user_id
 WHERE (p_user_id IS NULL OR p.user_id=p_user_id)
 AND (p.user_id=auth.uid() OR NOT private.is_super_admin_identity(p.user_id));
END $$;

CREATE FUNCTION public.admin_v31_update_profile(p_user_id uuid,p_full_name text,p_job_title text,p_work_phone text,p_expected_version integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE v_version integer;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.adm_v3_active_staff(auth.uid())
 OR (p_user_id IS DISTINCT FROM auth.uid() AND NOT private.has_role('owner')) THEN
 RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_user_id IS NULL OR p_full_name IS NULL OR p_job_title IS NULL OR p_work_phone IS NULL
 OR p_expected_version IS NULL OR p_expected_version<0 THEN RAISE EXCEPTION 'Invalid profile' USING ERRCODE='22023'; END IF;
 -- Serialize metadata writes and recheck authority/target; no changes to base identity, role or email.
 LOCK TABLE private.profiles,private.user_roles IN SHARE ROW EXCLUSIVE MODE;
 IF NOT private.adm_v3_active_staff(auth.uid()) OR
 (p_user_id IS DISTINCT FROM auth.uid() AND (NOT private.has_role('owner') OR private.is_super_admin_identity(p_user_id))) THEN
 RAISE EXCEPTION 'Protected or unauthorized' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.profiles p WHERE p.user_id=p_user_id) THEN
 RAISE EXCEPTION 'Missing profile' USING ERRCODE='P0002'; END IF;
 SELECT coalesce((SELECT d.version FROM private.adm_v31_profile_details d WHERE d.user_id=p_user_id),0) INTO v_version;
 IF v_version<>p_expected_version THEN RAISE EXCEPTION 'Profile changed' USING ERRCODE='40001'; END IF;
 INSERT INTO private.adm_v31_profile_details AS d(user_id,full_name,job_title,work_phone)
 VALUES(p_user_id,btrim(p_full_name),btrim(p_job_title),btrim(p_work_phone))
 ON CONFLICT(user_id) DO UPDATE SET full_name=excluded.full_name,job_title=excluded.job_title,work_phone=excluded.work_phone,version=d.version+1;
 INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id)
 VALUES(auth.uid(),'staff_profile_updated','private.profiles',p_user_id);
END $$;

-- Intentionally limited journal: staff/profile/invitation/register events only.
-- No raw metadata, internal identifiers, secrets, or protected profile permissions.
CREATE FUNCTION public.admin_v31_audit_list(p_offset integer,p_limit integer)
RETURNS TABLE(event_id bigint,occurred_at timestamptz,actor_label text,action_label text,target_label text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
BEGIN
 IF NOT private.has_role('owner') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_offset IS NULL OR p_offset<0 OR p_offset>100000 OR p_limit IS NULL OR p_limit<1 OR p_limit>101 THEN
 RAISE EXCEPTION 'Invalid page' USING ERRCODE='22023'; END IF;
 RETURN QUERY SELECT a.id,a.occurred_at,
 CASE WHEN private.is_super_admin_identity(a.actor_id) THEN 'Главен администратор'
 ELSE coalesce(nullif(ap.display_name,''),au.email::text,'Система') END,
 CASE a.action
 WHEN 'staff_roles_changed' THEN CASE a.metadata->>'operation' WHEN 'add' THEN 'Добавена роля' WHEN 'remove' THEN 'Отнета роля' WHEN 'replace' THEN 'Сменена роля' ELSE 'Променени роли' END
 WHEN 'role_assigned' THEN 'Добавена роля' WHEN 'role_revoked' THEN 'Отнета роля'
 WHEN 'staff_suspended' THEN 'Спрян достъп' WHEN 'staff_reactivated' THEN 'Възстановен достъп'
 WHEN 'staff_invitation_prepared' THEN 'Подготвена покана' WHEN 'staff_invitation_sent' THEN 'Изпратена покана'
 WHEN 'staff_invitation_cancelled' THEN 'Отменена покана' WHEN 'staff_invitation_accepted' THEN 'Приета покана'
 WHEN 'register_created' THEN 'Вписан документ' WHEN 'register_updated' THEN 'Променен документ'
 WHEN 'staff_profile_updated' THEN 'Обновени данни на профил' ELSE 'Служебно действие' END
 || CASE WHEN a.action IN ('staff_roles_changed','role_assigned','role_revoked') AND tp.user_id IS NOT NULL AND NOT private.is_super_admin_identity(tp.user_id)
 THEN CASE a.metadata->>'role' WHEN 'owner' THEN ': Собственик' WHEN 'admin' THEN ': Администратор' WHEN 'editor' THEN ': Редактор'
 WHEN 'clerk' THEN ': Деловодител' WHEN 'employee' THEN ': Служител' ELSE '' END ELSE '' END,
 CASE WHEN private.is_super_admin_identity(tp.user_id) THEN 'Защитен системен профил'
 WHEN a.entity_type='private.staff_invitations' THEN coalesce(i.email,'Покана')
 WHEN a.entity_type='private.adm_v3_register' THEN coalesce(r.number,'Документ')
 ELSE coalesce(nullif(tp.display_name,''),tu.email::text,'Служебен профил') END
 FROM private.audit_events a
 LEFT JOIN private.profiles ap ON ap.user_id=a.actor_id
 LEFT JOIN auth.users au ON au.id=a.actor_id
 LEFT JOIN private.profiles tp ON a.entity_type IN ('private.profiles','private.user_roles') AND
 (tp.user_id=a.entity_id OR (a.entity_id IS NULL AND tp.user_id::text=(a.metadata->>'target_user')))
 LEFT JOIN auth.users tu ON tu.id=tp.user_id
 LEFT JOIN private.staff_invitations i ON a.entity_type='private.staff_invitations' AND i.id=a.entity_id
 LEFT JOIN private.adm_v3_register r ON a.entity_type='private.adm_v3_register' AND r.id=a.entity_id
 WHERE a.action IN ('staff_roles_changed','role_assigned','role_revoked','staff_suspended','staff_reactivated',
 'staff_invitation_prepared','staff_invitation_sent','staff_invitation_cancelled','staff_invitation_accepted',
 'register_created','register_updated','staff_profile_updated')
 ORDER BY a.occurred_at DESC,a.id DESC OFFSET p_offset LIMIT p_limit;
END $$;
CREATE INDEX adm_v31_audit_recent_idx ON private.audit_events(occurred_at DESC,id DESC)
 WHERE action IN ('staff_roles_changed','role_assigned','role_revoked','staff_suspended','staff_reactivated',
 'staff_invitation_prepared','staff_invitation_sent','staff_invitation_cancelled','staff_invitation_accepted',
 'register_created','register_updated','staff_profile_updated');

-- Work reminders are aggregate only and restricted by the same module boundaries.
CREATE FUNCTION public.admin_v31_work_summary()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE v_invites bigint; v_documents bigint; v_manage boolean;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.adm_v3_active_staff(auth.uid()) THEN
 RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF private.has_role('owner') THEN
   SELECT count(*) INTO v_invites FROM private.staff_invitations i WHERE i.status IN ('preparing','sent') AND i.expires_at>now();
 END IF;
 v_manage:=private.has_role('owner') OR private.has_role('clerk');
 IF v_manage OR private.has_role('employee') THEN
   SELECT count(*) INTO v_documents FROM private.adm_v3_register r
   WHERE r.status<>'completed' AND (v_manage OR r.assigned_to=auth.uid());
 END IF;
 RETURN jsonb_build_object('pendingInvites',v_invites,'openDocuments',v_documents);
END $$;

REVOKE ALL ON FUNCTION public.admin_v31_change_roles(uuid,text,public.user_role,public.user_role[],boolean),
 public.admin_v31_set_suspended(uuid,boolean,boolean,public.user_role[]),
 public.admin_v31_invitation_list(),public.admin_v31_invitation_pending_count(),
 public.admin_v31_profile_details(uuid),public.admin_v31_update_profile(uuid,text,text,text,integer),
 public.admin_v31_audit_list(integer,integer),public.admin_v31_work_summary() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v31_change_roles(uuid,text,public.user_role,public.user_role[],boolean),
 public.admin_v31_set_suspended(uuid,boolean,boolean,public.user_role[]),
 public.admin_v31_invitation_list(),public.admin_v31_invitation_pending_count(),
 public.admin_v31_profile_details(uuid),public.admin_v31_update_profile(uuid,text,text,text,integer),
 public.admin_v31_audit_list(integer,integer),public.admin_v31_work_summary() TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
