import { assertSafePaise, divideRoundHalfUp, formatINR } from "./money"
import { GRAMS_PER_QUINTAL, kgToGrams } from "./weight"

export type QualityParameterDefinition = {
  code: string
  nameEn: string
  nameKn: string
  unit: string
  thresholdValue: number
  comparison: "max" | "min" // "max" = measured should be <= threshold; "min" = >= threshold
  required: boolean
}

export type DeductionRuleDefinition =
  | {
      code: string
      deductionType: string
      labelEn: string
      labelKn: string
      reasonEn: string
      reasonKn: string
      kind: "excess_quality_per_unit_per_quintal"
      parameterCode: string
      thresholdValue: number
      /** Paise deducted per 1 unit above threshold per quintal */
      ratePaisePerUnitPerQuintal: number
    }
  | {
      code: string
      deductionType: string
      labelEn: string
      labelKn: string
      reasonEn: string
      reasonKn: string
      kind: "flat_per_quintal"
      ratePaisePerQuintal: number
    }
  | {
      code: string
      deductionType: string
      labelEn: string
      labelKn: string
      reasonEn: string
      reasonKn: string
      kind: "percent_of_gross"
      /** Basis points (100 bps = 1.00%) */
      basisPoints: number
    }
  | {
      code: string
      deductionType: string
      labelEn: string
      labelKn: string
      reasonEn: string
      reasonKn: string
      kind: "fixed_paise"
      amountPaise: number
    }

export type BonusRuleDefinition = {
  code: string
  labelEn: string
  labelKn: string
  reasonEn: string
  reasonKn: string
  parameterCode: string
  maxValueInclusive: number
  ratePaisePerQuintal: number
}

export type PolicyCalculationInput = {
  policyVersionId: string
  policyVersionNumber: number
  ratePerQuintalPaise: number
  grossKg: number
  tareKg: number
  acceptedKg?: number
  qualityReadings: Record<string, number>
  deductionRules: DeductionRuleDefinition[]
  bonusRules?: BonusRuleDefinition[]
}

export type ComputedDeductionLine = {
  ruleCode: string
  deductionType: string
  labelEn: string
  labelKn: string
  reasonEn: string
  reasonKn: string
  amountPaise: number
  calculationBasis: string
}

export type ComputedBonusLine = {
  ruleCode: string
  labelEn: string
  labelKn: string
  reasonEn: string
  reasonKn: string
  amountPaise: number
  calculationBasis: string
}

export type PolicyCalculationResult = {
  policyVersionId: string
  policyVersionNumber: number
  grossKg: number
  tareKg: number
  netKg: number
  acceptedKg: number
  ratePerQuintalPaise: number
  grossValuePaise: number
  deductions: ComputedDeductionLine[]
  bonuses: ComputedBonusLine[]
  totalDeductionsPaise: number
  totalBonusesPaise: number
  netPayablePaise: number
}

/**
 * Deterministic policy calculation engine:
 *   V_g = W_a * R
 *   V_n = V_g - D + B
 * All monetary math runs in integer paise via BigInt intermediate products.
 */
