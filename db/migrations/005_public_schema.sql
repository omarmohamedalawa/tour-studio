SET check_function_bodies = false;


--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

--
-- Name: companies; Type: TABLE; Schema: public; Owner: -
--


--
-- Name: admin_add_credits(uuid, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_add_credits(p_id uuid, p_n integer) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare out_n integer;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN: admin only'; end if;
  perform set_config('ts.allow_plan_write', '1', true);
  update public.companies set tour_credits = greatest(0, tour_credits + coalesce(p_n, 0)) where id = p_id
  returning tour_credits into out_n;
  perform set_config('ts.allow_plan_write', '', true);
  return out_n;
end $$;

--
-- Name: admin_overview(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_overview() RETURNS TABLE(company_id uuid, name text, slug text, email text, plan text, status text, tour_credits integer, tours bigint, published bigint, rooms bigint, bytes bigint, created_at timestamp with time zone)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN: admin only'; end if;
  return query
  select c.id, c.name, c.slug, u.email::text, c.plan, c.status, c.tour_credits,
    (select count(*) from public.tours t where t.owner_id = c.id)::bigint,
    (select count(*) from public.tours t where t.owner_id = c.id and t.published)::bigint,
    (select coalesce(sum(jsonb_array_length(t.data::jsonb -> 'rooms')), 0) from public.tours t where t.owner_id = c.id)::bigint,
    ows_private.company_tour_bytes(c.id),
    c.created_at
  from public.companies c join auth.users u on u.id = c.id
  order by c.created_at desc;
end $$;

--
-- Name: admin_set_company(uuid, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_set_company(p_id uuid, p_status text, p_plan text) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN: admin only'; end if;
  if p_status is not null and p_status not in ('active','disabled') then raise exception 'BAD_STATUS'; end if;
  if p_plan is not null and p_plan not in ('free','starter','pro','agency','pay') then raise exception 'BAD_PLAN'; end if;
  perform set_config('ts.allow_plan_write', '1', true);
  update public.companies set
    status = coalesce(p_status, status),
    plan = coalesce(p_plan, plan)
  where id = p_id;
  perform set_config('ts.allow_plan_write', '', true);
  return true;
end $$;

--
-- Name: admin_tours(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_tours(p_owner uuid) RETURNS TABLE(id text, title text, published boolean, rooms integer, updated_at timestamp with time zone)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN: admin only'; end if;
  return query
  select t.id, t.title, t.published, coalesce(jsonb_array_length(t.data::jsonb -> 'rooms'), 0), t.updated_at
  from public.tours t where t.owner_id = p_owner order by t.updated_at desc nulls last;
end $$;

--
-- Name: can_write_tour_asset(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_write_tour_asset(p_path text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$   select exists (     select 1 from public.companies c     where c.id = auth.uid() and c.status = 'active'       and split_part(p_path, '/', 1) = c.id::text       and (p_path ~ '^[0-9a-f-]+/tours/[a-z0-9-]+/[a-z0-9-]+[.]jpg$'         or p_path ~ '^[0-9a-f-]+/logos/[0-9]+[.](png|jpg|webp|svg)$')   ); $_$;

--
-- Name: company_active(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.company_active(slug text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
  select coalesce((select c.status = 'active' from public.companies c where c.slug = $1), true);
$_$;

--
-- Name: enforce_tour_plan(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.enforce_tour_plan() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare c public.companies; mt integer; mr integer; n integer; rooms integer;
begin
  if new.owner_id is null then return new; end if;
  select * into c from public.companies where id = new.owner_id;
  if c.id is null then raise exception 'NO_COMPANY: set up your company first'; end if;
  if c.status <> 'active' then raise exception 'COMPANY_DISABLED: this account is disabled'; end if;
  select max_tours, max_rooms into mt, mr from public.plan_limits(c.plan);
  rooms := coalesce(jsonb_array_length((new.data::jsonb) -> 'rooms'), 0);
  if mr is not null and rooms > mr then
    raise exception 'PLAN_LIMIT_ROOMS:%: your plan allows % rooms per tour', mr, mr;
  end if;
  if tg_op = 'INSERT' then
    if c.plan = 'pay' then
      if c.tour_credits < 1 then raise exception 'PLAN_NO_CREDITS: no tour credits left'; end if;
      perform set_config('ts.allow_plan_write', '1', true);
      update public.companies set tour_credits = tour_credits - 1 where id = c.id;
      perform set_config('ts.allow_plan_write', '', true);
    elsif mt is not null then
      select count(*) into n from public.tours where owner_id = new.owner_id and id <> new.id;
      if n >= mt then raise exception 'PLAN_LIMIT_TOURS:%: your plan allows % tours', mt, mt; end if;
    end if;
  end if;
  return new;
end $$;

--
-- Name: get_my_storage_usage(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_my_storage_usage() RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$ select to_jsonb(s) from ows_private.my_tour_storage_counts s; $$;

--
-- Name: get_public_tour_v2(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_public_tour_v2(p_id text) RETURNS SETOF jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$ select document from ows_private.viewer_dto where id=p_id; $$;

--
-- Name: tours; Type: TABLE; Schema: public; Owner: -
--


--
-- Name: get_published_tour(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_published_tour(p_id text) RETURNS SETOF public.tours
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$select t.* from public.tours t join ows_private.public_asset_tours p on p.id=t.id where t.id=p_id$$;

--
-- Name: is_admin(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_admin() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$   select exists (select 1 from public.operator_users o where o.user_id = auth.uid()); $$;

--
-- Name: operator_mfa_status(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.operator_mfa_status() RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$select jsonb_build_object('operator',exists(select 1 from public.operator_users where user_id=auth.uid()),'enforced',false,'level',coalesce(auth.jwt()->>'aal','aal1'))$$;

--
-- Name: plan_limits(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.plan_limits(p_plan text) RETURNS TABLE(max_tours integer, max_rooms integer)
    LANGUAGE sql IMMUTABLE
    AS $$
  select case p_plan when 'free' then 1 when 'starter' then 5 when 'pro' then 20 when 'agency' then null when 'pay' then null else 1 end,
         case p_plan when 'free' then 6 when 'starter' then 10 when 'pro' then 20 when 'agency' then null when 'pay' then 20 else 6 end;
$$;

--
-- Name: protect_company_plan(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.protect_company_plan() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  if coalesce(current_setting('ts.allow_plan_write', true), '') = '1' then return new; end if;
  if (new.plan is distinct from old.plan or new.tour_credits is distinct from old.tour_credits)
     and coalesce(auth.role(), '') = 'authenticated' then
    raise exception 'PLAN_NOT_EDITABLE: plan and credits are set by the operator';
  end if;
  return new;
end $$;

--
-- Name: resolve_published_tour_asset(text, text, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.resolve_published_tour_asset(p_tour text, p_room text, p_brand boolean) RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$ select name from ows_private.gateway_authorized_slots where id=p_tour and brand=p_brand and slot is not distinct from p_room limit 1; $$;

--
-- Name: serialize_existing_tour_quota(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.serialize_existing_tour_quota() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$ begin if new.owner_id is not null and (auth.uid() is null or auth.uid()=new.owner_id) then perform 1 from public.companies where id=new.owner_id for update; end if; return new; end; $$;

--
-- Name: admins; Type: TABLE; Schema: public; Owner: -
--


--
-- Name: company_brand; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.company_brand AS
 SELECT slug,
    name,
    logo_url,
    lang
   FROM public.companies;

--
-- Name: operator_users; Type: TABLE; Schema: public; Owner: -
--


--
-- Name: admins admins_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admins
    ADD CONSTRAINT admins_pkey PRIMARY KEY (email);

--
-- Name: companies companies_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.companies
    ADD CONSTRAINT companies_pkey PRIMARY KEY (id);

--
-- Name: companies companies_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.companies
    ADD CONSTRAINT companies_slug_key UNIQUE (slug);

--
-- Name: operator_users operator_users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.operator_users
    ADD CONSTRAINT operator_users_pkey PRIMARY KEY (user_id);

--
-- Name: tours tours_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tours
    ADD CONSTRAINT tours_pkey PRIMARY KEY (id);

--
-- Name: tours a_tours_lock_quota; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER a_tours_lock_quota BEFORE INSERT ON public.tours FOR EACH ROW EXECUTE FUNCTION public.serialize_existing_tour_quota();

--
-- Name: companies companies_protect_plan; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER companies_protect_plan BEFORE UPDATE ON public.companies FOR EACH ROW EXECUTE FUNCTION public.protect_company_plan();

--
-- Name: companies operator_account_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER operator_account_audit AFTER UPDATE OF plan, status, tour_credits ON public.companies FOR EACH ROW EXECUTE FUNCTION ows_private.record_operator_account_change();

--
-- Name: tours tours_plan_limits; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER tours_plan_limits BEFORE INSERT OR UPDATE ON public.tours FOR EACH ROW EXECUTE FUNCTION public.enforce_tour_plan();

--
-- Name: companies companies_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.companies
    ADD CONSTRAINT companies_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

--
-- Name: operator_users operator_users_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.operator_users
    ADD CONSTRAINT operator_users_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

--
-- Name: tours tours_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tours
    ADD CONSTRAINT tours_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

--
-- Name: admins; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;

--
-- Name: companies; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;

--
-- Name: companies companies_insert_self; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY companies_insert_self ON public.companies FOR INSERT TO authenticated WITH CHECK ((auth.uid() = id));

--
-- Name: companies companies_read_self; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY companies_read_self ON public.companies FOR SELECT TO authenticated USING ((auth.uid() = id));

--
-- Name: companies companies_update_self; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY companies_update_self ON public.companies FOR UPDATE TO authenticated USING ((auth.uid() = id)) WITH CHECK ((auth.uid() = id));

--
-- Name: operator_users; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.operator_users ENABLE ROW LEVEL SECURITY;

--
-- Name: tours; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tours ENABLE ROW LEVEL SECURITY;

--
-- Name: tours tours_delete_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tours_delete_own ON public.tours FOR DELETE TO authenticated USING ((owner_id = auth.uid()));

--
-- Name: tours tours_insert_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tours_insert_own ON public.tours FOR INSERT TO authenticated WITH CHECK ((owner_id = auth.uid()));

--
-- Name: tours tours_read_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tours_read_own ON public.tours FOR SELECT TO authenticated USING ((owner_id = auth.uid()));

--
-- Name: tours tours_update_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tours_update_own ON public.tours FOR UPDATE TO authenticated USING ((owner_id = auth.uid())) WITH CHECK ((owner_id = auth.uid()));

--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: -
--

GRANT USAGE ON SCHEMA public TO postgres;
GRANT USAGE ON SCHEMA public TO anon;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA public TO service_role;

--
-- Name: TABLE companies; Type: ACL; Schema: public; Owner: -
--

GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE public.companies TO anon;
GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE public.companies TO authenticated;
GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE public.companies TO service_role;

--
-- Name: COLUMN companies.id; Type: ACL; Schema: public; Owner: -
--

GRANT INSERT(id) ON TABLE public.companies TO authenticated;

--
-- Name: COLUMN companies.name; Type: ACL; Schema: public; Owner: -
--

GRANT INSERT(name),UPDATE(name) ON TABLE public.companies TO authenticated;

--
-- Name: COLUMN companies.slug; Type: ACL; Schema: public; Owner: -
--

GRANT INSERT(slug),UPDATE(slug) ON TABLE public.companies TO authenticated;

--
-- Name: COLUMN companies.logo_url; Type: ACL; Schema: public; Owner: -
--

GRANT INSERT(logo_url),UPDATE(logo_url) ON TABLE public.companies TO authenticated;

--
-- Name: COLUMN companies.lang; Type: ACL; Schema: public; Owner: -
--

GRANT UPDATE(lang) ON TABLE public.companies TO authenticated;

--
-- Name: FUNCTION admin_add_credits(p_id uuid, p_n integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.admin_add_credits(p_id uuid, p_n integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_add_credits(p_id uuid, p_n integer) TO authenticated;

--
-- Name: FUNCTION admin_overview(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.admin_overview() FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_overview() TO authenticated;

--
-- Name: FUNCTION admin_set_company(p_id uuid, p_status text, p_plan text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.admin_set_company(p_id uuid, p_status text, p_plan text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_set_company(p_id uuid, p_status text, p_plan text) TO authenticated;

--
-- Name: FUNCTION admin_tours(p_owner uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.admin_tours(p_owner uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_tours(p_owner uuid) TO authenticated;

--
-- Name: FUNCTION can_write_tour_asset(p_path text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_write_tour_asset(p_path text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_write_tour_asset(p_path text) TO authenticated;

--
-- Name: FUNCTION company_active(slug text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.company_active(slug text) FROM PUBLIC;

--
-- Name: FUNCTION get_my_storage_usage(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.get_my_storage_usage() FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_my_storage_usage() TO authenticated;

--
-- Name: FUNCTION get_public_tour_v2(p_id text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.get_public_tour_v2(p_id text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_public_tour_v2(p_id text) TO anon;
GRANT ALL ON FUNCTION public.get_public_tour_v2(p_id text) TO authenticated;

--
-- Name: TABLE tours; Type: ACL; Schema: public; Owner: -
--

GRANT INSERT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN,UPDATE ON TABLE public.tours TO anon;
GRANT ALL ON TABLE public.tours TO authenticated;
GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE public.tours TO service_role;

--
-- Name: FUNCTION get_published_tour(p_id text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.get_published_tour(p_id text) FROM PUBLIC;

--
-- Name: FUNCTION is_admin(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_admin() TO authenticated;

--
-- Name: FUNCTION operator_mfa_status(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.operator_mfa_status() FROM PUBLIC;
GRANT ALL ON FUNCTION public.operator_mfa_status() TO authenticated;

--
-- Name: FUNCTION plan_limits(p_plan text); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.plan_limits(p_plan text) TO anon;
GRANT ALL ON FUNCTION public.plan_limits(p_plan text) TO authenticated;

--
-- Name: FUNCTION resolve_published_tour_asset(p_tour text, p_room text, p_brand boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.resolve_published_tour_asset(p_tour text, p_room text, p_brand boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.resolve_published_tour_asset(p_tour text, p_room text, p_brand boolean) TO service_role;

--
-- Name: FUNCTION serialize_existing_tour_quota(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.serialize_existing_tour_quota() FROM PUBLIC;

--
-- Name: TABLE admins; Type: ACL; Schema: public; Owner: -
--

GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE public.admins TO service_role;

--
-- Name: TABLE company_brand; Type: ACL; Schema: public; Owner: -
--

GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE public.company_brand TO service_role;

--
-- Name: TABLE operator_users; Type: ACL; Schema: public; Owner: -
--

GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE public.operator_users TO service_role;

--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres;

--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: -
--


--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres;

--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: -
--


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLES TO service_role;

--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -
--


--
--

