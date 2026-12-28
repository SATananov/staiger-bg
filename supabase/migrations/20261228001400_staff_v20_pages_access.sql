-- STAIGER BG: individual page restrictions V20.
BEGIN;
CREATE TABLE private.staff_v20_pages_access (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 denied text[] NOT NULL DEFAULT '{}', version integer NOT NULL DEFAULT 0 CHECK(version>=0),
 updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid
);
ALTER TABLE private.staff_v20_pages_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v20_pages_access FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE private.staff_v20_pages_access_log (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, target uuid NOT NULL, actor uuid NOT NULL,
 before_denied text[] NOT NULL, after_denied text[] NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.staff_v20_pages_access_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v20_pages_access_log FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v20_pages_allowed(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth AS $$
 SELECT auth.uid() IS NOT NULL AND coalesce(auth.jwt()->>'aal','')='aal2'
 AND p_key=ANY(ARRAY['pages.read','pages.edit','pages.publish']::text[])
 AND (private.user_has_role(auth.uid(),'owner') OR NOT EXISTS (
 SELECT 1 FROM private.staff_v20_pages_access a WHERE a.user_id=auth.uid()
 AND ('pages.read'=ANY(a.denied) OR p_key=ANY(a.denied))))
$$;
REVOKE ALL ON FUNCTION private.staff_v20_pages_allowed(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v20_pages_assert(p_key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private AS $$
BEGIN
 IF private.staff_v20_pages_allowed(p_key) IS NOT TRUE THEN
 RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
END $$;
REVOKE ALL ON FUNCTION private.staff_v20_pages_assert(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.staff_v20_pages_check(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private AS $$
 SELECT coalesce(private.staff_v20_pages_allowed(p_key),false)
$$;
REVOKE ALL ON FUNCTION public.staff_v20_pages_check(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v20_pages_check(text) TO authenticated;
CREATE FUNCTION public.staff_v20_pages_get(p_target uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE r private.staff_v20_pages_access%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.profiles WHERE user_id=p_target) THEN
  RAISE EXCEPTION 'Unknown profile' USING ERRCODE='22023'; END IF;
 IF private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RETURN jsonb_build_object('protected',true,'denied','[]'::jsonb,'version',0); END IF;
 SELECT * INTO r FROM private.staff_v20_pages_access WHERE user_id=p_target;
 RETURN jsonb_build_object('protected',false,'denied',coalesce(to_jsonb(r.denied),'[]'::jsonb),'version',coalesce(r.version,0));
END $$;
REVOKE ALL ON FUNCTION public.staff_v20_pages_get(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v20_pages_get(uuid) TO authenticated;
CREATE FUNCTION public.staff_v20_pages_save(p_target uuid,p_version integer,p_denied text[]) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE old_denied text[]; old_version integer;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM private.profiles WHERE user_id=p_target FOR UPDATE;
 IF NOT FOUND OR private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RAISE EXCEPTION 'Protected or unknown profile' USING ERRCODE='42501'; END IF;
 IF p_denied IS NULL OR cardinality(p_denied)>4 OR array_position(p_denied,NULL) IS NOT NULL
 OR NOT p_denied <@ ARRAY['pages.read','pages.edit','pages.publish']::text[] THEN RAISE EXCEPTION 'Invalid permissions' USING ERRCODE='22023'; END IF;
 SELECT denied,version INTO old_denied,old_version FROM private.staff_v20_pages_access WHERE user_id=p_target;
 old_denied:=coalesce(old_denied,ARRAY[]::text[]); old_version:=coalesce(old_version,0);
 IF p_version IS DISTINCT FROM old_version OR old_version>=2147483646 THEN
  RAISE EXCEPTION 'Version conflict' USING ERRCODE='40001'; END IF;
 INSERT INTO private.staff_v20_pages_access(user_id,denied,version,updated_by) VALUES(p_target,p_denied,old_version+1,auth.uid())
 ON CONFLICT(user_id) DO UPDATE SET denied=excluded.denied,version=excluded.version,updated_by=excluded.updated_by,updated_at=now();
 INSERT INTO private.staff_v20_pages_access_log(target,actor,before_denied,after_denied) VALUES(p_target,auth.uid(),old_denied,p_denied);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.staff_v20_pages_save(uuid,integer,text[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v20_pages_save(uuid,integer,text[]) TO authenticated;





DO $preflight$
BEGIN
 IF to_regprocedure('public.admin_site_page(text,text,integer,jsonb)') IS NULL OR NOT EXISTS(
  SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.admin_site_page(text,text,integer,jsonb)') AND prosecdef AND prokind='f'
 ) OR to_regprocedure('public.staff_p20_admin_site_page_base(text,text,integer,jsonb)') IS NOT NULL THEN
  RAISE EXCEPTION 'Missing or unexpected admin_site_page';
 END IF;
 ALTER FUNCTION public.admin_site_page(text,text,integer,jsonb) RENAME TO staff_p20_admin_site_page_base;
 REVOKE ALL ON FUNCTION public.staff_p20_admin_site_page_base(text,text,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
END $preflight$;
CREATE FUNCTION public.admin_site_page(p_action text,p_slug text,p_version integer,p_content jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
BEGIN
 PERFORM private.staff_v20_pages_assert('pages.read');
 IF p_action='save' THEN PERFORM private.staff_v20_pages_assert('pages.edit');
 ELSIF p_action='publish' THEN PERFORM private.staff_v20_pages_assert('pages.publish');
 ELSIF p_action IS NULL OR p_action<>'read' THEN RAISE EXCEPTION 'Invalid action' USING ERRCODE='42501'; END IF;
 RETURN public.staff_p20_admin_site_page_base(p_action,p_slug,p_version,p_content);
END $$;
REVOKE ALL ON FUNCTION public.admin_site_page(text,text,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_site_page(text,text,integer,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