export function calculateProcurement(
  input: PolicyCalculationInput
): PolicyCalculationResult {
  const ratePaise = assertSafePaise(input.ratePerQuintalPaise, "ratePerQuintalPaise")
  const grossGrams = kgToGrams(input.grossKg)
  const tareGrams = kgToGrams(input.tareKg)
  const netGrams = grossGrams - tareGrams

  if (netGrams <= 0) {
    throw new Error("Net weight must be greater than zero")
  }

  const acceptedGrams =
    input.acceptedKg !== undefined ? kgToGrams(input.acceptedKg) : netGrams
  if (acceptedGrams <= 0 || acceptedGrams > netGrams) {
    throw new Error("Accepted weight must be > 0 and <= net weight")
  }

  const grossValuePaise = divideRoundHalfUp(
    BigInt(acceptedGrams) * BigInt(ratePaise),
    BigInt(GRAMS_PER_QUINTAL)
  )

  const quintalsDisplay = (acceptedGrams / GRAMS_PER_QUINTAL).toFixed(2).replace(/\.00$/, "")
  const deductions: ComputedDeductionLine[] = []

  for (const rule of input.deductionRules) {
    if (rule.kind === "excess_quality_per_unit_per_quintal") {
      const measured = input.qualityReadings[rule.parameterCode]
      if (measured === undefined || measured <= rule.thresholdValue) {
        continue
      }
      // Compute excess in milli-units to avoid floating point subtraction error
      const measuredMilli = Math.round(measured * 1000)
      const thresholdMilli = Math.round(rule.thresholdValue * 1000)
      const excessMilli = measuredMilli - thresholdMilli
      const ratePerUnit = assertSafePaise(
        rule.ratePaisePerUnitPerQuintal,
        rule.code
      )
      // amount = (excessMilli / 1000) * (acceptedGrams / 100_000) * ratePerUnit
      const amountPaise = divideRoundHalfUp(
        BigInt(excessMilli) * BigInt(acceptedGrams) * BigInt(ratePerUnit),
        BigInt(1000) * BigInt(GRAMS_PER_QUINTAL)
      )
      if (amountPaise > 0) {
        const excessDisplay = (excessMilli / 1000).toString()
        deductions.push({
          ruleCode: rule.code,
          deductionType: rule.deductionType,
          labelEn: rule.labelEn,
          labelKn: rule.labelKn,
          reasonEn: rule.reasonEn,
          reasonKn: rule.reasonKn,
          amountPaise,
          calculationBasis: `${measured} vs ${rule.thresholdValue} threshold (+${excessDisplay} excess) × ${formatINR(ratePerUnit)}/unit/qtl × ${quintalsDisplay} qtl`,
        })
      }
    } else if (rule.kind === "flat_per_quintal") {
      const ratePerQtl = assertSafePaise(rule.ratePaisePerQuintal, rule.code)
      const amountPaise = divideRoundHalfUp(
        BigInt(acceptedGrams) * BigInt(ratePerQtl),
        BigInt(GRAMS_PER_QUINTAL)
      )
      if (amountPaise > 0) {
        deductions.push({
          ruleCode: rule.code,
          deductionType: rule.deductionType,
          labelEn: rule.labelEn,
          labelKn: rule.labelKn,
          reasonEn: rule.reasonEn,
          reasonKn: rule.reasonKn,
          amountPaise,
          calculationBasis: `${formatINR(ratePerQtl)}/qtl × ${quintalsDisplay} qtl`,
        })
      }
    } else if (rule.kind === "percent_of_gross") {
      const bps = assertSafePaise(rule.basisPoints, rule.code)
      const amountPaise = divideRoundHalfUp(
        BigInt(grossValuePaise) * BigInt(bps),
        BigInt(10_000)
      )
      if (amountPaise > 0) {
        deductions.push({
          ruleCode: rule.code,
          deductionType: rule.deductionType,
          labelEn: rule.labelEn,
          labelKn: rule.labelKn,
          reasonEn: rule.reasonEn,
          reasonKn: rule.reasonKn,
          amountPaise,
          calculationBasis: `${(bps / 100).toFixed(2)}% of ${formatINR(grossValuePaise)}`,
        })
      }
    } else if (rule.kind === "fixed_paise") {
      const amountPaise = assertSafePaise(rule.amountPaise, rule.code)
      if (amountPaise > 0) {
        deductions.push({
          ruleCode: rule.code,
          deductionType: rule.deductionType,
          labelEn: rule.labelEn,
          labelKn: rule.labelKn,
          reasonEn: rule.reasonEn,
          reasonKn: rule.reasonKn,
          amountPaise,
          calculationBasis: `Fixed policy charge: ${formatINR(amountPaise)}`,
        })
      }
    }
  }

  const bonuses: ComputedBonusLine[] = []
  for (const bonus of input.bonusRules ?? []) {
    const measured = input.qualityReadings[bonus.parameterCode]
    if (measured === undefined || measured > bonus.maxValueInclusive) {
      continue
    }
    const ratePerQtl = assertSafePaise(bonus.ratePaisePerQuintal, bonus.code)
    const amountPaise = divideRoundHalfUp(
      BigInt(acceptedGrams) * BigInt(ratePerQtl),
      BigInt(GRAMS_PER_QUINTAL)
    )
    if (amountPaise > 0) {
      bonuses.push({
        ruleCode: bonus.code,
        labelEn: bonus.labelEn,
        labelKn: bonus.labelKn,
        reasonEn: bonus.reasonEn,
        reasonKn: bonus.reasonKn,
        amountPaise,
        calculationBasis: `${bonus.parameterCode} ${measured} ≤ ${bonus.maxValueInclusive} × ${formatINR(ratePerQtl)}/qtl × ${quintalsDisplay} qtl`,
      })
    }
  }

  const totalDeductionsPaise = deductions.reduce(
    (sum, item) => assertSafePaise(sum + item.amountPaise, "totalDeductionsPaise"),
    0
  )
  const totalBonusesPaise = bonuses.reduce(
    (sum, item) => assertSafePaise(sum + item.amountPaise, "totalBonusesPaise"),
    0
  )
  const netPayablePaise = assertSafePaise(
    Math.max(0, grossValuePaise - totalDeductionsPaise + totalBonusesPaise),
    "netPayablePaise"
  )

  return {
    policyVersionId: input.policyVersionId,
    policyVersionNumber: input.policyVersionNumber,
    grossKg: grossGrams / 1000,
    tareKg: tareGrams / 1000,
    netKg: netGrams / 1000,
    acceptedKg: acceptedGrams / 1000,
    ratePerQuintalPaise: ratePaise,
    grossValuePaise,
    deductions,
    bonuses,
    totalDeductionsPaise,
    totalBonusesPaise,
    netPayablePaise,
  }
}

