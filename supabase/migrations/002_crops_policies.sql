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
