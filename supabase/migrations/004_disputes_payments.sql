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
