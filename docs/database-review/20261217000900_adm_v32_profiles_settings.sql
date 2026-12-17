-- ADM-V3.2 candidate. Requires accepted ADM-V3 and ADM-V3.1.
-- No existing roles, identities, invitations, website content or credentials are edited.
BEGIN;
DO $$ BEGIN
 IF to_regprocedure('private.adm_v3_active_staff(uuid)') IS NULL OR
    to_regprocedure('public.admin_v31_profile_details(uuid)') IS NULL OR
    to_regclass('auth.mfa_factors') IS NULL THEN
   RAISE EXCEPTION 'ADM-V3.1 and existing authentication schema required';
 END IF;
END $$;

CREATE TABLE private.adm_v32_staff_avatar (
 user_id uuid PRIMARY KEY REFERENCES private.profiles(user_id) ON DELETE CASCADE,
 image_base64 text CHECK(image_base64 IS NULL OR length(image_base64) BETWEEN 16 AND 120000),
 version integer NOT NULL DEFAULT 1 CHECK(version>0)
);
CREATE TABLE private.adm_v32_company_settings (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 company_name text NOT NULL CHECK(length(btrim(company_name)) BETWEEN 1 AND 160),
 office_address text NOT NULL DEFAULT '' CHECK(length(office_address)<=300),
 office_email text NOT NULL DEFAULT '' CHECK(length(office_email)<=254),
 office_phone text NOT NULL DEFAULT '' CHECK(length(office_phone)<=60),
 website text NOT NULL DEFAULT '' CHECK(length(website)<=250),
 version integer NOT NULL DEFAULT 1 CHECK(version>0)
);
ALTER TABLE private.adm_v32_staff_avatar ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.adm_v32_company_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.adm_v32_staff_avatar,private.adm_v32_company_settings FROM PUBLIC,anon,authenticated,service_role;

