-- ADM-V3.3: additive internal company details and bounded logo storage, plus a read-only human journal.
-- Requires ADM-V3.2 acceptance. Never edits role assignments, authentication or protected identity.
BEGIN;
DO $$ BEGIN
 IF to_regclass('private.adm_v32_company_settings') IS NULL OR
    to_regprocedure('public.admin_v32_dossier_history(uuid,integer,integer)') IS NULL THEN
   RAISE EXCEPTION 'ADM-V3.2 required';
 END IF;
END $$;
ALTER TABLE private.adm_v32_company_settings
 ADD COLUMN eik text NOT NULL DEFAULT '' CHECK(eik='' OR eik ~ '^([0-9]{9}|[0-9]{13})$'),
 ADD COLUMN vat_number text NOT NULL DEFAULT '' CHECK(vat_number='' OR vat_number ~ '^BG[0-9]{9,10}$'),
 ADD COLUMN representative text NOT NULL DEFAULT '' CHECK(length(representative)<=160),
 ADD COLUMN logo_base64 text CHECK(logo_base64 IS NULL OR length(logo_base64) BETWEEN 16 AND 240000);
REVOKE ALL ON TABLE private.adm_v32_company_settings FROM PUBLIC,anon,authenticated,service_role;

-- Translates only known role codes. Unknown/malformed legacy payloads are omitted.
CREATE FUNCTION private.adm_v33_role_labels(p_roles jsonb)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE v_labels text; v_count integer; v_known integer;
BEGIN
 IF jsonb_typeof(p_roles) IS DISTINCT FROM 'array' THEN RETURN NULL; END IF;
 IF jsonb_array_length(p_roles)>5 THEN RETURN NULL; END IF;
 SELECT count(*),count(label),string_agg(label,', ' ORDER BY ord)
 INTO v_count,v_known,v_labels
 FROM (SELECT ord,CASE val WHEN 'owner' THEN 'Собственик' WHEN 'admin' THEN 'Администратор'
   WHEN 'editor' THEN 'Редактор' WHEN 'clerk' THEN 'Деловодител' WHEN 'employee' THEN 'Служител' ELSE NULL END AS label
   FROM jsonb_array_elements_text(p_roles) WITH ORDINALITY AS r(val,ord)) x;
 IF v_count<>v_known THEN RETURN NULL; END IF;
 RETURN coalesce(v_labels,'Без предоставени права');
