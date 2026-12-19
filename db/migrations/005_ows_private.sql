SET check_function_bodies = false;

-- 004_ows_private.sql — the private access rules the storage policies are built
-- on: which image paths belong to a published tour of an active company, and
-- which belong to the signed-in owner. Same logic as the live project.
--
-- One deliberate change: the public asset base is a setting, not a hard-coded
-- Supabase URL. That single value is what moves with us when the site changes
-- host (see docs/MIGRATION.md).
create schema if not exists ows_private;

create or replace function ows_private.tour_asset_url(n text) returns text
language sql stable set search_path to '' as $fn$
  select coalesce(nullif(current_setting('app.storage_public_base', true), ''), 'http://localhost:8080/storage/v1/object/public/tours/') || n
$fn$;

create or replace view ows_private.public_asset_tours as
  select t.id, t.owner_id, t.company_slug, t.data
  from public.tours t
  left join public.companies c on c.id = t.owner_id
  where t.published
    and (c.status = 'active' or (t.owner_id is null and t.id = 'r8zaheic'));

create or replace view ows_private.public_asset_rooms as
  select t.id, t.owner_id, r.value ->> 'img' as img
  from ows_private.public_asset_tours t
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(t.data -> 'rooms') = 'array' then t.data -> 'rooms' else '[]'::jsonb end
  ) r(value);

create or replace view ows_private.public_asset_logos as
  select distinct c.id, c.logo_url
  from public.companies c
  join ows_private.public_asset_tours t
    on t.owner_id = c.id or (t.id = 'r8zaheic' and t.owner_id is null and t.company_slug = c.slug)
  where c.status = 'active' and c.logo_url is not null;

create or replace view ows_private.room_image_read_paths as
  select img
  from ows_private.public_asset_rooms r
  where (id ~ '^[a-z0-9]{8}$' and img like ows_private.tour_asset_url(id || '/%.jpg'))
     or (owner_id is not null and img like ows_private.tour_asset_url(owner_id::text || '/tours/%'));

create or replace view ows_private.logo_image_read_paths as
  select logo_url as img
  from ows_private.public_asset_logos l
  where logo_url like ows_private.tour_asset_url(id::text || '/logos/%')
     or logo_url like ows_private.tour_asset_url('logos/' || id::text || '-%');

create or replace view ows_private.public_image_paths as
  select img from ows_private.room_image_read_paths
  union all
  select img from ows_private.logo_image_read_paths;

create or replace view ows_private.legacy_asset_owners as
  select id, owner_id
  from public.tours
  where owner_id is not null and id ~ '^[a-z0-9]{8}$';

create or replace function ows_private.published_tour_asset(n text) returns boolean
language sql stable security definer set search_path to '' as $fn$
  select exists (select 1 from ows_private.public_image_paths where img = ows_private.tour_asset_url(n))
$fn$;

create or replace function ows_private.owns_legacy_tour_asset(n text) returns boolean
language sql stable set search_path to '' as $fn$
  select exists (select 1 from ows_private.legacy_asset_owners where owner_id = (select auth.uid()) and id = split_part(n, '/', 1))
    and split_part(n, '/', 3) = ''
    and n like '%.jpg'
$fn$;

create or replace function ows_private.owns_tour_asset(n text) returns boolean
language sql stable security definer set search_path to '' as $fn$
  select n like (select auth.uid())::text || '/%'
      or n like 'logos/' || (select auth.uid())::text || '-%'
      or ows_private.owns_legacy_tour_asset(n)
$fn$;

grant usage on schema ows_private to anon, authenticated, service_role;
grant select on ows_private.public_image_paths, ows_private.legacy_asset_owners,
  ows_private.public_asset_tours, ows_private.public_asset_rooms, ows_private.public_asset_logos,
  ows_private.room_image_read_paths, ows_private.logo_image_read_paths to service_role;
grant execute on function ows_private.tour_asset_url(text), ows_private.published_tour_asset(text),
  ows_private.owns_tour_asset(text), ows_private.owns_legacy_tour_asset(text) to anon, authenticated, service_role;
