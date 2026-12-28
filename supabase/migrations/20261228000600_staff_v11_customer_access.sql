-- STAIGER BG: individual customer restrictions V11.
BEGIN;
CREATE TABLE private.staff_v11_customer_access (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 denied text[] NOT NULL DEFAULT '{}', version integer NOT NULL DEFAULT 0 CHECK(version>=0),
 updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid
);
ALTER TABLE private.staff_v11_customer_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v11_customer_access FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE private.staff_v11_customer_access_log (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, target uuid NOT NULL, actor uuid NOT NULL,
 before_denied text[] NOT NULL, after_denied text[] NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.staff_v11_customer_access_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v11_customer_access_log FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v11_customer_allowed(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth AS $$
 SELECT auth.uid() IS NOT NULL AND coalesce(auth.jwt()->>'aal','')='aal2'
 AND p_key=ANY(ARRAY['customers.read','customers.create','customers.edit','customers.archive','customers.delete']::text[])
 AND (private.user_has_role(auth.uid(),'owner') OR NOT EXISTS (
 SELECT 1 FROM private.staff_v11_customer_access a WHERE a.user_id=auth.uid()
 AND ('customers.read'=ANY(a.denied) OR p_key=ANY(a.denied))))
$$;
REVOKE ALL ON FUNCTION private.staff_v11_customer_allowed(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v11_customer_assert(p_key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private AS $$
BEGIN
 IF private.staff_v11_customer_allowed(p_key) IS NOT TRUE THEN
 RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
END $$;
REVOKE ALL ON FUNCTION private.staff_v11_customer_assert(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.staff_v11_customer_check(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private AS $$
 SELECT coalesce(private.staff_v11_customer_allowed(p_key),false)
$$;
REVOKE ALL ON FUNCTION public.staff_v11_customer_check(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v11_customer_check(text) TO authenticated;
-- Preserve the installed implementations. Refuse ambiguous or unsupported signatures.
-- Preserve the installed implementations and their return types.
DO $migration$
DECLARE spec record; f record; base_name text; args text; body text; call_args text;
 action_sql text; i integer;
BEGIN
 FOR spec IN SELECT * FROM (VALUES
 ('admin_v40_customer_archive','uuid,integer,boolean',3,'archive'),
 ('admin_v40_customer_assignees','',0,'read'),
 ('admin_v40_customer_delete','uuid,integer,text',3,'delete'),
 ('admin_v40_customer_detail','uuid',1,'read'),
 ('admin_v40_customer_duplicates','uuid,text,text,text',4,'read'),
 ('admin_v40_customer_history','uuid,integer,integer',3,'read'),
 ('admin_v40_customer_list','text,text,text,integer,integer',5,'read'),
 ('admin_v40_customer_list_international','text,text,text,text,text,text,integer,integer',8,'read'),
 ('admin_v40_customer_list_names','text,text,text,text,text,text,integer,integer',8,'read'),
 ('admin_v40_customer_save','uuid,integer,jsonb,uuid',4,'save'),
 ('admin_v40_customer_save_international','uuid,integer,jsonb,uuid,jsonb',5,'save'),
 ('admin_v40_customer_save_names','uuid,integer,jsonb,uuid,jsonb,jsonb',6,'save'),
 ('admin_v40_customer_save_reference','uuid,integer,jsonb,uuid,jsonb',5,'save')
 ) AS s(name,types,arity,action)
 LOOP
  SELECT p.* INTO f FROM pg_proc p WHERE p.oid=to_regprocedure(format('public.%I(%s)',spec.name,spec.types));
  IF NOT FOUND THEN RAISE EXCEPTION 'Missing function %',spec.name; END IF;
  base_name:='staff_v11_'||spec.name||'_base';
  IF NOT f.prosecdef OR f.prokind<>'f' OR EXISTS(
   SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public' AND p.proname=base_name)
   OR EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public' AND p.proname=spec.name AND p.oid<>f.oid) THEN
   RAISE EXCEPTION 'Unexpected function security or overload for %',spec.name;
  END IF;
  args:=pg_get_function_arguments(f.oid);
  call_args:='';
  IF spec.arity>0 THEN
   FOR i IN 1..spec.arity LOOP
    IF i>1 THEN call_args:=call_args||','; END IF;
    call_args:=call_args||'$'||i::text;
   END LOOP;
  END IF;
  action_sql:=CASE WHEN spec.action='save' THEN
   'IF $1 IS NULL THEN PERFORM private.staff_v11_customer_assert(''customers.create''); ELSE PERFORM private.staff_v11_customer_assert(''customers.edit''); END IF;'
   WHEN spec.action='read' THEN ''
   ELSE format('PERFORM private.staff_v11_customer_assert(%L);','customers.'||spec.action) END;
  body:='BEGIN PERFORM private.staff_v11_customer_assert(''customers.read''); '||action_sql||' '||
   CASE WHEN f.proretset THEN format('RETURN QUERY SELECT * FROM public.%I(%s); RETURN; END',base_name,call_args)
   WHEN f.prorettype='void'::regtype THEN format('PERFORM public.%I(%s); RETURN; END',base_name,call_args)
   ELSE format('RETURN public.%I(%s); END',base_name,call_args) END;
  EXECUTE format('ALTER FUNCTION %s RENAME TO %I',f.oid::regprocedure,base_name);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated,service_role',f.oid::regprocedure);
  EXECUTE format('CREATE FUNCTION public.%I(%s) RETURNS %s LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS %L',
   spec.name,args,pg_get_function_result(f.oid),body);
  EXECUTE format('REVOKE ALL ON FUNCTION public.%I(%s) FROM PUBLIC,anon,authenticated,service_role',spec.name,spec.types);
  EXECUTE format('GRANT EXECUTE ON FUNCTION public.%I(%s) TO authenticated',spec.name,spec.types);
 END LOOP;
END $migration$;
CREATE FUNCTION public.staff_v11_customer_get(p_target uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE r private.staff_v11_customer_access%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.profiles WHERE user_id=p_target) THEN
  RAISE EXCEPTION 'Unknown profile' USING ERRCODE='22023'; END IF;
 IF private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RETURN jsonb_build_object('protected',true,'denied','[]'::jsonb,'version',0); END IF;
 SELECT * INTO r FROM private.staff_v11_customer_access WHERE user_id=p_target;
 RETURN jsonb_build_object('protected',false,'denied',coalesce(to_jsonb(r.denied),'[]'::jsonb),'version',coalesce(r.version,0));
END $$;
REVOKE ALL ON FUNCTION public.staff_v11_customer_get(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v11_customer_get(uuid) TO authenticated;
CREATE FUNCTION public.staff_v11_customer_save(p_target uuid,p_version integer,p_denied text[]) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE old_denied text[]; old_version integer;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM private.profiles WHERE user_id=p_target FOR UPDATE;
 IF NOT FOUND OR private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RAISE EXCEPTION 'Protected or unknown profile' USING ERRCODE='42501'; END IF;
 IF p_denied IS NULL OR cardinality(p_denied)>5 OR array_position(p_denied,NULL) IS NOT NULL
 OR NOT p_denied <@ ARRAY['customers.read','customers.create','customers.edit','customers.archive','customers.delete']::text[] THEN RAISE EXCEPTION 'Invalid permissions' USING ERRCODE='22023'; END IF;
 SELECT denied,version INTO old_denied,old_version FROM private.staff_v11_customer_access WHERE user_id=p_target;
 old_denied:=coalesce(old_denied,ARRAY[]::text[]); old_version:=coalesce(old_version,0);
 IF p_version IS DISTINCT FROM old_version OR old_version>=2147483646 THEN
  RAISE EXCEPTION 'Version conflict' USING ERRCODE='40001'; END IF;
 INSERT INTO private.staff_v11_customer_access(user_id,denied,version,updated_by) VALUES(p_target,p_denied,old_version+1,auth.uid())
 ON CONFLICT(user_id) DO UPDATE SET denied=excluded.denied,version=excluded.version,updated_by=excluded.updated_by,updated_at=now();
 INSERT INTO private.staff_v11_customer_access_log(target,actor,before_denied,after_denied) VALUES(p_target,auth.uid(),old_denied,p_denied);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.staff_v11_customer_save(uuid,integer,text[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v11_customer_save(uuid,integer,text[]) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
