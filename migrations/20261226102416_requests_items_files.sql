-- DocChaser M4 Migration: requests, request_items, files, pending_uploads
-- Strictly AWS Amplify Gen 3 (PostgreSQL 17).
-- Security posture:
--   * Zero grants to `anon` on all tables and RPCs.
--   * `authenticated` direct Data API access:
--       - requests: SELECT only, EXCLUDING token_hash (cannot forge status/completed_at/token_hash!)
--       - request_items: SELECT only, firm-scoped
--       - files: SELECT only, EXCLUDING s3_key (cannot insert files rows directly!)
--       - pending_uploads: NO access at all (service_role only)
--   * Composite FKs make cross-firm linking structurally impossible even for service_role.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete cascade,
  client_id uuid not null,
  title text not null check (char_length(trim(title)) between 2 and 160),
  due_date date,
  status text not null default 'pending'
    check (status in ('pending', 'partial', 'submitted', 'completed')),
  token_hash text not null unique check (char_length(token_hash) = 64),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_reminded_at timestamptz,
  completed_at timestamptz,
  created_by text references auth."user"(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint requests_id_firm_unique unique (id, firm_id),
  constraint requests_client_firm_fk
    foreign key (client_id, firm_id)
    references public.clients(id, firm_id)
    on delete restrict
);

create index requests_firm_status_due_idx
  on public.requests (firm_id, status, due_date);

create index requests_retention_completed_idx
  on public.requests (status, completed_at)
  where completed_at is not null;

create index requests_retention_expired_idx
  on public.requests (expires_at)
  where status <> 'completed';

create table public.request_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null,
  firm_id uuid not null references public.firms(id) on delete cascade,
  label_en text not null check (char_length(trim(label_en)) between 1 and 160),
  label_hi text not null check (char_length(trim(label_hi)) between 1 and 160),
  hint_en text not null default '' check (char_length(hint_en) <= 240),
  hint_hi text not null default '' check (char_length(hint_hi) <= 240),
  required boolean not null default true,
  sort_order integer not null default 0 check (sort_order >= 0),
  status text not null default 'pending'
    check (status in ('pending', 'uploaded', 'approved', 'rejected')),
  reject_reason text check (reject_reason is null or char_length(reject_reason) <= 300),
  reviewed_by text references auth."user"(id) on delete set null,
  reviewed_at timestamptz,
  constraint request_items_id_firm_unique unique (id, firm_id),
  constraint request_items_request_firm_fk
    foreign key (request_id, firm_id)
    references public.requests(id, firm_id)
    on delete cascade
);

create index request_items_request_sort_idx
  on public.request_items (request_id, sort_order);

create table public.files (
  id uuid primary key default gen_random_uuid(),
  request_item_id uuid not null,
  firm_id uuid not null references public.firms(id) on delete cascade,
  s3_key text not null unique,
  original_name text not null check (char_length(original_name) between 1 and 120),
  mime text not null check (mime in ('application/pdf', 'image/jpeg', 'image/png')),
  size bigint not null check (size > 0 and size <= 10485760),
  uploaded_by_role text not null default 'client' check (uploaded_by_role in ('client', 'staff')),
  uploaded_at timestamptz not null default now(),
  deleted_at timestamptz,
  -- Tracks physical S3 object removal (distinguishes soft-deleted vs S3-purged for M6 auto-delete).
  purged_at timestamptz,
  constraint files_item_firm_fk
    foreign key (request_item_id, firm_id)
    references public.request_items(id, firm_id)
    on delete cascade
);

create index files_item_active_idx
  on public.files (request_item_id, uploaded_at desc)
  where deleted_at is null;

create index files_unpurged_idx
  on public.files (firm_id, deleted_at)
  where purged_at is null;

