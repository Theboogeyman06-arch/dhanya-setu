-- 001_identity_org.sql
-- Identity, Buyer Organizations, Procurement Centres, Devices, and Farmers

create extension if not exists "pgcrypto";

do $$ begin
  create type public.user_role as enum (
    'farmer',
    'operator',
    'centre_manager',
    'buyer_admin',
    'auditor',
    'platform_admin'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.buyer_category as enum (
    'government_agency',
    'private_org',
    'individual_trader',
    'cooperative'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.verification_dimension_status as enum (
    'draft',
    'submitted',
    'under_review',
    'needs_information',
    'verified',
    'rejected',
    'suspended',
    'expired'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.farmer_identity_ref_type as enum (
    'FRUITS',
    'MOBILE',
    'COOP_REF',
    'ASSISTED'
  );
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  role public.user_role not null default 'operator',
  phone_masked text,
  preferred_locale text not null default 'en' check (preferred_locale in ('en', 'kn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  org_code text not null unique,
  name text not null,
  name_kn text,
  buyer_category public.buyer_category not null,
  registration_ref text,
  is_demo_sample boolean not null default true,
  -- Five distinct verification dimensions (never collapsed into a single generic badge)
  identity_status public.verification_dimension_status not null default 'submitted',
  operational_status public.verification_dimension_status not null default 'submitted',
  measurement_status public.verification_dimension_status not null default 'needs_information',
  integrity_status public.verification_dimension_status not null default 'verified',
  payment_accountability_status public.verification_dimension_status not null default 'under_review',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.organization_memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  org_role text not null check (org_role in ('buyer_admin', 'centre_manager', 'operator', 'auditor')),
  created_at timestamptz not null default now(),
  unique (organization_id, profile_id)
);

create table if not exists public.procurement_centres (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  centre_code text not null unique,
  name text not null,
  name_kn text,
  district text not null,
  taluk text not null,
  address text not null,
  manager_profile_id uuid references public.profiles (id),
  operational_status public.verification_dimension_status not null default 'verified',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.centre_memberships (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid not null references public.procurement_centres (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  centre_role text not null check (centre_role in ('centre_manager', 'operator')),
  created_at timestamptz not null default now(),
  unique (centre_id, profile_id)
);

create table if not exists public.centre_devices (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid not null references public.procurement_centres (id) on delete cascade,
  device_type text not null check (device_type in ('weighbridge', 'platform_scale', 'moisture_meter', 'grain_analyzer')),
  device_label text not null,
  serial_no text not null,
  calibration_status text not null check (calibration_status in ('calibrated', 'due', 'unverified')),
  calibrated_until date,
  created_at timestamptz not null default now()
);

create table if not exists public.farmers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles (id) on delete set null,
  farmer_code text not null unique,
  full_name text not null,
  village text not null,
  taluk text not null,
  district text not null,
  phone_last4 text,
  identity_ref_type public.farmer_identity_ref_type not null default 'MOBILE',
  identity_ref_masked text not null,
  identity_verified_status text not null default 'unverified_entry' check (identity_verified_status in ('unverified_entry', 'assisted_checked', 'verified')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_farmers_code on public.farmers (farmer_code);
create index if not exists idx_centres_org on public.procurement_centres (organization_id);
-- 002_crops_policies.sql
-- Multi-Crop Registry and Versioned Procurement Policies

create table if not exists public.crops (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_en text not null,
  name_kn text not null,
  default_unit text not null default 'kg',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.crop_varieties (
  id uuid primary key default gen_random_uuid(),
  crop_id uuid not null references public.crops (id) on delete cascade,
  code text not null,
  name_en text not null,
  name_kn text not null,
  unique (crop_id, code)
);

create table if not exists public.procurement_policies (
  id uuid primary key default gen_random_uuid(),
  policy_code text not null unique,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  crop_id uuid not null references public.crops (id) on delete restrict,
  policy_type text not null check (policy_type in ('government', 'private')),
  title_en text not null,
  title_kn text not null,
  is_demo_sample boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.policy_versions (
  id uuid primary key default gen_random_uuid(),
  policy_id uuid not null references public.procurement_policies (id) on delete cascade,
  version_number integer not null check (version_number > 0),
  effective_from date not null,
  effective_to date,
  -- Integer paise per quintal (100 kg)
  rate_per_quintal_paise bigint not null check (rate_per_quintal_paise > 0),
  rate_source text not null,
  quality_parameters_json jsonb not null default '[]'::jsonb,
  deduction_rules_json jsonb not null default '[]'::jsonb,
  bonus_rules_json jsonb not null default '[]'::jsonb,
  notes_en text,
  notes_kn text,
  published_by uuid references public.profiles (id),
  published_at timestamptz not null default now(),
  unique (policy_id, version_number)
);

create index if not exists idx_policies_org_crop on public.procurement_policies (organization_id, crop_id);
create index if not exists idx_policy_versions_policy on public.policy_versions (policy_id, version_number desc);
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
-- 004_disputes_payments.sql
-- Component-Level Disputes, Evidence, Resolutions, and Payments / Settlement Tracking

do $$ begin
  create type public.dispute_component as enum (
    'weight',
    'moisture',
    'quality',
    'deduction',
    'rate',
    'payment'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.dispute_status as enum (
    'raised',
    'evidence_preserved',
    'under_review',
    'upheld',
    'rejected',
    'partially_resolved',
    'adjustment_recorded'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payment_method as enum (
    'cash',
    'bank_transfer',
    'upi',
    'govt_fto'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payment_status as enum (
    'pending',
    'initiated',
    'processing',
    'partially_paid',
    'completed',
    'failed',
    'reversed'
  );
exception when duplicate_object then null; end $$;

create table if not exists public.disputes (
  id uuid primary key default gen_random_uuid(),
  dispute_code text not null unique,
  transaction_id uuid not null references public.procurement_transactions (id) on delete cascade,
  component public.dispute_component not null,
  disputed_amount_paise bigint not null default 0 check (disputed_amount_paise >= 0),
  status public.dispute_status not null default 'raised',
  description text not null,
  raised_by_role text not null,
  raised_by_profile_id uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.dispute_evidence (
  id uuid primary key default gen_random_uuid(),
  dispute_id uuid not null references public.disputes (id) on delete cascade,
  evidence_type text not null check (evidence_type in ('written', 'photo', 'measurement', 'receipt')),
  notes text,
  storage_path text,
  uploaded_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create table if not exists public.dispute_resolutions (
  id uuid primary key default gen_random_uuid(),
  dispute_id uuid not null references public.disputes (id) on delete cascade,
  decision public.dispute_status not null,
  approved_adjustment_paise bigint not null default 0,
  resolution_notes text not null,
  resolved_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  payment_code text not null unique,
  transaction_id uuid not null references public.procurement_transactions (id) on delete cascade,
  amount_paise bigint not null check (amount_paise > 0),
  method public.payment_method not null,
  reference_no text,
  status public.payment_status not null default 'initiated',
  is_simulated boolean not null default true,
  initiated_by uuid references public.profiles (id),
  initiated_at timestamptz not null default now(),
  reconciled_at timestamptz,
  reconciliation_notes text,
  updated_at timestamptz not null default now()
);

create index if not exists idx_disputes_txn on public.disputes (transaction_id);
create index if not exists idx_payments_txn on public.payments (transaction_id);
-- 005_rls_and_public_rpc.sql
-- Row Level Security Policies, Role Helpers, Storage Bucket, and Sanitized Public Verification RPC

-- Helper functions evaluated under invoker's auth.uid()
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'platform_admin'
  );
$$;

create or replace function public.is_auditor()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'auditor'
  );
$$;

create or replace function public.user_belongs_to_org(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.organization_memberships
    where organization_id = p_org_id and profile_id = auth.uid()
  );
$$;

-- Enable RLS across all domain tables
alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_memberships enable row level security;
alter table public.procurement_centres enable row level security;
alter table public.centre_memberships enable row level security;
alter table public.centre_devices enable row level security;
alter table public.farmers enable row level security;
alter table public.crops enable row level security;
alter table public.crop_varieties enable row level security;
alter table public.procurement_policies enable row level security;
alter table public.policy_versions enable row level security;
alter table public.procurement_transactions enable row level security;
alter table public.weight_measurements enable row level security;
alter table public.quality_assessments enable row level security;
alter table public.transaction_deductions enable row level security;
alter table public.farmer_acknowledgements enable row level security;
alter table public.transaction_events enable row level security;
alter table public.disputes enable row level security;
alter table public.dispute_evidence enable row level security;
alter table public.dispute_resolutions enable row level security;
alter table public.payments enable row level security;

-- Profiles
create policy "Users can view own profile or admins/auditors can view all"
  on public.profiles for select
  using (id = auth.uid() or public.is_platform_admin() or public.is_auditor() or public.current_user_role() in ('buyer_admin', 'centre_manager', 'operator'));

create policy "Users can update own preferred_locale"
  on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid());

-- Organizations, Centres, Devices, Crops, Policies (authenticated workspace read)
create policy "Authenticated users read organizations"
  on public.organizations for select to authenticated using (true);

create policy "Platform admins manage organizations"
  on public.organizations for all to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

create policy "Authenticated users read memberships"
  on public.organization_memberships for select to authenticated
  using (profile_id = auth.uid() or public.is_platform_admin() or public.is_auditor() or public.user_belongs_to_org(organization_id));

create policy "Authenticated users read centres"
  on public.procurement_centres for select to authenticated using (true);

create policy "Admins and buyer_admins manage centres"
  on public.procurement_centres for all to authenticated
  using (public.is_platform_admin() or (public.current_user_role() = 'buyer_admin' and public.user_belongs_to_org(organization_id)))
  with check (public.is_platform_admin() or (public.current_user_role() = 'buyer_admin' and public.user_belongs_to_org(organization_id)));

create policy "Authenticated users read centre memberships"
  on public.centre_memberships for select to authenticated using (true);

create policy "Authenticated users read centre devices"
  on public.centre_devices for select to authenticated using (true);

create policy "Authenticated users read crops"
  on public.crops for select to authenticated using (true);

create policy "Authenticated users read crop varieties"
  on public.crop_varieties for select to authenticated using (true);

create policy "Authenticated users read policies"
  on public.procurement_policies for select to authenticated using (true);

create policy "Managers and buyer_admins manage policies (not operators)"
  on public.procurement_policies for all to authenticated
  using (public.is_platform_admin() or (public.current_user_role() in ('buyer_admin', 'centre_manager') and public.user_belongs_to_org(organization_id)))
  with check (public.is_platform_admin() or (public.current_user_role() in ('buyer_admin', 'centre_manager') and public.user_belongs_to_org(organization_id)));

create policy "Authenticated users read policy versions"
  on public.policy_versions for select to authenticated using (true);

create policy "Managers and buyer_admins publish policy versions"
  on public.policy_versions for insert to authenticated
  with check (
    public.is_platform_admin()
    or exists (
      select 1 from public.procurement_policies p
      where p.id = policy_id
        and public.current_user_role() in ('buyer_admin', 'centre_manager')
        and public.user_belongs_to_org(p.organization_id)
    )
  );

-- Farmers (no public anonymous access; scoped to authenticated staff or own profile)
create policy "Authenticated staff and self read farmers"
  on public.farmers for select to authenticated
  using (
    profile_id = auth.uid()
    or public.is_platform_admin()
    or public.is_auditor()
    or public.current_user_role() in ('buyer_admin', 'centre_manager', 'operator')
  );

create policy "Staff can register farmers"
  on public.farmers for insert to authenticated
  with check (public.current_user_role() in ('operator', 'centre_manager', 'buyer_admin', 'platform_admin'));

-- Procurement Transactions
create policy "Scoped read on procurement_transactions"
  on public.procurement_transactions for select to authenticated
  using (
    public.is_platform_admin()
    or public.is_auditor()
    or public.user_belongs_to_org(organization_id)
    or exists (select 1 from public.farmers f where f.id = farmer_id and f.profile_id = auth.uid())
  );

create policy "Org operators and managers create transactions"
  on public.procurement_transactions for insert to authenticated
  with check (
    public.current_user_role() in ('operator', 'centre_manager', 'buyer_admin')
    and public.user_belongs_to_org(organization_id)
  );

create policy "Org operators and managers update non-deleted transactions"
  on public.procurement_transactions for update to authenticated
  using (
    public.current_user_role() in ('operator', 'centre_manager', 'buyer_admin')
    and public.user_belongs_to_org(organization_id)
  )
  with check (
    public.current_user_role() in ('operator', 'centre_manager', 'buyer_admin')
    and public.user_belongs_to_org(organization_id)
  );

-- Child transaction tables (measurements, assessments, deductions, acknowledgements, events, disputes, payments)
create policy "Scoped read weight_measurements"
  on public.weight_measurements for select to authenticated
  using (exists (
    select 1 from public.procurement_transactions t
    where t.id = transaction_id and (
      public.is_platform_admin() or public.is_auditor() or public.user_belongs_to_org(t.organization_id)
      or exists (select 1 from public.farmers f where f.id = t.farmer_id and f.profile_id = auth.uid())
    )
  ));

create policy "Org staff insert weight_measurements"
  on public.weight_measurements for insert to authenticated
  with check (exists (
    select 1 from public.procurement_transactions t
    where t.id = transaction_id
      and public.current_user_role() in ('operator', 'centre_manager', 'buyer_admin')
      and public.user_belongs_to_org(t.organization_id)
  ));

create policy "Scoped read quality_assessments"
  on public.quality_assessments for select to authenticated
  using (exists (
    select 1 from public.procurement_transactions t
    where t.id = transaction_id and (
      public.is_platform_admin() or public.is_auditor() or public.user_belongs_to_org(t.organization_id)
      or exists (select 1 from public.farmers f where f.id = t.farmer_id and f.profile_id = auth.uid())
    )
  ));

create policy "Org staff insert quality_assessments"
  on public.quality_assessments for insert to authenticated
  with check (exists (
    select 1 from public.procurement_transactions t
    where t.id = transaction_id
      and public.current_user_role() in ('operator', 'centre_manager', 'buyer_admin')
      and public.user_belongs_to_org(t.organization_id)
  ));

create policy "Scoped read transaction_deductions"
  on public.transaction_deductions for select to authenticated
  using (exists (
    select 1 from public.procurement_transactions t
    where t.id = transaction_id and (
      public.is_platform_admin() or public.is_auditor() or public.user_belongs_to_org(t.organization_id)
      or exists (select 1 from public.farmers f where f.id = t.farmer_id and f.profile_id = auth.uid())
    )
  ));

create policy "Org staff insert transaction_deductions"
  on public.transaction_deductions for insert to authenticated
  with check (exists (
    select 1 from public.procurement_transactions t
    where t.id = transaction_id
      and public.current_user_role() in ('operator', 'centre_manager', 'buyer_admin')
      and public.user_belongs_to_org(t.organization_id)
  ));

create policy "Scoped read farmer_acknowledgements"
  on public.farmer_acknowledgements for select to authenticated
  using (exists (
    select 1 from public.procurement_transactions t
    where t.id = transaction_id and (
      public.is_platform_admin() or public.is_auditor() or public.user_belongs_to_org(t.organization_id)
      or exists (select 1 from public.farmers f where f.id = t.farmer_id and f.profile_id = auth.uid())
    )
  ));

create policy "Org staff and farmers insert acknowledgements"
  on public.farmer_acknowledgements for insert to authenticated
  with check (exists (
    select 1 from public.procurement_transactions t
    where t.id = transaction_id and (
      (public.current_user_role() in ('operator', 'centre_manager', 'buyer_admin') and public.user_belongs_to_org(t.organization_id))
      or exists (select 1 from public.farmers f where f.id = t.farmer_id and f.profile_id = auth.uid())
    )
  ));

create policy "Scoped read transaction_events"
  on public.transaction_events for select to authenticated
  using (exists (
    select 1 from public.procurement_transactions t
    where t.id = transaction_id and (
      public.is_platform_admin() or public.is_auditor() or public.user_belongs_to_org(t.organization_id)
      or exists (select 1 from public.farmers f where f.id = t.farmer_id and f.profile_id = auth.uid())
    )
  ));

create policy "Org staff insert transaction_events"
  on public.transaction_events for insert to authenticated
  with check (exists (
    select 1 from public.procurement_transactions t
    where t.id = transaction_id
      and public.current_user_role() in ('operator', 'centre_manager', 'buyer_admin')
      and public.user_belongs_to_org(t.organization_id)
  ));

create policy "Scoped read disputes"
  on public.disputes for select to authenticated
  using (exists (
    select 1 from public.procurement_transactions t
    where t.id = transaction_id and (
      public.is_platform_admin() or public.is_auditor() or public.user_belongs_to_org(t.organization_id)
      or exists (select 1 from public.farmers f where f.id = t.farmer_id and f.profile_id = auth.uid())
    )
  ));

create policy "Staff and farmers create disputes"
  on public.disputes for insert to authenticated
  with check (exists (
    select 1 from public.procurement_transactions t
    where t.id = transaction_id and (
      (public.current_user_role() in ('operator', 'centre_manager', 'buyer_admin') and public.user_belongs_to_org(t.organization_id))
      or exists (select 1 from public.farmers f where f.id = t.farmer_id and f.profile_id = auth.uid())
    )
  ));

create policy "Managers update disputes"
  on public.disputes for update to authenticated
  using (exists (
    select 1 from public.procurement_transactions t
    where t.id = transaction_id
      and public.current_user_role() in ('centre_manager', 'buyer_admin')
      and public.user_belongs_to_org(t.organization_id)
  ));

create policy "Scoped read dispute_evidence"
  on public.dispute_evidence for select to authenticated using (true);

create policy "Authenticated users insert dispute_evidence"
  on public.dispute_evidence for insert to authenticated with check (true);

create policy "Scoped read dispute_resolutions"
  on public.dispute_resolutions for select to authenticated using (true);

create policy "Managers insert dispute_resolutions"
  on public.dispute_resolutions for insert to authenticated
  with check (public.current_user_role() in ('centre_manager', 'buyer_admin'));

create policy "Scoped read payments"
  on public.payments for select to authenticated
  using (exists (
    select 1 from public.procurement_transactions t
    where t.id = transaction_id and (
      public.is_platform_admin() or public.is_auditor() or public.user_belongs_to_org(t.organization_id)
      or exists (select 1 from public.farmers f where f.id = t.farmer_id and f.profile_id = auth.uid())
    )
  ));

create policy "Managers and buyer_admins manage payments"
  on public.payments for all to authenticated
  using (exists (
    select 1 from public.procurement_transactions t
    where t.id = transaction_id
      and public.current_user_role() in ('centre_manager', 'buyer_admin', 'operator')
      and public.user_belongs_to_org(t.organization_id)
  ))
  with check (exists (
    select 1 from public.procurement_transactions t
    where t.id = transaction_id
      and public.current_user_role() in ('centre_manager', 'buyer_admin', 'operator')
      and public.user_belongs_to_org(t.organization_id)
  ));

-- Public sanitized verification RPC (exposes NO phone, Aadhaar, bank account, or internal user UUIDs)
create or replace function public.get_public_verification_by_token(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_txn record;
  v_result jsonb;
begin
  select
    t.id,
    t.transaction_code,
    t.status,
    t.gross_value_paise,
    t.total_deductions_paise,
    t.total_bonuses_paise,
    t.net_payable_paise,
    t.requires_reacknowledgement,
    t.is_demo_scenario,
    t.demo_scenario_label,
    t.created_at,
    t.finalized_at,
    f.farmer_code,
    f.full_name as farmer_name,
    f.village as farmer_village,
    f.taluk as farmer_taluk,
    f.district as farmer_district,
    f.identity_verified_status,
    o.name as buyer_name,
    o.name_kn as buyer_name_kn,
    o.buyer_category,
    o.identity_status as buyer_identity_status,
    o.operational_status as buyer_operational_status,
    o.measurement_status as buyer_measurement_status,
    o.integrity_status as buyer_integrity_status,
    o.payment_accountability_status as buyer_payment_status,
    c.centre_code,
    c.name as centre_name,
    c.name_kn as centre_name_kn,
    c.district as centre_district,
    c.taluk as centre_taluk,
    cr.code as crop_code,
    cr.name_en as crop_name_en,
    cr.name_kn as crop_name_kn,
    cv.name_en as variety_name_en,
    cv.name_kn as variety_name_kn,
    pv.version_number as policy_version_number,
    pv.rate_per_quintal_paise,
    pv.rate_source,
    p.title_en as policy_title_en,
    p.title_kn as policy_title_kn,
    p.policy_type,
    p.is_demo_sample as policy_is_demo_sample
  into v_txn
  from public.procurement_transactions t
  join public.farmers f on f.id = t.farmer_id
  join public.organizations o on o.id = t.organization_id
  join public.procurement_centres c on c.id = t.centre_id
  join public.crops cr on cr.id = t.crop_id
  left join public.crop_varieties cv on cv.id = t.variety_id
  join public.policy_versions pv on pv.id = t.policy_version_id
  join public.procurement_policies p on p.id = pv.policy_id
  where t.verification_token = p_token;

  if not found then
    return null;
  end if;

  select jsonb_build_object(
    'transaction', jsonb_build_object(
      'transaction_code', v_txn.transaction_code,
      'status', v_txn.status,
      'gross_value_paise', v_txn.gross_value_paise,
      'total_deductions_paise', v_txn.total_deductions_paise,
      'total_bonuses_paise', v_txn.total_bonuses_paise,
      'net_payable_paise', v_txn.net_payable_paise,
      'requires_reacknowledgement', v_txn.requires_reacknowledgement,
      'is_demo_scenario', v_txn.is_demo_scenario,
      'demo_scenario_label', v_txn.demo_scenario_label,
      'created_at', v_txn.created_at,
      'finalized_at', v_txn.finalized_at
    ),
    'farmer', jsonb_build_object(
      'farmer_code', v_txn.farmer_code,
      'full_name', v_txn.farmer_name,
      'village', v_txn.farmer_village,
      'taluk', v_txn.farmer_taluk,
      'district', v_txn.farmer_district,
      'identity_verified_status', v_txn.identity_verified_status
    ),
    'buyer', jsonb_build_object(
      'name', v_txn.buyer_name,
      'name_kn', v_txn.buyer_name_kn,
      'buyer_category', v_txn.buyer_category,
      'verification_dimensions', jsonb_build_object(
        'identity', v_txn.buyer_identity_status,
        'operational', v_txn.buyer_operational_status,
        'measurement', v_txn.buyer_measurement_status,
        'integrity', v_txn.buyer_integrity_status,
        'payment_accountability', v_txn.buyer_payment_status
      )
    ),
    'centre', jsonb_build_object(
      'centre_code', v_txn.centre_code,
      'name', v_txn.centre_name,
      'name_kn', v_txn.centre_name_kn,
      'district', v_txn.centre_district,
      'taluk', v_txn.centre_taluk
    ),
    'crop', jsonb_build_object(
      'code', v_txn.crop_code,
      'name_en', v_txn.crop_name_en,
      'name_kn', v_txn.crop_name_kn,
      'variety_name_en', v_txn.variety_name_en,
      'variety_name_kn', v_txn.variety_name_kn
    ),
    'policy', jsonb_build_object(
      'title_en', v_txn.policy_title_en,
      'title_kn', v_txn.policy_title_kn,
      'policy_type', v_txn.policy_type,
      'version_number', v_txn.policy_version_number,
      'rate_per_quintal_paise', v_txn.rate_per_quintal_paise,
      'rate_source', v_txn.rate_source,
      'is_demo_sample', v_txn.policy_is_demo_sample
    ),
    'weights', coalesce((
      select jsonb_agg(jsonb_build_object(
        'gross_kg', w.gross_kg,
        'tare_kg', w.tare_kg,
        'net_kg', w.net_kg,
        'accepted_kg', w.accepted_kg,
        'provenance', w.provenance,
        'is_active', w.is_active,
        'adjustment_reason', w.adjustment_reason,
        'recorded_at', w.recorded_at
      ) order by w.recorded_at asc)
      from public.weight_measurements w where w.transaction_id = v_txn.id
    ), '[]'::jsonb),
    'quality_assessments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'parameter_code', q.parameter_code,
        'parameter_name_en', q.parameter_name_en,
        'parameter_name_kn', q.parameter_name_kn,
        'measured_value', q.measured_value,
        'unit', q.unit,
        'threshold_value', q.threshold_value,
        'provenance', q.provenance,
        'is_active', q.is_active,
        'adjustment_reason', q.adjustment_reason,
        'recorded_at', q.recorded_at
      ) order by q.recorded_at asc)
      from public.quality_assessments q where q.transaction_id = v_txn.id
    ), '[]'::jsonb),
    'deductions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'rule_code', d.rule_code,
        'entry_kind', d.entry_kind,
        'deduction_type', d.deduction_type,
        'label_en', d.label_en,
        'label_kn', d.label_kn,
        'reason_en', d.reason_en,
        'reason_kn', d.reason_kn,
        'amount_paise', d.amount_paise,
        'calculation_basis', d.calculation_basis
      ) order by d.created_at asc)
      from public.transaction_deductions d where d.transaction_id = v_txn.id and d.is_active = true
    ), '[]'::jsonb),
    'acknowledgements', coalesce((
      select jsonb_agg(jsonb_build_object(
        'method', a.method,
        'acknowledged_by_label', a.acknowledged_by_label,
        'is_simulated', a.is_simulated,
        'acknowledged_at', a.acknowledged_at
      ) order by a.acknowledged_at desc)
      from public.farmer_acknowledgements a where a.transaction_id = v_txn.id
    ), '[]'::jsonb),
    'disputes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'dispute_code', dp.dispute_code,
        'component', dp.component,
        'disputed_amount_paise', dp.disputed_amount_paise,
        'status', dp.status,
        'description', dp.description,
        'created_at', dp.created_at,
        'resolved_at', dp.resolved_at
      ) order by dp.created_at desc)
      from public.disputes dp where dp.transaction_id = v_txn.id
    ), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'payment_code', py.payment_code,
        'amount_paise', py.amount_paise,
        'method', py.method,
        'status', py.status,
        'is_simulated', py.is_simulated,
        'initiated_at', py.initiated_at,
        'reconciled_at', py.reconciled_at
      ) order by py.initiated_at desc)
      from public.payments py where py.transaction_id = v_txn.id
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
      from public.transaction_events ev where ev.transaction_id = v_txn.id
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

