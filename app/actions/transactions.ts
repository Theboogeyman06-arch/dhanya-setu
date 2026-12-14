"use server"

import { createHash, randomBytes } from "node:crypto"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

import { requireRole } from "@/lib/auth/session"
import { aggregateBagWeights, normalizeBagCode } from "@/lib/engine/bags"
import { canonicalizeJson } from "@/lib/engine/hash-chain"
import {
  calculateProcurement,
  type BonusRuleDefinition,
  type DeductionRuleDefinition,
  type QualityParameterDefinition,
} from "@/lib/engine/policy-calculator"
import { computeNetWeightKg, kgToGrams, gramsToKg } from "@/lib/engine/weight"
import { createClient } from "@/lib/supabase/server"
import { appendTransactionEvent } from "@/lib/transactions/events"
import {
  AcknowledgeTransactionSchema,
  AddTransactionBagSchema,
  InitiateTransactionSchema,
  RecordBagWeightSchema,
  RecordWeightSchema,
} from "@/lib/validators/procurement"

export type TransactionActionState = {
  error?: string
  success?: boolean
}

export async function initiateTransactionAction(
  _prev: TransactionActionState | undefined,
  formData: FormData
): Promise<TransactionActionState> {
  const session = await requireRole(["operator", "centre_manager"])

  let rawBagCodes: string[] = []
  try {
    const rawJson = String(formData.get("bagCodesJson") ?? "[]")
    const parsedJson: unknown = JSON.parse(rawJson)
    if (Array.isArray(parsedJson)) {
      rawBagCodes = parsedJson.map((v) => String(v))
    }
  } catch {
    return { error: "Invalid bag QR tag list" }
  }

  const normalizedSet = new Set<string>()
  for (const rawCode of rawBagCodes) {
    const code = normalizeBagCode(rawCode)
    if (code) normalizedSet.add(code)
  }
  const uniqueBagCodes = Array.from(normalizedSet)

  const parsed = InitiateTransactionSchema.safeParse({
    farmerId: formData.get("farmerId"),
    centreId: formData.get("centreId"),
    cropId: formData.get("cropId"),
    varietyId: formData.get("varietyId") || "",
    policyVersionId: formData.get("policyVersionId"),
    bagCodes: uniqueBagCodes,
  })

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check required selections",
    }
  }

  const supabase = await createClient()

  const [{ data: centre }, { data: existingBags, error: bagCheckErr }] =
    await Promise.all([
      supabase
        .from("procurement_centres")
        .select("id, organization_id")
        .eq("id", parsed.data.centreId)
        .maybeSingle(),
      supabase
        .from("transaction_bags")
        .select("bag_code")
        .in("bag_code", parsed.data.bagCodes),
    ])

  if (!centre) {
    return { error: "Selected procurement centre not found" }
  }

  if (bagCheckErr) {
    return { error: bagCheckErr.message }
  }

  if (existingBags && existingBags.length > 0) {
    const duplicates = existingBags.map((b) => b.bag_code).join(", ")
    return {
      error: `Bag QR tag already used in another sale: ${duplicates}`,
    }
  }

  const txnCode = `FT-${new Date().getFullYear()}-${randomBytes(3)
    .toString("hex")
    .toUpperCase()}`
  const verificationToken = randomBytes(12).toString("base64url")

  const { data: txn, error } = await supabase
    .from("procurement_transactions")
    .insert({
      transaction_code: txnCode,
      verification_token: verificationToken,
      farmer_id: parsed.data.farmerId,
      organization_id: centre.organization_id,
      centre_id: centre.id,
      operator_id: session.userId,
      crop_id: parsed.data.cropId,
      variety_id: parsed.data.varietyId || null,
      policy_version_id: parsed.data.policyVersionId,
      status: "initiated",
    })
    .select("id")
    .single()

  if (error || !txn) {
    return { error: error?.message ?? "Could not initiate transaction" }
  }

  const { error: bagInsertErr } = await supabase
    .from("transaction_bags")
    .insert(
      parsed.data.bagCodes.map((code, idx) => ({
        transaction_id: txn.id,
        bag_code: code,
        sequence_no: idx + 1,
        tagged_by: session.userId,
      }))
    )

  if (bagInsertErr) {
    await supabase.from("procurement_transactions").delete().eq("id", txn.id)
    return { error: bagInsertErr.message }
  }

  await appendTransactionEvent({
    transactionId: txn.id,
    eventType: "TRANSACTION_INITIATED",
    actorId: session.userId,
    actorRole: session.profile.role,
    payload: {
      transactionCode: txnCode,
      farmerId: parsed.data.farmerId,
      centreId: centre.id,
      cropId: parsed.data.cropId,
      policyVersionId: parsed.data.policyVersionId,
      bagCount: parsed.data.bagCodes.length,
      bagCodes: parsed.data.bagCodes,
    },
  })

  revalidatePath("/dashboard")
  revalidatePath("/transactions")
  redirect(`/transactions/${txn.id}`)
}