create table public.pending_uploads (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete cascade,
  request_id uuid not null,
  request_item_id uuid not null,
  s3_temp_key text not null unique,
  original_name text not null check (char_length(original_name) between 1 and 120),
  declared_mime text not null check (declared_mime in ('application/pdf', 'image/jpeg', 'image/png')),
  declared_size bigint not null check (declared_size > 0 and declared_size <= 10485760),
  uploaded_by_role text not null check (uploaded_by_role in ('client', 'staff')),
  expires_at timestamptz not null,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint pending_uploads_request_firm_fk
    foreign key (request_id, firm_id)
    references public.requests(id, firm_id)
    on delete cascade,
  constraint pending_uploads_item_firm_fk
    foreign key (request_item_id, firm_id)
    references public.request_items(id, firm_id)
    on delete cascade
);

-- ---------------------------------------------------------------------------
-- Grants & Row Level Security
-- ---------------------------------------------------------------------------

revoke all on table
  public.requests,
  public.request_items,
  public.files,
  public.pending_uploads
from public, anon, authenticated;

grant select, insert, update, delete on table
  public.requests,
  public.request_items,
  public.files,
  public.pending_uploads
to service_role;

-- Column-level SELECT only: never expose token_hash or s3_key via Data API.
grant select (
  id,
  firm_id,
  client_id,
  title,
  due_date,
  status,
  expires_at,
  revoked_at,
  last_reminded_at,
  completed_at,
  created_by,
  created_at,
  updated_at
) on table public.requests to authenticated;

grant select on table public.request_items to authenticated;

grant select (
  id,
  request_item_id,
  firm_id,
  original_name,
  mime,
  size,
  uploaded_by_role,
  uploaded_at,
  deleted_at
) on table public.files to authenticated;

alter table public.requests enable row level security;
alter table public.request_items enable row level security;
alter table public.files enable row level security;
alter table public.pending_uploads enable row level security;

create policy "requests_select_member"
  on public.requests
  for select
  to authenticated
  using (public.is_firm_member(firm_id));

create policy "request_items_select_member"
  on public.request_items
  for select
  to authenticated
  using (public.is_firm_member(firm_id));

create policy "files_select_member"
  on public.files
  for select
  to authenticated
  using (public.is_firm_member(firm_id));

-- ---------------------------------------------------------------------------
-- Atomic service_role-only RPCs
-- ---------------------------------------------------------------------------