-- Dossier read: verified active staff may view their own profile; verified owners
-- may view ordinary staff. For another user's protected identity return only summary.
CREATE FUNCTION public.admin_v32_dossier(p_target uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE v_row jsonb; v_protected boolean; v_self boolean;
BEGIN
 IF p_target IS NULL OR auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2'
 OR NOT private.adm_v3_active_staff(auth.uid())
 OR (p_target IS DISTINCT FROM auth.uid() AND NOT private.has_role('owner')) THEN
   RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 v_protected:=private.is_super_admin_identity(p_target);
 v_self:=p_target=auth.uid();
 SELECT jsonb_build_object(
   'userId',p.user_id,'email',u.email,'displayName',p.display_name,
   'systemAdmin',v_protected,'disabledAt',p.disabled_at,
   'online',private.adm_v3_active_staff(p.user_id) AND coalesce(s.last_seen>=now()-interval '5 minutes',false),
   'roles',CASE WHEN v_protected THEN '[]'::jsonb ELSE to_jsonb(ARRAY(SELECT r.role FROM private.user_roles r WHERE r.user_id=p.user_id ORDER BY r.role)) END,
   'restricted',v_protected AND NOT v_self
 ) INTO v_row
 FROM private.profiles p JOIN auth.users u ON u.id=p.user_id
 LEFT JOIN private.adm_v3_staff_presence s ON s.user_id=p.user_id WHERE p.user_id=p_target;
 IF v_row IS NULL THEN RAISE EXCEPTION 'Missing profile' USING ERRCODE='P0002'; END IF;
 IF v_protected AND NOT v_self THEN RETURN v_row; END IF;
 RETURN v_row || (SELECT jsonb_build_object(
   'fullName',coalesce(d.full_name,''),'jobTitle',coalesce(d.job_title,''),'workPhone',coalesce(d.work_phone,''),'profileVersion',coalesce(d.version,0),
   'avatarBase64',a.image_base64,'avatarVersion',coalesce(a.version,0),
   'createdAt',p.created_at,'lastSignInAt',u.last_sign_in_at,'emailConfirmed',u.email_confirmed_at IS NOT NULL,
   'verifiedMfa',EXISTS(SELECT 1 FROM auth.mfa_factors f WHERE f.user_id=p.user_id AND f.status::text='verified' AND f.factor_type::text='totp')
 ) FROM private.profiles p JOIN auth.users u ON u.id=p.user_id
 LEFT JOIN private.adm_v31_profile_details d ON d.user_id=p.user_id
 LEFT JOIN private.adm_v32_staff_avatar a ON a.user_id=p.user_id WHERE p.user_id=p_target);
END $$;

-- Store one small, normalized avatar per account. The application converts files
-- to 256x256 WebP first; the RPC accepts only bounded WebP container bytes.
CREATE FUNCTION public.admin_v32_save_avatar(p_target uuid,p_image text,p_expected_version integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE v_version integer; v_bytes bytea;
BEGIN
 IF p_target IS NULL OR auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2'
 OR NOT private.adm_v3_active_staff(auth.uid()) OR p_expected_version IS NULL OR p_expected_version<0
 OR (p_target IS DISTINCT FROM auth.uid() AND NOT private.has_role('owner')) THEN
   RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 IF p_image IS NOT NULL THEN
   IF length(p_image) NOT BETWEEN 16 AND 120000 OR p_image !~ '^[A-Za-z0-9+/]+={0,2}$' OR length(p_image)%4<>0 THEN
      RAISE EXCEPTION 'Invalid image' USING ERRCODE='22023';
   END IF;
   v_bytes:=decode(p_image,'base64');
   IF octet_length(v_bytes) NOT BETWEEN 16 AND 90000 OR substring(v_bytes from 1 for 4)<>decode('52494646','hex')
   OR substring(v_bytes from 9 for 4)<>decode('57454250','hex') THEN
      RAISE EXCEPTION 'Invalid image' USING ERRCODE='22023';
   END IF;
 END IF;
 LOCK TABLE private.profiles,private.user_roles IN SHARE ROW EXCLUSIVE MODE;
 IF NOT private.adm_v3_active_staff(auth.uid()) OR
 (p_target IS DISTINCT FROM auth.uid() AND (NOT private.has_role('owner') OR private.is_super_admin_identity(p_target))) THEN
   RAISE EXCEPTION 'Protected or unauthorized' USING ERRCODE='42501';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM private.profiles p WHERE p.user_id=p_target) THEN
   RAISE EXCEPTION 'Missing profile' USING ERRCODE='P0002';
 END IF;
 SELECT coalesce((SELECT a.version FROM private.adm_v32_staff_avatar a WHERE a.user_id=p_target),0) INTO v_version;
 IF v_version<>p_expected_version THEN RAISE EXCEPTION 'Profile changed' USING ERRCODE='40001'; END IF;
 INSERT INTO private.adm_v32_staff_avatar AS a(user_id,image_base64) VALUES(p_target,p_image)
 ON CONFLICT(user_id) DO UPDATE SET image_base64=excluded.image_base64,version=a.version+1;
 INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES(auth.uid(),'staff_profile_updated','private.profiles',p_target,jsonb_build_object('profile_part',CASE WHEN p_image IS NULL THEN 'avatar_removed' ELSE 'avatar_updated' END));
END $$;

-- Per-profile journal, no raw metadata or factor details, limited event scope.
CREATE FUNCTION public.admin_v32_dossier_history(p_target uuid,p_offset integer,p_limit integer)
RETURNS TABLE(event_id bigint,occurred_at timestamptz,actor_label text,action_label text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
BEGIN
 IF p_target IS NULL OR auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2'
 OR NOT private.adm_v3_active_staff(auth.uid()) OR (p_target IS DISTINCT FROM auth.uid() AND NOT private.has_role('owner'))
 OR (p_target IS DISTINCT FROM auth.uid() AND private.is_super_admin_identity(p_target)) THEN
   RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 IF p_offset IS NULL OR p_offset<0 OR p_offset>100000 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 101 THEN
   RAISE EXCEPTION 'Invalid page' USING ERRCODE='22023';
 END IF;
 RETURN QUERY SELECT a.id,a.occurred_at,
 CASE WHEN a.actor_id=auth.uid() THEN 'Вие' WHEN private.is_super_admin_identity(a.actor_id) THEN 'Главен администратор'
 WHEN private.has_role('owner') THEN coalesce(nullif(p.display_name,''),u.email::text,'Администрация') ELSE 'Администрация' END,
 CASE a.action
 WHEN 'staff_roles_changed' THEN CASE a.metadata->>'operation' WHEN 'add' THEN 'Добавена роля' WHEN 'remove' THEN 'Отнета роля' WHEN 'replace' THEN 'Сменена роля' ELSE 'Променени роли' END
 WHEN 'role_assigned' THEN 'Добавена роля' WHEN 'role_revoked' THEN 'Отнета роля'
 WHEN 'staff_suspended' THEN 'Спрян достъп' WHEN 'staff_reactivated' THEN 'Възстановен достъп'
 WHEN 'staff_invitation_accepted' THEN 'Приета покана' WHEN 'staff_profile_updated' THEN CASE a.metadata->>'profile_part' WHEN 'avatar_removed' THEN 'Премахната профилна снимка' WHEN 'avatar_updated' THEN 'Обновена профилна снимка' ELSE 'Обновени данни на профил' END
 WHEN 'register_created' THEN 'Вписан документ' WHEN 'register_updated' THEN 'Променен документ'
 WHEN 'company_settings_updated' THEN 'Обновени фирмени данни' ELSE 'Служебно действие' END
 FROM private.audit_events a
 LEFT JOIN private.profiles p ON p.user_id=a.actor_id LEFT JOIN auth.users u ON u.id=a.actor_id
 WHERE a.action IN ('staff_roles_changed','role_assigned','role_revoked','staff_suspended','staff_reactivated',
 'staff_invitation_accepted','staff_profile_updated','register_created','register_updated','company_settings_updated')
 AND (a.actor_id=p_target OR (a.entity_type IN ('private.profiles','private.user_roles')
   AND (a.entity_id=p_target OR (a.entity_id IS NULL AND (a.metadata->>'target_user')=p_target::text))))
 ORDER BY a.occurred_at DESC,a.id DESC OFFSET p_offset LIMIT p_limit;
END $$;

-- Internal administrative business contact settings. Saving these does NOT
-- modify public brand assets, site contact content, domains or system credentials.
CREATE FUNCTION public.admin_v32_company_settings()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.has_role('owner') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 RETURN coalesce((SELECT jsonb_build_object('companyName',s.company_name,'address',s.office_address,'email',s.office_email,
   'phone',s.office_phone,'website',s.website,'version',s.version) FROM private.adm_v32_company_settings s WHERE singleton),
   jsonb_build_object('companyName','','address','','email','','phone','','website','','version',0));
END $$;
CREATE FUNCTION public.admin_v32_save_company(p_name text,p_address text,p_email text,p_phone text,p_website text,p_expected_version integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE v_version integer;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.has_role('owner') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_name IS NULL OR p_address IS NULL OR p_email IS NULL OR p_phone IS NULL OR p_website IS NULL OR p_expected_version IS NULL OR p_expected_version<0 THEN
   RAISE EXCEPTION 'Invalid company data' USING ERRCODE='22023';
 END IF;
 IF length(btrim(p_name)) NOT BETWEEN 1 AND 160 OR length(btrim(p_address))>300 OR length(btrim(p_email))>254 OR length(btrim(p_phone))>60 OR length(btrim(p_website))>250 THEN
   RAISE EXCEPTION 'Invalid company data' USING ERRCODE='22023';
 END IF;
 IF btrim(p_email)<>'' AND btrim(p_email) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
   RAISE EXCEPTION 'Invalid email' USING ERRCODE='22023';
 END IF;
 LOCK TABLE private.profiles,private.user_roles IN SHARE ROW EXCLUSIVE MODE;
 LOCK TABLE private.adm_v32_company_settings IN SHARE ROW EXCLUSIVE MODE;
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.has_role('owner') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 SELECT coalesce((SELECT s.version FROM private.adm_v32_company_settings s WHERE singleton),0) INTO v_version;
 IF v_version<>p_expected_version THEN RAISE EXCEPTION 'Settings changed' USING ERRCODE='40001'; END IF;
 INSERT INTO private.adm_v32_company_settings AS s(singleton,company_name,office_address,office_email,office_phone,website)
 VALUES(true,btrim(p_name),btrim(p_address),btrim(p_email),btrim(p_phone),btrim(p_website))
 ON CONFLICT(singleton) DO UPDATE SET company_name=excluded.company_name,office_address=excluded.office_address,
 office_email=excluded.office_email,office_phone=excluded.office_phone,website=excluded.website,version=s.version+1;
 INSERT INTO private.audit_events(actor_id,action,entity_type) VALUES(auth.uid(),'company_settings_updated','private.adm_v32_company_settings');
END $$;

REVOKE ALL ON FUNCTION public.admin_v32_dossier(uuid),public.admin_v32_save_avatar(uuid,text,integer),
 public.admin_v32_dossier_history(uuid,integer,integer),public.admin_v32_company_settings(),
 public.admin_v32_save_company(text,text,text,text,text,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v32_dossier(uuid),public.admin_v32_save_avatar(uuid,text,integer),
 public.admin_v32_dossier_history(uuid,integer,integer),public.admin_v32_company_settings(),
 public.admin_v32_save_company(text,text,text,text,text,integer) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
