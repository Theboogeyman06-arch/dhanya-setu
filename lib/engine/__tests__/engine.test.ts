import { describe, expect, it } from "vitest"

import {
  buildCanonicalEventEnvelope,
  computeEventHash,
  GENESIS_HASH,
  verifyTransactionHashChain,
} from "../hash-chain"
import { formatINR, rupeesToPaise } from "../money"
import {
  calculateProcurement,
  calculateSettlementSummary,
} from "../policy-calculator"
import { computeNetWeightKg } from "../weight"

describe("money, weight, and formatting", () => {
  it("converts rupee strings to integer paise without float error", () => {
    expect(rupeesToPaise("2300")).toBe(230_000)
    expect(rupeesToPaise("19.99")).toBe(1999)
    expect(rupeesToPaise("218500.00")).toBe(21_850_000)
  })

  it("formats Indian Rupee numbering cleanly", () => {
    expect(formatINR(21_850_000)).toBe("₹2,18,500")
    expect(formatINR(23_000_000)).toBe("₹2,30,000")
    expect(formatINR(230_050)).toBe("₹2,300.50")
  })

  it("handles decimal kg weights and rejects tare > gross", () => {
    expect(computeNetWeightKg(1025.5, 25.5)).toBe(1000)
    expect(() => computeNetWeightKg(100, 120)).toThrow()
  })
})

describe("policy calculation engine", () => {
  it("matches MASTER.md Section 20 paddy example exactly", () => {
    const result = calculateProcurement({
      policyVersionId: "pv-paddy-v1",
      policyVersionNumber: 1,
      ratePerQuintalPaise: rupeesToPaise(2300),
      grossKg: 10200,
      tareKg: 200,
      qualityReadings: { moisture: 16 },
      deductionRules: [
        {
          code: "MOISTURE_EXCESS",
          deductionType: "moisture",
          labelEn: "Excess Moisture Deduction",
          labelKn: "ಹೆಚ್ಚುವರಿ ತೇವಾಂಶ ಕಡಿತ",
          reasonEn: "Moisture above 14% standard limit",
          reasonKn: "14% ಮಾನದಂಡಕ್ಕಿಂತ ಹೆಚ್ಚಿನ ತೇವಾಂಶ",
          kind: "excess_quality_per_unit_per_quintal",
          parameterCode: "moisture",
          thresholdValue: 14,
          ratePaisePerUnitPerQuintal: rupeesToPaise(40),
        },
        {
          code: "HANDLING_CHARGES",
          deductionType: "handling",
          labelEn: "Standard Weighing & Handling",
          labelKn: "ತೂಕ ಮತ್ತು ನಿರ್ವಹಣಾ ಶುಲ್ಕ",
          reasonEn: "Disclosed centre handling charge per policy",
          reasonKn: "ನೀತಿಯ ಪ್ರಕಾರ ಕೇಂದ್ರದ ನಿರ್ವಹಣಾ ಶುಲ್ಕ",
          kind: "flat_per_quintal",
          ratePaisePerQuintal: rupeesToPaise(35),
        },
      ],
    })

    expect(result.netKg).toBe(10000)
    expect(result.grossValuePaise).toBe(23_000_000)
    expect(result.totalDeductionsPaise).toBe(1_150_000)
    expect(result.netPayablePaise).toBe(21_850_000)
    expect(formatINR(result.netPayablePaise)).toBe("₹2,18,500")
  })

  it("supports multiple crops, percent_of_gross, fixed_paise, and bonuses", () => {
    const result = calculateProcurement({
      policyVersionId: "pv-maize-v1",
      policyVersionNumber: 1,
      ratePerQuintalPaise: rupeesToPaise(2225),
      grossKg: 5100,
      tareKg: 100,
      qualityReadings: { moisture: 11.5, foreign_matter: 1.0 },
      deductionRules: [
        {
          code: "MARKET_FEE",
          deductionType: "fee",
          labelEn: "Market Fee",
          labelKn: "ಮಾರುಕಟ್ಟೆ ಶುಲ್ಕ",
          reasonEn: "1% market fee",
          reasonKn: "1% ಮಾರುಕಟ್ಟೆ ಶುಲ್ಕ",
          kind: "percent_of_gross",
          basisPoints: 100,
        },
        {
          code: "LAB_FEE",
          deductionType: "lab",
          labelEn: "Quality Test Fee",
          labelKn: "ಪರೀಕ್ಷಾ ಶುಲ್ಕ",
          reasonEn: "Fixed test fee",
          reasonKn: "ನಿಗದಿತ ಪರೀಕ್ಷಾ ಶುಲ್ಕ",
          kind: "fixed_paise",
          amountPaise: rupeesToPaise(100),
        },
      ],
      bonusRules: [
        {
          code: "LOW_MOISTURE_BONUS",
          labelEn: "Low Moisture Quality Bonus",
          labelKn: "ಕಡಿಮೆ ತೇವಾಂಶ ಗುಣಮಟ್ಟದ ಬೋನಸ್",
          reasonEn: "Moisture <= 12%",
          reasonKn: "ತೇವಾಂಶ 12% ಅಥವಾ ಕಡಿಮೆ",
          parameterCode: "moisture",
          maxValueInclusive: 12,
          ratePaisePerQuintal: rupeesToPaise(25),
        },
      ],
    })

    expect(result.netKg).toBe(5000)
    expect(result.grossValuePaise).toBe(11_125_000) // ₹1,11,250
    expect(result.totalDeductionsPaise).toBe(111_250 + 10_000) // ₹1,112.50 + ₹100 = ₹1,212.50
    expect(result.totalBonusesPaise).toBe(125_000) // ₹1,250
    expect(result.netPayablePaise).toBe(11_128_750)
  })

  it("separates disputed, undisputed, initiated, and completed payments", () => {
    const settlement = calculateSettlementSummary({
      netPayablePaise: 21_850_000,
      disputes: [{ status: "under_review", disputedAmountPaise: 800_000 }],
      payments: [
        { status: "completed", amountPaise: 10_000_000 },
        { status: "initiated", amountPaise: 11_050_000 },
      ],
    })

    expect(settlement.disputedPaise).toBe(800_000)
    expect(settlement.undisputedPaise).toBe(21_050_000)
    expect(settlement.completedPaidPaise).toBe(10_000_000)
    expect(settlement.initiatedPendingPaise).toBe(11_050_000)
    expect(settlement.remainingPayablePaise).toBe(11_050_000)
  })
})