export async function addTransactionBagAction(
  _prev: TransactionActionState | undefined,
  formData: FormData
): Promise<TransactionActionState> {
  const session = await requireRole(["operator", "centre_manager"])

  const parsed = AddTransactionBagSchema.safeParse({
    transactionId: formData.get("transactionId"),
    bagCode: formData.get("bagCode"),
  })

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Enter a valid bag QR code",
    }
  }

  const normalized = normalizeBagCode(parsed.data.bagCode)
  if (!normalized) {
    return { error: "Enter a valid bag QR code (e.g. BAG-0101)" }
  }

  const supabase = await createClient()
  const [{ data: txn }, { data: existing }] = await Promise.all([
    supabase
      .from("procurement_transactions")
      .select("id, status")
      .eq("id", parsed.data.transactionId)
      .maybeSingle(),
    supabase
      .from("transaction_bags")
      .select("id, transaction_id")
      .eq("bag_code", normalized)
      .maybeSingle(),
  ])

  if (!txn) return { error: "Transaction not found" }
  if (txn.status === "finalized" || txn.status === "disputed") {
    return { error: "Cannot change bags after sale completion or dispute." }
  }
  if (existing) {
    return { error: `Bag QR tag ${normalized} is already assigned.` }
  }

  const { data: currentBags } = await supabase
    .from("transaction_bags")
    .select("sequence_no")
    .eq("transaction_id", txn.id)
    .order("sequence_no", { ascending: false })
    .limit(1)

  const nextSeq = (currentBags?.[0]?.sequence_no ?? 0) + 1
  const { error } = await supabase.from("transaction_bags").insert({
    transaction_id: txn.id,
    bag_code: normalized,
    sequence_no: nextSeq,
    tagged_by: session.userId,
  })

  if (error) return { error: error.message }

  revalidatePath(`/transactions/${txn.id}`)
  return { success: true }
}

export async function removeTransactionBagAction(
  _prev: TransactionActionState | undefined,
  formData: FormData
): Promise<TransactionActionState> {
  await requireRole(["operator", "centre_manager"])

  const transactionId = String(formData.get("transactionId") ?? "")
  const bagId = String(formData.get("bagId") ?? "")
  if (!transactionId || !bagId) return { error: "Missing bag reference" }

  const supabase = await createClient()
  const [{ data: txn }, { count }] = await Promise.all([
    supabase
      .from("procurement_transactions")
      .select("id, status")
      .eq("id", transactionId)
      .maybeSingle(),
    supabase
      .from("transaction_bags")
      .select("id", { count: "exact", head: true })
      .eq("transaction_id", transactionId),
  ])

  if (!txn) return { error: "Transaction not found" }
  if (txn.status === "finalized" || txn.status === "disputed") {
    return { error: "Cannot remove bags after sale completion or dispute." }
  }
  if ((count ?? 0) <= 1) {
    return { error: "At least one bag must remain on the sale." }
  }

  const { error } = await supabase
    .from("transaction_bags")
    .delete()
    .eq("id", bagId)
    .eq("transaction_id", txn.id)

  if (error) return { error: error.message }

  revalidatePath(`/transactions/${txn.id}`)
  return { success: true }
}

