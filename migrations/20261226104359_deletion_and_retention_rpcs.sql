-- DocChaser M6 Migration: manual deletion & scheduled retention purge RPCs
-- Strictly AWS Amplify Gen 3 (PostgreSQL 17). All RPCs are service_role only.
-- Decision #5:
--   * Completed requests: purge S3 objects after retention_days from completed_at.
--   * Never-completed requests: purge S3 objects after retention_days from expires_at.
--   * Keep request and audit_log rows; set files.deleted_at & files.purged_at.
-- Decision #6:
--   * Soft-deleted rejected files share the same retention purge window.

create or replace function public.mark_file_deleted_and_purged(
  p_firm_id uuid,
  p_request_id uuid,
  p_file_id uuid,
  p_actor_user_id text
)
returns table (
  item_id uuid,
  item_status text,
  request_status text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item_id uuid;
  v_remaining integer;
  v_new_item_status text;
  v_new_req_status text;
begin
  if not exists (
    select 1 from public.memberships m
    where m.firm_id = p_firm_id and m.user_id = p_actor_user_id
  ) then
    raise exception 'FORBIDDEN_NOT_MEMBER' using errcode = '42501';
  end if;

  select f.request_item_id into v_item_id
  from public.files f
  join public.request_items ri on ri.id = f.request_item_id and ri.firm_id = f.firm_id
  where f.id = p_file_id
    and f.firm_id = p_firm_id
    and ri.request_id = p_request_id
  for update of f;

  if not found then
    raise exception 'FILE_NOT_FOUND' using errcode = 'P0002';
  end if;

  update public.files
  set deleted_at = coalesce(deleted_at, now()),
      purged_at = coalesce(purged_at, now())
  where id = p_file_id
    and firm_id = p_firm_id;

  select count(*) into v_remaining
  from public.files
  where request_item_id = v_item_id
    and firm_id = p_firm_id
    and deleted_at is null;

  if v_remaining = 0 then
    update public.request_items
    set status = 'pending',
        reject_reason = null,
        reviewed_by = null,
        reviewed_at = null
    where id = v_item_id
      and firm_id = p_firm_id;
    v_new_item_status := 'pending';
  else
    select ri.status into v_new_item_status
    from public.request_items ri
    where ri.id = v_item_id and ri.firm_id = p_firm_id;
  end if;

  v_new_req_status := public.recompute_request_status(p_request_id, p_firm_id);

  insert into public.audit_log (firm_id, actor, action, target_id, metadata)
  values (
    p_firm_id,
    p_actor_user_id,
    'file.deleted',
    p_file_id::text,
    jsonb_build_object('request_status', v_new_req_status)
  );

  return query select v_item_id, v_new_item_status, v_new_req_status;
end;
$$;

create or replace function public.list_files_due_for_purge(
  p_batch_limit integer default 100
)
returns table (
  file_id uuid,
  firm_id uuid,
  s3_key text
)
language sql
stable
security definer
set search_path = ''
as $$
  select f.id, f.firm_id, f.s3_key
  from public.files f
  join public.request_items ri on ri.id = f.request_item_id and ri.firm_id = f.firm_id
  join public.requests r on r.id = ri.request_id and r.firm_id = ri.firm_id
  join public.firms fm on fm.id = r.firm_id
  where f.purged_at is null
    and (
      (
        r.status = 'completed'
        and r.completed_at is not null
        and r.completed_at <= now() - make_interval(days => fm.retention_days)
      )
      or (
        r.status <> 'completed'
        and r.expires_at <= now() - make_interval(days => fm.retention_days)
      )
    )
  order by f.uploaded_at asc
  limit greatest(1, least(coalesce(p_batch_limit, 100), 500));
$$;

create or replace function public.mark_files_purged(
  p_file_ids uuid[],
  p_actor text default 'system:auto-delete'
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_updated integer := 0;
  v_firm record;
begin
  if p_file_ids is null or array_length(p_file_ids, 1) is null then
    return 0;
  end if;

  for v_firm in
    with purged as (
      update public.files
      set deleted_at = coalesce(deleted_at, now()),
          purged_at = now()
      where id = any(p_file_ids)
        and purged_at is null
      returning id, firm_id
    )
    select firm_id, count(*)::integer as cnt
    from purged
    group by firm_id
  loop
    v_updated := v_updated + v_firm.cnt;
    insert into public.audit_log (firm_id, actor, action, target_id, metadata)
    values (
      v_firm.firm_id,
      left(coalesce(nullif(trim(p_actor), ''), 'system:auto-delete'), 128),
      'files.auto_purged',
      v_firm.firm_id::text,
      jsonb_build_object('count', v_firm.cnt)
    );
  end loop;

  return v_updated;
end;
$$;

create or replace function public.mark_request_files_purged_by_owner(
  p_firm_id uuid,
  p_request_id uuid,
  p_actor_user_id text,
  p_purged_count integer
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_updated integer;
begin
  if not exists (
    select 1 from public.memberships m
    where m.firm_id = p_firm_id
      and m.user_id = p_actor_user_id
      and m.role = 'owner'
  ) then
    raise exception 'FORBIDDEN_OWNER_ONLY' using errcode = '42501';
  end if;

  update public.requests
  set revoked_at = coalesce(revoked_at, now()),
      updated_at = now()
  where id = p_request_id
    and firm_id = p_firm_id;

  if not found then
    raise exception 'REQUEST_NOT_FOUND' using errcode = 'P0002';
  end if;

  with updated as (
    update public.files f
    set deleted_at = coalesce(f.deleted_at, now()),
        purged_at = coalesce(f.purged_at, now())
    from public.request_items ri
    where f.request_item_id = ri.id
      and ri.request_id = p_request_id
      and ri.firm_id = p_firm_id
      and f.purged_at is null
    returning f.id
  )
  select count(*)::integer into v_updated from updated;

  insert into public.audit_log (firm_id, actor, action, target_id, metadata)
  values (
    p_firm_id,
    p_actor_user_id,
    'request.files_purged',
    p_request_id::text,
    jsonb_build_object('count', coalesce(p_purged_count, v_updated))
  );

  return v_updated;
end;
$$;

revoke all on function public.mark_file_deleted_and_purged(uuid, uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.list_files_due_for_purge(integer) from public, anon, authenticated;
revoke all on function public.mark_files_purged(uuid[], text) from public, anon, authenticated;
revoke all on function public.mark_request_files_purged_by_owner(uuid, uuid, text, integer) from public, anon, authenticated;

grant execute on function public.mark_file_deleted_and_purged(uuid, uuid, uuid, text) to service_role;
grant execute on function public.list_files_due_for_purge(integer) to service_role;
grant execute on function public.mark_files_purged(uuid[], text) to service_role;
grant execute on function public.mark_request_files_purged_by_owner(uuid, uuid, text, integer) to service_role;
