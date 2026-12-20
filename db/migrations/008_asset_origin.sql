-- 008_asset_origin.sql
--
-- The live dump of ows_private carries the storage rules, and its
-- tour_asset_url() points at the Supabase project. Here that one function reads
-- the deployment's own origin instead, so the signing rules recognise this
-- database's images after a move. import.sh sets the value per environment.
create or replace function ows_private.tour_asset_url(n text) returns text
language sql stable set search_path to '' as $fn$
  select coalesce(nullif(current_setting('app.storage_public_base', true), ''),
                  'http://localhost:8080/storage/v1/object/public/tours/') || n
$fn$;

grant execute on function ows_private.tour_asset_url(text) to anon, authenticated, service_role;
