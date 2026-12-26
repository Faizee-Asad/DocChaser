-- DocChaser M2 Migration: firms, memberships, staff_invites, audit_log, rate_limits
-- Strictly AWS Amplify Gen 3 (PostgreSQL 17, Better Auth `auth."user".id` is text).
-- Security posture:
--   * Zero grants to `anon` on all tables and functions.
--   * Logged-in users (`authenticated`) calling the Data API directly:
--       - firms: SELECT own firm only (no INSERT/UPDATE/DELETE)
--       - memberships: SELECT own row, or all firm rows if owner (no INSERT/UPDATE/DELETE)
--       - staff_invites: NO access at all (service_role only; holds token_hash & email)
--       - audit_log: SELECT own firm only if owner (no INSERT/UPDATE/DELETE; immutable!)
--       - rate_limits: NO access at all (service_role only)
--   * All mutations execute through validated Next.js server routes via `service_role` RPCs.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.firms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  retention_days integer not null default 90 check (retention_days between 7 and 365),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.memberships (
  firm_id uuid not null references public.firms(id) on delete cascade,
  user_id text not null references auth."user"(id) on delete cascade,
  role text not null check (role in ('owner', 'staff')),
  display_name text not null default '' check (char_length(display_name) <= 120),
  created_at timestamptz not null default now(),
  primary key (firm_id, user_id),
  -- Decision #4: one firm per user.
  constraint memberships_one_firm_per_user unique (user_id)
);

create index memberships_firm_role_idx on public.memberships (firm_id, role);

