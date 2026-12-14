-- 006_grievances_and_farmer_portal.sql
-- Grievance Redressal Portal (Farmers, Sellers, Buyers, Staff) & Farmer Portal Support

-- Optional phone lookup hash on farmers (allows mobile OTP login without exposing raw phone)
alter table public.farmers
  add column if not exists phone_lookup_hash text;

create index if not exists idx_farmers_phone_hash on public.farmers (phone_lookup_hash);

-- Short-lived server-verified OTP challenges for simplified farmer mobile/ID login
create table if not exists public.farmer_otp_challenges (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.farmers (id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.farmer_otp_challenges enable row level security;

create table if not exists public.grievances (
  id uuid primary key default gen_random_uuid(),
  grievance_code text not null unique,
  tracking_token text not null unique,
  reporter_type text not null check (reporter_type in ('farmer', 'operator', 'centre_manager', 'buyer_admin', 'other')),
  reporter_profile_id uuid references public.profiles (id) on delete set null,
  farmer_id uuid references public.farmers (id) on delete set null,
  organization_id uuid references public.organizations (id) on delete set null,
  centre_id uuid references public.procurement_centres (id) on delete set null,
  transaction_id uuid references public.procurement_transactions (id) on delete set null,
  dispute_id uuid references public.disputes (id) on delete set null,
  category text not null check (category in (
    'procurement_denial',
    'slot_queue_issue',
    'weighing_measurement',
    'payment_delay',
    'receipt_missing',
    'identity_fruits_issue',
    'equipment_calibration',
    'settlement_gateway',
    'verification_appeal',
    'staff_conduct',
    'other'
  )),
  priority text not null default 'normal' check (priority in ('normal', 'high', 'urgent')),
  subject text not null,
  description text not null,
  status text not null default 'submitted' check (status in (
    'submitted',
    'acknowledged',
    'under_investigation',
    'action_taken',
    'escalated',
    'resolved',
    'closed',
    'reopened'
  )),
  escalation_level integer not null default 1 check (escalation_level in (1, 2, 3)),
  sla_due_at timestamptz not null,
  assigned_to_profile_id uuid references public.profiles (id) on delete set null,
  atr_summary text,
  satisfaction_rating integer check (satisfaction_rating between 1 and 5),
  created_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  resolved_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.grievance_messages (
  id uuid primary key default gen_random_uuid(),
  grievance_id uuid not null references public.grievances (id) on delete cascade,
  author_profile_id uuid references public.profiles (id) on delete set null,
  author_role text not null,
  message_text text not null,
  is_internal boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.grievance_attachments (
  id uuid primary key default gen_random_uuid(),
  grievance_id uuid not null references public.grievances (id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.grievance_events (
  id uuid primary key default gen_random_uuid(),
  grievance_id uuid not null references public.grievances (id) on delete cascade,
  sequence_no integer not null check (sequence_no > 0),
  event_type text not null,
  actor_id uuid references public.profiles (id) on delete set null,
  actor_role text not null,
  payload_canonical_json text not null,
  prev_hash text not null,
  event_hash text not null,
  created_at timestamptz not null default now(),
  unique (grievance_id, sequence_no)
);

-- Enforce append-only immutability on grievance_events
create or replace function public.prevent_grievance_event_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'grievance_events is append-only and cannot be modified or deleted';
end;
$$;

drop trigger if exists trg_grievance_events_no_update on public.grievance_events;
create trigger trg_grievance_events_no_update
  before update or delete on public.grievance_events
  for each row execute function public.prevent_grievance_event_mutation();

create index if not exists idx_grievances_reporter on public.grievances (reporter_profile_id, created_at desc);
create index if not exists idx_grievances_farmer on public.grievances (farmer_id, created_at desc);
create index if not exists idx_grievances_org on public.grievances (organization_id, created_at desc);
create index if not exists idx_grievances_status on public.grievances (status, sla_due_at);
create index if not exists idx_grievances_token on public.grievances (tracking_token);
create index if not exists idx_grievance_events_seq on public.grievance_events (grievance_id, sequence_no asc);

-- RLS Policies
alter table public.grievances enable row level security;
alter table public.grievance_messages enable row level security;
alter table public.grievance_attachments enable row level security;
alter table public.grievance_events enable row level security;

-- Helper: checks if current user owns the farmer row linked to a grievance
create or replace function public.is_grievance_reporter_or_farmer(p_grievance_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.grievances g
    left join public.farmers f on f.id = g.farmer_id
    where g.id = p_grievance_id
      and (g.reporter_profile_id = auth.uid() or f.profile_id = auth.uid())
  );
$$;

-- Grievances SELECT
create policy "Scoped read on grievances"
  on public.grievances for select to authenticated
  using (
    public.is_platform_admin()
    or public.is_auditor()
    or reporter_profile_id = auth.uid()
    or exists (select 1 from public.farmers f where f.id = farmer_id and f.profile_id = auth.uid())
    or (
      organization_id is not null
      and public.user_belongs_to_org(organization_id)
      and not (category in ('staff_conduct', 'verification_appeal') and escalation_level >= 2 and public.current_user_role() = 'operator')
    )
  );

-- Grievances INSERT
create policy "Authenticated users can submit grievances"
  on public.grievances for insert to authenticated
  with check (
    reporter_profile_id = auth.uid()
    or exists (select 1 from public.farmers f where f.id = farmer_id and f.profile_id = auth.uid())
  );

-- Grievances UPDATE (triage by managers/admins, or feedback/reopen by reporter)
create policy "Managers, admins, and reporters update grievances"
  on public.grievances for update to authenticated
  using (
    public.is_platform_admin()
    or (
      organization_id is not null
      and public.user_belongs_to_org(organization_id)
      and public.current_user_role() in ('centre_manager', 'buyer_admin')
      and not (category = 'staff_conduct' and escalation_level >= 2)
    )
    or reporter_profile_id = auth.uid()
    or exists (select 1 from public.farmers f where f.id = farmer_id and f.profile_id = auth.uid())
  );

-- Grievance Messages
create policy "Scoped read on grievance_messages"
  on public.grievance_messages for select to authenticated
  using (
    public.is_platform_admin()
    or public.is_auditor()
    or (
      exists (
        select 1 from public.grievances g
        where g.id = grievance_id
          and g.organization_id is not null
          and public.user_belongs_to_org(g.organization_id)
          and public.current_user_role() in ('centre_manager', 'buyer_admin', 'operator')
      )
    )
    or (not is_internal and public.is_grievance_reporter_or_farmer(grievance_id))
  );

create policy "Authenticated participants post grievance messages"
  on public.grievance_messages for insert to authenticated
  with check (
    author_profile_id = auth.uid()
    and (
      public.is_platform_admin()
      or public.is_grievance_reporter_or_farmer(grievance_id)
      or exists (
        select 1 from public.grievances g
        where g.id = grievance_id
          and g.organization_id is not null
          and public.user_belongs_to_org(g.organization_id)
      )
    )
  );

-- Grievance Attachments
create policy "Scoped read on grievance_attachments"
  on public.grievance_attachments for select to authenticated
  using (
    public.is_platform_admin()
    or public.is_auditor()
    or public.is_grievance_reporter_or_farmer(grievance_id)
    or exists (
      select 1 from public.grievances g
      where g.id = grievance_id
        and g.organization_id is not null
        and public.user_belongs_to_org(g.organization_id)
    )
  );

create policy "Authenticated participants add grievance attachments"
  on public.grievance_attachments for insert to authenticated
  with check (uploaded_by = auth.uid());

-- Grievance Events (Append-Only)
create policy "Scoped read on grievance_events"
  on public.grievance_events for select to authenticated
  using (
    public.is_platform_admin()
    or public.is_auditor()
    or public.is_grievance_reporter_or_farmer(grievance_id)
    or exists (
      select 1 from public.grievances g
      where g.id = grievance_id
        and g.organization_id is not null
        and public.user_belongs_to_org(g.organization_id)
    )
  );

create policy "Authenticated participants insert grievance_events"
  on public.grievance_events for insert to authenticated
  with check (
    public.is_platform_admin()
    or public.is_grievance_reporter_or_farmer(grievance_id)
    or exists (
      select 1 from public.grievances g
      where g.id = grievance_id
        and g.organization_id is not null
        and public.user_belongs_to_org(g.organization_id)
    )
  );

-- Sanitized public grievance tracker RPC (exposes NO personal phone, Aadhaar, or internal notes)
create or replace function public.get_public_grievance_by_token(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_grv record;
  v_result jsonb;
begin
  select
    g.id,
    g.grievance_code,
    g.reporter_type,
    g.category,
    g.priority,
    g.subject,
    g.description,
    g.status,
    g.escalation_level,
    g.sla_due_at,
    g.atr_summary,
    g.satisfaction_rating,
    g.created_at,
    g.acknowledged_at,
    g.resolved_at,
    c.name as centre_name,
    c.name_kn as centre_name_kn,
    o.name as org_name,
    o.name_kn as org_name_kn,
    t.transaction_code
  into v_grv
  from public.grievances g
  left join public.procurement_centres c on c.id = g.centre_id
  left join public.organizations o on o.id = g.organization_id
  left join public.procurement_transactions t on t.id = g.transaction_id
  where g.tracking_token = p_token;

  if not found then
    return null;
  end if;

  select jsonb_build_object(
    'grievance', jsonb_build_object(
      'grievance_code', v_grv.grievance_code,
      'reporter_type', v_grv.reporter_type,
      'category', v_grv.category,
      'priority', v_grv.priority,
      'subject', v_grv.subject,
      'description', v_grv.description,
      'status', v_grv.status,
      'escalation_level', v_grv.escalation_level,
      'sla_due_at', v_grv.sla_due_at,
      'atr_summary', v_grv.atr_summary,
      'satisfaction_rating', v_grv.satisfaction_rating,
      'created_at', v_grv.created_at,
      'acknowledged_at', v_grv.acknowledged_at,
      'resolved_at', v_grv.resolved_at,
      'centre_name', v_grv.centre_name,
      'centre_name_kn', v_grv.centre_name_kn,
      'org_name', v_grv.org_name,
      'org_name_kn', v_grv.org_name_kn,
      'transaction_code', v_grv.transaction_code
    ),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'author_role', m.author_role,
        'message_text', m.message_text,
        'created_at', m.created_at
      ) order by m.created_at asc)
      from public.grievance_messages m
      where m.grievance_id = v_grv.id and m.is_internal = false
    ), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'sequence_no', ev.sequence_no,
        'event_type', ev.event_type,
        'actor_role', ev.actor_role,
        'payload_canonical_json', ev.payload_canonical_json,
        'prev_hash', ev.prev_hash,
        'event_hash', ev.event_hash,
        'created_at', ev.created_at
      ) order by ev.sequence_no asc)
      from public.grievance_events ev
      where ev.grievance_id = v_grv.id
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

grant execute on function public.get_public_grievance_by_token(text) to anon, authenticated;

-- Private storage bucket for grievance attachments
insert into storage.buckets (id, name, public)
values ('grievance-evidence', 'grievance-evidence', false)
on conflict (id) do nothing;