create or replace function public.recompute_request_status(
  p_request_id uuid,
  p_firm_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req_count integer;
  v_req_approved integer;
  v_req_submitted integer;
  v_any_activity boolean;
  v_new_status text;
  v_current_completed timestamptz;
begin
  select
    count(*) filter (where required),
    count(*) filter (where required and status = 'approved'),
    count(*) filter (where required and status in ('uploaded', 'approved')),
    coalesce(bool_or(status in ('uploaded', 'approved', 'rejected')), false)
  into v_req_count, v_req_approved, v_req_submitted, v_any_activity
  from public.request_items
  where request_id = p_request_id
    and firm_id = p_firm_id;

  if v_req_count > 0 and v_req_approved = v_req_count then
    v_new_status := 'completed';
  elsif v_req_count > 0 and v_req_submitted = v_req_count then
    v_new_status := 'submitted';
  elsif v_any_activity then
    v_new_status := 'partial';
  else
    v_new_status := 'pending';
  end if;

  select completed_at into v_current_completed
  from public.requests
  where id = p_request_id and firm_id = p_firm_id;

  update public.requests
  set status = v_new_status,
      completed_at = case
        when v_new_status = 'completed' then coalesce(v_current_completed, now())
        else null
      end,
      updated_at = now()
  where id = p_request_id
    and firm_id = p_firm_id;

  return v_new_status;
end;
$$;

create or replace function public.create_request_with_items(
  p_firm_id uuid,
  p_client_id uuid,
  p_actor_user_id text,
  p_title text,
  p_due_date date,
  p_token_hash text,
  p_expires_at timestamptz,
  p_items jsonb
)
returns table (
  request_id uuid,
  status text,
  expires_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clean_title text := trim(coalesce(p_title, ''));
  v_count integer;
  v_req_count integer;
  v_request_id uuid;
begin
  if not exists (
    select 1 from public.memberships m
    where m.firm_id = p_firm_id and m.user_id = p_actor_user_id
  ) then
    raise exception 'FORBIDDEN_NOT_MEMBER' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.clients c
    where c.id = p_client_id and c.firm_id = p_firm_id
  ) then
    raise exception 'CLIENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if char_length(v_clean_title) < 2 or char_length(v_clean_title) > 160 then
    raise exception 'INVALID_TITLE' using errcode = '22023';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'INVALID_ITEMS' using errcode = '22023';
  end if;

  v_count := jsonb_array_length(p_items);
  if v_count < 1 or v_count > 50 then
    raise exception 'INVALID_ITEMS_COUNT' using errcode = '22023';
  end if;

  select count(*) into v_req_count
  from jsonb_array_elements(p_items) as arr(elem)
  where coalesce((elem->>'required')::boolean, true) = true;

  if v_req_count < 1 then
    raise exception 'AT_LEAST_ONE_REQUIRED_ITEM' using errcode = '22023';
  end if;

  insert into public.requests (
    firm_id,
    client_id,
    title,
    due_date,
    status,
    token_hash,
    expires_at,
    created_by
  )
  values (
    p_firm_id,
    p_client_id,
    v_clean_title,
    p_due_date,
    'pending',
    p_token_hash,
    p_expires_at,
    p_actor_user_id
  )
  returning id into v_request_id;

  insert into public.request_items (
    request_id,
    firm_id,
    label_en,
    label_hi,
    hint_en,
    hint_hi,
    required,
    sort_order
  )
  select
    v_request_id,
    p_firm_id,
    trim(elem->>'label_en'),
    trim(elem->>'label_hi'),
    left(trim(coalesce(elem->>'hint_en', '')), 240),
    left(trim(coalesce(elem->>'hint_hi', '')), 240),
    coalesce((elem->>'required')::boolean, true),
    (ordinality - 1)::integer
  from jsonb_array_elements(p_items) with ordinality as arr(elem, ordinality);

  insert into public.audit_log (firm_id, actor, action, target_id, metadata)
  values (
    p_firm_id,
    p_actor_user_id,
    'request.created',
    v_request_id::text,
    jsonb_build_object('item_count', v_count, 'required_count', v_req_count)
  );

  return query select v_request_id, 'pending'::text, p_expires_at;
end;
$$;

create or replace function public.finalize_verified_upload(
  p_pending_upload_id uuid,
  p_file_id uuid,
  p_s3_key text,
  p_verified_mime text,
  p_verified_size bigint,
  p_actor text default 'client'
)
returns table (
  file_id uuid,
  item_status text,
  request_status text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pending record;
  v_item record;
  v_req_status text;
begin
  select * into v_pending
  from public.pending_uploads
  where id = p_pending_upload_id
  for update;

  if not found or v_pending.confirmed_at is not null then
    raise exception 'PENDING_UPLOAD_INVALID' using errcode = 'P0002';
  end if;

  select * into v_item
  from public.request_items
  where id = v_pending.request_item_id
    and request_id = v_pending.request_id
    and firm_id = v_pending.firm_id
  for update;

  if not found then
    raise exception 'ITEM_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- Decision #6: when re-uploading onto a rejected item, soft-delete previous files
  -- on that item (physical S3 objects are purged at retention in M6).
  if v_item.status = 'rejected' then
    update public.files
    set deleted_at = now()
    where request_item_id = v_item.id
      and firm_id = v_item.firm_id
      and deleted_at is null;
  end if;

  insert into public.files (
    id,
    request_item_id,
    firm_id,
    s3_key,
    original_name,
    mime,
    size,
    uploaded_by_role
  )
  values (
    p_file_id,
    v_item.id,
    v_item.firm_id,
    p_s3_key,
    v_pending.original_name,
    p_verified_mime,
    p_verified_size,
    v_pending.uploaded_by_role
  );

  update public.request_items
  set status = case
        when status = 'approved' then 'approved'
        else 'uploaded'
      end,
      reject_reason = case
        when status = 'rejected' then null
        else reject_reason
      end,
      reviewed_by = case
        when status = 'rejected' then null
        else reviewed_by
      end,
      reviewed_at = case
        when status = 'rejected' then null
        else reviewed_at
      end
  where id = v_item.id
    and firm_id = v_item.firm_id;

  update public.pending_uploads
  set confirmed_at = now()
  where id = v_pending.id;

  v_req_status := public.recompute_request_status(v_item.request_id, v_item.firm_id);

  insert into public.audit_log (firm_id, actor, action, target_id, metadata)
  values (
    v_item.firm_id,
    left(coalesce(nullif(trim(p_actor), ''), 'client'), 128),
    'file.uploaded',
    p_file_id::text,
    jsonb_build_object(
      'mime', p_verified_mime,
      'size', p_verified_size,
      'by_role', v_pending.uploaded_by_role
    )
  );

  return query
    select
      p_file_id,
      (select ri.status from public.request_items ri where ri.id = v_item.id),
      v_req_status;
end;
$$;

create or replace function public.rotate_request_token(
  p_request_id uuid,
  p_firm_id uuid,
  p_actor_user_id text,
  p_new_token_hash text,
  p_new_expires_at timestamptz,
  p_is_reminder boolean default false
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.memberships m
    where m.firm_id = p_firm_id and m.user_id = p_actor_user_id
  ) then
    raise exception 'FORBIDDEN_NOT_MEMBER' using errcode = '42501';
  end if;

  update public.requests r
  set token_hash = p_new_token_hash,
      expires_at = p_new_expires_at,
      revoked_at = null,
      last_reminded_at = case when p_is_reminder then now() else r.last_reminded_at end,
      updated_at = now()
  where r.id = p_request_id
    and r.firm_id = p_firm_id;

  if not found then
    raise exception 'REQUEST_NOT_FOUND' using errcode = 'P0002';
  end if;

  insert into public.audit_log (firm_id, actor, action, target_id, metadata)
  values (
    p_firm_id,
    p_actor_user_id,
    case when p_is_reminder then 'request.reminded' else 'token.regenerated' end,
    p_request_id::text,
    '{}'::jsonb
  );

  return p_new_expires_at;
end;
$$;

create or replace function public.revoke_request_token(
  p_request_id uuid,
  p_firm_id uuid,
  p_actor_user_id text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.memberships m
    where m.firm_id = p_firm_id and m.user_id = p_actor_user_id
  ) then
    raise exception 'FORBIDDEN_NOT_MEMBER' using errcode = '42501';
  end if;

  update public.requests r
  set revoked_at = now(),
      updated_at = now()
  where r.id = p_request_id
    and r.firm_id = p_firm_id;

  if not found then
    return false;
  end if;

  insert into public.audit_log (firm_id, actor, action, target_id, metadata)
  values (
    p_firm_id,
    p_actor_user_id,
    'token.revoked',
    p_request_id::text,
    '{}'::jsonb
  );

  return true;
end;
$$;

revoke all on function public.recompute_request_status(uuid, uuid) from public, anon, authenticated;
revoke all on function public.create_request_with_items(uuid, uuid, text, text, date, text, timestamptz, jsonb) from public, anon, authenticated;
revoke all on function public.finalize_verified_upload(uuid, uuid, text, text, bigint, text) from public, anon, authenticated;
revoke all on function public.rotate_request_token(uuid, uuid, text, text, timestamptz, boolean) from public, anon, authenticated;
revoke all on function public.revoke_request_token(uuid, uuid, text) from public, anon, authenticated;

grant execute on function public.recompute_request_status(uuid, uuid) to service_role;
grant execute on function public.create_request_with_items(uuid, uuid, text, text, date, text, timestamptz, jsonb) to service_role;
grant execute on function public.finalize_verified_upload(uuid, uuid, text, text, bigint, text) to service_role;
grant execute on function public.rotate_request_token(uuid, uuid, text, text, timestamptz, boolean) to service_role;
grant execute on function public.revoke_request_token(uuid, uuid, text) to service_role;
