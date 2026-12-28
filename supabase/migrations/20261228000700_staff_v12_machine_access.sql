-- STAIGER BG: individual machine restrictions V12.
BEGIN;
CREATE TABLE private.staff_v12_machine_access (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 denied text[] NOT NULL DEFAULT '{}', version integer NOT NULL DEFAULT 0 CHECK(version>=0),
 updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid
);
ALTER TABLE private.staff_v12_machine_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v12_machine_access FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE private.staff_v12_machine_access_log (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, target uuid NOT NULL, actor uuid NOT NULL,
 before_denied text[] NOT NULL, after_denied text[] NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.staff_v12_machine_access_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v12_machine_access_log FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v12_machine_allowed(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth AS $$
 SELECT auth.uid() IS NOT NULL AND coalesce(auth.jwt()->>'aal','')='aal2'
 AND p_key=ANY(ARRAY['machines.read','machines.create','machines.edit','machines.media','machines.publish','machines.archive']::text[])
 AND (private.user_has_role(auth.uid(),'owner') OR NOT EXISTS (
 SELECT 1 FROM private.staff_v12_machine_access a WHERE a.user_id=auth.uid()
 AND ('machines.read'=ANY(a.denied) OR p_key=ANY(a.denied))))
$$;
REVOKE ALL ON FUNCTION private.staff_v12_machine_allowed(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v12_machine_assert(p_key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private AS $$
BEGIN
 IF private.staff_v12_machine_allowed(p_key) IS NOT TRUE THEN
 RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
END $$;
REVOKE ALL ON FUNCTION private.staff_v12_machine_assert(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.staff_v12_machine_check(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private AS $$
 SELECT coalesce(private.staff_v12_machine_allowed(p_key),false)
$$;
REVOKE ALL ON FUNCTION public.staff_v12_machine_check(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v12_machine_check(text) TO authenticated;
-- Preserve the installed implementations. Refuse ambiguous or unsupported signatures.
-- Preserve the installed implementations and their return types.
DO $migration$
DECLARE spec record; f record; base_name text; args text; body text; call_args text;
 action_sql text; i integer; matches integer;
BEGIN
 FOR spec IN SELECT * FROM (VALUES
 ('admin_discard_machine_draft',$expr$'machines.edit'$expr$),
 ('admin_finish_machine_spec_revision',$expr$CASE WHEN $3 IS TRUE THEN 'machines.publish' ELSE 'machines.edit' END$expr$),
 ('admin_machine_dossier_event_details',NULL::text),
 ('admin_machine_dossier_events',NULL::text),
 ('admin_machine_drafts',NULL::text),
 ('admin_machine_spec_revision',NULL::text),
 ('admin_remove_machine_specifications',$expr$'machines.edit'$expr$),
 ('admin_save_machine_spec_revision',$expr$'machines.edit'$expr$),
 ('admin_set_machine_purposes',$expr$'machines.edit'$expr$),
 ('admin_update_bound_machine_purpose_draft',$expr$'machines.edit'$expr$),
 ('admin_update_machine_purpose_draft',$expr$'machines.edit'$expr$),
 ('admin_v87_machine_text_revision',$expr$CASE $2 WHEN 'read' THEN 'machines.read' WHEN 'save' THEN 'machines.edit' WHEN 'discard' THEN 'machines.edit' WHEN 'publish' THEN 'machines.publish' ELSE 'invalid' END$expr$),
 ('phase081_archive_machine',$expr$'machines.archive'$expr$),
 ('phase081_restore_machine',$expr$'machines.archive'$expr$),
 ('phase081_machine_serial',NULL::text),
 ('phase081_save_machine_dossier',$expr$CASE WHEN $1 IS NULL THEN 'machines.create' ELSE 'machines.edit' END$expr$),
 ('phase081_attach_media',$expr$CASE WHEN $1='machine' THEN 'machines.media' ELSE NULL END$expr$),
 ('phase081_set_main_image',$expr$'machines.media'$expr$),
 ('phase082_save_machine_specifications',$expr$'machines.edit'$expr$),
 ('phase083_attach_machine_image',$expr$'machines.media'$expr$),
 ('phase083_authorized_machine_image_preview',NULL::text),
 ('phase083_classify_stale_machine_image_recovery',$expr$'machines.media'$expr$),
 ('phase083_find_reusable_image_by_hash',NULL::text),
 ('phase083_list_reusable_machine_images',NULL::text),
 ('phase083_list_unassociated_machine_images',NULL::text),
 ('phase083_register_machine_image',$expr$'machines.media'$expr$),
 ('phase083_remove_machine_image',$expr$'machines.media'$expr$),
 ('phase083_reorder_machine_gallery',$expr$'machines.media'$expr$),
 ('phase083_retire_unassociated_machine_image',$expr$'machines.media'$expr$),
 ('phase083_set_machine_image_processing_status',$expr$'machines.media'$expr$),
 ('phase083_set_machine_image_recovery_status',$expr$'machines.media'$expr$),
 ('phase083_set_machine_main_image',$expr$'machines.media'$expr$),
 ('phase083_update_machine_image_text',$expr$'machines.media'$expr$)
 ) AS s(name,permission_sql)
 LOOP
  SELECT count(*) INTO matches FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public' AND p.proname=spec.name;
  IF matches<>1 THEN RAISE EXCEPTION 'Expected one function %, found %',spec.name,matches; END IF;
  SELECT p.* INTO f FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public' AND p.proname=spec.name;
  base_name:='staff_m12_'||spec.name||'_base';
  IF NOT f.prosecdef OR f.prokind<>'f' OR EXISTS(
   SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public' AND p.proname=base_name) THEN
   RAISE EXCEPTION 'Unexpected security or existing base for %',spec.name;
  END IF;
  args:=pg_get_function_arguments(f.oid);
  call_args:='';
  IF f.pronargs>0 THEN
   FOR i IN 1..f.pronargs LOOP
    IF i>1 THEN call_args:=call_args||','; END IF;
    call_args:=call_args||'$'||i::text;
   END LOOP;
  END IF;
  action_sql:='PERFORM private.staff_v12_machine_assert(''machines.read''); ';
  IF spec.permission_sql IS NOT NULL THEN
   IF spec.name='phase081_attach_media' THEN
    action_sql:='IF $1=''machine'' THEN '||action_sql||
     'PERFORM private.staff_v12_machine_assert(''machines.media''); END IF; ';
   ELSE
    action_sql:=action_sql||'PERFORM private.staff_v12_machine_assert('||spec.permission_sql||'); ';
   END IF;
  END IF;
  body:='BEGIN '||action_sql||
   CASE WHEN f.proretset THEN format('RETURN QUERY SELECT * FROM public.%I(%s); RETURN; END',base_name,call_args)
   WHEN f.prorettype='void'::regtype THEN format('PERFORM public.%I(%s); RETURN; END',base_name,call_args)
   ELSE format('RETURN public.%I(%s); END',base_name,call_args) END;
  EXECUTE format('ALTER FUNCTION %s RENAME TO %I',f.oid::regprocedure,base_name);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated,service_role',f.oid::regprocedure);
  EXECUTE format('CREATE FUNCTION public.%I(%s) RETURNS %s LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS %L',
   spec.name,args,pg_get_function_result(f.oid),body);
  EXECUTE format('REVOKE ALL ON FUNCTION public.%I(%s) FROM PUBLIC,anon,authenticated,service_role',spec.name,oidvectortypes(f.proargtypes));
  EXECUTE format('GRANT EXECUTE ON FUNCTION public.%I(%s) TO authenticated',spec.name,oidvectortypes(f.proargtypes));
 END LOOP;
END $migration$;
CREATE FUNCTION public.staff_v12_machine_get(p_target uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE r private.staff_v12_machine_access%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.profiles WHERE user_id=p_target) THEN
  RAISE EXCEPTION 'Unknown profile' USING ERRCODE='22023'; END IF;
 IF private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RETURN jsonb_build_object('protected',true,'denied','[]'::jsonb,'version',0); END IF;
 SELECT * INTO r FROM private.staff_v12_machine_access WHERE user_id=p_target;
 RETURN jsonb_build_object('protected',false,'denied',coalesce(to_jsonb(r.denied),'[]'::jsonb),'version',coalesce(r.version,0));
END $$;
REVOKE ALL ON FUNCTION public.staff_v12_machine_get(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v12_machine_get(uuid) TO authenticated;
CREATE FUNCTION public.staff_v12_machine_save(p_target uuid,p_version integer,p_denied text[]) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE old_denied text[]; old_version integer;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM private.profiles WHERE user_id=p_target FOR UPDATE;
 IF NOT FOUND OR private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RAISE EXCEPTION 'Protected or unknown profile' USING ERRCODE='42501'; END IF;
 IF p_denied IS NULL OR cardinality(p_denied)>6 OR array_position(p_denied,NULL) IS NOT NULL
 OR NOT p_denied <@ ARRAY['machines.read','machines.create','machines.edit','machines.media','machines.publish','machines.archive']::text[] THEN RAISE EXCEPTION 'Invalid permissions' USING ERRCODE='22023'; END IF;
 SELECT denied,version INTO old_denied,old_version FROM private.staff_v12_machine_access WHERE user_id=p_target;
 old_denied:=coalesce(old_denied,ARRAY[]::text[]); old_version:=coalesce(old_version,0);
 IF p_version IS DISTINCT FROM old_version OR old_version>=2147483646 THEN
  RAISE EXCEPTION 'Version conflict' USING ERRCODE='40001'; END IF;
 INSERT INTO private.staff_v12_machine_access(user_id,denied,version,updated_by) VALUES(p_target,p_denied,old_version+1,auth.uid())
 ON CONFLICT(user_id) DO UPDATE SET denied=excluded.denied,version=excluded.version,updated_by=excluded.updated_by,updated_at=now();
 INSERT INTO private.staff_v12_machine_access_log(target,actor,before_denied,after_denied) VALUES(p_target,auth.uid(),old_denied,p_denied);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.staff_v12_machine_save(uuid,integer,text[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v12_machine_save(uuid,integer,text[]) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
