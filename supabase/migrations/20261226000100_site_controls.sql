begin;
create table if not exists public.site_settings_control (
 id boolean primary key default true check(id),
 draft jsonb, published jsonb, version integer not null default 0,
 published_version integer, updated_at timestamptz not null default now()
);
alter table public.site_settings_control enable row level security;
revoke all on public.site_settings_control from anon, authenticated;
insert into public.site_settings_control(id) values(true) on conflict do nothing;

create or replace function public.site_settings_public() returns jsonb
language sql stable security definer set search_path=public,pg_temp
as $$ select published from public.site_settings_control where id=true $$;
revoke all on function public.site_settings_public() from public;
grant execute on function public.site_settings_public() to anon,authenticated;

create or replace function public.site_settings_admin(p_action text,p_content jsonb default null,p_version integer default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.site_settings_control%rowtype; roles jsonb; k text; l text;
begin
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
revoke all on function public.site_settings_admin(text,jsonb,integer) from public,anon;
grant execute on function public.site_settings_admin(text,jsonb,integer) to authenticated;
commit;
