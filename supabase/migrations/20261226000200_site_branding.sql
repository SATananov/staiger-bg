begin;
create table if not exists public.site_branding_control(
 id boolean primary key default true check(id), draft jsonb, published jsonb,
 version integer not null default 0,published_version integer,updated_at timestamptz not null default now()
);
alter table public.site_branding_control enable row level security;
revoke all on public.site_branding_control from anon,authenticated;
insert into public.site_branding_control(id) values(true) on conflict do nothing;
create or replace function public.site_branding_public() returns jsonb
language sql stable security definer set search_path=public,pg_temp
as $$ select jsonb_build_object('content',published,'version',published_version) from public.site_branding_control where id=true $$;
revoke all on function public.site_branding_public() from public;
grant execute on function public.site_branding_public() to anon,authenticated;

create or replace function public.site_branding_admin(p_action text,p_content jsonb default null,p_version integer default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.site_branding_control%rowtype; roles jsonb; s jsonb; k text;
begin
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
revoke all on function public.site_branding_admin(text,jsonb,integer) from public,anon;
grant execute on function public.site_branding_admin(text,jsonb,integer) to authenticated;
commit;