export async function recordBagWeightAction(
  _prev: TransactionActionState | undefined,
  formData: FormData
): Promise<TransactionActionState> {
  const session = await requireRole(["operator", "centre_manager"])

  const parsed = RecordBagWeightSchema.safeParse({
    transactionId: formData.get("transactionId"),
    bagId: formData.get("bagId"),
    grossKg: formData.get("grossKg"),
    tareKg: formData.get("tareKg") ?? 0,
  })

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid bag weight input",
    }
  }

  const supabase = await createClient()
  const { data: txn } = await supabase
    .from("procurement_transactions")
    .select("id, status")
    .eq("id", parsed.data.transactionId)
    .maybeSingle()

  if (!txn) return { error: "Transaction not found" }
  if (txn.status === "finalized" || txn.status === "disputed") {
    return {
      error: "Finalized or disputed sales cannot be edited directly.",
    }
  }

  const grossGrams = kgToGrams(parsed.data.grossKg)
  const tareGrams = kgToGrams(parsed.data.tareKg)
  const netGrams = grossGrams - tareGrams

  const { error } = await supabase
    .from("transaction_bags")
    .update({
      gross_kg: gramsToKg(grossGrams),
      tare_kg: gramsToKg(tareGrams),
      net_kg: gramsToKg(netGrams),
      weighed_at: new Date().toISOString(),
      weighed_by: session.userId,
    })
    .eq("id", parsed.data.bagId)
    .eq("transaction_id", txn.id)

  if (error) return { error: error.message }

  revalidatePath(`/transactions/${txn.id}`)
  return { success: true }
}

export async function commitBagWeightsAction(
  _prev: TransactionActionState | undefined,
  formData: FormData
): Promise<TransactionActionState> {
  const session = await requireRole(["operator", "centre_manager"])

  const transactionId = String(formData.get("transactionId") ?? "")
  if (!transactionId) return { error: "Missing transaction ID" }

  const supabase = await createClient()
  const [{ data: txn }, { data: bags }] = await Promise.all([
    supabase
      .from("procurement_transactions")
      .select("id, status")
      .eq("id", transactionId)
      .maybeSingle(),
    supabase
      .from("transaction_bags")
      .select("bag_code, sequence_no, gross_kg, tare_kg, net_kg")
      .eq("transaction_id", transactionId)
      .order("sequence_no", { ascending: true }),
  ])

  if (!txn) return { error: "Transaction not found" }
  if (txn.status === "finalized" || txn.status === "disputed") {
    return {
      error: "Finalized or disputed sales cannot be edited directly.",
    }
  }

  const bagRows = bags ?? []
  const summary = aggregateBagWeights(
    bagRows.map((b) => ({
      gross_kg: b.gross_kg !== null ? Number(b.gross_kg) : null,
      tare_kg: b.tare_kg !== null ? Number(b.tare_kg) : 0,
      net_kg: b.net_kg !== null ? Number(b.net_kg) : null,
    }))
  )

  if (summary.totalBags === 0) {
    return { error: "At least one bag QR tag is required." }
  }
  if (!summary.allWeighed) {
    return {
      error: `Weigh all ${summary.totalBags} tagged bags first (${summary.weighedCount}/${summary.totalBags} weighed).`,
    }
  }

  await supabase
    .from("weight_measurements")
    .update({ is_active: false })
    .eq("transaction_id", txn.id)
    .eq("is_active", true)

  const { error } = await supabase.from("weight_measurements").insert({
    transaction_id: txn.id,
    gross_kg: summary.grossKg,
    tare_kg: summary.tareKg,
    net_kg: summary.netKg,
    accepted_kg: summary.netKg,
    provenance: "OPERATOR",
    recorded_by: session.userId,
    is_active: true,
  })

  if (error) return { error: error.message }

  if (txn.status === "initiated") {
    await supabase
      .from("procurement_transactions")
      .update({ status: "weighed", updated_at: new Date().toISOString() })
      .eq("id", txn.id)
  }

  await appendTransactionEvent({
    transactionId: txn.id,
    eventType: "WEIGHT_RECORDED",
    actorId: session.userId,
    actorRole: session.profile.role,
    payload: {
      grossKg: summary.grossKg,
      tareKg: summary.tareKg,
      netKg: summary.netKg,
      acceptedKg: summary.netKg,
      bagCount: summary.totalBags,
      bags: bagRows.map((b) => ({
        seq: b.sequence_no,
        code: b.bag_code,
        grossKg: Number(b.gross_kg),
        tareKg: Number(b.tare_kg),
        netKg: Number(b.net_kg),
      })),
      provenance: "OPERATOR",
    },
  })

  revalidatePath(`/transactions/${txn.id}`)
  revalidatePath("/dashboard")
  return { success: true }
}

