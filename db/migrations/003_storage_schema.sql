-- 003_storage_schema.sql — the part of Supabase's storage schema the app and the
-- database functions actually use: the bucket, the object rows, and the path
-- helpers the access rules are written against. The image bytes live on disk
-- (STORAGE_DIR) and are served by local/storage.mjs, which enforces the same
-- rules as the Supabase storage policies.
create schema if not exists storage;

create table if not exists storage.buckets (
  id text primary key,
  name text not null,
  owner uuid,
  public boolean default false,
  avif_autodetection boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[],
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text,
  owner uuid,
  metadata jsonb,
  user_metadata jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  last_accessed_at timestamptz default now(),
  path_tokens text[] generated always as (string_to_array(name, '/')) stored,
  version text,
  unique (bucket_id, name)
);

create index if not exists objects_bucket_name_idx on storage.objects (bucket_id, name);
create index if not exists objects_name_prefix_idx on storage.objects (name text_pattern_ops);

create or replace function storage.extension(name text) returns text
language sql immutable parallel safe as $fn$
  select reverse(split_part(reverse((string_to_array(name, '/'))[array_length(string_to_array(name, '/'), 1)]), '.', 1))
$fn$;

create or replace function storage.filename(name text) returns text
language sql immutable parallel safe as $fn$
  select (string_to_array(name, '/'))[array_length(string_to_array(name, '/'), 1)]
$fn$;

create or replace function storage.foldername(name text) returns text[]
language sql immutable parallel safe as $fn$
  select (string_to_array(name, '/'))[1 : array_length(string_to_array(name, '/'), 1) - 1]
$fn$;

-- The storage API sets storage.operation per request; the signing policy reads it.
create or replace function storage.operation() returns text
language plpgsql stable as $fn$
begin
  return current_setting('storage.operation', true);
end;
$fn$;

create or replace function storage.allow_only_operation(expected_operation text) returns boolean
language sql stable as $fn$
  with current_operation as (
    select storage.operation() as raw_operation
  ),
  normalized as (
    select
      case when raw_operation like 'storage.%' then substr(raw_operation, 9) else raw_operation end as current_operation,
      case when expected_operation like 'storage.%' then substr(expected_operation, 9) else expected_operation end as requested_operation
    from current_operation
  )
  select case
    when requested_operation is null or requested_operation = '' then false
    else coalesce(current_operation = requested_operation, false)
  end
  from normalized;
$fn$;

grant usage on schema storage to anon, authenticated, service_role;
grant select on storage.buckets to anon, authenticated, service_role;
grant select on storage.objects to anon, authenticated, service_role;
grant execute on function storage.foldername(text), storage.filename(text), storage.extension(text),
  storage.operation(), storage.allow_only_operation(text) to anon, authenticated, service_role;