grant execute on function public.get_public_verification_by_token(text) to anon, authenticated;

-- Create private storage bucket for dispute evidence photos
insert into storage.buckets (id, name, public)
values ('dispute-evidence', 'dispute-evidence', false)
on conflict (id) do nothing;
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

-- =====================================================================
-- Bag-level QR tagging and per-bag weighing (007_transaction_bags.sql)
-- =====================================================================
create table if not exists public.transaction_bags (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.procurement_transactions (id) on delete cascade,
  bag_code text not null unique,
  sequence_no integer not null check (sequence_no > 0),
  gross_kg numeric(12, 3) check (gross_kg is null or gross_kg > 0),
  tare_kg numeric(12, 3) not null default 0 check (tare_kg >= 0),
  net_kg numeric(12, 3) check (net_kg is null or net_kg > 0),
  weighed_at timestamptz,
  weighed_by uuid references public.profiles (id) on delete set null,
  tagged_by uuid references public.profiles (id) on delete set null,
  tagged_at timestamptz not null default now(),
  check (gross_kg is null or net_kg is null or gross_kg > tare_kg),
  unique (transaction_id, sequence_no)
);

create index if not exists idx_transaction_bags_txn_seq
  on public.transaction_bags (transaction_id, sequence_no);

create index if not exists idx_transaction_bags_upper_code
  on public.transaction_bags (upper(bag_code));