export async function recordWeightAction(
  _prev: TransactionActionState | undefined,
  formData: FormData
): Promise<TransactionActionState> {
  const session = await requireRole(["operator", "centre_manager"])

  const parsed = RecordWeightSchema.safeParse({
    transactionId: formData.get("transactionId"),
    grossKg: formData.get("grossKg"),
    tareKg: formData.get("tareKg"),
    acceptedKg: formData.get("acceptedKg") || undefined,
    deviceId: formData.get("deviceId") || "",
  })

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid weight input",
    }
  }

  const supabase = await createClient()
  const { data: txn } = await supabase
    .from("procurement_transactions")
    .select("id, status")
    .eq("id", parsed.data.transactionId)
    .maybeSingle()

  if (!txn) return { error: "Transaction not found" }
  if (txn.status === "initiated") {
    return {
      error: "Weigh all tagged bags before starting the quality check.",
    }
  }
  if (txn.status === "finalized" || txn.status === "disputed") {
    return {
      error:
        "Finalized or disputed transactions cannot be overwritten directly.",
    }
  }

  const netKg = computeNetWeightKg(parsed.data.grossKg, parsed.data.tareKg)
  const acceptedKg = parsed.data.acceptedKg ?? netKg
  const grossGrams = kgToGrams(parsed.data.grossKg)
  const tareGrams = kgToGrams(parsed.data.tareKg)
  const netGrams = grossGrams - tareGrams
  const acceptedGrams = kgToGrams(acceptedKg)

  // Deactivate prior draft weight entries if re-entered before finalization
  await supabase
    .from("weight_measurements")
    .update({ is_active: false })
    .eq("transaction_id", txn.id)
    .eq("is_active", true)

  // Manual prototype entries are ALWAYS classified as OPERATOR provenance
  const { error } = await supabase.from("weight_measurements").insert({
    transaction_id: txn.id,
    gross_kg: gramsToKg(grossGrams),
    tare_kg: gramsToKg(tareGrams),
    net_kg: gramsToKg(netGrams),
    accepted_kg: gramsToKg(acceptedGrams),
    provenance: "OPERATOR",
    device_id: parsed.data.deviceId || null,
    recorded_by: session.userId,
    is_active: true,
  })

  if (error) return { error: error.message }

  if (txn.status === "initiated") {
    await supabase
      .from("procurement_transactions")
      .update({ status: "weighed", updated_at: new Date().toISOString() })
      .eq("id", txn.id)
  }

  await appendTransactionEvent({
    transactionId: txn.id,
    eventType: "WEIGHT_RECORDED",
    actorId: session.userId,
    actorRole: session.profile.role,
    payload: {
      grossKg: gramsToKg(grossGrams),
      tareKg: gramsToKg(tareGrams),
      netKg: gramsToKg(netGrams),
      acceptedKg: gramsToKg(acceptedGrams),
      provenance: "OPERATOR",
    },
  })

  revalidatePath(`/transactions/${txn.id}`)
  revalidatePath("/dashboard")
  return { success: true }
}

