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

describe("money and formatting", () => {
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
          ratePaisePerUnitPerQuintal: rupeesToPaise(40), // 2% * ₹40 * 100 qtl = ₹8,000
        },
        {
          code: "HANDLING_CHARGES",
          deductionType: "handling",
          labelEn: "Standard Weighing & Handling",
          labelKn: "ತೂಕ ಮತ್ತು ನಿರ್ವಹಣಾ ಶುಲ್ಕ",
          reasonEn: "Disclosed centre handling charge per policy",
          reasonKn: "ನೀತಿಯ ಪ್ರಕಾರ ಕೇಂದ್ರದ ನಿರ್ವಹಣಾ ಶುಲ್ಕ",
          kind: "flat_per_quintal",
          ratePaisePerQuintal: rupeesToPaise(35), // ₹35 * 100 qtl = ₹3,500
        },
      ],
    })

    expect(result.netKg).toBe(10000)
    expect(result.grossValuePaise).toBe(23_000_000) // ₹2,30,000
    expect(result.totalDeductionsPaise).toBe(1_150_000) // ₹11,500
    expect(result.netPayablePaise).toBe(21_850_000) // ₹2,18,500
    expect(formatINR(result.netPayablePaise)).toBe("₹2,18,500")
  })

  it("supports multiple crops and quality bonuses", () => {
    const result = calculateProcurement({
      policyVersionId: "pv-maize-v1",
      policyVersionNumber: 1,
      ratePerQuintalPaise: rupeesToPaise(2225),
      grossKg: 5100,
      tareKg: 100,
      qualityReadings: { moisture: 11.5, foreign_matter: 1.0 },
      deductionRules: [
        {
          code: "MOISTURE_EXCESS",
          deductionType: "moisture",
          labelEn: "Excess Moisture",
          labelKn: "ಹೆಚ್ಚುವರಿ ತೇವಾಂಶ",
          reasonEn: "Above 14%",
          reasonKn: "14% ಕ್ಕಿಂತ ಹೆಚ್ಚು",
          kind: "excess_quality_per_unit_per_quintal",
          parameterCode: "moisture",
          thresholdValue: 14,
          ratePaisePerUnitPerQuintal: rupeesToPaise(30),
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

    expect(result.netKg).toBe(5000) // 50 qtl
    expect(result.grossValuePaise).toBe(11_125_000) // ₹1,11,250
    expect(result.totalDeductionsPaise).toBe(0)
    expect(result.totalBonusesPaise).toBe(125_000) // 50 * ₹25 = ₹1,250
    expect(result.netPayablePaise).toBe(11_250_000) // ₹1,12,500
  })

  it("separates disputed, undisputed, initiated, and completed payments", () => {
    const settlement = calculateSettlementSummary({
      netPayablePaise: 21_850_000, // ₹2,18,500
      disputes: [{ status: "under_review", disputedAmountPaise: 800_000 }], // ₹8,000
      payments: [
        { status: "completed", amountPaise: 10_000_000 }, // ₹1,00,000 paid
        { status: "initiated", amountPaise: 11_050_000 }, // ₹1,10,500 initiated only
      ],
    })

    expect(settlement.disputedPaise).toBe(800_000)
    expect(settlement.undisputedPaise).toBe(21_050_000) // ₹2,10,500
    expect(settlement.completedPaidPaise).toBe(10_000_000)
    expect(settlement.initiatedPendingPaise).toBe(11_050_000)
    expect(settlement.remainingPayablePaise).toBe(11_050_000)
  })
})

describe("SHA-256 hash chain", () => {
  it("verifies an intact event chain and detects tampering", () => {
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

    // Simulate tampering with event 1 payload
    const tampered = [
      { ...events[0], payloadCanonicalJson: '{"tampered":true}' },
      events[1],
    ]
    const verification = verifyTransactionHashChain(tampered)
    expect(verification.valid).toBe(false)
    expect(verification.brokenAtSequence).toBe(1)
  })
})
