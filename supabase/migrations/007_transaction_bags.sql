-- 007_transaction_bags.sql
-- Bag-level QR tagging at the gate and per-bag weighing linked to procurement transactions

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

-- Extend public verification RPC so scanning either a receipt token OR any linked bag QR resolves to the sale
create or replace function public.get_public_verification_by_token(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_txn record;
  v_matched_bag_code text;
  v_txn_id uuid;
  v_result jsonb;
begin
  select t.id
  into v_txn_id
  from public.procurement_transactions t
  where t.verification_token = p_token
  limit 1;

  if v_txn_id is null then
    select b.transaction_id, b.bag_code
    into v_txn_id, v_matched_bag_code
    from public.transaction_bags b
    where upper(b.bag_code) = upper(trim(p_token))
    limit 1;
  end if;

  if v_txn_id is null then
    return null;
  end if;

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
  where t.id = v_txn_id;

  if not found then
    return null;
  end if;

  select jsonb_build_object(
    'matched_bag_code', v_matched_bag_code,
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
    'bags', coalesce((
      select jsonb_agg(jsonb_build_object(
        'bag_code', b.bag_code,
        'sequence_no', b.sequence_no,
        'gross_kg', b.gross_kg,
        'tare_kg', b.tare_kg,
        'net_kg', b.net_kg,
        'weighed_at', b.weighed_at
      ) order by b.sequence_no asc)
      from public.transaction_bags b where b.transaction_id = v_txn.id
    ), '[]'::jsonb),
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