END $$;
REVOKE ALL ON FUNCTION private.adm_v33_role_labels(jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.admin_v33_dossier_history(p_target uuid,p_offset integer,p_limit integer)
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
 WHEN 'company_settings_updated' THEN CASE a.metadata->>'company_part' WHEN 'logo_updated' THEN 'Обновено фирмено лого' WHEN 'logo_removed' THEN 'Премахнато фирмено лого' ELSE 'Обновени фирмени данни' END ELSE 'Служебно действие' END
 || CASE WHEN a.action='staff_roles_changed' AND a.entity_id=p_target
   AND NOT private.is_super_admin_identity(p_target)
   AND private.adm_v33_role_labels(a.metadata->'before') IS NOT NULL
   AND private.adm_v33_role_labels(a.metadata->'after') IS NOT NULL
 THEN ': '||private.adm_v33_role_labels(a.metadata->'before')||' → '||private.adm_v33_role_labels(a.metadata->'after') ELSE '' END
 FROM private.audit_events a
 LEFT JOIN private.profiles p ON p.user_id=a.actor_id LEFT JOIN auth.users u ON u.id=a.actor_id
 WHERE a.action IN ('staff_roles_changed','role_assigned','role_revoked','staff_suspended','staff_reactivated',
 'staff_invitation_accepted','staff_profile_updated','register_created','register_updated','company_settings_updated')
 AND (a.actor_id=p_target OR (a.entity_type IN ('private.profiles','private.user_roles')
   AND (a.entity_id=p_target OR (a.entity_id IS NULL AND (a.metadata->>'target_user')=p_target::text))))
 ORDER BY a.occurred_at DESC,a.id DESC OFFSET p_offset LIMIT p_limit;
END $$;

CREATE FUNCTION public.admin_v33_company_settings()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.has_role('owner') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 RETURN coalesce((SELECT jsonb_build_object('companyName',s.company_name,'address',s.office_address,'email',s.office_email,
   'phone',s.office_phone,'website',s.website,'version',s.version,'eik',s.eik,'vatNumber',s.vat_number,'representative',s.representative,'logoBase64',s.logo_base64) FROM private.adm_v32_company_settings s WHERE singleton),
   jsonb_build_object('companyName','','address','','email','','phone','','website','','version',0,'eik','','vatNumber','','representative','','logoBase64',NULL));
END $$;
CREATE FUNCTION public.admin_v33_save_company(p_name text,p_address text,p_email text,p_phone text,p_website text,p_eik text,p_vat_number text,p_representative text,p_expected_version integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE v_version integer;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.has_role('owner') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_name IS NULL OR p_address IS NULL OR p_email IS NULL OR p_phone IS NULL OR p_website IS NULL OR p_eik IS NULL OR p_vat_number IS NULL OR p_representative IS NULL OR p_expected_version IS NULL OR p_expected_version<0 THEN
   RAISE EXCEPTION 'Invalid company data' USING ERRCODE='22023';
 END IF;
 IF length(btrim(p_name)) NOT BETWEEN 1 AND 160 OR length(btrim(p_address))>300 OR length(btrim(p_email))>254 OR length(btrim(p_phone))>60 OR length(btrim(p_website))>250 THEN
   RAISE EXCEPTION 'Invalid company data' USING ERRCODE='22023';
 END IF;
 IF (p_eik<>'' AND p_eik !~ '^([0-9]{9}|[0-9]{13})$') OR (p_vat_number<>'' AND p_vat_number !~ '^BG[0-9]{9,10}$') OR length(btrim(p_representative))>160 THEN
   RAISE EXCEPTION 'Invalid identifiers' USING ERRCODE='22023';
 END IF;
 IF btrim(p_email)<>'' AND btrim(p_email) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
   RAISE EXCEPTION 'Invalid email' USING ERRCODE='22023';
 END IF;
 LOCK TABLE private.profiles,private.user_roles IN SHARE ROW EXCLUSIVE MODE;
 LOCK TABLE private.adm_v32_company_settings IN SHARE ROW EXCLUSIVE MODE;
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.has_role('owner') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 SELECT coalesce((SELECT s.version FROM private.adm_v32_company_settings s WHERE singleton),0) INTO v_version;
 IF v_version<>p_expected_version THEN RAISE EXCEPTION 'Settings changed' USING ERRCODE='40001'; END IF;
 INSERT INTO private.adm_v32_company_settings AS s(singleton,company_name,office_address,office_email,office_phone,website,eik,vat_number,representative)
 VALUES(true,btrim(p_name),btrim(p_address),btrim(p_email),btrim(p_phone),btrim(p_website),p_eik,p_vat_number,btrim(p_representative))
 ON CONFLICT(singleton) DO UPDATE SET company_name=excluded.company_name,office_address=excluded.office_address,
 office_email=excluded.office_email,office_phone=excluded.office_phone,website=excluded.website,eik=excluded.eik,vat_number=excluded.vat_number,representative=excluded.representative,version=s.version+1;
 INSERT INTO private.audit_events(actor_id,action,entity_type) VALUES(auth.uid(),'company_settings_updated','private.adm_v32_company_settings');
END $$;

CREATE FUNCTION public.admin_v33_save_company_logo(p_image text,p_expected_version integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE v_version integer; v_bytes bytea;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.has_role('owner') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_expected_version IS NULL OR p_expected_version<1 THEN RAISE EXCEPTION 'Invalid version' USING ERRCODE='22023'; END IF;
 IF p_image IS NOT NULL THEN
   IF length(p_image) NOT BETWEEN 16 AND 240000 OR p_image !~ '^[A-Za-z0-9+/]+={0,2}$' OR length(p_image)%4<>0 THEN
      RAISE EXCEPTION 'Invalid image' USING ERRCODE='22023';
   END IF;
   v_bytes:=decode(p_image,'base64');
   IF octet_length(v_bytes) NOT BETWEEN 16 AND 180000 OR substring(v_bytes from 1 for 4)<>decode('52494646','hex')
   OR substring(v_bytes from 9 for 4)<>decode('57454250','hex') THEN RAISE EXCEPTION 'Invalid image' USING ERRCODE='22023'; END IF;
 END IF;
 LOCK TABLE private.profiles,private.user_roles IN SHARE ROW EXCLUSIVE MODE;
 LOCK TABLE private.adm_v32_company_settings IN SHARE ROW EXCLUSIVE MODE;
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.has_role('owner') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 SELECT s.version INTO v_version FROM private.adm_v32_company_settings s WHERE singleton;
 IF NOT FOUND OR v_version<>p_expected_version THEN RAISE EXCEPTION 'Settings changed' USING ERRCODE='40001'; END IF;
 UPDATE private.adm_v32_company_settings SET logo_base64=p_image,version=version+1 WHERE singleton;
 INSERT INTO private.audit_events(actor_id,action,entity_type,metadata) VALUES(auth.uid(),'company_settings_updated','private.adm_v32_company_settings',jsonb_build_object('company_part',CASE WHEN p_image IS NULL THEN 'logo_removed' ELSE 'logo_updated' END));
END $$;

REVOKE ALL ON FUNCTION public.admin_v33_dossier_history(uuid,integer,integer),
 public.admin_v33_company_settings(),public.admin_v33_save_company(text,text,text,text,text,text,text,text,integer),
 public.admin_v33_save_company_logo(text,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v33_dossier_history(uuid,integer,integer),
 public.admin_v33_company_settings(),public.admin_v33_save_company(text,text,text,text,text,text,text,text,integer),
 public.admin_v33_save_company_logo(text,integer) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