export async function recordQualityAction(
  _prev: TransactionActionState | undefined,
  formData: FormData
): Promise<TransactionActionState> {
  const session = await requireRole(["operator", "centre_manager"])

  const transactionId = String(formData.get("transactionId") ?? "")
  if (!transactionId) return { error: "Missing transaction ID" }

  const supabase = await createClient()
  const { data: txn } = await supabase
    .from("procurement_transactions")
    .select(
      "id, status, policy_versions ( id, quality_parameters_json )"
    )
    .eq("id", transactionId)
    .maybeSingle()

  if (!txn) return { error: "Transaction not found" }
  if (txn.status === "initiated") {
    return {
      error: "Weigh all tagged bags before starting the quality check.",
    }
  }
  if (txn.status === "finalized" || txn.status === "disputed") {
    return {
      error:
        "Finalized or disputed transactions cannot be overwritten directly.",
    }
  }

  const pv = txn.policy_versions as unknown as {
    id: string
    quality_parameters_json: QualityParameterDefinition[]
  } | null
  const params = pv?.quality_parameters_json ?? []

  const readings: Record<string, number> = {}
  const insertRows: Array<{
    transaction_id: string
    parameter_code: string
    parameter_name_en: string
    parameter_name_kn: string
    measured_value: number
    unit: string
    threshold_value: number
    provenance: "OPERATOR"
    recorded_by: string
    is_active: boolean
  }> = []

  for (const param of params) {
    const raw = formData.get(`param_${param.code}`)
    if (raw === null || raw === "") {
      if (param.required) {
        return { error: `Measurement for ${param.nameEn} is required` }
      }
      continue
    }
    const num = Number(raw)
    if (!Number.isFinite(num) || num < 0) {
      return { error: `Invalid numeric reading for ${param.nameEn}` }
    }
    readings[param.code] = num
    insertRows.push({
      transaction_id: txn.id,
      parameter_code: param.code,
      parameter_name_en: param.nameEn,
      parameter_name_kn: param.nameKn,
      measured_value: num,
      unit: param.unit,
      threshold_value: param.thresholdValue,
      provenance: "OPERATOR",
      recorded_by: session.userId,
      is_active: true,
    })
  }

  await supabase
    .from("quality_assessments")
    .update({ is_active: false })
    .eq("transaction_id", txn.id)
    .eq("is_active", true)

  if (insertRows.length > 0) {
    const { error } = await supabase
      .from("quality_assessments")
      .insert(insertRows)
    if (error) return { error: error.message }
  }

  if (txn.status === "initiated" || txn.status === "weighed") {
    await supabase
      .from("procurement_transactions")
      .update({ status: "assessed", updated_at: new Date().toISOString() })
      .eq("id", txn.id)
  }

  await appendTransactionEvent({
    transactionId: txn.id,
    eventType: "QUALITY_ASSESSMENT_RECORDED",
    actorId: session.userId,
    actorRole: session.profile.role,
    payload: {
      readings,
      provenance: "OPERATOR",
    },
  })

  revalidatePath(`/transactions/${txn.id}`)
  return { success: true }
}

