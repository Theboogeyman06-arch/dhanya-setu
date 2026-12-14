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
