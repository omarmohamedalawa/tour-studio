-- 006_grants.sql — the privileges the live project gives each role, copied from it
-- (pg_dump --schema=public with privileges), plus the storage/ows_private grants.

GRANT ALL ON FUNCTION public.admin_add_credits(p_id uuid, p_n integer) TO authenticated;
GRANT ALL ON FUNCTION public.admin_overview() TO authenticated;
GRANT ALL ON FUNCTION public.admin_set_company(p_id uuid, p_status text, p_plan text) TO authenticated;
GRANT ALL ON FUNCTION public.admin_tours(p_owner uuid) TO authenticated;
GRANT ALL ON FUNCTION public.can_write_tour_asset(p_path text) TO authenticated;
GRANT ALL ON FUNCTION public.get_my_storage_usage() TO authenticated;
GRANT ALL ON FUNCTION public.get_public_tour_v2(p_id text) TO anon;
GRANT ALL ON FUNCTION public.get_public_tour_v2(p_id text) TO authenticated;
GRANT ALL ON FUNCTION public.is_admin() TO authenticated;
GRANT ALL ON FUNCTION public.operator_mfa_status() TO authenticated;
GRANT ALL ON FUNCTION public.plan_limits(p_plan text) TO anon;
GRANT ALL ON FUNCTION public.plan_limits(p_plan text) TO authenticated;
GRANT ALL ON FUNCTION public.resolve_published_tour_asset(p_tour text, p_room text, p_brand boolean) TO service_role;
GRANT ALL ON TABLE public.tours TO authenticated;
GRANT INSERT(id) ON TABLE public.companies TO authenticated;
GRANT INSERT(logo_url),UPDATE(logo_url) ON TABLE public.companies TO authenticated;
GRANT INSERT(name),UPDATE(name) ON TABLE public.companies TO authenticated;
GRANT INSERT(slug),UPDATE(slug) ON TABLE public.companies TO authenticated;
GRANT INSERT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN,UPDATE ON TABLE public.tours TO anon;
GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE public.admins TO service_role;
GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE public.companies TO anon;
GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE public.companies TO service_role;
GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE public.company_brand TO service_role;
GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE public.operator_users TO service_role;
GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE public.tours TO service_role;
GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE public.companies TO authenticated;
GRANT UPDATE(lang) ON TABLE public.companies TO authenticated;
GRANT USAGE ON SCHEMA public TO anon;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA public TO service_role;

-- Storage: the bucket the studio uploads into.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tours', 'tours', false, 26214400, null)
on conflict (id) do update set file_size_limit = excluded.file_size_limit, public = excluded.public;

-- ows_private is called from policies and triggers; the API roles need to reach it.
grant usage on schema ows_private to anon, authenticated, service_role;
grant execute on all functions in schema ows_private to anon, authenticated, service_role;
grant select on all tables in schema ows_private to service_role;
