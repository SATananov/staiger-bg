begin;
create table if not exists public.site_navigation_control(
 id boolean primary key default true check(id), draft jsonb,published jsonb,
 version integer not null default 0,published_version integer,updated_at timestamptz not null default now()
);
create table if not exists public.site_navigation_history(
 version integer primary key,content jsonb not null,published_at timestamptz not null default now()
);
alter table public.site_navigation_control enable row level security;
alter table public.site_navigation_history enable row level security;
revoke all on public.site_navigation_control,public.site_navigation_history from anon,authenticated;
insert into public.site_navigation_control(id) values(true) on conflict do nothing;
create or replace function public.site_navigation_public() returns jsonb
language sql stable security definer set search_path=public,pg_temp
as $$ select published from public.site_navigation_control where id=true $$;
revoke all on function public.site_navigation_public() from public;
grant execute on function public.site_navigation_public() to anon,authenticated;

create or replace function public.site_navigation_admin(p_action text,p_content jsonb default null,p_version integer default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.site_navigation_control%rowtype; roles jsonb; zone text; item jsonb; lang text; ids text[]; catalogs text[]; target text;
begin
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
revoke all on function public.site_navigation_admin(text,jsonb,integer) from public,anon;
grant execute on function public.site_navigation_admin(text,jsonb,integer) to authenticated;
commit;
