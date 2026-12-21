-- 009_operator_management.sql
--
-- Operator access used to be a row in public.operator_users that only someone
-- with the database credentials could write. The console can now hand access to
-- another account and take it back, and no service key or SQL editor is needed
-- for it: every function below re-checks public.is_admin() on the caller's own
-- token and raises NOT_ADMIN otherwise, the same way the other admin functions
-- do. operator_users itself stays closed to the API roles.

alter table public.operator_users
  add column if not exists added_at timestamptz,
  add column if not exists added_by uuid references auth.users(id) on delete set null;

comment on column public.operator_users.added_at is
  'When the account was made an operator. NULL on rows that predate this column.';
comment on column public.operator_users.added_by is
  'The operator who granted access, when it is known.';

-- Every operator, with the account's email and when access was granted.
create or replace function public.admin_operators()
returns table (user_id uuid, email text, added_at timestamptz, added_by_email text, is_self boolean)
    language plpgsql stable security definer
    set search_path to ''
    as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN: admin only'; end if;
  return query
    select o.user_id, u.email::text, o.added_at, b.email::text, (o.user_id = auth.uid())
      from public.operator_users o
      join auth.users u on u.id = o.user_id
      left join auth.users b on b.id = o.added_by
     order by o.added_at asc nulls first, u.email asc;
end $$;

-- Look an account up by email before anything is granted, so the operator sees
-- whose account it is. Never creates an account.
create or replace function public.admin_find_account(p_email text)
returns table (user_id uuid, email text, company_name text, account_created_at timestamptz, is_operator boolean)
    language plpgsql stable security definer
    set search_path to ''
    as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN: admin only'; end if;
  if v_email = '' or position('@' in v_email) < 2 then
    raise exception 'BAD_EMAIL: an email address is needed';
  end if;
  return query
    select u.id, u.email::text, c.name::text, u.created_at,
           exists (select 1 from public.operator_users o where o.user_id = u.id)
      from auth.users u
      left join public.companies c on c.id = u.id
     where lower(u.email) = v_email
     order by u.created_at asc
     limit 5;
end $$;

-- Grant operator access to an existing account.
create or replace function public.admin_add_operator(p_user_id uuid)
returns table (user_id uuid, email text, added_at timestamptz)
    language plpgsql security definer
    set search_path to ''
    as $$
declare
  v_email text;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN: admin only'; end if;
  if p_user_id is null then raise exception 'NO_ACCOUNT: no account given'; end if;
  select u.email::text into v_email from auth.users u where u.id = p_user_id;
  if v_email is null then
    raise exception 'NO_ACCOUNT: no account has that id';
  end if;
  /* one grant at a time, so two operators adding the same account cannot race */
  lock table public.operator_users in exclusive mode;
  if exists (select 1 from public.operator_users o where o.user_id = p_user_id) then
    raise exception 'ALREADY_OPERATOR: % is already an operator', v_email;
  end if;
  insert into public.operator_users (user_id, added_at, added_by)
  values (p_user_id, now(), auth.uid());
  return query select p_user_id, v_email, now()::timestamptz;
end $$;

-- Take access away. The console must never be left with no operator at all, so
-- the last row cannot go, and an operator removing themselves only works while
-- someone else still holds the console.
create or replace function public.admin_remove_operator(p_user_id uuid)
returns table (user_id uuid, email text, remaining integer)
    language plpgsql security definer
    set search_path to ''
    as $$
declare
  v_email text;
  v_left integer;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN: admin only'; end if;
  if p_user_id is null then raise exception 'NOT_OPERATOR: no account given'; end if;
  select u.email::text into v_email from auth.users u where u.id = p_user_id;
  lock table public.operator_users in exclusive mode;
  if not exists (select 1 from public.operator_users o where o.user_id = p_user_id) then
    raise exception 'NOT_OPERATOR: that account is not an operator';
  end if;
  select count(*) into v_left from public.operator_users;
  if v_left <= 1 then
    raise exception 'LAST_OPERATOR: the console must keep at least one operator';
  end if;
  delete from public.operator_users o where o.user_id = p_user_id;
  select count(*) into v_left from public.operator_users;
  return query select p_user_id, coalesce(v_email, ''), v_left;
end $$;

revoke all on function public.admin_operators() from public, anon;
revoke all on function public.admin_find_account(p_email text) from public, anon;
revoke all on function public.admin_add_operator(p_user_id uuid) from public, anon;
revoke all on function public.admin_remove_operator(p_user_id uuid) from public, anon;

grant execute on function public.admin_operators() to authenticated;
grant execute on function public.admin_find_account(p_email text) to authenticated;
grant execute on function public.admin_add_operator(p_user_id uuid) to authenticated;
grant execute on function public.admin_remove_operator(p_user_id uuid) to authenticated;
