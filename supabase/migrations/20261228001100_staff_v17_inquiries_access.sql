-- STAIGER BG: individual inquiry restrictions V17.
BEGIN;
CREATE TABLE private.staff_v17_inquiries_access (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 denied text[] NOT NULL DEFAULT '{}', version integer NOT NULL DEFAULT 0 CHECK(version>=0),
 updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid
);
ALTER TABLE private.staff_v17_inquiries_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v17_inquiries_access FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE private.staff_v17_inquiries_access_log (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, target uuid NOT NULL, actor uuid NOT NULL,
 before_denied text[] NOT NULL, after_denied text[] NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.staff_v17_inquiries_access_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v17_inquiries_access_log FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v17_inquiries_allowed(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth AS $$
 SELECT auth.uid() IS NOT NULL AND coalesce(auth.jwt()->>'aal','')='aal2'
 AND p_key=ANY(ARRAY['inquiries.read','inquiries.process','inquiries.reply','inquiries.send']::text[])
 AND (private.user_has_role(auth.uid(),'owner') OR NOT EXISTS (
 SELECT 1 FROM private.staff_v17_inquiries_access a WHERE a.user_id=auth.uid()
 AND ('inquiries.read'=ANY(a.denied) OR p_key=ANY(a.denied))))
$$;
REVOKE ALL ON FUNCTION private.staff_v17_inquiries_allowed(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v17_inquiries_assert(p_key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private AS $$
BEGIN
 IF private.staff_v17_inquiries_allowed(p_key) IS NOT TRUE THEN
 RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
END $$;
REVOKE ALL ON FUNCTION private.staff_v17_inquiries_assert(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.staff_v17_inquiries_check(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private AS $$
 SELECT coalesce(private.staff_v17_inquiries_allowed(p_key),false)
$$;
REVOKE ALL ON FUNCTION public.staff_v17_inquiries_check(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v17_inquiries_check(text) TO authenticated;
DO $preflight$
DECLARE sig text; f oid; base_name text;
BEGIN
 FOREACH sig IN ARRAY ARRAY['admin_business_inquiries(text,uuid,jsonb)','admin_business_replies(text,uuid,uuid,jsonb)'] LOOP
  f:=to_regprocedure('public.'||sig);
  IF f IS NULL OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=f AND prosecdef AND prokind='f') THEN
   RAISE EXCEPTION 'Missing or unexpected function %',sig;
  END IF;
  base_name:='staff_i17_'||split_part(sig,'(',1)||'_base';
  IF EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=base_name) THEN
   RAISE EXCEPTION 'Existing base %',base_name;
  END IF;
 END LOOP;
 FOREACH sig IN ARRAY ARRAY['admin_business_inquiries(text,uuid,jsonb)','admin_business_replies(text,uuid,uuid,jsonb)'] LOOP
  base_name:='staff_i17_'||split_part(sig,'(',1)||'_base';
  EXECUTE format('ALTER FUNCTION public.%s RENAME TO %I',sig,base_name);
  EXECUTE format('REVOKE ALL ON FUNCTION public.%I(%s) FROM PUBLIC,anon,authenticated,service_role',base_name,split_part(split_part(sig,'(',2),')',1));
 END LOOP;
END $preflight$;
CREATE FUNCTION public.admin_business_inquiries(p_action text,p_id uuid,p_data jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
BEGIN
 PERFORM private.staff_v17_inquiries_assert('inquiries.read');
 IF p_action='save' THEN PERFORM private.staff_v17_inquiries_assert('inquiries.process');
 ELSIF p_action IS NULL OR p_action NOT IN ('list','read') THEN RAISE EXCEPTION 'Invalid action' USING ERRCODE='42501'; END IF;
 RETURN public.staff_i17_admin_business_inquiries_base(p_action,p_id,p_data);
END $$;
CREATE FUNCTION public.admin_business_replies(p_action text,p_enquiry uuid,p_id uuid,p_data jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
BEGIN
 PERFORM private.staff_v17_inquiries_assert('inquiries.read');
 IF p_action='save' THEN PERFORM private.staff_v17_inquiries_assert('inquiries.reply');
 ELSIF p_action='send' THEN
  PERFORM private.staff_v17_inquiries_assert('inquiries.reply');
  PERFORM private.staff_v17_inquiries_assert('inquiries.send');
 ELSIF p_action IS NULL OR p_action<>'read' THEN RAISE EXCEPTION 'Invalid action' USING ERRCODE='42501'; END IF;
 RETURN public.staff_i17_admin_business_replies_base(p_action,p_enquiry,p_id,p_data);
END $$;
REVOKE ALL ON FUNCTION public.admin_business_inquiries(text,uuid,jsonb),public.admin_business_replies(text,uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_business_inquiries(text,uuid,jsonb),public.admin_business_replies(text,uuid,uuid,jsonb) TO authenticated;
CREATE FUNCTION public.staff_v17_inquiries_get(p_target uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE r private.staff_v17_inquiries_access%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.profiles WHERE user_id=p_target) THEN
  RAISE EXCEPTION 'Unknown profile' USING ERRCODE='22023'; END IF;
 IF private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RETURN jsonb_build_object('protected',true,'denied','[]'::jsonb,'version',0); END IF;
 SELECT * INTO r FROM private.staff_v17_inquiries_access WHERE user_id=p_target;
 RETURN jsonb_build_object('protected',false,'denied',coalesce(to_jsonb(r.denied),'[]'::jsonb),'version',coalesce(r.version,0));
END $$;
REVOKE ALL ON FUNCTION public.staff_v17_inquiries_get(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v17_inquiries_get(uuid) TO authenticated;
CREATE FUNCTION public.staff_v17_inquiries_save(p_target uuid,p_version integer,p_denied text[]) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE old_denied text[]; old_version integer;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM private.profiles WHERE user_id=p_target FOR UPDATE;
 IF NOT FOUND OR private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RAISE EXCEPTION 'Protected or unknown profile' USING ERRCODE='42501'; END IF;
 IF p_denied IS NULL OR cardinality(p_denied)>4 OR array_position(p_denied,NULL) IS NOT NULL
 OR NOT p_denied <@ ARRAY['inquiries.read','inquiries.process','inquiries.reply','inquiries.send']::text[] THEN RAISE EXCEPTION 'Invalid permissions' USING ERRCODE='22023'; END IF;
 SELECT denied,version INTO old_denied,old_version FROM private.staff_v17_inquiries_access WHERE user_id=p_target;
 old_denied:=coalesce(old_denied,ARRAY[]::text[]); old_version:=coalesce(old_version,0);
 IF p_version IS DISTINCT FROM old_version OR old_version>=2147483646 THEN
  RAISE EXCEPTION 'Version conflict' USING ERRCODE='40001'; END IF;
 INSERT INTO private.staff_v17_inquiries_access(user_id,denied,version,updated_by) VALUES(p_target,p_denied,old_version+1,auth.uid())
 ON CONFLICT(user_id) DO UPDATE SET denied=excluded.denied,version=excluded.version,updated_by=excluded.updated_by,updated_at=now();
 INSERT INTO private.staff_v17_inquiries_access_log(target,actor,before_denied,after_denied) VALUES(p_target,auth.uid(),old_denied,p_denied);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.staff_v17_inquiries_save(uuid,integer,text[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v17_inquiries_save(uuid,integer,text[]) TO authenticated;


CREATE OR REPLACE FUNCTION public.admin_email_center() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE data jsonb; history_ok boolean; enquiries_ok boolean;
BEGIN
 PERFORM private.staff_v16_email_assert('email.read');
 history_ok:=private.staff_v16_email_allowed('email.history');
 enquiries_ok:=private.staff_v16_email_allowed('email.enquiries') AND private.staff_v17_inquiries_allowed('inquiries.read');
 IF history_ok OR enquiries_ok THEN data:=public.staff_e16_admin_email_center_base(); END IF;
 RETURN jsonb_build_object(
  'jobs',CASE WHEN history_ok THEN coalesce(data->'jobs','[]'::jsonb) ELSE '[]'::jsonb END,
  'enquiries',CASE WHEN enquiries_ok THEN coalesce(data->'enquiries','[]'::jsonb) ELSE '[]'::jsonb END);
END $$;

NOTIFY pgrst,'reload schema';
COMMIT;