export type DisputeSlice = {
  status: string
  disputedAmountPaise: number
  approvedAdjustmentPaise?: number
}

export type PaymentSlice = {
  status: string
  amountPaise: number
}

export type SettlementSummary = {
  totalCalculatedPaise: number
  disputedPaise: number
  undisputedPaise: number
  approvedSettlementPaise: number
  completedPaidPaise: number
  initiatedPendingPaise: number
  remainingPayablePaise: number
}

const OPEN_DISPUTE_STATUSES = new Set([
  "raised",
  "evidence_preserved",
  "under_review",
])

const INITIATED_PAYMENT_STATUSES = new Set([
  "pending",
  "initiated",
  "processing",
])

/**
 * Separates disputed vs undisputed portions and initiated vs completed payments.
 */
export function calculateSettlementSummary(params: {
  netPayablePaise: number
  disputes: DisputeSlice[]
  payments: PaymentSlice[]
}): SettlementSummary {
  const totalCalculatedPaise = assertSafePaise(
    params.netPayablePaise,
    "netPayablePaise"
  )

  const disputedPaise = params.disputes
    .filter((d) => OPEN_DISPUTE_STATUSES.has(d.status))
    .reduce((sum, d) => sum + assertSafePaise(d.disputedAmountPaise, "dispute"), 0)

  const cappedDisputed = Math.min(totalCalculatedPaise, disputedPaise)
  const undisputedPaise = Math.max(0, totalCalculatedPaise - cappedDisputed)

  const adjustmentAddedPaise = params.disputes
    .filter((d) => !OPEN_DISPUTE_STATUSES.has(d.status))
    .reduce(
      (sum, d) => sum + assertSafePaise(d.approvedAdjustmentPaise ?? 0, "adj"),
      0
    )

  const approvedSettlementPaise = Math.max(
    0,
    totalCalculatedPaise - cappedDisputed + adjustmentAddedPaise
  )

  const completedPaidPaise = params.payments
    .filter((p) => p.status === "completed")
    .reduce((sum, p) => sum + assertSafePaise(p.amountPaise, "completedPayment"), 0)

  const initiatedPendingPaise = params.payments
    .filter((p) => INITIATED_PAYMENT_STATUSES.has(p.status))
    .reduce((sum, p) => sum + assertSafePaise(p.amountPaise, "pendingPayment"), 0)

  const remainingPayablePaise = Math.max(
    0,
    approvedSettlementPaise - completedPaidPaise
  )

  return {
    totalCalculatedPaise,
    disputedPaise: cappedDisputed,
    undisputedPaise,
    approvedSettlementPaise,
    completedPaidPaise,
    initiatedPendingPaise,
    remainingPayablePaise,
  }
}
