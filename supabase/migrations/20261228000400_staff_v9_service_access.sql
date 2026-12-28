-- STAIGER BG: individual service restrictions V9.
BEGIN;
CREATE TABLE private.staff_v9_service_access (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 denied text[] NOT NULL DEFAULT '{}', version integer NOT NULL DEFAULT 0 CHECK(version>=0),
 updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid
);
ALTER TABLE private.staff_v9_service_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v9_service_access FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE private.staff_v9_service_access_log (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, target uuid NOT NULL, actor uuid NOT NULL,
 before_denied text[] NOT NULL, after_denied text[] NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.staff_v9_service_access_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v9_service_access_log FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v9_service_allowed(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth AS $$
 SELECT auth.uid() IS NOT NULL AND coalesce(auth.jwt()->>'aal','')='aal2'
 AND p_key=ANY(ARRAY['service.requests.read','service.requests.manage','service.orders.read','service.orders.manage','service.orders.complete','service.orders.reply']::text[])
 AND (private.user_has_role(auth.uid(),'owner') OR NOT EXISTS (
 SELECT 1 FROM private.staff_v9_service_access a WHERE a.user_id=auth.uid()
 AND (p_key=ANY(a.denied) OR (split_part(p_key,'.',1)||'.'||split_part(p_key,'.',2)||'.read')=ANY(a.denied))))
$$;
REVOKE ALL ON FUNCTION private.staff_v9_service_allowed(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v9_service_assert(p_key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private AS $$
BEGIN
 IF private.staff_v9_service_allowed(p_key) IS NOT TRUE THEN
 RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
END $$;
REVOKE ALL ON FUNCTION private.staff_v9_service_assert(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.staff_v9_service_check(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private AS $$
 SELECT coalesce(private.staff_v9_service_allowed(p_key),false)
$$;
REVOKE ALL ON FUNCTION public.staff_v9_service_check(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v9_service_check(text) TO authenticated;
DO $check$ BEGIN
 IF to_regprocedure('public.admin_service_workspace(text,uuid,integer,jsonb)') IS NULL
 OR to_regprocedure('public.staff_v9_admin_service_workspace_base(text,uuid,integer,jsonb)') IS NOT NULL
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.admin_service_workspace(text,uuid,integer,jsonb)')
 AND prosecdef AND prorettype='jsonb'::regtype) THEN
 RAISE EXCEPTION 'Unexpected function admin_service_workspace; review before applying'; END IF;
END $check$;
DO $check$ BEGIN
 IF to_regprocedure('public.admin_service_requests(text,uuid,jsonb)') IS NULL
 OR to_regprocedure('public.staff_v9_admin_service_requests_base(text,uuid,jsonb)') IS NOT NULL
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.admin_service_requests(text,uuid,jsonb)')
 AND prosecdef AND prorettype='jsonb'::regtype) THEN
 RAISE EXCEPTION 'Unexpected function admin_service_requests; review before applying'; END IF;
END $check$;
DO $check$ BEGIN
 IF to_regprocedure('public.admin_service_request_reply(text,uuid,jsonb)') IS NULL
 OR to_regprocedure('public.staff_v9_admin_service_request_reply_base(text,uuid,jsonb)') IS NOT NULL
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.admin_service_request_reply(text,uuid,jsonb)')
 AND prosecdef AND prorettype='jsonb'::regtype) THEN
 RAISE EXCEPTION 'Unexpected function admin_service_request_reply; review before applying'; END IF;
END $check$;
DO $check$ BEGIN
 IF to_regprocedure('public.admin_service_request_machines(uuid,text)') IS NULL
 OR to_regprocedure('public.staff_v9_admin_service_request_machines_base(uuid,text)') IS NOT NULL
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.admin_service_request_machines(uuid,text)')
 AND prosecdef AND prorettype='jsonb'::regtype) THEN
 RAISE EXCEPTION 'Unexpected function admin_service_request_machines; review before applying'; END IF;
END $check$;
DO $check$ BEGIN
 IF to_regprocedure('public.admin_service_request_date(uuid)') IS NULL
 OR to_regprocedure('public.staff_v9_admin_service_request_date_base(uuid)') IS NOT NULL
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.admin_service_request_date(uuid)')
 AND prosecdef AND prorettype='text'::regtype) THEN
 RAISE EXCEPTION 'Unexpected function admin_service_request_date; review before applying'; END IF;
END $check$;
DO $check$ BEGIN
 IF to_regprocedure('public.admin_service_machine_history(uuid)') IS NULL
 OR to_regprocedure('public.staff_v9_admin_service_machine_history_base(uuid)') IS NOT NULL
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.admin_service_machine_history(uuid)')
 AND prosecdef AND prorettype='jsonb'::regtype) THEN
 RAISE EXCEPTION 'Unexpected function admin_service_machine_history; review before applying'; END IF;
END $check$;
ALTER FUNCTION public.admin_service_workspace(text,uuid,integer,jsonb) RENAME TO staff_v9_admin_service_workspace_base;
REVOKE ALL ON FUNCTION public.staff_v9_admin_service_workspace_base(text,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.admin_service_workspace(p_action text,p_id uuid,p_version integer,p_data jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
BEGIN
 PERFORM private.staff_v9_service_assert(CASE WHEN p_action IN ('read','list') THEN 'service.orders.read' WHEN p_action='complete' THEN 'service.orders.complete' ELSE 'service.orders.manage' END);
 RETURN public.staff_v9_admin_service_workspace_base(p_action,p_id,p_version,p_data);
END $$;
REVOKE ALL ON FUNCTION public.admin_service_workspace(text,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_service_workspace(text,uuid,integer,jsonb) TO authenticated;
ALTER FUNCTION public.admin_service_requests(text,uuid,jsonb) RENAME TO staff_v9_admin_service_requests_base;
REVOKE ALL ON FUNCTION public.staff_v9_admin_service_requests_base(text,uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.admin_service_requests(p_action text,p_id uuid,p_data jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
BEGIN
 PERFORM private.staff_v9_service_assert(CASE WHEN p_action IN ('read','list','summary') THEN 'service.requests.read' ELSE 'service.requests.manage' END);
 IF p_action='convert' THEN PERFORM private.staff_v9_service_assert('service.orders.manage'); END IF;
 RETURN public.staff_v9_admin_service_requests_base(p_action,p_id,p_data);
END $$;
REVOKE ALL ON FUNCTION public.admin_service_requests(text,uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_service_requests(text,uuid,jsonb) TO authenticated;
ALTER FUNCTION public.admin_service_request_reply(text,uuid,jsonb) RENAME TO staff_v9_admin_service_request_reply_base;
REVOKE ALL ON FUNCTION public.staff_v9_admin_service_request_reply_base(text,uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.admin_service_request_reply(p_action text,p_order_id uuid,p_data jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
BEGIN
 PERFORM private.staff_v9_service_assert(CASE WHEN p_action='save' THEN 'service.orders.reply' ELSE 'service.orders.read' END);
 PERFORM private.staff_v9_service_assert('service.orders.read');
 RETURN public.staff_v9_admin_service_request_reply_base(p_action,p_order_id,p_data);
END $$;
REVOKE ALL ON FUNCTION public.admin_service_request_reply(text,uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_service_request_reply(text,uuid,jsonb) TO authenticated;
ALTER FUNCTION public.admin_service_request_machines(uuid,text) RENAME TO staff_v9_admin_service_request_machines_base;
REVOKE ALL ON FUNCTION public.staff_v9_admin_service_request_machines_base(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.admin_service_request_machines(p_id uuid,p_query text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
BEGIN
 PERFORM private.staff_v9_service_assert('service.requests.manage');
 RETURN public.staff_v9_admin_service_request_machines_base(p_id,p_query);
END $$;
REVOKE ALL ON FUNCTION public.admin_service_request_machines(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_service_request_machines(uuid,text) TO authenticated;
ALTER FUNCTION public.admin_service_request_date(uuid) RENAME TO staff_v9_admin_service_request_date_base;
REVOKE ALL ON FUNCTION public.staff_v9_admin_service_request_date_base(uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.admin_service_request_date(p_order_id uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
BEGIN
 PERFORM private.staff_v9_service_assert('service.orders.read');
 RETURN public.staff_v9_admin_service_request_date_base(p_order_id);
END $$;
REVOKE ALL ON FUNCTION public.admin_service_request_date(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_service_request_date(uuid) TO authenticated;
ALTER FUNCTION public.admin_service_machine_history(uuid) RENAME TO staff_v9_admin_service_machine_history_base;
REVOKE ALL ON FUNCTION public.staff_v9_admin_service_machine_history_base(uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.admin_service_machine_history(p_listing_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
BEGIN
 PERFORM private.staff_v9_service_assert('service.orders.read');
 RETURN public.staff_v9_admin_service_machine_history_base(p_listing_id);
END $$;
REVOKE ALL ON FUNCTION public.admin_service_machine_history(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_service_machine_history(uuid) TO authenticated;
CREATE FUNCTION public.staff_v9_service_get(p_target uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE r private.staff_v9_service_access%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.profiles WHERE user_id=p_target) THEN
  RAISE EXCEPTION 'Unknown profile' USING ERRCODE='22023'; END IF;
 IF private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RETURN jsonb_build_object('protected',true,'denied','[]'::jsonb,'version',0); END IF;
 SELECT * INTO r FROM private.staff_v9_service_access WHERE user_id=p_target;
 RETURN jsonb_build_object('protected',false,'denied',coalesce(to_jsonb(r.denied),'[]'::jsonb),'version',coalesce(r.version,0));
END $$;
REVOKE ALL ON FUNCTION public.staff_v9_service_get(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v9_service_get(uuid) TO authenticated;
CREATE FUNCTION public.staff_v9_service_save(p_target uuid,p_version integer,p_denied text[]) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE old_denied text[]; old_version integer;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM private.profiles WHERE user_id=p_target FOR UPDATE;
 IF NOT FOUND OR private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RAISE EXCEPTION 'Protected or unknown profile' USING ERRCODE='42501'; END IF;
 IF p_denied IS NULL OR cardinality(p_denied)>6 OR array_position(p_denied,NULL) IS NOT NULL
 OR NOT p_denied <@ ARRAY['service.requests.read','service.requests.manage','service.orders.read','service.orders.manage','service.orders.complete','service.orders.reply']::text[] THEN RAISE EXCEPTION 'Invalid permissions' USING ERRCODE='22023'; END IF;
 SELECT denied,version INTO old_denied,old_version FROM private.staff_v9_service_access WHERE user_id=p_target;
 old_denied:=coalesce(old_denied,ARRAY[]::text[]); old_version:=coalesce(old_version,0);
 IF p_version IS DISTINCT FROM old_version OR old_version>=2147483646 THEN
  RAISE EXCEPTION 'Version conflict' USING ERRCODE='40001'; END IF;
 INSERT INTO private.staff_v9_service_access(user_id,denied,version,updated_by) VALUES(p_target,p_denied,old_version+1,auth.uid())
 ON CONFLICT(user_id) DO UPDATE SET denied=excluded.denied,version=excluded.version,updated_by=excluded.updated_by,updated_at=now();
 INSERT INTO private.staff_v9_service_access_log(target,actor,before_denied,after_denied) VALUES(p_target,auth.uid(),old_denied,p_denied);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.staff_v9_service_save(uuid,integer,text[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v9_service_save(uuid,integer,text[]) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
