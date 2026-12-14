-- 003_transactions_audit.sql
-- Procurement Transactions, Measurements, Deductions, Acknowledgements, and Append-Only Hash-Chained Events

do $$ begin
  create type public.measurement_provenance as enum (
    'DEVICE',
    'OPERATOR',
    'EXTERNAL',
    'ADJUSTMENT'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.transaction_status as enum (
    'initiated',
    'weighed',
    'assessed',
    'calculated',
    'acknowledged',
    'disputed',
    'finalized'
  );
exception when duplicate_object then null; end $$;

create table if not exists public.procurement_transactions (
  id uuid primary key default gen_random_uuid(),
  transaction_code text not null unique,
  -- Opaque, unguessable token used by /verify/[token] (never expose internal UUIDs)
  verification_token text not null unique,
  farmer_id uuid not null references public.farmers (id) on delete restrict,
  organization_id uuid not null references public.organizations (id) on delete restrict,
  centre_id uuid not null references public.procurement_centres (id) on delete restrict,
  operator_id uuid references public.profiles (id) on delete set null,
  crop_id uuid not null references public.crops (id) on delete restrict,
  variety_id uuid references public.crop_varieties (id) on delete set null,
  -- Exact policy version pinned at calculation time; policy updates never alter past transactions
  policy_version_id uuid not null references public.policy_versions (id) on delete restrict,
  status public.transaction_status not null default 'initiated',
  -- Financial totals in integer paise
  gross_value_paise bigint not null default 0 check (gross_value_paise >= 0),
  total_deductions_paise bigint not null default 0 check (total_deductions_paise >= 0),
  total_bonuses_paise bigint not null default 0 check (total_bonuses_paise >= 0),
  net_payable_paise bigint not null default 0 check (net_payable_paise >= 0),
  requires_reacknowledgement boolean not null default false,
  is_demo_scenario boolean not null default false,
  demo_scenario_label text,
  created_at timestamptz not null default now(),
  finalized_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.weight_measurements (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.procurement_transactions (id) on delete cascade,
  gross_kg numeric(12, 3) not null check (gross_kg > 0),
  tare_kg numeric(12, 3) not null check (tare_kg >= 0),
  net_kg numeric(12, 3) not null check (net_kg > 0),
  accepted_kg numeric(12, 3) not null check (accepted_kg > 0),
  provenance public.measurement_provenance not null default 'OPERATOR',
  device_id uuid references public.centre_devices (id),
  recorded_by uuid references public.profiles (id),
  adjustment_reason text,
  is_active boolean not null default true,
  supersedes_id uuid references public.weight_measurements (id),
  recorded_at timestamptz not null default now()
);

create table if not exists public.quality_assessments (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.procurement_transactions (id) on delete cascade,
  parameter_code text not null,
  parameter_name_en text not null,
  parameter_name_kn text not null,
  measured_value numeric(10, 3) not null,
  unit text not null,
  threshold_value numeric(10, 3) not null,
  provenance public.measurement_provenance not null default 'OPERATOR',
  device_id uuid references public.centre_devices (id),
  recorded_by uuid references public.profiles (id),
  evidence_path text,
  adjustment_reason text,
  is_active boolean not null default true,
  supersedes_id uuid references public.quality_assessments (id),
  recorded_at timestamptz not null default now()
);

create table if not exists public.transaction_deductions (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.procurement_transactions (id) on delete cascade,
  rule_code text not null,
  entry_kind text not null default 'deduction' check (entry_kind in ('deduction', 'bonus')),
  deduction_type text not null,
  label_en text not null,
  label_kn text not null,
  reason_en text not null,
  reason_kn text not null,
  amount_paise bigint not null check (amount_paise >= 0),
  calculation_basis text not null,
  policy_version_id uuid not null references public.policy_versions (id),
  override_approved_by uuid references public.profiles (id),
  override_reason text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.farmer_acknowledgements (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.procurement_transactions (id) on delete cascade,
  transaction_snapshot_hash text not null,
  method text not null check (method in ('SIMULATED_OTP', 'EXPLICIT_CONFIRM', 'QR_ACK', 'ASSISTED')),
  acknowledged_by_label text not null,
  is_simulated boolean not null default true,
  notes text,
  acknowledged_at timestamptz not null default now()
);

create table if not exists public.transaction_events (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.procurement_transactions (id) on delete cascade,
  sequence_no integer not null check (sequence_no > 0),
  event_type text not null,
  actor_id uuid references public.profiles (id),
  actor_role text not null,
  payload_canonical_json text not null,
  prev_hash text not null,
  event_hash text not null,
  created_at timestamptz not null default now(),
  unique (transaction_id, sequence_no)
);

-- Enforce append-only immutability on transaction_events
create or replace function public.prevent_transaction_event_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'transaction_events is append-only and cannot be modified or deleted';
end;
$$;

drop trigger if exists trg_transaction_events_no_update on public.transaction_events;
create trigger trg_transaction_events_no_update
  before update or delete on public.transaction_events
  for each row execute function public.prevent_transaction_event_mutation();

create index if not exists idx_txns_farmer on public.procurement_transactions (farmer_id, created_at desc);
create index if not exists idx_txns_centre on public.procurement_transactions (centre_id, created_at desc);
create index if not exists idx_txns_org on public.procurement_transactions (organization_id, created_at desc);
create index if not exists idx_txns_token on public.procurement_transactions (verification_token);
create index if not exists idx_events_txn_seq on public.transaction_events (transaction_id, sequence_no asc);
