SET check_function_bodies = false;


--
-- Name: ows_private; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA ows_private;

--
-- Name: append_operator_change(uuid, jsonb, jsonb); Type: FUNCTION; Schema: ows_private; Owner: -
--

CREATE FUNCTION ows_private.append_operator_change(i uuid, b jsonb, a jsonb) RETURNS void
    LANGUAGE sql
    SET search_path TO ''
    AS $$ insert into ows_private.operator_account_audit(actor_id,company_id,before_settings,after_settings) select auth.uid(),i,b,a where b is distinct from a and ows_private.may_record_operator(); $$;

--
-- Name: capture_tour_storage_today(); Type: FUNCTION; Schema: ows_private; Owner: -
--

CREATE FUNCTION ows_private.capture_tour_storage_today() RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$ delete from ows_private.tour_storage_daily where day=(now() at time zone 'UTC')::date; insert into ows_private.tour_storage_daily select * from ows_private.today_tour_storage_counts; $$;

--
-- Name: company_settings(public.companies); Type: FUNCTION; Schema: ows_private; Owner: -
--

CREATE FUNCTION ows_private.company_settings(c public.companies) RETURNS jsonb
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$ select jsonb_build_object('plan',c.plan,'status',c.status,'credits',c.tour_credits); $$;

--
-- Name: company_tour_bytes(uuid); Type: FUNCTION; Schema: ows_private; Owner: -
--

CREATE FUNCTION ows_private.company_tour_bytes(n uuid) RETURNS bigint
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$ select coalesce((select bytes from ows_private.storage_company_totals where id=n),0)::bigint; $$;

--
-- Name: may_record_operator(); Type: FUNCTION; Schema: ows_private; Owner: -
--

CREATE FUNCTION ows_private.may_record_operator() RETURNS boolean
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$ select exists(select 1 from public.operator_users where user_id=auth.uid()); $$;

--
-- Name: owns_legacy_tour_asset(text); Type: FUNCTION; Schema: ows_private; Owner: -
--

CREATE FUNCTION ows_private.owns_legacy_tour_asset(n text) RETURNS boolean
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$select exists(select 1 from ows_private.legacy_asset_owners where owner_id=(select auth.uid()) and id=split_part(n,'/',1)) and split_part(n,'/',3)='' and n like '%.jpg'$$;

--
-- Name: owns_tour_asset(text); Type: FUNCTION; Schema: ows_private; Owner: -
--

