-- DocChaser M3 Migration: clients, templates, template_items + default ITR/GST seeding
-- Strictly AWS Amplify Gen 3 (PostgreSQL 17).
-- Security posture:
--   * Zero grants to `anon` on all tables and functions.
--   * `authenticated` direct Data API access is SELECT-only scoped to caller's firm.
--   * Composite FK `(template_id, firm_id)` makes cross-firm item linking impossible at DB layer.
--   * All mutations run via server Route Handlers using `service_role` + audit_log.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  phone text not null check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  notes text not null default '' check (char_length(notes) <= 500),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clients_id_firm_unique unique (id, firm_id)
);

create index clients_firm_archived_name_idx
  on public.clients (firm_id, archived_at, name);

create table public.templates (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint templates_id_firm_unique unique (id, firm_id)
);

create index templates_firm_name_idx on public.templates (firm_id, name);

create table public.template_items (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null,
  firm_id uuid not null references public.firms(id) on delete cascade,
  label_en text not null check (char_length(trim(label_en)) between 1 and 160),
  label_hi text not null check (char_length(trim(label_hi)) between 1 and 160),
  hint_en text not null default '' check (char_length(hint_en) <= 240),
  hint_hi text not null default '' check (char_length(hint_hi) <= 240),
  required boolean not null default true,
  sort_order integer not null default 0 check (sort_order >= 0),
  constraint template_items_template_firm_fk
    foreign key (template_id, firm_id)
    references public.templates(id, firm_id)
    on delete cascade
);

create index template_items_template_sort_idx
  on public.template_items (template_id, sort_order);

-- ---------------------------------------------------------------------------
-- Grants & Row Level Security
-- ---------------------------------------------------------------------------

revoke all on table
  public.clients,
  public.templates,
  public.template_items
from public, anon, authenticated;

grant select, insert, update, delete on table
  public.clients,
  public.templates,
  public.template_items
to service_role;

-- Read-only direct Data API access strictly scoped to the caller's firm.
grant select on table
  public.clients,
  public.templates,
  public.template_items
to authenticated;

alter table public.clients enable row level security;
alter table public.templates enable row level security;
alter table public.template_items enable row level security;

create policy "clients_select_member"
  on public.clients
  for select
  to authenticated
  using (public.is_firm_member(firm_id));

create policy "templates_select_member"
  on public.templates
  for select
  to authenticated
  using (public.is_firm_member(firm_id));

create policy "template_items_select_member"
  on public.template_items
  for select
  to authenticated
  using (public.is_firm_member(firm_id));

-- ---------------------------------------------------------------------------
-- Default ITR & GST template cloning RPC (idempotent, service_role only)
-- ---------------------------------------------------------------------------

