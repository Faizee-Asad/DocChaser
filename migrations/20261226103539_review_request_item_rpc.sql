-- DocChaser M5 Migration: atomic review_request_item RPC (service_role only)

create or replace function public.review_request_item(
  p_firm_id uuid,
  p_request_id uuid,
  p_item_id uuid,
  p_actor_user_id text,
  p_decision text,
  p_reject_reason text default null
)
returns table (
  item_status text,
  reject_reason text,
  request_status text,
  completed_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clean_reason text := nullif(trim(coalesce(p_reject_reason, '')), '');
  v_new_req_status text;
  v_completed_at timestamptz;
begin
  if not exists (
    select 1 from public.memberships m
    where m.firm_id = p_firm_id and m.user_id = p_actor_user_id
  ) then
    raise exception 'FORBIDDEN_NOT_MEMBER' using errcode = '42501';
  end if;

  if p_decision not in ('approved', 'rejected') then
    raise exception 'INVALID_DECISION' using errcode = '22023';
  end if;

  if p_decision = 'rejected' and (v_clean_reason is null or char_length(v_clean_reason) < 3 or char_length(v_clean_reason) > 300) then
    raise exception 'REJECT_REASON_REQUIRED' using errcode = '22023';
  end if;

  update public.request_items ri
  set status = p_decision,
      reject_reason = case when p_decision = 'rejected' then v_clean_reason else null end,
      reviewed_by = p_actor_user_id,
      reviewed_at = now()
  where ri.id = p_item_id
    and ri.request_id = p_request_id
    and ri.firm_id = p_firm_id;

  if not found then
    raise exception 'ITEM_NOT_FOUND' using errcode = 'P0002';
  end if;

  v_new_req_status := public.recompute_request_status(p_request_id, p_firm_id);

  select r.completed_at into v_completed_at
  from public.requests r
  where r.id = p_request_id and r.firm_id = p_firm_id;

  insert into public.audit_log (firm_id, actor, action, target_id, metadata)
  values (
    p_firm_id,
    p_actor_user_id,
    case when p_decision = 'approved' then 'item.approved' else 'item.rejected' end,
    p_item_id::text,
    jsonb_build_object('request_status', v_new_req_status)
  );

  return query
    select
      p_decision,
      case when p_decision = 'rejected' then v_clean_reason else null end,
      v_new_req_status,
      v_completed_at;
end;
$$;

revoke all on function public.review_request_item(uuid, uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.review_request_item(uuid, uuid, uuid, text, text, text) to service_role;