export async function generateCalculationAction(
  _prev: TransactionActionState | undefined,
  formData: FormData
): Promise<TransactionActionState> {
  const session = await requireRole(["operator", "centre_manager"])

  const transactionId = String(formData.get("transactionId") ?? "")
  if (!transactionId) return { error: "Missing transaction ID" }

  const supabase = await createClient()
  const { data: txn } = await supabase
    .from("procurement_transactions")
    .select(
      `
      id,
      status,
      policy_version_id,
      policy_versions (
        id,
        version_number,
        rate_per_quintal_paise,
        deduction_rules_json,
        bonus_rules_json
      ),
      weight_measurements ( gross_kg, tare_kg, accepted_kg, is_active ),
      quality_assessments ( parameter_code, measured_value, is_active )
    `
    )
    .eq("id", transactionId)
    .maybeSingle()

  if (!txn) return { error: "Transaction not found" }
  if (txn.status === "initiated") {
    return {
      error: "Weigh all tagged bags before starting the quality check.",
    }
  }
  if (txn.status === "finalized" || txn.status === "disputed") {
    return { error: "Cannot recalculate a finalized or disputed transaction" }
  }

  const activeWeight = (
    txn.weight_measurements as unknown as Array<{
      gross_kg: number
      tare_kg: number
      accepted_kg: number
      is_active: boolean
    }>
  )?.find((w) => w.is_active)

  if (!activeWeight) {
    return { error: "Record weights before generating calculation" }
  }

  const qualityReadings: Record<string, number> = {}
  for (const q of (txn.quality_assessments as unknown as Array<{
    parameter_code: string
    measured_value: number
    is_active: boolean
  }>) ?? []) {
    if (q.is_active) {
      qualityReadings[q.parameter_code] = Number(q.measured_value)
    }
  }

  const pv = txn.policy_versions as unknown as {
    id: string
    version_number: number
    rate_per_quintal_paise: number
    deduction_rules_json: DeductionRuleDefinition[]
    bonus_rules_json: BonusRuleDefinition[]
  }

  const calc = calculateProcurement({
    policyVersionId: pv.id,
    policyVersionNumber: Number(pv.version_number),
    ratePerQuintalPaise: Number(pv.rate_per_quintal_paise),
    grossKg: Number(activeWeight.gross_kg),
    tareKg: Number(activeWeight.tare_kg),
    acceptedKg: Number(activeWeight.accepted_kg),
    qualityReadings,
    deductionRules: pv.deduction_rules_json ?? [],
    bonusRules: pv.bonus_rules_json ?? [],
  })

  await supabase
    .from("transaction_deductions")
    .update({ is_active: false })
    .eq("transaction_id", txn.id)
    .eq("is_active", true)

  const lineRows = [
    ...calc.deductions.map((d) => ({
      transaction_id: txn.id,
      rule_code: d.ruleCode,
      entry_kind: "deduction",
      deduction_type: d.deductionType,
      label_en: d.labelEn,
      label_kn: d.labelKn,
      reason_en: d.reasonEn,
      reason_kn: d.reasonKn,
      amount_paise: d.amountPaise,
      calculation_basis: d.calculationBasis,
      policy_version_id: pv.id,
      is_active: true,
    })),
    ...calc.bonuses.map((b) => ({
      transaction_id: txn.id,
      rule_code: b.ruleCode,
      entry_kind: "bonus",
      deduction_type: "quality_bonus",
      label_en: b.labelEn,
      label_kn: b.labelKn,
      reason_en: b.reasonEn,
      reason_kn: b.reasonKn,
      amount_paise: b.amountPaise,
      calculation_basis: b.calculationBasis,
      policy_version_id: pv.id,
      is_active: true,
    })),
  ]

  if (lineRows.length > 0) {
    const { error: lineErr } = await supabase
      .from("transaction_deductions")
      .insert(lineRows)
    if (lineErr) return { error: lineErr.message }
  }

  const { error: updErr } = await supabase
    .from("procurement_transactions")
    .update({
      gross_value_paise: calc.grossValuePaise,
      total_deductions_paise: calc.totalDeductionsPaise,
      total_bonuses_paise: calc.totalBonusesPaise,
      net_payable_paise: calc.netPayablePaise,
      status: "calculated",
      updated_at: new Date().toISOString(),
    })
    .eq("id", txn.id)

  if (updErr) return { error: updErr.message }

  await appendTransactionEvent({
    transactionId: txn.id,
    eventType: "CALCULATION_GENERATED",
    actorId: session.userId,
    actorRole: session.profile.role,
    payload: {
      policyVersionId: pv.id,
      grossValuePaise: calc.grossValuePaise,
      totalDeductionsPaise: calc.totalDeductionsPaise,
      totalBonusesPaise: calc.totalBonusesPaise,
      netPayablePaise: calc.netPayablePaise,
    },
  })

  revalidatePath(`/transactions/${txn.id}`)
  revalidatePath("/dashboard")
  return { success: true }
}

