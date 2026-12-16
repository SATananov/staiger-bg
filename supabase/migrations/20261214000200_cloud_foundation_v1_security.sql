-- Cloud Foundation V1 minimal authorization boundary.
-- Prepared from the captured staiger-bg-dev schema; NOT applied to Cloud.
-- Existing owner/admin/editor rows and authorization paths are retained.
BEGIN;

CREATE TABLE private.super_admin_identity (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE RESTRICT,
  assigned_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  assigned_by uuid
);
REVOKE ALL ON TABLE private.super_admin_identity FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION private.is_super_admin_identity(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,private,auth AS $$
  SELECT p_user_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM private.super_admin_identity s WHERE s.user_id=p_user_id)
$$;
REVOKE ALL ON FUNCTION private.is_super_admin_identity(uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.is_active_super_admin_identity(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,private,auth AS $$
  SELECT p_user_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM private.super_admin_identity s
                 JOIN private.profiles p ON p.user_id=s.user_id
                 WHERE s.user_id=p_user_id AND p.disabled_at IS NULL)
$$;
REVOKE ALL ON FUNCTION private.is_active_super_admin_identity(uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.is_super_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,private,auth AS $$
  SELECT auth.uid() IS NOT NULL
     AND COALESCE(auth.jwt()->>'aal','')='aal2'
     AND private.is_active_super_admin_identity(auth.uid())
$$;
REVOKE ALL ON FUNCTION private.is_super_admin() FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.user_has_role(p_user_id uuid,p_role public.user_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,private,auth,public AS $$
  SELECT p_user_id IS NOT NULL AND p_role IS NOT NULL
     AND EXISTS (SELECT 1 FROM private.profiles p
                 WHERE p.user_id=p_user_id AND p.disabled_at IS NULL)
     AND (private.is_active_super_admin_identity(p_user_id)
          OR EXISTS (SELECT 1 FROM private.user_roles ur
                     JOIN private.profiles p USING(user_id)
                     WHERE ur.user_id=p_user_id AND ur.role=p_role AND p.disabled_at IS NULL))
$$;
REVOKE ALL ON FUNCTION private.user_has_role(uuid,public.user_role) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.has_role(required public.user_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,private,auth,public AS $$
  SELECT auth.uid() IS NOT NULL
     AND COALESCE(auth.jwt()->>'aal','')='aal2'
     AND private.user_has_role(auth.uid(),required)
$$;
REVOKE ALL ON FUNCTION private.has_role(public.user_role) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.has_role(public.user_role) TO authenticated;

-- Preserve the existing role-array API. SUPER ADMIN reports the three legacy
-- business roles that the helper authorizes, so UI role reporting and RLS agree.
CREATE OR REPLACE FUNCTION public.phase06_current_staff_roles()
RETURNS public.user_role[] LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,private,auth,public AS $$
  SELECT COALESCE(array_agg(r.role ORDER BY r.role),ARRAY[]::public.user_role[])
  FROM (
    SELECT ur.role FROM private.user_roles ur
    JOIN private.profiles p USING(user_id)
    WHERE ur.user_id=auth.uid() AND p.disabled_at IS NULL
    UNION
    SELECT unnest(enum_range(NULL::public.user_role))
    WHERE private.is_active_super_admin_identity(auth.uid())
  ) r
$$;
REVOKE ALL ON FUNCTION public.phase06_current_staff_roles() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.phase06_current_staff_roles() TO authenticated;

CREATE OR REPLACE FUNCTION public.phase_foundation_current_authority()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,private,auth,public AS $$
  SELECT jsonb_build_object(
    'roles',to_jsonb(public.phase06_current_staff_roles()),
    'is_super_admin',private.is_active_super_admin_identity(auth.uid()),
    'aal2',COALESCE(auth.jwt()->>'aal','')='aal2',
    'technical_access',private.is_super_admin()
  )
$$;
REVOKE ALL ON FUNCTION public.phase_foundation_current_authority() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.phase_foundation_current_authority() TO authenticated;

CREATE OR REPLACE FUNCTION private.assert_super_admin_target_mutable(p_target_user uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,auth AS $$
BEGIN
  IF p_target_user IS NOT NULL
     AND private.is_super_admin_identity(p_target_user)
     AND NOT private.is_super_admin() THEN
    RAISE LOG 'Blocked mutation of protected SUPER ADMIN identity';
    RAISE EXCEPTION 'SUPER ADMIN identity is protected' USING ERRCODE='42501';
  END IF;
END $$;
REVOKE ALL ON FUNCTION private.assert_super_admin_target_mutable(uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.guard_super_admin_identity_mutation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,auth AS $$
DECLARE v_target uuid;
BEGIN
  IF TG_TABLE_NAME='profiles' THEN
    IF TG_OP='DELETE' THEN v_target:=OLD.user_id; ELSE v_target:=NEW.user_id; END IF;
    IF TG_OP='UPDATE' AND NEW.user_id IS DISTINCT FROM OLD.user_id
       AND private.is_super_admin_identity(OLD.user_id) THEN
      PERFORM private.assert_super_admin_target_mutable(OLD.user_id);
    END IF;
  ELSIF TG_OP='DELETE' THEN
    v_target:=OLD.user_id;
  ELSE
    v_target:=NEW.user_id;
    IF TG_OP='UPDATE' AND NEW.user_id IS DISTINCT FROM OLD.user_id
       AND private.is_super_admin_identity(OLD.user_id) THEN
      PERFORM private.assert_super_admin_target_mutable(OLD.user_id);
    END IF;
  END IF;
  IF private.is_super_admin_identity(v_target)
     AND COALESCE(auth.jwt()->>'role','') IN ('anon','authenticated','service_role') THEN
    PERFORM private.assert_super_admin_target_mutable(v_target);
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.guard_super_admin_identity_mutation() FROM PUBLIC,anon,authenticated,service_role;

DROP TRIGGER IF EXISTS phase_foundation_guard_super_admin_roles ON private.user_roles;
CREATE TRIGGER phase_foundation_guard_super_admin_roles
BEFORE INSERT OR UPDATE OR DELETE ON private.user_roles
FOR EACH ROW EXECUTE FUNCTION private.guard_super_admin_identity_mutation();
DROP TRIGGER IF EXISTS phase_foundation_guard_super_admin_profile ON private.profiles;
CREATE TRIGGER phase_foundation_guard_super_admin_profile
BEFORE UPDATE OR DELETE ON private.profiles
FOR EACH ROW EXECUTE FUNCTION private.guard_super_admin_identity_mutation();

CREATE OR REPLACE FUNCTION private.assign_app_role(target_user uuid,target_role public.user_role)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,auth,public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'owner with verified MFA required' USING ERRCODE='42501';
  END IF;
  IF target_user IS NULL OR target_role IS NULL THEN
    RAISE EXCEPTION 'target user and role are required' USING ERRCODE='22023';
  END IF;
  PERFORM private.assert_super_admin_target_mutable(target_user);
  INSERT INTO private.profiles(user_id) VALUES(target_user) ON CONFLICT(user_id) DO NOTHING;
  INSERT INTO private.user_roles(user_id,role,granted_by)
    VALUES(target_user,target_role,auth.uid()) ON CONFLICT(user_id,role) DO NOTHING;
  INSERT INTO private.audit_events(actor_id,action,entity_type,metadata)
    VALUES(auth.uid(),'role_assigned','private.user_roles',
      jsonb_build_object('target_user',target_user,'role',target_role));
END $$;
REVOKE ALL ON FUNCTION private.assign_app_role(uuid,public.user_role) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.assign_app_role(uuid,public.user_role) TO authenticated;

CREATE OR REPLACE FUNCTION private.revoke_app_role(target_user uuid,target_role public.user_role)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,auth,public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'owner with verified MFA required' USING ERRCODE='42501';
  END IF;
  IF target_user IS NULL OR target_role IS NULL THEN
    RAISE EXCEPTION 'target user and role are required' USING ERRCODE='22023';
  END IF;
  PERFORM private.assert_super_admin_target_mutable(target_user);
  IF target_role='owner' AND (SELECT count(*) FROM private.user_roles ur
       JOIN private.profiles p USING(user_id)
       WHERE ur.role='owner' AND p.disabled_at IS NULL)<=1 THEN
    RAISE EXCEPTION 'cannot revoke the last active owner role' USING ERRCODE='23514';
  END IF;
  DELETE FROM private.user_roles WHERE user_id=target_user AND role=target_role;
  INSERT INTO private.audit_events(actor_id,action,entity_type,metadata)
    VALUES(auth.uid(),'role_revoked','private.user_roles',
      jsonb_build_object('target_user',target_user,'role',target_role));
END $$;
REVOKE ALL ON FUNCTION private.revoke_app_role(uuid,public.user_role) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.revoke_app_role(uuid,public.user_role) TO authenticated;

CREATE OR REPLACE FUNCTION public.phase06_set_staff_suspended(p_user_id uuid,p_suspended boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,auth,public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'owner with verified MFA required' USING ERRCODE='42501';
  END IF;
  IF p_user_id IS NULL OR p_suspended IS NULL THEN
    RAISE EXCEPTION 'target user and suspension state are required' USING ERRCODE='22023';
  END IF;
  PERFORM private.assert_super_admin_target_mutable(p_user_id);
  IF p_suspended AND EXISTS (
    SELECT 1 FROM private.user_roles WHERE user_id=p_user_id AND role='owner'
  ) AND (SELECT count(*) FROM private.user_roles ur JOIN private.profiles p USING(user_id)
           WHERE ur.role='owner' AND p.disabled_at IS NULL)<=1 THEN
    RAISE EXCEPTION 'cannot suspend the last active owner' USING ERRCODE='23514';
  END IF;
  UPDATE private.profiles SET disabled_at=CASE WHEN p_suspended THEN now() ELSE NULL END
    WHERE user_id=p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'staff profile not found' USING ERRCODE='P0002'; END IF;
  INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id,metadata)
    VALUES(auth.uid(),CASE WHEN p_suspended THEN 'staff_suspended' ELSE 'staff_reactivated' END,
      'private.profiles',p_user_id,'{}'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.phase06_set_staff_suspended(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.phase06_set_staff_suspended(uuid,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION private.guard_media_operation_transition()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,public,auth AS $$
DECLARE
  v_profile private.profiles%ROWTYPE;
  v_machine public.machines%ROWTYPE;
  v_source public.media_assets%ROWTYPE;
  v_owner boolean:=false;
  v_admin boolean:=false;
  v_editor boolean:=false;
  v_super_admin boolean:=false;
BEGIN
  IF TG_OP='UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.operation_token IS DISTINCT FROM OLD.operation_token
       OR NEW.asset_id IS DISTINCT FROM OLD.asset_id OR NEW.machine_id IS DISTINCT FROM OLD.machine_id
       OR NEW.source_id IS DISTINCT FROM OLD.source_id OR NEW.actor_id IS DISTINCT FROM OLD.actor_id
       OR NEW.source_sha256 IS DISTINCT FROM OLD.source_sha256 OR NEW.output_sha256 IS DISTINCT FROM OLD.output_sha256
       OR NEW.expected_byte_size IS DISTINCT FROM OLD.expected_byte_size OR NEW.storage_key IS DISTINCT FROM OLD.storage_key
       OR OLD.operation_state='completed' THEN
      RAISE EXCEPTION 'media operation identity is immutable' USING ERRCODE='42501';
    END IF;
    IF NEW.operation_state IS DISTINCT FROM 'completed' THEN RETURN NEW; END IF;
  ELSIF NEW.operation_state IS DISTINCT FROM 'reserved' THEN
    RAISE EXCEPTION 'media operations must begin reserved' USING ERRCODE='42501';
  END IF;

  SELECT * INTO v_profile FROM private.profiles p
    WHERE p.user_id=NEW.actor_id AND p.disabled_at IS NULL FOR SHARE;
  IF NOT FOUND THEN
    RAISE LOG 'Blocked media operation for inactive actor';
    RAISE EXCEPTION 'media actor is no longer active' USING ERRCODE='42501';
  END IF;
  PERFORM 1 FROM private.user_roles ur WHERE ur.user_id=NEW.actor_id FOR SHARE;
  SELECT COALESCE(bool_or(ur.role='owner'),false),COALESCE(bool_or(ur.role='admin'),false),
         COALESCE(bool_or(ur.role='editor'),false)
    INTO v_owner,v_admin,v_editor FROM private.user_roles ur WHERE ur.user_id=NEW.actor_id;
  PERFORM 1 FROM private.super_admin_identity s WHERE s.user_id=NEW.actor_id FOR SHARE;
  v_super_admin:=private.is_active_super_admin_identity(NEW.actor_id);
  v_owner:=v_owner OR v_super_admin;
  v_admin:=v_admin OR v_super_admin;
  v_editor:=v_editor OR v_super_admin;
  IF NOT (v_owner OR v_admin OR v_editor) THEN
    RAISE LOG 'Blocked media operation after staff authorization changed';
    RAISE EXCEPTION 'media actor is no longer authorized' USING ERRCODE='42501';
  END IF;

  IF TG_OP='INSERT' THEN RETURN NEW; END IF;

  SELECT * INTO v_machine FROM public.machines m
    WHERE m.id=NEW.machine_id AND m.deleted_at IS NULL FOR SHARE;
  IF NOT FOUND OR (v_machine.publication_status='published' AND NOT (v_owner OR v_admin)) THEN
    RAISE LOG 'Blocked media completion after machine eligibility changed';
    RAISE EXCEPTION 'media machine is no longer eligible' USING ERRCODE='42501';
  END IF;
  SELECT * INTO v_source FROM public.media_assets a
    WHERE a.id=NEW.source_id AND a.variant_name='original' AND a.media_kind='image'
      AND a.storage_bucket='media-originals' AND a.mime_type IN ('image/jpeg','image/png','image/webp')
      AND a.processing_status IN ('review','ready') AND a.review_status NOT IN ('rejected')
      AND a.deleted_at IS NULL FOR SHARE;
  IF NOT FOUND OR v_source.sha256::text IS DISTINCT FROM NEW.source_sha256 THEN
    RAISE LOG 'Blocked media completion after source eligibility changed';
    RAISE EXCEPTION 'media source is no longer eligible' USING ERRCODE='42501';
  END IF;
  IF NOT (v_owner OR v_admin)
     AND v_source.source_provenance->>'uploaded_by' IS DISTINCT FROM NEW.actor_id::text THEN
    RAISE LOG 'Blocked media completion after source authorization changed';
    RAISE EXCEPTION 'media source authorization changed before completion' USING ERRCODE='42501';
  END IF;
  PERFORM 1 FROM public.machine_media mm
    WHERE mm.machine_id=NEW.machine_id AND mm.media_id=NEW.source_id AND mm.deleted_at IS NULL FOR SHARE;
  IF NOT FOUND THEN
    RAISE LOG 'Blocked media completion after source relationship changed';
    RAISE EXCEPTION 'media source relationship is no longer active' USING ERRCODE='42501';
  END IF;
  PERFORM 1 FROM public.media_assets t
    WHERE t.original_asset_id=NEW.source_id AND t.variant_name='thumbnail'
      AND t.storage_bucket='machine-images' AND t.mime_type='image/webp'
      AND t.processing_status IN ('review','ready') AND t.deleted_at IS NULL FOR SHARE;
  IF NOT FOUND THEN
    RAISE LOG 'Blocked media completion after required thumbnail became unavailable';
    RAISE EXCEPTION 'media source derivative is no longer eligible' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.guard_media_operation_transition() FROM PUBLIC,anon,authenticated,service_role;

DROP TRIGGER IF EXISTS phase_foundation_branding_operation_guard ON private.media_branding_operations;
CREATE TRIGGER phase_foundation_branding_operation_guard
BEFORE INSERT OR UPDATE ON private.media_branding_operations
FOR EACH ROW EXECUTE FUNCTION private.guard_media_operation_transition();
DROP TRIGGER IF EXISTS phase_foundation_studio_operation_guard ON private.media_studio_operations;
CREATE TRIGGER phase_foundation_studio_operation_guard
BEFORE INSERT OR UPDATE ON private.media_studio_operations
FOR EACH ROW EXECUTE FUNCTION private.guard_media_operation_transition();

INSERT INTO supabase_migrations.schema_migrations(version,name,statements)
VALUES('20261214000200','cloud_foundation_v1_security',ARRAY[
  'Controlled SUPER ADMIN identity mapping; AAL2 role compatibility; protected identity mutation; active-actor and source revalidation on private media completion.'
]) ON CONFLICT(version) DO NOTHING;

COMMIT;