alter table public.transaction_bags enable row level security;

create policy "Scoped read transaction_bags"
  on public.transaction_bags for select to authenticated
  using (exists (
    select 1 from public.procurement_transactions t
    where t.id = transaction_id and (
      public.is_platform_admin()
      or public.is_auditor()
      or public.user_belongs_to_org(t.organization_id)
      or exists (
        select 1 from public.farmers f
        where f.id = t.farmer_id and f.profile_id = auth.uid()
      )
    )
  ));

create policy "Org staff insert transaction_bags"
  on public.transaction_bags for insert to authenticated
  with check (exists (
    select 1 from public.procurement_transactions t
    where t.id = transaction_id
      and t.status not in ('finalized', 'disputed')
      and public.current_user_role() in ('operator', 'centre_manager', 'buyer_admin')
      and public.user_belongs_to_org(t.organization_id)
  ));

create policy "Org staff update transaction_bags"
  on public.transaction_bags for update to authenticated
  using (exists (
    select 1 from public.procurement_transactions t
    where t.id = transaction_id
      and t.status not in ('finalized', 'disputed')
      and public.current_user_role() in ('operator', 'centre_manager', 'buyer_admin')
      and public.user_belongs_to_org(t.organization_id)
  ))
  with check (exists (
    select 1 from public.procurement_transactions t
    where t.id = transaction_id
      and t.status not in ('finalized', 'disputed')
      and public.current_user_role() in ('operator', 'centre_manager', 'buyer_admin')
      and public.user_belongs_to_org(t.organization_id)
  ));

create policy "Org staff delete transaction_bags"
  on public.transaction_bags for delete to authenticated
  using (exists (
    select 1 from public.procurement_transactions t
    where t.id = transaction_id
      and t.status not in ('finalized', 'disputed')
      and public.current_user_role() in ('operator', 'centre_manager', 'buyer_admin')
      and public.user_belongs_to_org(t.organization_id)
  ));