describe("SHA-256 hash chain", () => {
  it("verifies an intact event chain and detects tampering or gaps", () => {
    const txnId = "txn-123"
    const payload1 = buildCanonicalEventEnvelope({
      transactionId: txnId,
      sequenceNo: 1,
      eventType: "TRANSACTION_INITIATED",
      actorId: "op-1",
      actorRole: "operator",
      createdAt: "2026-12-14T07:00:00Z",
      payload: { crop: "Paddy", netKg: 10000 },
    })
    const hash1 = computeEventHash(GENESIS_HASH, payload1)

    const payload2 = buildCanonicalEventEnvelope({
      transactionId: txnId,
      sequenceNo: 2,
      eventType: "CALCULATION_GENERATED",
      actorId: "op-1",
      actorRole: "operator",
      createdAt: "2026-12-14T07:05:00Z",
      payload: { netPayablePaise: 21_850_000 },
    })
    const hash2 = computeEventHash(hash1, payload2)

    const events = [
      {
        sequenceNo: 1,
        eventType: "TRANSACTION_INITIATED",
        actorId: "op-1",
        actorRole: "operator",
        createdAt: "2026-12-14T07:00:00Z",
        payloadCanonicalJson: payload1,
        prevHash: GENESIS_HASH,
        eventHash: hash1,
      },
      {
        sequenceNo: 2,
        eventType: "CALCULATION_GENERATED",
        actorId: "op-1",
        actorRole: "operator",
        createdAt: "2026-12-14T07:05:00Z",
        payloadCanonicalJson: payload2,
        prevHash: hash1,
        eventHash: hash2,
      },
    ]

    expect(verifyTransactionHashChain(events)).toEqual({
      valid: true,
      checkedCount: 2,
      brokenAtSequence: null,
      reason: null,
    })

    const tampered = [
      { ...events[0], payloadCanonicalJson: '{"tampered":true}' },
      events[1],
    ]
    const verification = verifyTransactionHashChain(tampered)
    expect(verification.valid).toBe(false)
    expect(verification.brokenAtSequence).toBe(1)

    const gapped = [{ ...events[1], sequenceNo: 2 }]
    expect(verifyTransactionHashChain(gapped).valid).toBe(false)
  })
})
