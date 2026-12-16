-- STAIGER BG: M12.3B branding authorization hotfix R2 / repository migration
-- Replays the two approved role-block replacements, or verifies already patched bodies.
-- Requires Cloud Foundation V1. No user assignment, role grant, table/data/storage mutation.
-- The Cloud operator already applied R2 manually; do not re-run for this checkpoint.
-- Migration bookkeeping is a separate operator action, not part of this source-only package.
-- Guarded against captured Cloud function bodies; Markdown escaping of the PDF regex is accepted in either exact form.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
DO $hotfix$
DECLARE
  v_oid oid;
  v_helper oid;
  v_before text;
  v_after text;
  v_definition text;
  v_old text;
  v_new text;
  v_owner oid;
  v_acl aclitem[];
  v_hashes text[];
  v_posthashes text[];
  v_body text;
BEGIN
  v_helper := to_regprocedure('private.user_has_role(uuid,public.user_role)');
  IF v_helper IS NULL OR NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid=v_helper AND prosecdef AND md5(prosrc)='95ffc74808e063959dc9f6e7b45ac3fc') THEN
    RAISE EXCEPTION 'STOP: Cloud role helper missing or differs from captured definition';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('private.media_branding_operations') AND tgname='phase_foundation_branding_operation_guard' AND tgfoid=to_regprocedure('private.guard_media_operation_transition()') AND tgenabled IN ('O','A') AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'STOP: Foundation branding guard not active';
  END IF;
  -- No active SUPER ADMIN required for replay on an unprovisioned database.
  -- The helper checks active identity/profile at actual authorization time.

  -- phase121_reserve_branded_variant
  v_oid := to_regprocedure('public.phase121_reserve_branded_variant(uuid,text,uuid,uuid,text,text,jsonb,text,bigint,integer,integer,boolean)');
  IF v_oid IS NULL THEN RAISE EXCEPTION 'STOP: phase121_reserve_branded_variant missing'; END IF;
  SELECT prosrc, proowner, proacl INTO STRICT v_body,v_owner,v_acl FROM pg_proc WHERE oid=v_oid AND prosecdef;
  v_hashes := ARRAY['a8dbe238cb27e8a5a439a2311ffc9990', 'fb3ba4facf6a91d9f6c61771a6b91e72']::text[];
  v_posthashes := ARRAY['10bd7fb5f53ae492798a46e08c0c09e1', '6be12a4b92621441bbc19764af323f62']::text[];
  IF NOT has_function_privilege('service_role',v_oid,'EXECUTE') OR has_function_privilege('anon',v_oid,'EXECUTE') OR has_function_privilege('authenticated',v_oid,'EXECUTE') THEN
    RAISE EXCEPTION 'STOP: phase121_reserve_branded_variant unexpected execute privileges';
  END IF;
  IF NOT has_function_privilege(v_owner,v_helper,'EXECUTE') THEN RAISE EXCEPTION 'STOP: function owner cannot execute role helper'; END IF;
  IF md5(v_body)=ANY(v_posthashes) THEN
    RAISE NOTICE 'PASS: phase121_reserve_branded_variant already patched (expected body and execute privileges)';
  ELSE
    IF NOT (md5(v_body)=ANY(v_hashes)) THEN RAISE EXCEPTION 'STOP: phase121_reserve_branded_variant body differs from expected baseline (%)',md5(v_body); END IF;
    v_old := repeat(' ',2) || 'SELECT coalesce(bool_or(role=''owner''),false),coalesce(bool_or(role=''admin''),false),coalesce(bool_or(role=''editor''),false)' || chr(10) || repeat(' ',4) || 'INTO v_owner,v_admin,v_editor FROM private.user_roles WHERE user_id=p_actor_id;';
    v_new := repeat(' ',2) || 'v_owner:=private.user_has_role(p_actor_id,''owner''::public.user_role);' || chr(10) || repeat(' ',2) || 'v_admin:=private.user_has_role(p_actor_id,''admin''::public.user_role);' || chr(10) || repeat(' ',2) || 'v_editor:=private.user_has_role(p_actor_id,''editor''::public.user_role);';
    IF strpos(v_body,v_old)=0 OR strpos(substr(v_body,strpos(v_body,v_old)+length(v_old)),v_old)>0 THEN
      RAISE EXCEPTION 'STOP: phase121_reserve_branded_variant expected exactly one matching role block';
    END IF;
    v_before := pg_get_functiondef(v_oid);
    v_definition := replace(v_before,v_old,v_new);
    EXECUTE v_definition;
    v_after := pg_get_functiondef(v_oid);
    IF v_after IS DISTINCT FROM v_definition OR NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid=v_oid AND prosecdef AND proowner=v_owner AND proacl IS NOT DISTINCT FROM v_acl AND md5(prosrc)=ANY(v_posthashes)) THEN
      RAISE EXCEPTION 'STOP: phase121_reserve_branded_variant post-check failed';
    END IF;
    RAISE NOTICE 'PASS: phase121_reserve_branded_variant (definition, owner, ACL and expected body verified)';
  END IF;

  -- phase121_complete_branded_variant
  v_oid := to_regprocedure('public.phase121_complete_branded_variant(uuid,uuid,text,bigint)');
  IF v_oid IS NULL THEN RAISE EXCEPTION 'STOP: phase121_complete_branded_variant missing'; END IF;
  SELECT prosrc, proowner, proacl INTO STRICT v_body,v_owner,v_acl FROM pg_proc WHERE oid=v_oid AND prosecdef;
  v_hashes := ARRAY['50206f595df998b5102b4a531b750d88']::text[];
  v_posthashes := ARRAY['2358b67749e564c629a5de872cdc3ed9']::text[];
  IF NOT has_function_privilege('service_role',v_oid,'EXECUTE') OR has_function_privilege('anon',v_oid,'EXECUTE') OR has_function_privilege('authenticated',v_oid,'EXECUTE') THEN
    RAISE EXCEPTION 'STOP: phase121_complete_branded_variant unexpected execute privileges';
  END IF;
  IF NOT has_function_privilege(v_owner,v_helper,'EXECUTE') THEN RAISE EXCEPTION 'STOP: function owner cannot execute role helper'; END IF;
  IF md5(v_body)=ANY(v_posthashes) THEN
    RAISE NOTICE 'PASS: phase121_complete_branded_variant already patched (expected body and execute privileges)';
  ELSE
    IF NOT (md5(v_body)=ANY(v_hashes)) THEN RAISE EXCEPTION 'STOP: phase121_complete_branded_variant body differs from expected baseline (%)',md5(v_body); END IF;
    v_old := repeat(' ',2) || 'SELECT coalesce(bool_or(role=''owner''),false),coalesce(bool_or(role=''admin''),false),coalesce(bool_or(role=''editor''),false)' || chr(10) || repeat(' ',4) || 'INTO v_owner,v_admin,v_editor FROM private.user_roles WHERE user_id=v_operation.actor_id;';
    v_new := repeat(' ',2) || 'v_owner:=private.user_has_role(v_operation.actor_id,''owner''::public.user_role);' || chr(10) || repeat(' ',2) || 'v_admin:=private.user_has_role(v_operation.actor_id,''admin''::public.user_role);' || chr(10) || repeat(' ',2) || 'v_editor:=private.user_has_role(v_operation.actor_id,''editor''::public.user_role);';
    IF strpos(v_body,v_old)=0 OR strpos(substr(v_body,strpos(v_body,v_old)+length(v_old)),v_old)>0 THEN
      RAISE EXCEPTION 'STOP: phase121_complete_branded_variant expected exactly one matching role block';
    END IF;
    v_before := pg_get_functiondef(v_oid);
    v_definition := replace(v_before,v_old,v_new);
    EXECUTE v_definition;
    v_after := pg_get_functiondef(v_oid);
    IF v_after IS DISTINCT FROM v_definition OR NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid=v_oid AND prosecdef AND proowner=v_owner AND proacl IS NOT DISTINCT FROM v_acl AND md5(prosrc)=ANY(v_posthashes)) THEN
      RAISE EXCEPTION 'STOP: phase121_complete_branded_variant post-check failed';
    END IF;
    RAISE NOTICE 'PASS: phase121_complete_branded_variant (definition, owner, ACL and expected body verified)';
  END IF;
END;
$hotfix$;

SELECT p.proname AS function_name,
       strpos(p.prosrc,'private.user_has_role(')>0 AS uses_role_helper,
       strpos(p.prosrc,'FROM private.user_roles')>0 AS uses_direct_roles,
       p.prosecdef AS security_definer,
       has_function_privilege('service_role',p.oid,'EXECUTE') AS service_execute,
       has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
       has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN ('phase121_reserve_branded_variant','phase121_complete_branded_variant')
ORDER BY p.proname;

COMMIT;
