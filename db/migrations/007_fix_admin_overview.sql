-- 007_fix_admin_overview.sql
--
-- The operator console counted image bytes for objects named "<tour id>/...",
-- which was the upload path before tours were stored per company. The studio
-- uploads to "<company id>/tours/<tour id>/...", so every new upload counted as
-- zero. This counts everything under the company's own prefix instead.
drop function if exists public.admin_overview();

create function public.admin_overview() returns table(company_id uuid, name text, slug text, email text, plan text, status text, tour_credits integer, tours bigint, published bigint, rooms bigint, bytes bigint, created_at timestamp with time zone)
    language plpgsql security definer
    set search_path to 'public'
    as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN: admin only'; end if;
  return query
  select c.id, c.name, c.slug, u.email::text, c.plan, c.status, c.tour_credits,
    (select count(*) from public.tours t where t.owner_id = c.id)::bigint,
    (select count(*) from public.tours t where t.owner_id = c.id and t.published)::bigint,
    (select coalesce(sum(jsonb_array_length(t.data::jsonb -> 'rooms')), 0) from public.tours t where t.owner_id = c.id)::bigint,
    (select coalesce(sum(coalesce((o.metadata ->> 'size')::bigint, 0)), 0)
       from storage.objects o
      where o.bucket_id = 'tours'
        and (o.name like c.id::text || '/%' or o.name like 'logos/' || c.id::text || '-%'))::bigint,
    c.created_at
  from public.companies c join auth.users u on u.id = c.id
  order by c.created_at desc;
end $$;

revoke all on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;
