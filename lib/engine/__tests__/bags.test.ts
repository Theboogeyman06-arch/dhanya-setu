import { describe, expect, it } from "vitest"

import {
  aggregateBagWeights,
  expandBagCodeRange,
  normalizeBagCode,
} from "../bags"

describe("bag QR tagging & weight aggregation engine", () => {
  it("normalizes raw codes and scanned verification URLs cleanly", () => {
    expect(normalizeBagCode("  bag-0101  ")).toBe("BAG-0101")
    expect(normalizeBagCode("https://example.com/verify/bag-0104")).toBe(
      "BAG-0104"
    )
    expect(normalizeBagCode("/verify/BAG-2026-009?bag=bag-0099")).toBe(
      "BAG-0099"
    )
    expect(normalizeBagCode("x")).toBeNull()
    expect(normalizeBagCode("bad code with spaces")).toBeNull()
  })

  it("expands pre-printed bag rolls preserving zero-padding", () => {
    expect(expandBagCodeRange("BAG-0098", 4)).toEqual([
      "BAG-0098",
      "BAG-0099",
      "BAG-0100",
      "BAG-0101",
    ])
    expect(() => expandBagCodeRange("BAG-ABC", 5)).toThrow()
    expect(() => expandBagCodeRange("BAG-0001", 0)).toThrow()
  })

  it("aggregates bag weights in exact grams and detects completion", () => {
    const partial = aggregateBagWeights([
      { gross_kg: 50.5, tare_kg: 0.5 },
      { gross_kg: null, tare_kg: 0.5 },
    ])
    expect(partial.totalBags).toBe(2)
    expect(partial.weighedCount).toBe(1)
    expect(partial.allWeighed).toBe(false)
    expect(partial.netKg).toBe(50)

    const complete = aggregateBagWeights([
      { gross_kg: 50.5, tare_kg: 0.5 },
      { gross_kg: 49.8, tare_kg: 0.5 },
      { gross_kg: 51.2, tare_kg: 0.5 },
    ])
    expect(complete.allWeighed).toBe(true)
    expect(complete.grossKg).toBe(151.5)
    expect(complete.tareKg).toBe(1.5)
    expect(complete.netKg).toBe(150)
  })
})
