begin;
create table public.site_image_library (
 id uuid primary key default gen_random_uuid(),
 title text not null check(length(btrim(title)) between 1 and 160),
 object_key text not null unique check(object_key ~ '^library/[0-9a-f-]{36}[.]webp$'),
 scope text check(scope is null or scope ~ '^[a-z0-9-]{1,80}$'),
 created_at timestamptz not null default now(),
 created_by uuid not null
);
alter table public.site_image_library enable row level security;
revoke all on public.site_image_library from public,anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('site-image-library','site-image-library',false,5242880,array['image/webp'])
 on conflict(id) do nothing;
do $$ begin
 if not exists(select 1 from storage.buckets where id='site-image-library' and public=false) then
  raise exception 'Image library bucket must be private';
 end if;
end $$;
create function public.site_image_library_admin(p_action text,p_id uuid,p_title text,p_key text,p_scope text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare editor boolean; publisher boolean; r public.site_image_library%rowtype;
begin
 publisher:=private.user_has_role(auth.uid(),'owner') is true or private.user_has_role(auth.uid(),'admin') is true;
 editor:=publisher or private.user_has_role(auth.uid(),'editor') is true;
 if auth.uid() is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not editor then
  raise exception 'Access denied' using errcode='42501'; end if;
 if p_action='list' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'createdAt',created_at,'scope',scope) order by created_at desc)
   from public.site_image_library),'[]'::jsonb);
 elsif p_action='get' then
  select * into r from public.site_image_library where id=p_id;
 elsif p_action='add' then
  if p_title is null or length(btrim(p_title)) not between 1 and 160 or p_key is null
   or p_key !~ '^library/[0-9a-f-]{36}[.]webp$'
   or not exists(select 1 from storage.objects where bucket_id='site-image-library' and name=p_key)
  then raise exception 'Invalid image'; end if;
  insert into public.site_image_library(title,object_key,created_by,scope) values(btrim(p_title),p_key,auth.uid(),p_scope) returning * into r;
 elsif p_action='delete' and publisher then
  delete from public.site_image_library where id=p_id returning * into r;
 else raise exception 'Access denied' using errcode='42501'; end if;
 if r.id is null then raise exception 'Not found'; end if;
 return jsonb_build_object('id',r.id,'title',r.title,'createdAt',r.created_at,'key',r.object_key,'scope',r.scope);
end $$;
revoke all on function public.site_image_library_admin(text,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.site_image_library_admin(text,uuid,text,text,text) to authenticated;
commit;