CREATE FUNCTION ows_private.owns_tour_asset(n text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$select n like (select auth.uid())::text||'/%' or n like 'logos/'||(select auth.uid())::text||'-%' or ows_private.owns_legacy_tour_asset(n)$$;

--
-- Name: published_tour_asset(text); Type: FUNCTION; Schema: ows_private; Owner: -
--

CREATE FUNCTION ows_private.published_tour_asset(n text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$select exists(select 1 from ows_private.public_image_paths where img=ows_private.tour_asset_url(n))$$;

--
-- Name: record_operator_account_change(); Type: FUNCTION; Schema: ows_private; Owner: -
--

CREATE FUNCTION ows_private.record_operator_account_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$ begin perform ows_private.append_operator_change(new.id,ows_private.company_settings(old),ows_private.company_settings(new));return new;end; $$;

--
-- Name: tour_asset_url(text); Type: FUNCTION; Schema: ows_private; Owner: -
--

CREATE FUNCTION ows_private.tour_asset_url(n text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$select 'https://aletokqglmxedwxtmbco.supabase.co/storage/v1/object/public/tours/'||n$$;

--
-- Name: public_asset_tours; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.public_asset_tours AS
 SELECT t.id,
    t.owner_id,
    t.company_slug,
    t.data
   FROM (public.tours t
     LEFT JOIN public.companies c ON ((c.id = t.owner_id)))
  WHERE (t.published AND ((c.status = 'active'::text) OR ((t.owner_id IS NULL) AND (t.id = 'r8zaheic'::text))));

--
-- Name: gateway_brand_slots; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.gateway_brand_slots AS
 SELECT t.id,
    c.logo_url AS img,
    c.name
   FROM (ows_private.public_asset_tours t
     JOIN public.companies c ON (((c.status = 'active'::text) AND ((c.id = t.owner_id) OR ((t.id = 'r8zaheic'::text) AND (t.owner_id IS NULL) AND (c.slug = t.company_slug))))));

--
-- Name: gateway_room_slots; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.gateway_room_slots AS
 SELECT t.id,
    (r.v ->> 'id'::text) AS slot,
    (r.v ->> 'img'::text) AS img
   FROM (ows_private.public_asset_tours t
     CROSS JOIN LATERAL jsonb_array_elements(
        CASE
            WHEN (jsonb_typeof((t.data -> 'rooms'::text)) = 'array'::text) THEN (t.data -> 'rooms'::text)
            ELSE '[]'::jsonb
        END) r(v));

--
-- Name: gateway_candidate_slots; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.gateway_candidate_slots AS
 SELECT gateway_room_slots.id,
    gateway_room_slots.slot,
    gateway_room_slots.img,
    false AS brand
   FROM ows_private.gateway_room_slots
UNION ALL
 SELECT gateway_brand_slots.id,
    NULL::text AS slot,
    gateway_brand_slots.img,
    true AS brand
   FROM ows_private.gateway_brand_slots;

--
-- Name: gateway_local_slots; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.gateway_local_slots AS
 SELECT id,
    slot,
    brand,
    SUBSTRING(img FROM (length(ows_private.tour_asset_url(''::text)) + 1)) AS name
   FROM ows_private.gateway_candidate_slots
  WHERE (img ~~ ows_private.tour_asset_url('%'::text));

--
-- Name: gateway_authorized_slots; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.gateway_authorized_slots AS
 SELECT id,
    slot,
    brand,
    name
   FROM ows_private.gateway_local_slots
  WHERE ows_private.published_tour_asset(name);

--
-- Name: legacy_asset_owners; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.legacy_asset_owners AS
 SELECT id,
    owner_id
   FROM public.tours
  WHERE ((owner_id IS NOT NULL) AND (id ~ '^[a-z0-9]{8}$'::text));

--
-- Name: public_asset_logos; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.public_asset_logos AS
 SELECT DISTINCT c.id,
    c.logo_url
   FROM (public.companies c
     JOIN ows_private.public_asset_tours t ON (((t.owner_id = c.id) OR ((t.id = 'r8zaheic'::text) AND (t.owner_id IS NULL) AND (t.company_slug = c.slug)))))
  WHERE ((c.status = 'active'::text) AND (c.logo_url IS NOT NULL));

--
-- Name: logo_image_read_paths; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.logo_image_read_paths AS
 SELECT logo_url AS img
   FROM ows_private.public_asset_logos l
  WHERE ((logo_url ~~ ows_private.tour_asset_url(((id)::text || '/logos/%'::text))) OR (logo_url ~~ ows_private.tour_asset_url((('logos/'::text || (id)::text) || '-%'::text))));

--
-- Name: tour_storage_meter_source; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.tour_storage_meter_source AS
 SELECT name,
    updated_at,
        CASE
            WHEN ((metadata ->> 'size'::text) ~ '^[0-9]{1,18}$'::text) THEN ((metadata ->> 'size'::text))::bigint
            ELSE NULL::bigint
        END AS measured_bytes
   FROM storage.objects o
  WHERE (bucket_id = 'tours'::text);

--
-- Name: my_tour_storage_counts; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.my_tour_storage_counts AS
 SELECT count(*) AS files,
    COALESCE(sum(measured_bytes), (0)::numeric) AS bytes,
    (count(*) - count(measured_bytes)) AS unmeasured_files,
    max(updated_at) AS last_change
   FROM ows_private.tour_storage_meter_source s
  WHERE ((auth.uid() IS NOT NULL) AND ows_private.owns_tour_asset(name));

--
-- Name: operator_account_audit; Type: TABLE; Schema: ows_private; Owner: -
--

CREATE TABLE ows_private.operator_account_audit (
    event_id bigint NOT NULL,
    event_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    actor_id uuid NOT NULL,
    company_id uuid NOT NULL,
    before_settings jsonb NOT NULL,
    after_settings jsonb NOT NULL
);

--
-- Name: operator_account_audit_event_id_seq; Type: SEQUENCE; Schema: ows_private; Owner: -
--

ALTER TABLE ows_private.operator_account_audit ALTER COLUMN event_id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME ows_private.operator_account_audit_event_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: public_asset_rooms; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.public_asset_rooms AS
 SELECT t.id,
    t.owner_id,
    (r.value ->> 'img'::text) AS img
   FROM (ows_private.public_asset_tours t
     CROSS JOIN LATERAL jsonb_array_elements(
        CASE
            WHEN (jsonb_typeof((t.data -> 'rooms'::text)) = 'array'::text) THEN (t.data -> 'rooms'::text)
            ELSE '[]'::jsonb
        END) r(value));

--
-- Name: room_image_read_paths; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.room_image_read_paths AS
 SELECT img
   FROM ows_private.public_asset_rooms r
  WHERE (((id ~ '^[a-z0-9]{8}$'::text) AND (img ~~ ows_private.tour_asset_url((id || '/%.jpg'::text)))) OR ((owner_id IS NOT NULL) AND (img ~~ ows_private.tour_asset_url(((owner_id)::text || '/tours/%'::text)))));

--
-- Name: public_image_paths; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.public_image_paths AS
 SELECT room_image_read_paths.img
   FROM ows_private.room_image_read_paths
UNION ALL
 SELECT logo_image_read_paths.img
   FROM ows_private.logo_image_read_paths;

--
-- Name: storage_company_paths; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.storage_company_paths AS
 SELECT c.id,
    s.measured_bytes
   FROM (public.companies c
     JOIN ows_private.tour_storage_meter_source s ON (((split_part(s.name, '/'::text, 1) = (c.id)::text) OR (s.name ~~ (('logos/'::text || (c.id)::text) || '-%'::text)))));

--
-- Name: storage_legacy_paths; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.storage_legacy_paths AS
 SELECT t.owner_id AS id,
    s.measured_bytes
   FROM (ows_private.legacy_asset_owners t
     JOIN ows_private.tour_storage_meter_source s ON (((t.id = split_part(s.name, '/'::text, 1)) AND (split_part(s.name, '/'::text, 3) = ''::text) AND (s.name ~~ '%.jpg'::text))));

--
-- Name: storage_company_totals; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.storage_company_totals AS
 SELECT id,
    sum(measured_bytes) AS bytes
   FROM ( SELECT storage_company_paths.id,
            storage_company_paths.measured_bytes
           FROM ows_private.storage_company_paths
        UNION ALL
         SELECT storage_legacy_paths.id,
            storage_legacy_paths.measured_bytes
           FROM ows_private.storage_legacy_paths) p
  GROUP BY id;

--
-- Name: today_tour_storage_counts; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.today_tour_storage_counts AS
 SELECT ((now() AT TIME ZONE 'UTC'::text))::date AS day,
    COALESCE(sum(measured_bytes), (0)::numeric) AS bytes,
    count(*) AS files,
    (count(*) - count(measured_bytes)) AS unmeasured_files,
    count(*) FILTER (WHERE (updated_at >= (now() - '24:00:00'::interval))) AS touched_files,
    clock_timestamp() AS captured_at
   FROM ows_private.tour_storage_meter_source;

--
-- Name: tour_storage_daily; Type: TABLE; Schema: ows_private; Owner: -
--

CREATE TABLE ows_private.tour_storage_daily (
    day date NOT NULL,
    bytes numeric NOT NULL,
    files bigint NOT NULL,
    unmeasured_files bigint NOT NULL,
    touched_files bigint NOT NULL,
    captured_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);

--
-- Name: viewer_media_urls; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.viewer_media_urls AS
 SELECT id,
    slot,
    brand,
    (((split_part(ows_private.tour_asset_url(''::text), '/storage/v1/'::text, 1) || '/functions/v1/tour-asset?t='::text) || id) ||
        CASE
            WHEN brand THEN '&brand=1'::text
            ELSE ('&room='::text || slot)
        END) AS src
   FROM ows_private.gateway_authorized_slots;

--
-- Name: viewer_brands; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.viewer_brands AS
 SELECT t.id,
    jsonb_build_object('name', t.name, 'logo_url', u.src) AS brand
   FROM (ows_private.gateway_brand_slots t
     LEFT JOIN ows_private.viewer_media_urls u ON (((u.id = t.id) AND u.brand)));

--
-- Name: viewer_hotspot_arrays; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.viewer_hotspot_arrays AS
 SELECT t.id,
    h.key,
    h.value
   FROM (ows_private.public_asset_tours t
     CROSS JOIN LATERAL jsonb_each(
        CASE
            WHEN (jsonb_typeof((t.data -> 'hotspots'::text)) = 'object'::text) THEN (t.data -> 'hotspots'::text)
            ELSE '{}'::jsonb
        END) h(key, value));

--
-- Name: viewer_hotspot_slots; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.viewer_hotspot_slots AS
 SELECT h.id,
    h.key,
    r.value,
    r.n
   FROM (ows_private.viewer_hotspot_arrays h
     CROSS JOIN LATERAL jsonb_array_elements(
        CASE
            WHEN (jsonb_typeof(h.value) = 'array'::text) THEN h.value
            ELSE '[]'::jsonb
        END) WITH ORDINALITY r(value, n));

--
-- Name: viewer_hotspot_lists; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.viewer_hotspot_lists AS
 SELECT id,
    key,
    jsonb_agg(jsonb_build_object('id', (value -> 'id'::text), 'yaw', (value -> 'yaw'::text), 'pitch', (value -> 'pitch'::text), 'to', (value -> 'to'::text), 'label', (value -> 'label'::text)) ORDER BY n) AS links
   FROM ows_private.viewer_hotspot_slots
  GROUP BY id, key;

--
-- Name: viewer_hotspots; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.viewer_hotspots AS
 SELECT id,
    jsonb_object_agg(key, links) AS spots
   FROM ows_private.viewer_hotspot_lists
  GROUP BY id;

--
-- Name: viewer_render_details; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.viewer_render_details AS
 SELECT id,
    (data -> 'start'::text) AS start,
    jsonb_build_object('phone', ((data -> 'contact'::text) -> 'phone'::text), 'email', ((data -> 'contact'::text) -> 'email'::text)) AS contact
   FROM ows_private.public_asset_tours t;

--
-- Name: viewer_room_source; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.viewer_room_source AS
 SELECT t.id,
    r.v,
    r.n
   FROM (ows_private.public_asset_tours t
     CROSS JOIN LATERAL jsonb_array_elements(
        CASE
            WHEN (jsonb_typeof((t.data -> 'rooms'::text)) = 'array'::text) THEN (t.data -> 'rooms'::text)
            ELSE '[]'::jsonb
        END) WITH ORDINALITY r(v, n));

--
-- Name: viewer_room_plain; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.viewer_room_plain AS
 SELECT id,
    n,
    (v ->> 'id'::text) AS slot,
    jsonb_build_object('id', (v -> 'id'::text), 'slug', (v -> 'slug'::text), 'name', (v -> 'name'::text), 'view', (v -> 'view'::text)) AS room
   FROM ows_private.viewer_room_source
  WHERE ((v ->> 'id'::text) ~ '^[A-Za-z0-9-]{1,64}$'::text);

--
-- Name: viewer_rooms; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.viewer_rooms AS
 SELECT r.id,
    jsonb_agg((r.room || jsonb_build_object('img', u.src)) ORDER BY r.n) AS rooms
   FROM (ows_private.viewer_room_plain r
     LEFT JOIN ows_private.viewer_media_urls u ON (((u.id = r.id) AND (NOT u.brand) AND (u.slot = r.slot))))
  GROUP BY r.id;

--
-- Name: viewer_render_data; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.viewer_render_data AS
 SELECT d.id,
    jsonb_build_object('rooms', COALESCE(r.rooms, '[]'::jsonb), 'hotspots', COALESCE(h.spots, '{}'::jsonb), 'start', d.start, 'contact', d.contact) AS data
   FROM ((ows_private.viewer_render_details d
     LEFT JOIN ows_private.viewer_rooms r USING (id))
     LEFT JOIN ows_private.viewer_hotspots h USING (id));

--
-- Name: viewer_dto; Type: VIEW; Schema: ows_private; Owner: -
--

CREATE VIEW ows_private.viewer_dto AS
 SELECT d.id,
    jsonb_build_object('id', d.id, 'title', t.title, 'brand', b.brand, 'data', d.data) AS document
   FROM ((ows_private.viewer_render_data d
     JOIN public.tours t USING (id))
     LEFT JOIN ows_private.viewer_brands b USING (id))
  WHERE (d.id ~ '^[a-z0-9]{8}$'::text);

--
-- Name: operator_account_audit operator_account_audit_pkey; Type: CONSTRAINT; Schema: ows_private; Owner: -
--

ALTER TABLE ONLY ows_private.operator_account_audit
    ADD CONSTRAINT operator_account_audit_pkey PRIMARY KEY (event_id);

--
-- Name: tour_storage_daily tour_storage_daily_pkey; Type: CONSTRAINT; Schema: ows_private; Owner: -
--

ALTER TABLE ONLY ows_private.tour_storage_daily
    ADD CONSTRAINT tour_storage_daily_pkey PRIMARY KEY (day);

--
-- Name: operator_account_audit; Type: ROW SECURITY; Schema: ows_private; Owner: -
--

ALTER TABLE ows_private.operator_account_audit ENABLE ROW LEVEL SECURITY;

--
-- Name: tour_storage_daily; Type: ROW SECURITY; Schema: ows_private; Owner: -
--

ALTER TABLE ows_private.tour_storage_daily ENABLE ROW LEVEL SECURITY;

--
--

