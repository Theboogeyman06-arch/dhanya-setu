"use server"

import { revalidatePath } from "next/cache"

import { requireRole } from "@/lib/auth/session"
import {
  calculateProcurement,
  type BonusRuleDefinition,
  type DeductionRuleDefinition,
} from "@/lib/engine/policy-calculator"
import { createClient } from "@/lib/supabase/server"
import { appendTransactionEvent } from "@/lib/transactions/events"
import { FormalAdjustmentSchema } from "@/lib/validators/procurement"

export type AdjustmentActionState = {
  error?: string
  success?: boolean
}

/**
 * Records a formal manager quality adjustment without deleting or overwriting
 * the original measurement. Recalculates totals under the pinned policy version
 * and flags the transaction as requiring farmer re-acknowledgement.
 */
export async function recordFormalAdjustmentAction(
  _prev: AdjustmentActionState | undefined,
  formData: FormData
): Promise<AdjustmentActionState> {
  const session = await requireRole(["centre_manager", "buyer_admin"])

  const parsed = FormalAdjustmentSchema.safeParse({
    transactionId: formData.get("transactionId"),
    moistureValue: formData.get("moistureValue"),
    reason: formData.get("reason"),
  })

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid adjustment input",
    }
  }

  const supabase = await createClient()
  const { data: txn } = await supabase
    .from("procurement_transactions")
    .select(
      `
      id,
      verification_token,
      policy_version_id,
      policy_versions (
        id,
        version_number,
        rate_per_quintal_paise,
        deduction_rules_json,
        bonus_rules_json
      ),
      weight_measurements ( gross_kg, tare_kg, accepted_kg, is_active ),
      quality_assessments ( * )
    `
    )
    .eq("id", parsed.data.transactionId)
    .maybeSingle()

  if (!txn) return { error: "Transaction not found" }

  const activeWeight = (
    txn.weight_measurements as unknown as Array<{
      gross_kg: number
      tare_kg: number
      accepted_kg: number
      is_active: boolean
    }>
  )?.find((w) => w.is_active)

  if (!activeWeight) {
    return { error: "Active weight record required for recalculation" }
  }

  const allQuality =
    (txn.quality_assessments as unknown as Array<{
      id: string
      parameter_code: string
      parameter_name_en: string
      parameter_name_kn: string
      measured_value: number
      unit: string
      threshold_value: number
      is_active: boolean
    }>) ?? []

  const priorMoisture = allQuality.find(
    (q) => q.is_active && q.parameter_code === "moisture"
  )

  if (priorMoisture) {
    await supabase
      .from("quality_assessments")
      .update({ is_active: false })
      .eq("id", priorMoisture.id)
  }

  const { error: insErr } = await supabase.from("quality_assessments").insert({
    transaction_id: txn.id,
    parameter_code: "moisture",
    parameter_name_en: priorMoisture?.parameter_name_en ?? "Moisture Content",
    parameter_name_kn: priorMoisture?.parameter_name_kn ?? "ತೇವಾಂಶದ ಪ್ರಮಾಣ",
    measured_value: parsed.data.moistureValue,
    unit: priorMoisture?.unit ?? "%",
    threshold_value: priorMoisture?.threshold_value ?? 14,
    provenance: "ADJUSTMENT",
    recorded_by: session.userId,
    adjustment_reason: parsed.data.reason,
    supersedes_id: priorMoisture?.id ?? null,
    is_active: true,
  })

  if (insErr) return { error: insErr.message }

  const readings: Record<string, number> = {
    moisture: parsed.data.moistureValue,
  }
  for (const q of allQuality) {
    if (q.is_active && q.parameter_code !== "moisture") {
      readings[q.parameter_code] = Number(q.measured_value)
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
    qualityReadings: readings,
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
      override_approved_by: session.userId,
      override_reason: parsed.data.reason,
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
      override_approved_by: session.userId,
      override_reason: parsed.data.reason,
      is_active: true,
    })),
  ]

  if (lineRows.length > 0) {
    await supabase.from("transaction_deductions").insert(lineRows)
  }

  await supabase
    .from("procurement_transactions")
    .update({
      gross_value_paise: calc.grossValuePaise,
      total_deductions_paise: calc.totalDeductionsPaise,
      total_bonuses_paise: calc.totalBonusesPaise,
      net_payable_paise: calc.netPayablePaise,
      requires_reacknowledgement: true,
      updated_at: new Date().toISOString(),
    })
    .eq("id", txn.id)

  await appendTransactionEvent({
    transactionId: txn.id,
    eventType: "FINANCIAL_ADJUSTMENT_CREATED",
    actorId: session.userId,
    actorRole: session.profile.role,
    payload: {
      priorMoisture: priorMoisture?.measured_value ?? null,
      adjustedMoisture: parsed.data.moistureValue,
      reason: parsed.data.reason,
      newNetPayablePaise: calc.netPayablePaise,
      requiresReacknowledgement: true,
    },
  })

  revalidatePath(`/transactions/${txn.id}`)
  revalidatePath(`/verify/${txn.verification_token}`)
  revalidatePath("/dashboard")
  return { success: true }
}
