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
