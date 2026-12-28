-- STAIGER BG: individual deny-only website controls. Requires Cloud Foundation V1.
BEGIN;
CREATE TABLE private.staff_v6_site_access (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 denied text[] NOT NULL DEFAULT '{}', version integer NOT NULL DEFAULT 0 CHECK(version>=0),
 updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid
);
ALTER TABLE private.staff_v6_site_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v6_site_access FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE private.staff_v6_site_access_log (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, target uuid NOT NULL, actor uuid NOT NULL,
 before_denied text[] NOT NULL, after_denied text[] NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.staff_v6_site_access_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_v6_site_access_log FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v6_site_allowed(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth AS $$
 SELECT auth.uid() IS NOT NULL AND coalesce(auth.jwt()->>'aal','')='aal2'
 AND p_key=ANY(ARRAY['site.settings.read','site.settings.edit','site.settings.publish','site.branding.read','site.branding.edit','site.branding.publish','site.hero.read','site.hero.edit','site.hero.publish','site.navigation.read','site.navigation.edit','site.navigation.publish','site.holiday.read','site.holiday.publish']::text[])
 AND (private.user_has_role(auth.uid(),'owner') OR NOT EXISTS (
   SELECT 1 FROM private.staff_v6_site_access a WHERE a.user_id=auth.uid()
   AND (p_key=ANY(a.denied) OR split_part(p_key,'.',1)||'.'||split_part(p_key,'.',2)||'.read'=ANY(a.denied))
 ))
$$;
REVOKE ALL ON FUNCTION private.staff_v6_site_allowed(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.staff_v6_site_assert(p_key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private AS $$
BEGIN
 IF private.staff_v6_site_allowed(p_key) IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
END $$;
REVOKE ALL ON FUNCTION private.staff_v6_site_assert(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.staff_v6_site_check(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,private AS $$
 SELECT coalesce(private.staff_v6_site_allowed(p_key),false)
$$;
REVOKE ALL ON FUNCTION public.staff_v6_site_check(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v6_site_check(text) TO authenticated;
DO $check$ BEGIN
 IF to_regprocedure('public.site_settings_admin(text,jsonb,integer)') IS NULL OR
 (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('public.site_settings_admin(text,jsonb,integer)')) IS DISTINCT FROM '33826bdc566b3a0befb07084324bdb35' THEN
  RAISE EXCEPTION 'Unexpected definition for public.site_settings_admin(text,jsonb,integer); review migration before applying';
 END IF;
END $check$;
DO $check$ BEGIN
 IF to_regprocedure('public.site_branding_admin(text,jsonb,integer)') IS NULL OR
 (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('public.site_branding_admin(text,jsonb,integer)')) IS DISTINCT FROM '21637d2c2f07df066d56f3a900089655' THEN
  RAISE EXCEPTION 'Unexpected definition for public.site_branding_admin(text,jsonb,integer); review migration before applying';
 END IF;
END $check$;
DO $check$ BEGIN
 IF to_regprocedure('public.site_hero_admin(text,integer,jsonb,integer)') IS NULL OR
 (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('public.site_hero_admin(text,integer,jsonb,integer)')) IS DISTINCT FROM 'f34fa56a7e433906557c2e8d85c8c08a' THEN
  RAISE EXCEPTION 'Unexpected definition for public.site_hero_admin(text,integer,jsonb,integer); review migration before applying';
 END IF;
END $check$;
DO $check$ BEGIN
 IF to_regprocedure('public.site_navigation_admin(text,jsonb,integer)') IS NULL OR
 (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('public.site_navigation_admin(text,jsonb,integer)')) IS DISTINCT FROM '7dfebb2b41f404307f695725b4237dc1' THEN
  RAISE EXCEPTION 'Unexpected definition for public.site_navigation_admin(text,jsonb,integer); review migration before applying';
 END IF;
END $check$;
DO $check$ BEGIN
 IF to_regprocedure('public.admin_site_holiday(text,integer,jsonb)') IS NULL OR
 (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure('public.admin_site_holiday(text,integer,jsonb)')) IS DISTINCT FROM 'b39579992c389caf8be4482c391f2285' THEN
  RAISE EXCEPTION 'Unexpected definition for public.admin_site_holiday(text,integer,jsonb); review migration before applying';
 END IF;
END $check$;
CREATE OR REPLACE FUNCTION public.site_settings_admin(p_action text,p_content jsonb default null,p_version integer default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.site_settings_control%rowtype; roles jsonb; k text; l text;
begin
 PERFORM private.staff_v6_site_assert('site.settings.'||CASE WHEN p_action='read' THEN 'read' WHEN p_action='save' THEN 'edit' ELSE 'publish' END);
 if auth.uid() is null or coalesce(auth.jwt()->>'aal','') <> 'aal2' then raise exception 'Access denied'; end if;
 roles:=to_jsonb(public.phase06_current_staff_roles());
 if not (coalesce(roles ? 'owner',false) or coalesce(roles ? 'admin',false) or coalesce(roles ? 'editor',false)) then raise exception 'Access denied'; end if;
 if p_action='read' then
  select * into r from public.site_settings_control where id=true;
 elsif p_action in ('save','publish') then
  if p_action='publish' and not (coalesce(roles ? 'owner',false) or coalesce(roles ? 'admin',false)) then raise exception 'Access denied'; end if;
  select * into r from public.site_settings_control where id=true for update;
  if p_version is null or p_version<>r.version then raise exception 'Version conflict'; end if;
  if p_action='save' then
   if jsonb_typeof(p_content) is distinct from 'object' then raise exception 'Invalid content'; end if;
   foreach k in array array['rentalsPhone','salesPhone','servicePhone','mobileServicePhone'] loop
    if coalesce(p_content->'contacts'->>k,'') !~ '^[+0-9 ()-]{5,40}$' then raise exception 'Invalid phone'; end if;
   end loop;
   foreach k in array array['officeEmail','serviceEmail'] loop
    if coalesce(p_content->'contacts'->>k,'') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or length(p_content->'contacts'->>k)>160 then raise exception 'Invalid email'; end if;
   end loop;
   foreach l in array array['bg','en','el','sr'] loop
    foreach k in array array['descriptor','slogan','locations','footerNote'] loop
     if jsonb_typeof(p_content->'text'->l->k) is distinct from 'string' or length(p_content->'text'->l->>k)>500 then raise exception 'Invalid text'; end if;
    end loop;
   end loop;
   update public.site_settings_control set draft=p_content,version=version+1,updated_at=now() where id=true returning * into r;
  else
   if r.draft is null then raise exception 'No draft'; end if;
   update public.site_settings_control set published=draft,published_version=version,updated_at=now() where id=true returning * into r;
  end if;
 else raise exception 'Invalid action';
 end if;
 return jsonb_build_object('draft',r.draft,'published',r.published,'version',r.version,'publishedVersion',r.published_version);
end $$;
CREATE OR REPLACE FUNCTION public.site_branding_admin(p_action text,p_content jsonb default null,p_version integer default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.site_branding_control%rowtype; roles jsonb; s jsonb; k text;
begin
 PERFORM private.staff_v6_site_assert('site.branding.'||CASE WHEN p_action='read' THEN 'read' WHEN p_action='save' THEN 'edit' ELSE 'publish' END);
 if auth.uid() is null or coalesce(auth.jwt()->>'aal','')<>'aal2' then raise exception 'Access denied'; end if;
 roles:=to_jsonb(public.phase06_current_staff_roles());
 if not (coalesce(roles ? 'owner',false) or coalesce(roles ? 'admin',false) or coalesce(roles ? 'editor',false)) then raise exception 'Access denied'; end if;
 if p_action='read' then select * into r from public.site_branding_control where id=true;
 elsif p_action in ('save','publish') then
  if p_action='publish' and not (coalesce(roles ? 'owner',false) or coalesce(roles ? 'admin',false)) then raise exception 'Access denied'; end if;
  select * into r from public.site_branding_control where id=true for update;
  if p_version is null or p_version<>r.version then raise exception 'Version conflict' using errcode='40001'; end if;
  if p_action='save' then
   s:=p_content->'settings'; k:=p_content->>'logoKey';
   if jsonb_typeof(s->'enabled') is distinct from 'boolean'
    or jsonb_typeof(s->'sections') is distinct from 'array'
    or coalesce(s->>'position','') not in ('top-left','top-right','bottom-left','bottom-right','center')
    or coalesce(s->>'size','') !~ '^[0-9]{1,3}$'
    or coalesce(s->>'opacity','') !~ '^[0-9]{1,3}$'
    or coalesce(s->>'margin','') !~ '^[0-9]{1,3}$'
    or (k is not null and k !~ '^branding/[0-9a-f-]{36}\.webp$')
   then raise exception 'Invalid settings'; end if;
   if (s->>'size')::int not between 5 and 40 or (s->>'opacity')::int not between 10 and 100 or (s->>'margin')::int not between 0 and 15
    or exists(select 1 from jsonb_array_elements_text(s->'sections') x where x not in ('home','rentals','sales','service','transport','projects','about','contacts'))
    or (s->>'enabled'='true' and k is null)
   then raise exception 'Invalid settings'; end if;
   update public.site_branding_control set draft=p_content,version=version+1,updated_at=now() where id=true returning * into r;
  else
   if r.draft is null then raise exception 'No draft'; end if;
   update public.site_branding_control set published=draft,published_version=version,updated_at=now() where id=true returning * into r;
  end if;
 else raise exception 'Invalid action'; end if;
 return jsonb_build_object('draft',r.draft,'published',r.published,'version',r.version,'publishedVersion',r.published_version);
end $$;
CREATE OR REPLACE FUNCTION public.site_hero_admin(p_action text,p_version integer,p_content jsonb,p_restore integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE r private.site_home_hero%ROWTYPE; publisher boolean; editor boolean; restored jsonb; hist jsonb;
BEGIN
 PERFORM private.staff_v6_site_assert('site.hero.'||CASE WHEN p_action='read' THEN 'read' WHEN p_action='save' THEN 'edit' ELSE 'publish' END);
 publisher:=private.user_has_role(auth.uid(),'owner') IS TRUE OR private.user_has_role(auth.uid(),'admin') IS TRUE;
 editor:=publisher OR private.user_has_role(auth.uid(),'editor') IS TRUE;
 IF auth.uid() IS NULL OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2' OR NOT editor THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_action='read' THEN
  SELECT * INTO r FROM private.site_home_hero WHERE id=true;
 ELSE
  IF p_action IS NULL OR p_action NOT IN ('save','publish','restore') OR
    (p_action IN ('publish','restore') AND NOT publisher) THEN
   RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
  SELECT * INTO r FROM private.site_home_hero WHERE id=true FOR UPDATE;
  IF NOT FOUND OR p_version IS NULL OR p_version<>r.version OR r.version>=2147483646 THEN
   RAISE EXCEPTION 'Version conflict' USING ERRCODE='40001'; END IF;
  IF p_action='save' THEN
   IF NOT private.site_hero_valid(p_content) THEN RAISE EXCEPTION 'Invalid content' USING ERRCODE='22023'; END IF;
   UPDATE private.site_home_hero SET draft=p_content,version=version+1,updated_at=now() WHERE id=true RETURNING * INTO r;
  ELSIF p_action='publish' THEN
   IF NOT private.site_hero_valid(r.draft) THEN RAISE EXCEPTION 'Draft required' USING ERRCODE='22023'; END IF;
   UPDATE private.site_home_hero SET published=draft,version=version+1,published_version=version+1,updated_at=now()
    WHERE id=true RETURNING * INTO r;
   INSERT INTO private.site_home_hero_history(version,content,actor_id) VALUES(r.version,r.published,auth.uid());
  ELSE
   SELECT content INTO restored FROM private.site_home_hero_history WHERE version=p_restore;
   IF restored IS NULL OR NOT private.site_hero_valid(restored) THEN RAISE EXCEPTION 'Version unavailable' USING ERRCODE='22023'; END IF;
   UPDATE private.site_home_hero SET draft=restored,version=version+1,updated_at=now() WHERE id=true RETURNING * INTO r;
  END IF;
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('version',h.version,'publishedAt',h.published_at,'content',h.content)
  ORDER BY h.version DESC),'[]'::jsonb) INTO hist
 FROM (SELECT * FROM private.site_home_hero_history ORDER BY version DESC LIMIT 50) h;
 RETURN jsonb_build_object('version',r.version,'draft',r.draft,'published',r.published,
  'publishedVersion',r.published_version,'history',hist);
END $$;
CREATE OR REPLACE FUNCTION public.site_navigation_admin(p_action text,p_content jsonb default null,p_version integer default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.site_navigation_control%rowtype; roles jsonb; zone text; item jsonb; lang text; ids text[]; catalogs text[]; target text;
begin
 PERFORM private.staff_v6_site_assert('site.navigation.'||CASE WHEN p_action='read' THEN 'read' WHEN p_action IN ('save','use_published') THEN 'edit' ELSE 'publish' END);
 if auth.uid() is null or coalesce(auth.jwt()->>'aal','')<>'aal2' then raise exception 'Access denied'; end if;
 roles:=to_jsonb(public.phase06_current_staff_roles());
 if not (coalesce(roles ? 'owner',false) or coalesce(roles ? 'admin',false) or coalesce(roles ? 'editor',false)) then raise exception 'Access denied'; end if;
 if p_action='read' then select * into r from public.site_navigation_control where id=true;
 elsif p_action in ('save','publish','use_published') then
  if p_action='publish' and not (coalesce(roles ? 'owner',false) or coalesce(roles ? 'admin',false)) then raise exception 'Access denied'; end if;
  select * into r from public.site_navigation_control where id=true for update;
  if p_version is null or p_version<>r.version then raise exception 'Version conflict' using errcode='40001'; end if;
  if p_action='save' then
   foreach zone in array array['header','footer','quick'] loop
    if jsonb_typeof(p_content->zone) is distinct from 'array' then raise exception 'Invalid list'; end if;
    if jsonb_array_length(p_content->zone) not between 1 and (case zone when 'header' then 8 when 'quick' then 4 else 16 end) then raise exception 'Invalid count'; end if;
    ids:=array[]::text[]; catalogs:=array[]::text[];
    for item in select value from jsonb_array_elements(p_content->zone) loop
     target:=item->>'target';
     if coalesce(item->>'id','') !~ '^[a-zA-Z0-9_-]{1,64}$' or (item->>'id')=any(ids)
      or coalesce(target,'') not in ('home','rentals','sales','service','transport','projects','about','contacts','mobileService','custom')
      or jsonb_typeof(item->'url') is distinct from 'string' then raise exception 'Invalid entry'; end if;
     ids:=array_append(ids,item->>'id');
     if zone='header' and target in ('rentals','sales') then
      if target=any(catalogs) then raise exception 'Duplicate catalog'; end if;
      catalogs:=array_append(catalogs,target);
     end if;
     if target='custom' and (length(item->>'url')>500 or (item->>'url') !~* '^(https://[^[:space:]/@]+(/[^[:space:]]*)?|mailto:[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+|tel:[+]?[0-9 ()-]{5,40})$') then raise exception 'Invalid URL'; end if;
     foreach lang in array array['bg','en','el','sr'] loop
      if jsonb_typeof(item->'labels'->lang) is distinct from 'string' or length(item->'labels'->>lang)>60 then raise exception 'Invalid label'; end if;
     end loop;
     if length(trim(item->'labels'->>'bg'))=0 then raise exception 'Missing Bulgarian label'; end if;
    end loop;
   end loop;
   update public.site_navigation_control set draft=p_content,version=version+1,updated_at=now() where id=true returning * into r;
  elsif p_action='use_published' then
   if r.published is null then raise exception 'No published version'; end if;
   update public.site_navigation_control set draft=published,version=version+1,updated_at=now() where id=true returning * into r;
  else
   if r.draft is null then raise exception 'No draft'; end if;
   update public.site_navigation_control set published=draft,published_version=version,updated_at=now() where id=true returning * into r;
   insert into public.site_navigation_history(version,content) values(r.version,r.published) on conflict(version) do nothing;
  end if;
 else raise exception 'Invalid action'; end if;
 return jsonb_build_object('draft',r.draft,'published',r.published,'version',r.version,'publishedVersion',r.published_version);
end $$;
CREATE OR REPLACE FUNCTION public.admin_site_holiday(p_action text,p_version integer,p_content jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE roles jsonb; r private.site_holiday_control%ROWTYPE; k text; l text; d date; e date; v text;
BEGIN
 PERFORM private.staff_v6_site_assert('site.holiday.'||CASE WHEN p_action='read' THEN 'read' ELSE 'publish' END);
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 roles:=to_jsonb(public.phase06_current_staff_roles());
 IF NOT (coalesce(roles ? 'owner',false) OR coalesce(roles ? 'admin',false) OR coalesce(roles ? 'editor',false)) THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO r FROM private.site_holiday_control WHERE id=true;
 IF p_action='read' THEN RETURN jsonb_build_object('version',r.version,'content',r.content); END IF;
 IF p_action IS DISTINCT FROM 'save' OR NOT (coalesce(roles ? 'owner',false) OR coalesce(roles ? 'admin',false)) THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_content) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid content'; END IF;
 FOREACH k IN ARRAY ARRAY['enabled','snow','santa','fireworks'] LOOP
  IF jsonb_typeof(p_content->k) IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid setting'; END IF;
 END LOOP;
 IF coalesce(p_content->>'start','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR coalesce(p_content->>'end','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE EXCEPTION 'Invalid dates'; END IF;
 d:=(p_content->>'start')::date; e:=(p_content->>'end')::date;
 IF d>e THEN RAISE EXCEPTION 'Invalid period'; END IF;
 FOREACH k IN ARRAY ARRAY['greeting','message'] LOOP
  FOREACH l IN ARRAY ARRAY['bg','en','el','sr'] LOOP
   v:=p_content->k->>l;
   IF jsonb_typeof(p_content->k->l) IS DISTINCT FROM 'string' OR length(btrim(v)) NOT BETWEEN 1 AND 250 THEN RAISE EXCEPTION 'Invalid greeting'; END IF;
  END LOOP;
 END LOOP;
 UPDATE private.site_holiday_control SET content=p_content,version=version+1,updated_at=now() WHERE id=true AND version=p_version;
 IF NOT FOUND THEN RAISE EXCEPTION 'Version conflict' USING ERRCODE='40001'; END IF;
 RETURN jsonb_build_object('saved',true);
END $$;

CREATE FUNCTION public.staff_v6_site_get(p_target uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE r private.staff_v6_site_access%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.profiles WHERE user_id=p_target) THEN
  RAISE EXCEPTION 'Unknown profile' USING ERRCODE='22023'; END IF;
 IF private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RETURN jsonb_build_object('protected',true,'denied','[]'::jsonb,'version',0); END IF;
 SELECT * INTO r FROM private.staff_v6_site_access WHERE user_id=p_target;
 RETURN jsonb_build_object('protected',false,'denied',coalesce(to_jsonb(r.denied),'[]'::jsonb),'version',coalesce(r.version,0));
END $$;
REVOKE ALL ON FUNCTION public.staff_v6_site_get(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v6_site_get(uuid) TO authenticated;
CREATE FUNCTION public.staff_v6_site_save(p_target uuid,p_version integer,p_denied text[]) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE old_denied text[]; old_version integer;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT private.user_has_role(auth.uid(),'owner') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM private.profiles WHERE user_id=p_target FOR UPDATE;
 IF NOT FOUND OR private.is_super_admin_identity(p_target) OR EXISTS(SELECT 1 FROM private.user_roles WHERE user_id=p_target AND role='owner') THEN
  RAISE EXCEPTION 'Protected or unknown profile' USING ERRCODE='42501'; END IF;
 IF p_denied IS NULL OR cardinality(p_denied)>16 OR array_position(p_denied,NULL) IS NOT NULL
 OR NOT p_denied <@ ARRAY['site.settings.read','site.settings.edit','site.settings.publish','site.branding.read','site.branding.edit','site.branding.publish','site.hero.read','site.hero.edit','site.hero.publish','site.navigation.read','site.navigation.edit','site.navigation.publish','site.holiday.read','site.holiday.publish']::text[] THEN RAISE EXCEPTION 'Invalid permissions' USING ERRCODE='22023'; END IF;
 SELECT denied,version INTO old_denied,old_version FROM private.staff_v6_site_access WHERE user_id=p_target;
 old_denied:=coalesce(old_denied,ARRAY[]::text[]); old_version:=coalesce(old_version,0);
 IF p_version IS DISTINCT FROM old_version OR old_version>=2147483646 THEN
  RAISE EXCEPTION 'Version conflict' USING ERRCODE='40001'; END IF;
 INSERT INTO private.staff_v6_site_access(user_id,denied,version,updated_by) VALUES(p_target,p_denied,old_version+1,auth.uid())
 ON CONFLICT(user_id) DO UPDATE SET denied=excluded.denied,version=excluded.version,updated_by=excluded.updated_by,updated_at=now();
 INSERT INTO private.staff_v6_site_access_log(target,actor,before_denied,after_denied) VALUES(p_target,auth.uid(),old_denied,p_denied);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.staff_v6_site_save(uuid,integer,text[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.staff_v6_site_save(uuid,integer,text[]) TO authenticated;
COMMIT;