create table public.staff_invites (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete cascade,
  email text not null check (char_length(trim(email)) between 3 and 254),
  role text not null default 'staff' check (role in ('staff')),
  token_hash text not null unique check (char_length(token_hash) = 64),
  invited_by text references auth."user"(id) on delete set null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by text references auth."user"(id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index staff_invites_firm_active_idx
  on public.staff_invites (firm_id, created_at desc)
  where accepted_at is null and revoked_at is null;

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete cascade,
  actor text not null check (char_length(actor) between 1 and 128),
  action text not null check (char_length(action) between 1 and 80),
  target_id text check (target_id is null or char_length(target_id) <= 128),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create index audit_log_firm_created_idx on public.audit_log (firm_id, created_at desc);

create table public.rate_limits (
  bucket_key text primary key check (char_length(bucket_key) between 1 and 128),
  count integer not null default 1 check (count >= 1),
  window_expires_at timestamptz not null
);

create index rate_limits_expires_idx on public.rate_limits (window_expires_at);

-- ---------------------------------------------------------------------------
-- Append-only guard for audit_log (blocks UPDATE even from privileged callers)
-- ---------------------------------------------------------------------------

create or replace function public.prevent_audit_log_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_log entries are immutable and cannot be updated'
    using errcode = '42501';
end;
$$;

create trigger audit_log_no_update
  before update on public.audit_log
  for each row
  execute function public.prevent_audit_log_update();

-- ---------------------------------------------------------------------------
-- Row Level Security helper functions (SECURITY DEFINER, locked search_path)
-- ---------------------------------------------------------------------------

create or replace function public.is_firm_member(target_firm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.firm_id = target_firm_id
      and m.user_id = auth.uid()
  );
$$;

create or replace function public.is_firm_owner(target_firm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.firm_id = target_firm_id
      and m.user_id = auth.uid()
      and m.role = 'owner'
  );
$$;

-- ---------------------------------------------------------------------------
-- Lock down default privileges & apply exact table grants
-- ---------------------------------------------------------------------------

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;

revoke all on table
  public.firms,
  public.memberships,
  public.staff_invites,
  public.audit_log,
  public.rate_limits
from public, anon, authenticated;

grant select, insert, update, delete on table
  public.firms,
  public.memberships,
  public.staff_invites,
  public.audit_log,
  public.rate_limits
to service_role;

-- Authenticated direct Data API access is strictly read-only on non-secret tables.
grant select on table public.firms to authenticated;
grant select on table public.memberships to authenticated;
grant select on table public.audit_log to authenticated;

revoke all on function public.prevent_audit_log_update() from public, anon, authenticated;
revoke all on function public.is_firm_member(uuid) from public, anon;
revoke all on function public.is_firm_owner(uuid) from public, anon;
grant execute on function public.is_firm_member(uuid) to authenticated, service_role;
grant execute on function public.is_firm_owner(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Enable Row Level Security & policies
-- ---------------------------------------------------------------------------

alter table public.firms enable row level security;
alter table public.memberships enable row level security;
alter table public.staff_invites enable row level security;
alter table public.audit_log enable row level security;
alter table public.rate_limits enable row level security;

create policy "firms_select_member"
  on public.firms
  for select
  to authenticated
  using (public.is_firm_member(id));

create policy "memberships_select_self_or_owner"
  on public.memberships
  for select
  to authenticated
  using (user_id = auth.uid() or public.is_firm_owner(firm_id));

create policy "audit_log_select_owner"
  on public.audit_log
  for select
  to authenticated
  using (public.is_firm_owner(firm_id));

-- ---------------------------------------------------------------------------
-- Atomic service_role-only RPCs
-- ---------------------------------------------------------------------------

create or replace function public.bootstrap_firm_for_user(
  p_user_id text,
  p_firm_name text,
  p_display_name text
)
returns table (
  firm_id uuid,
  firm_name text,
  retention_days integer,
  role text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clean_firm text := trim(coalesce(p_firm_name, ''));
  v_clean_name text := left(trim(coalesce(p_display_name, '')), 120);
  v_firm_id uuid;
  v_retention integer;
begin
  if p_user_id is null or char_length(trim(p_user_id)) = 0 then
    raise exception 'INVALID_USER_ID' using errcode = '22023';
  end if;

  if char_length(v_clean_firm) < 2 or char_length(v_clean_firm) > 120 then
    raise exception 'INVALID_FIRM_NAME' using errcode = '22023';
  end if;

  if exists (select 1 from public.memberships m where m.user_id = p_user_id) then
    raise exception 'USER_ALREADY_IN_FIRM' using errcode = '23505';
  end if;

  insert into public.firms (name)
  values (v_clean_firm)
  returning id, public.firms.retention_days into v_firm_id, v_retention;

  insert into public.memberships (firm_id, user_id, role, display_name)
  values (v_firm_id, p_user_id, 'owner', v_clean_name);

  insert into public.audit_log (firm_id, actor, action, target_id, metadata)
  values (
    v_firm_id,
    p_user_id,
    'firm.created',
    v_firm_id::text,
    jsonb_build_object('retention_days', v_retention)
  );

  return query select v_firm_id, v_clean_firm, v_retention, 'owner'::text;
end;
$$;

create or replace function public.update_firm_settings(
  p_firm_id uuid,
  p_actor_user_id text,
  p_name text,
  p_retention_days integer
)
returns table (
  id uuid,
  name text,
  retention_days integer,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clean_name text := trim(coalesce(p_name, ''));
begin
  if not exists (
    select 1
    from public.memberships m
    where m.firm_id = p_firm_id
      and m.user_id = p_actor_user_id
      and m.role = 'owner'
  ) then
    raise exception 'FORBIDDEN_OWNER_ONLY' using errcode = '42501';
  end if;

  if char_length(v_clean_name) < 2 or char_length(v_clean_name) > 120 then
    raise exception 'INVALID_FIRM_NAME' using errcode = '22023';
  end if;

  if p_retention_days < 7 or p_retention_days > 365 then
    raise exception 'INVALID_RETENTION_DAYS' using errcode = '22023';
  end if;

  return query
    update public.firms f
    set name = v_clean_name,
        retention_days = p_retention_days,
        updated_at = now()
    where f.id = p_firm_id
    returning f.id, f.name, f.retention_days, f.updated_at;

  insert into public.audit_log (firm_id, actor, action, target_id, metadata)
  values (
    p_firm_id,
    p_actor_user_id,
    'firm.updated',
    p_firm_id::text,
    jsonb_build_object('retention_days', p_retention_days)
  );
end;
$$;

create or replace function public.accept_staff_invite(
  p_token_hash text,
  p_user_id text,
  p_user_email text,
  p_display_name text
)
returns table (
  firm_id uuid,
  firm_name text,
  role text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite record;
  v_firm_name text;
  v_clean_name text := left(trim(coalesce(p_display_name, '')), 120);
begin
  if p_token_hash is null or char_length(p_token_hash) <> 64 then
    raise exception 'INVITE_INVALID' using errcode = '22023';
  end if;

  if exists (select 1 from public.memberships m where m.user_id = p_user_id) then
    raise exception 'USER_ALREADY_IN_FIRM' using errcode = '23505';
  end if;

  select i.id, i.firm_id, i.email, i.role, i.expires_at, i.accepted_at, i.revoked_at
  into v_invite
  from public.staff_invites i
  where i.token_hash = p_token_hash
  for update;

  if not found or v_invite.revoked_at is not null or v_invite.accepted_at is not null or v_invite.expires_at <= now() then
    raise exception 'INVITE_INVALID_OR_EXPIRED' using errcode = 'P0002';
  end if;

  if lower(trim(v_invite.email)) <> lower(trim(coalesce(p_user_email, ''))) then
    raise exception 'INVITE_EMAIL_MISMATCH' using errcode = '42501';
  end if;

  insert into public.memberships (firm_id, user_id, role, display_name)
  values (v_invite.firm_id, p_user_id, v_invite.role, v_clean_name);

  update public.staff_invites
  set accepted_at = now(),
      accepted_by = p_user_id
  where id = v_invite.id;

  select f.name into v_firm_name from public.firms f where f.id = v_invite.firm_id;

  insert into public.audit_log (firm_id, actor, action, target_id, metadata)
  values (
    v_invite.firm_id,
    p_user_id,
    'staff.invite_accepted',
    v_invite.id::text,
    jsonb_build_object('role', v_invite.role)
  );

  return query select v_invite.firm_id, v_firm_name, v_invite.role;
end;
$$;

create or replace function public.remove_staff_member(
  p_firm_id uuid,
  p_target_user_id text,
  p_actor_user_id text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target_role text;
begin
  if not exists (
    select 1
    from public.memberships m
    where m.firm_id = p_firm_id
      and m.user_id = p_actor_user_id
      and m.role = 'owner'
  ) then
    raise exception 'FORBIDDEN_OWNER_ONLY' using errcode = '42501';
  end if;

  if p_target_user_id = p_actor_user_id then
    raise exception 'CANNOT_REMOVE_SELF' using errcode = '22023';
  end if;

  select m.role
  into v_target_role
  from public.memberships m
  where m.firm_id = p_firm_id
    and m.user_id = p_target_user_id
  for update;

  if not found then
    return false;
  end if;

  if v_target_role = 'owner' then
    raise exception 'CANNOT_REMOVE_OWNER' using errcode = '42501';
  end if;

  delete from public.memberships m
  where m.firm_id = p_firm_id
    and m.user_id = p_target_user_id;

  insert into public.audit_log (firm_id, actor, action, target_id, metadata)
  values (
    p_firm_id,
    p_actor_user_id,
    'staff.removed',
    p_target_user_id,
    jsonb_build_object('role', v_target_role)
  );

  return true;
end;
$$;

create or replace function public.consume_rate_limit(
  p_bucket_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_expires timestamptz := v_now + make_interval(secs => p_window_seconds);
  v_count integer;
begin
  if p_limit <= 0 or p_window_seconds <= 0 or p_bucket_key is null or char_length(p_bucket_key) > 128 then
    return false;
  end if;

  -- Opportunistic cleanup of expired buckets (bounded).
  delete from public.rate_limits
  where bucket_key in (
    select bucket_key
    from public.rate_limits
    where window_expires_at <= v_now
    limit 20
  );

  insert into public.rate_limits (bucket_key, count, window_expires_at)
  values (p_bucket_key, 1, v_expires)
  on conflict (bucket_key) do update
  set count = case
        when public.rate_limits.window_expires_at <= v_now then 1
        else public.rate_limits.count + 1
      end,
      window_expires_at = case
        when public.rate_limits.window_expires_at <= v_now then v_expires
        else public.rate_limits.window_expires_at
      end
  returning count into v_count;

  return v_count <= p_limit;
end;
$$;

revoke all on function public.bootstrap_firm_for_user(text, text, text) from public, anon, authenticated;
revoke all on function public.update_firm_settings(uuid, text, text, integer) from public, anon, authenticated;
revoke all on function public.accept_staff_invite(text, text, text, text) from public, anon, authenticated;
revoke all on function public.remove_staff_member(uuid, text, text) from public, anon, authenticated;
revoke all on function public.consume_rate_limit(text, integer, integer) from public, anon, authenticated;

grant execute on function public.bootstrap_firm_for_user(text, text, text) to service_role;
grant execute on function public.update_firm_settings(uuid, text, text, integer) to service_role;
grant execute on function public.accept_staff_invite(text, text, text, text) to service_role;
grant execute on function public.remove_staff_member(uuid, text, text) to service_role;
grant execute on function public.consume_rate_limit(text, integer, integer) to service_role;
