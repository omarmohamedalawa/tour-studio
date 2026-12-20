CREATE TABLE public.companies (
    id uuid NOT NULL,
    name text DEFAULT 'My company'::text NOT NULL,
    slug text NOT NULL,
    logo_url text,
    plan text DEFAULT 'free'::text NOT NULL,
    tour_credits integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    lang text DEFAULT 'en'::text NOT NULL
);
CREATE TABLE public.tours (
    id text NOT NULL,
    title text DEFAULT ''::text NOT NULL,
    data jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    owner_id uuid,
    company_slug text,
    published boolean DEFAULT true NOT NULL,
    rooms_count integer
);
CREATE TABLE public.admins (
    email text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.operator_users (
    user_id uuid NOT NULL
);
