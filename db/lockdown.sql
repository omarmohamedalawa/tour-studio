begin;
create table if not exists public.operator_users (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.operator_users enable row level security;
revoke all on public.operator_users from public, anon, authenticated;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.operator_users o where o.user_id = auth.uid());
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
revoke execute on function public.admin_overview(), public.admin_tours(uuid), public.admin_set_company(uuid,text,text), public.admin_add_credits(uuid,integer) from public, anon;
revoke all on public.admins from public, anon, authenticated;
delete from public.admins;

revoke insert, update, delete on public.companies from public, anon, authenticated;
grant insert (id, name, slug, logo_url), update (name, slug, logo_url, lang) on public.companies to authenticated;

create or replace function public.can_write_tour_asset(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.companies c
    where c.id = auth.uid() and c.status = 'active'
      and split_part(p_path, '/', 1) = c.id::text
      and (p_path ~ '^[0-9a-f-]+/tours/[a-z0-9-]+/[a-z0-9-]+[.]jpg$'
        or p_path ~ '^[0-9a-f-]+/logos/[0-9]+[.](png|jpg|webp|svg)$')
  );
$$;
revoke execute on function public.can_write_tour_asset(text) from public, anon;
grant execute on function public.can_write_tour_asset(text) to authenticated;
drop policy if exists tours_auth_write on storage.objects;
drop policy if exists tours_auth_update on storage.objects;
drop policy if exists tours_auth_delete on storage.objects;
create policy tours_auth_write on storage.objects for insert to authenticated with check (bucket_id = 'tours' and public.can_write_tour_asset(name));
create policy tours_auth_update on storage.objects for update to authenticated using (bucket_id = 'tours' and public.can_write_tour_asset(name)) with check (bucket_id = 'tours' and public.can_write_tour_asset(name));
create policy tours_auth_delete on storage.objects for delete to authenticated using (bucket_id = 'tours' and public.can_write_tour_asset(name));
commit;
select tablename, policyname, cmd, roles, qual, with_check from pg_policies where schemaname = 'storage' and tablename = 'objects' order by policyname;
