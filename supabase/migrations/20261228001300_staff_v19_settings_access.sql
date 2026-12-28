-- STAIGER BG: individual settings restrictions V19.
BEGIN;
CREATE TABLE private.staff_v19_settings_access (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 denied text[] NOT NULL DEFAULT '{}', version integer NOT NULL DEFAULT 0 CHECK(version>=0),
 updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid
);
ALTER TABLE private.staff_v19_settings_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v19_settings_access FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE private.staff_v19_settings_access_log (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, target uuid NOT NULL, actor uuid NOT NULL,
 before_denied text[] NOT NULL, after_denied text[] NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.staff_v19_settings_access_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v19_settings_access_log FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v19_settings_allowed(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth AS $$
 SELECT auth.uid() IS NOT NULL AND coalesce(auth.jwt()->>'aal','')='aal2'
 AND p_key=ANY(ARRAY['settings.company.read','settings.company.edit','settings.company.logo','settings.activity']::text[])
 AND (private.user_has_role(auth.uid(),'owner') OR NOT EXISTS (
 SELECT 1 FROM private.staff_v19_settings_access a WHERE a.user_id=auth.uid()
 AND (p_key=ANY(a.denied) OR ('settings.company.read'=ANY(a.denied) AND p_key LIKE 'settings.company.%'))))
$$;
REVOKE ALL ON FUNCTION private.staff_v19_settings_allowed(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v19_settings_assert(p_key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private AS $$
BEGIN
 IF private.staff_v19_settings_allowed(p_key) IS NOT TRUE THEN
 RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
END $$;
REVOKE ALL ON FUNCTION private.staff_v19_settings_assert(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.staff_v19_settings_check(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private AS $$
 SELECT coalesce(private.staff_v19_settings_allowed(p_key),false)
$$;
REVOKE ALL ON FUNCTION public.staff_v19_settings_check(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v19_settings_check(text) TO authenticated;
CREATE FUNCTION public.staff_v19_settings_get(p_target uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE r private.staff_v19_settings_access%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.profiles WHERE user_id=p_target) THEN
  RAISE EXCEPTION 'Unknown profile' USING ERRCODE='22023'; END IF;
 IF private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RETURN jsonb_build_object('protected',true,'denied','[]'::jsonb,'version',0); END IF;
 SELECT * INTO r FROM private.staff_v19_settings_access WHERE user_id=p_target;
 RETURN jsonb_build_object('protected',false,'denied',coalesce(to_jsonb(r.denied),'[]'::jsonb),'version',coalesce(r.version,0));
END $$;
REVOKE ALL ON FUNCTION public.staff_v19_settings_get(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v19_settings_get(uuid) TO authenticated;
CREATE FUNCTION public.staff_v19_settings_save(p_target uuid,p_version integer,p_denied text[]) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE old_denied text[]; old_version integer;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM private.profiles WHERE user_id=p_target FOR UPDATE;
 IF NOT FOUND OR private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RAISE EXCEPTION 'Protected or unknown profile' USING ERRCODE='42501'; END IF;
 IF p_denied IS NULL OR cardinality(p_denied)>4 OR array_position(p_denied,NULL) IS NOT NULL
 OR NOT p_denied <@ ARRAY['settings.company.read','settings.company.edit','settings.company.logo','settings.activity']::text[] THEN RAISE EXCEPTION 'Invalid permissions' USING ERRCODE='22023'; END IF;
 SELECT denied,version INTO old_denied,old_version FROM private.staff_v19_settings_access WHERE user_id=p_target;
 old_denied:=coalesce(old_denied,ARRAY[]::text[]); old_version:=coalesce(old_version,0);
 IF p_version IS DISTINCT FROM old_version OR old_version>=2147483646 THEN
  RAISE EXCEPTION 'Version conflict' USING ERRCODE='40001'; END IF;
 INSERT INTO private.staff_v19_settings_access(user_id,denied,version,updated_by) VALUES(p_target,p_denied,old_version+1,auth.uid())
 ON CONFLICT(user_id) DO UPDATE SET denied=excluded.denied,version=excluded.version,updated_by=excluded.updated_by,updated_at=now();
 INSERT INTO private.staff_v19_settings_access_log(target,actor,before_denied,after_denied) VALUES(p_target,auth.uid(),old_denied,p_denied);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.staff_v19_settings_save(uuid,integer,text[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v19_settings_save(uuid,integer,text[]) TO authenticated;





DO $preflight$
DECLARE sig text; f oid; base_name text;
BEGIN
 FOREACH sig IN ARRAY ARRAY[
  'admin_v33_company_settings()',
  'admin_v33_save_company(text,text,text,text,text,text,text,text,integer)',
  'admin_v33_save_company_logo(text,integer)',
  'admin_v3_activity_summary()'
 ] LOOP
  f:=to_regprocedure('public.'||sig);
  IF f IS NULL OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND prosecdef AND prokind='f') THEN
   RAISE EXCEPTION 'Missing or unexpected function %',sig;
  END IF;
  base_name:='staff_s19_'||split_part(sig,'(',1)||'_base';
  IF EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=base_name) THEN
   RAISE EXCEPTION 'Existing base %',base_name;
  END IF;
 END LOOP;
 FOREACH sig IN ARRAY ARRAY[
  'admin_v33_company_settings()',
  'admin_v33_save_company(text,text,text,text,text,text,text,text,integer)',
  'admin_v33_save_company_logo(text,integer)',
  'admin_v3_activity_summary()'
 ] LOOP
  base_name:='staff_s19_'||split_part(sig,'(',1)||'_base';
  EXECUTE format('ALTER FUNCTION public.%s RENAME TO %I',sig,base_name);
  EXECUTE format('REVOKE ALL ON FUNCTION public.%I(%s) FROM PUBLIC,anon,authenticated,service_role',base_name,split_part(split_part(sig,'(',2),')',1));
 END LOOP;
END $preflight$;
CREATE FUNCTION public.admin_v33_company_settings() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
BEGIN
 PERFORM private.staff_v19_settings_assert('settings.company.read');
 RETURN public.staff_s19_admin_v33_company_settings_base();
END $$;
CREATE FUNCTION public.admin_v33_save_company(p_name text,p_address text,p_email text,p_phone text,p_website text,p_eik text,p_vat_number text,p_representative text,p_expected_version integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
BEGIN
 PERFORM private.staff_v19_settings_assert('settings.company.read');
 PERFORM private.staff_v19_settings_assert('settings.company.edit');
 PERFORM public.staff_s19_admin_v33_save_company_base(p_name,p_address,p_email,p_phone,p_website,p_eik,p_vat_number,p_representative,p_expected_version);
END $$;
CREATE FUNCTION public.admin_v33_save_company_logo(p_image text,p_expected_version integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
BEGIN
 PERFORM private.staff_v19_settings_assert('settings.company.read');
 PERFORM private.staff_v19_settings_assert('settings.company.logo');
 PERFORM public.staff_s19_admin_v33_save_company_logo_base(p_image,p_expected_version);
END $$;
CREATE FUNCTION public.admin_v3_activity_summary() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
BEGIN
 PERFORM private.staff_v19_settings_assert('settings.activity');
 RETURN public.staff_s19_admin_v3_activity_summary_base();
END $$;
REVOKE ALL ON FUNCTION public.admin_v33_company_settings(),public.admin_v33_save_company(text,text,text,text,text,text,text,text,integer),public.admin_v33_save_company_logo(text,integer),public.admin_v3_activity_summary() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v33_company_settings(),public.admin_v33_save_company(text,text,text,text,text,text,text,text,integer),public.admin_v33_save_company_logo(text,integer),public.admin_v3_activity_summary() TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
