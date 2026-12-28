-- STAIGER BG: individual quotation restrictions V10.
BEGIN;
CREATE TABLE private.staff_v10_quote_access (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 denied text[] NOT NULL DEFAULT '{}', version integer NOT NULL DEFAULT 0 CHECK(version>=0),
 updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid
);
ALTER TABLE private.staff_v10_quote_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v10_quote_access FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE private.staff_v10_quote_access_log (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, target uuid NOT NULL, actor uuid NOT NULL,
 before_denied text[] NOT NULL, after_denied text[] NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.staff_v10_quote_access_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v10_quote_access_log FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v10_quote_allowed(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth AS $$
 SELECT auth.uid() IS NOT NULL AND coalesce(auth.jwt()->>'aal','')='aal2'
 AND p_key=ANY(ARRAY['quotes.read','quotes.manage','quotes.finalize','quotes.delete','quotes.documents.manage','quotes.documents.finalize','quotes.documents.delete']::text[])
 AND (private.user_has_role(auth.uid(),'owner') OR NOT EXISTS (
 SELECT 1 FROM private.staff_v10_quote_access a WHERE a.user_id=auth.uid()
 AND ('quotes.read'=ANY(a.denied) OR p_key=ANY(a.denied))))
$$;
REVOKE ALL ON FUNCTION private.staff_v10_quote_allowed(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v10_quote_assert(p_key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private AS $$
BEGIN
 IF private.staff_v10_quote_allowed(p_key) IS NOT TRUE THEN
 RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
END $$;
REVOKE ALL ON FUNCTION private.staff_v10_quote_assert(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.staff_v10_quote_check(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private AS $$
 SELECT coalesce(private.staff_v10_quote_allowed(p_key),false)
$$;
REVOKE ALL ON FUNCTION public.staff_v10_quote_check(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v10_quote_check(text) TO authenticated;
-- Preserve the installed implementations. Refuse ambiguous or unsupported signatures.
DO $migration$
DECLARE spec record; f record; base_name text; args text; body text; call_args text;
  result_type text; action_key text; matches integer; i integer;
BEGIN
 FOR spec IN SELECT * FROM (VALUES
 ('admin_client_quote',4,$key$CASE WHEN $1 IN ('read','list') THEN 'quotes.read' WHEN $1='finalize' THEN 'quotes.finalize' WHEN $1='delete' THEN 'quotes.delete' ELSE 'quotes.manage' END$key$),
 ('admin_client_quote_rental',4,$key$CASE WHEN $1 IN ('read','list') THEN 'quotes.read' WHEN $1='finalize' THEN 'quotes.finalize' WHEN $1='delete' THEN 'quotes.delete' ELSE 'quotes.manage' END$key$),
 ('admin_quote_workspace',3,$key$CASE WHEN $1='read' THEN 'quotes.read' WHEN $1='delete' THEN 'quotes.delete' ELSE 'quotes.manage' END$key$),
 ('admin_client_quote_list_workspace',0,$key$'quotes.read'$key$),
 ('admin_quote_document_center',3,$key$'quotes.read'$key$),
 ('admin_rental_document',5,$key$CASE WHEN $1 IN ('read','list') THEN 'quotes.read' WHEN $1='finalize' THEN 'quotes.documents.finalize' WHEN $1='delete' THEN 'quotes.documents.delete' ELSE 'quotes.documents.manage' END$key$),
 ('admin_rental_document_staff',5,$key$CASE WHEN $1 IN ('read','list') THEN 'quotes.read' WHEN $1='finalize' THEN 'quotes.documents.finalize' WHEN $1='delete' THEN 'quotes.documents.delete' ELSE 'quotes.documents.manage' END$key$),
 ('admin_rental_bundle',3,$key$'quotes.documents.manage'$key$),
 ('admin_rental_document_delete',4,$key$'quotes.documents.delete'$key$),
 ('admin_calendar_link_quote',2,$key$'quotes.finalize'$key$),
 ('admin_calendar_plan_quote',3,$key$'quotes.finalize'$key$)
 ) AS s(name,arity,permission)
 LOOP
  SELECT count(*) INTO matches FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public' AND p.proname=spec.name;
  IF matches<>1 THEN RAISE EXCEPTION 'Expected one function %, found %',spec.name,matches; END IF;
  SELECT p.* INTO f FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public' AND p.proname=spec.name;
  base_name:='staff_v10_'||spec.name||'_base';
  IF f.pronargs<>spec.arity OR NOT f.prosecdef
   OR f.prokind<>'f' OR f.proargmodes IS NOT NULL OR EXISTS(
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname=base_name) THEN
   RAISE EXCEPTION 'Unexpected signature or security for %; review before applying',spec.name;
  END IF;
  args:=pg_get_function_arguments(f.oid);
  result_type:=pg_get_function_result(f.oid);
  call_args:='';
  FOR i IN 1..spec.arity LOOP
   IF i>1 THEN call_args:=call_args||','; END IF;
   call_args:=call_args||'$'||i::text;
  END LOOP;
  action_key:=spec.permission;
  body:='BEGIN PERFORM private.staff_v10_quote_assert(''quotes.read''); '||
    'PERFORM private.staff_v10_quote_assert('||action_key||'); '||
    CASE WHEN f.proretset THEN format('RETURN QUERY SELECT * FROM public.%I(%s); RETURN; END',base_name,call_args)
     WHEN f.prorettype='void'::regtype
     THEN format('PERFORM public.%I(%s); RETURN; END',base_name,call_args)
     ELSE format('RETURN public.%I(%s); END',base_name,call_args) END;
  EXECUTE format('ALTER FUNCTION %s RENAME TO %I',f.oid::regprocedure,base_name);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated,service_role',
    to_regprocedure(format('public.%I(%s)',base_name,oidvectortypes(f.proargtypes))));
  EXECUTE format('CREATE FUNCTION public.%I(%s) RETURNS %s LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS %L',
    spec.name,args,result_type,body);
  EXECUTE format('REVOKE ALL ON FUNCTION public.%I(%s) FROM PUBLIC,anon,authenticated,service_role',
    spec.name,oidvectortypes(f.proargtypes));
  EXECUTE format('GRANT EXECUTE ON FUNCTION public.%I(%s) TO authenticated',
    spec.name,oidvectortypes(f.proargtypes));
 END LOOP;
END $migration$;
CREATE FUNCTION public.staff_v10_quote_get(p_target uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE r private.staff_v10_quote_access%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.profiles WHERE user_id=p_target) THEN
  RAISE EXCEPTION 'Unknown profile' USING ERRCODE='22023'; END IF;
 IF private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RETURN jsonb_build_object('protected',true,'denied','[]'::jsonb,'version',0); END IF;
 SELECT * INTO r FROM private.staff_v10_quote_access WHERE user_id=p_target;
 RETURN jsonb_build_object('protected',false,'denied',coalesce(to_jsonb(r.denied),'[]'::jsonb),'version',coalesce(r.version,0));
END $$;
REVOKE ALL ON FUNCTION public.staff_v10_quote_get(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v10_quote_get(uuid) TO authenticated;
CREATE FUNCTION public.staff_v10_quote_save(p_target uuid,p_version integer,p_denied text[]) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE old_denied text[]; old_version integer;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM private.profiles WHERE user_id=p_target FOR UPDATE;
 IF NOT FOUND OR private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RAISE EXCEPTION 'Protected or unknown profile' USING ERRCODE='42501'; END IF;
 IF p_denied IS NULL OR cardinality(p_denied)>7 OR array_position(p_denied,NULL) IS NOT NULL
 OR NOT p_denied <@ ARRAY['quotes.read','quotes.manage','quotes.finalize','quotes.delete','quotes.documents.manage','quotes.documents.finalize','quotes.documents.delete']::text[] THEN RAISE EXCEPTION 'Invalid permissions' USING ERRCODE='22023'; END IF;
 SELECT denied,version INTO old_denied,old_version FROM private.staff_v10_quote_access WHERE user_id=p_target;
 old_denied:=coalesce(old_denied,ARRAY[]::text[]); old_version:=coalesce(old_version,0);
 IF p_version IS DISTINCT FROM old_version OR old_version>=2147483646 THEN
  RAISE EXCEPTION 'Version conflict' USING ERRCODE='40001'; END IF;
 INSERT INTO private.staff_v10_quote_access(user_id,denied,version,updated_by) VALUES(p_target,p_denied,old_version+1,auth.uid())
 ON CONFLICT(user_id) DO UPDATE SET denied=excluded.denied,version=excluded.version,updated_by=excluded.updated_by,updated_at=now();
 INSERT INTO private.staff_v10_quote_access_log(target,actor,before_denied,after_denied) VALUES(p_target,auth.uid(),old_denied,p_denied);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.staff_v10_quote_save(uuid,integer,text[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v10_quote_save(uuid,integer,text[]) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