create or replace function public.seed_default_templates_for_firm(
  p_firm_id uuid,
  p_actor_user_id text default 'system'
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_itr_id uuid;
  v_gst_id uuid;
begin
  if exists (select 1 from public.templates t where t.firm_id = p_firm_id) then
    return 0;
  end if;

  insert into public.templates (firm_id, name)
  values (p_firm_id, 'ITR — Salaried')
  returning id into v_itr_id;

  insert into public.template_items (template_id, firm_id, label_en, label_hi, hint_en, hint_hi, required, sort_order)
  values
    (v_itr_id, p_firm_id, 'Form 16 (Part A & B)', 'फॉर्म 16 (भाग A और B)', 'Upload from all employers for the FY', 'वित्तीय वर्ष के सभी नियोक्ताओं से प्राप्त फॉर्म 16 अपलोड करें', true, 0),
    (v_itr_id, p_firm_id, 'PAN Card', 'पैन कार्ड', 'Clear front photo or PDF', 'सामने की साफ फोटो या PDF', true, 1),
    (v_itr_id, p_firm_id, 'Masked Aadhaar Card', 'मास्क्ड आधार कार्ड', 'Only if needed; mask first 8 digits before uploading', 'केवल आवश्यक होने पर; अपलोड से पहले पहले 8 अंक छुपाएं', false, 2),
    (v_itr_id, p_firm_id, 'Bank Statement (Full FY)', 'बैंक स्टेटमेंट (पूरे वित्तीय वर्ष का)', 'All active savings accounts', 'सभी सक्रिय बचत खातों का स्टेटमेंट', true, 3),
    (v_itr_id, p_firm_id, 'Form 26AS / AIS Summary', 'फॉर्म 26AS / AIS सारांश', 'PDF export from Income Tax portal', 'आयकर पोर्टल से डाउनलोड की गई PDF', false, 4),
    (v_itr_id, p_firm_id, 'Interest Certificates (FD / RD / Savings)', 'ब्याज प्रमाणपत्र (FD / RD / बचत)', 'If total interest exceeds ₹10,000', 'यदि कुल ब्याज ₹10,000 से अधिक हो', false, 5),
    (v_itr_id, p_firm_id, 'Tax-Saving Proofs (80C / 80D / Home Loan)', 'टैक्स बचत प्रमाण (80C / 80D / होम लोन)', 'LIC, PPF, ELSS, health insurance, loan interest', 'LIC, PPF, ELSS, स्वास्थ्य बीमा, होम लोन ब्याज', false, 6),
    (v_itr_id, p_firm_id, 'Capital Gains Statement', 'कैपिटल गेन स्टेटमेंट', 'Stocks, mutual funds, or property sold during FY', 'वित्तीय वर्ष में बेचे गए शेयर, म्यूचुअल फंड या संपत्ति', false, 7);

  insert into public.templates (firm_id, name)
  values (p_firm_id, 'GST — Monthly / Quarterly Return (GSTR-1 / 3B)')
  returning id into v_gst_id;

  insert into public.template_items (template_id, firm_id, label_en, label_hi, hint_en, hint_hi, required, sort_order)
  values
    (v_gst_id, p_firm_id, 'Sales Invoices (B2B & B2C)', 'बिक्री बिल (B2B और B2C)', 'PDF/photo or summary export for the period', 'इस अवधि के PDF/फोटो या सारांश बिल', true, 0),
    (v_gst_id, p_firm_id, 'Purchase Invoices (for ITC)', 'खरीद बिल (ITC के लिए)', 'Ensure supplier GSTIN is clearly visible', 'सुनिश्चित करें कि सप्लायर का GSTIN साफ दिखाई दे', true, 1),
    (v_gst_id, p_firm_id, 'Credit & Debit Notes', 'क्रेडिट और डेबिट नोट', 'If issued or received in this period', 'यदि इस अवधि में जारी या प्राप्त हुए हों', false, 2),
    (v_gst_id, p_firm_id, 'Bank Statement for the Period', 'इस अवधि का बैंक स्टेटमेंट', 'Current account used for business', 'व्यवसाय के लिए उपयोग किया जाने वाला चालू खाता', true, 3),
    (v_gst_id, p_firm_id, 'Previous Period GST Return / Challan', 'पिछली अवधि का GST रिटर्न / चालान', 'Helpful if filing with a new consultant', 'नए कंसल्टेंट के साथ फाइलिंग में सहायक', false, 4),
    (v_gst_id, p_firm_id, 'RCM / Expense Bills (Rent, Freight, etc.)', 'RCM / खर्च के बिल (किराया, भाड़ा आदि)', 'Unregistered vendor expenses if applicable', 'लागू होने पर अपंजीकृत वेंडर के खर्च के बिल', false, 5);

  insert into public.audit_log (firm_id, actor, action, target_id, metadata)
  values (
    p_firm_id,
    left(coalesce(nullif(trim(p_actor_user_id), ''), 'system'), 128),
    'templates.defaults_seeded',
    p_firm_id::text,
    jsonb_build_object('count', 2)
  );

  return 2;
end;
$$;

-- ---------------------------------------------------------------------------
-- Atomic template creation/replacement RPC (service_role only)
-- ---------------------------------------------------------------------------

create or replace function public.replace_template_items(
  p_template_id uuid,
  p_firm_id uuid,
  p_actor_user_id text,
  p_name text,
  p_items jsonb
)
returns table (
  id uuid,
  name text,
  updated_at timestamptz,
  item_count integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clean_name text := trim(coalesce(p_name, ''));
  v_count integer;
begin
  if not exists (
    select 1
    from public.memberships m
    where m.firm_id = p_firm_id
      and m.user_id = p_actor_user_id
  ) then
    raise exception 'FORBIDDEN_NOT_MEMBER' using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.templates t
    where t.id = p_template_id
      and t.firm_id = p_firm_id
  ) then
    raise exception 'TEMPLATE_NOT_FOUND' using errcode = 'P0002';
  end if;

  if char_length(v_clean_name) < 2 or char_length(v_clean_name) > 120 then
    raise exception 'INVALID_TEMPLATE_NAME' using errcode = '22023';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'INVALID_TEMPLATE_ITEMS' using errcode = '22023';
  end if;

  v_count := jsonb_array_length(p_items);
  if v_count < 1 or v_count > 50 then
    raise exception 'INVALID_TEMPLATE_ITEMS_COUNT' using errcode = '22023';
  end if;

  update public.templates t
  set name = v_clean_name,
      updated_at = now()
  where t.id = p_template_id
    and t.firm_id = p_firm_id;

  delete from public.template_items ti
  where ti.template_id = p_template_id
    and ti.firm_id = p_firm_id;

  insert into public.template_items (
    template_id,
    firm_id,
    label_en,
    label_hi,
    hint_en,
    hint_hi,
    required,
    sort_order
  )
  select
    p_template_id,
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
    'template.updated',
    p_template_id::text,
    jsonb_build_object('item_count', v_count)
  );

  return query
    select t.id, t.name, t.updated_at, v_count
    from public.templates t
    where t.id = p_template_id
      and t.firm_id = p_firm_id;
end;
$$;

-- Update bootstrap_firm_for_user so every new firm receives ITR & GST defaults atomically.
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

  perform public.seed_default_templates_for_firm(v_firm_id, p_user_id);

  return query select v_firm_id, v_clean_firm, v_retention, 'owner'::text;
end;
$$;

revoke all on function public.seed_default_templates_for_firm(uuid, text) from public, anon, authenticated;
revoke all on function public.replace_template_items(uuid, uuid, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.bootstrap_firm_for_user(text, text, text) from public, anon, authenticated;

grant execute on function public.seed_default_templates_for_firm(uuid, text) to service_role;
grant execute on function public.replace_template_items(uuid, uuid, text, text, jsonb) to service_role;
grant execute on function public.bootstrap_firm_for_user(text, text, text) to service_role;

-- Backfill any firms created before M3 (idempotent).
do $$
declare
  v_firm record;
begin
  for v_firm in select id from public.firms loop
    perform public.seed_default_templates_for_firm(v_firm.id, 'system:m3-backfill');
  end loop;
end;
$$;