export async function acknowledgeTransactionAction(
  _prev: TransactionActionState | undefined,
  formData: FormData
): Promise<TransactionActionState> {
  const session = await requireRole([
    "operator",
    "centre_manager",
    "farmer",
  ])

  const parsed = AcknowledgeTransactionSchema.safeParse({
    transactionId: formData.get("transactionId"),
    method: formData.get("method") || "SIMULATED_OTP",
    acknowledgedByLabel: formData.get("acknowledgedByLabel"),
    notes: formData.get("notes") || undefined,
  })

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid acknowledgement input",
    }
  }

  const supabase = await createClient()
  const { data: txn } = await supabase
    .from("procurement_transactions")
    .select(
      "id, status, gross_value_paise, total_deductions_paise, total_bonuses_paise, net_payable_paise, policy_version_id"
    )
    .eq("id", parsed.data.transactionId)
    .maybeSingle()

  if (!txn) return { error: "Transaction not found" }

  const snapshotHash = createHash("sha256")
    .update(
      canonicalizeJson({
        id: txn.id,
        gross: txn.gross_value_paise,
        deductions: txn.total_deductions_paise,
        bonuses: txn.total_bonuses_paise,
        net: txn.net_payable_paise,
        policyVersionId: txn.policy_version_id,
      })
    )
    .digest("hex")

  const { error } = await supabase.from("farmer_acknowledgements").insert({
    transaction_id: txn.id,
    transaction_snapshot_hash: snapshotHash,
    method: parsed.data.method,
    acknowledged_by_label: parsed.data.acknowledgedByLabel,
    is_simulated: true,
    notes: parsed.data.notes ?? null,
  })

  if (error) return { error: error.message }

  await supabase
    .from("procurement_transactions")
    .update({
      status: txn.status === "disputed" ? "disputed" : "acknowledged",
      requires_reacknowledgement: false,
      updated_at: new Date().toISOString(),
    })
    .eq("id", txn.id)

  await appendTransactionEvent({
    transactionId: txn.id,
    eventType: "FARMER_ACKNOWLEDGEMENT_RECORDED",
    actorId: session.userId,
    actorRole: session.profile.role,
    payload: {
      method: parsed.data.method,
      snapshotHash,
      isSimulated: true,
    },
  })

  revalidatePath(`/transactions/${txn.id}`)
  revalidatePath("/dashboard")
  return { success: true }
}

export async function finalizeTransactionAction(
  _prev: TransactionActionState | undefined,
  formData: FormData
): Promise<TransactionActionState> {
  const session = await requireRole(["operator", "centre_manager"])

  const transactionId = String(formData.get("transactionId") ?? "")
  if (!transactionId) return { error: "Missing transaction ID" }

  const supabase = await createClient()
  const { data: txn } = await supabase
    .from("procurement_transactions")
    .select("id, status, net_payable_paise")
    .eq("id", transactionId)
    .maybeSingle()

  if (!txn) return { error: "Transaction not found" }
  if (!["calculated", "acknowledged"].includes(txn.status)) {
    return {
      error: "Calculate and acknowledge the transaction before finalizing.",
    }
  }

  const finalizedAt = new Date().toISOString()
  const { error } = await supabase
    .from("procurement_transactions")
    .update({
      status: "finalized",
      finalized_at: finalizedAt,
      updated_at: finalizedAt,
    })
    .eq("id", txn.id)

  if (error) return { error: error.message }

  await appendTransactionEvent({
    transactionId: txn.id,
    eventType: "TRANSACTION_FINALIZED",
    actorId: session.userId,
    actorRole: session.profile.role,
    payload: {
      netPayablePaise: txn.net_payable_paise,
      finalizedAt,
    },
  })

  revalidatePath(`/transactions/${txn.id}`)
  revalidatePath("/transactions")
  revalidatePath("/dashboard")
  return { success: true }
}
