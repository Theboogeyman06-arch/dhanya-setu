/**
 * Weight utilities using kilograms as primary unit and integer grams internally
 * for exact arithmetic without IEEE-754 floating-point drift.
 */

export const GRAMS_PER_KG = 1000
export const GRAMS_PER_QUINTAL = 100_000

/**
 * Converts a kg value (number or decimal string, up to 3 decimals) to integer grams.
 */
export function kgToGrams(kg: string | number): number {
  const raw = typeof kg === "number" ? kg.toFixed(3) : kg.trim()
  if (!/^-?\d+(\.\d+)?$/.test(raw)) {
    throw new Error(`Invalid kg value: "${raw}"`)
  }
  const negative = raw.startsWith("-")
  const unsigned = negative ? raw.slice(1) : raw
  const [whole, frac = ""] = unsigned.split(".")
  const padded = (frac + "000").slice(0, 3)
  const extra = frac.length > 3 ? Number(frac[3]) : 0
  let grams = Number(whole) * GRAMS_PER_KG + Number(padded)
  if (extra >= 5) {
    grams += 1
  }
  return negative ? -grams : grams
}

export function gramsToKg(grams: number): number {
  return grams / GRAMS_PER_KG
}

export function gramsToKgString(grams: number): string {
  const negative = grams < 0
  const abs = Math.abs(Math.round(grams))
  const whole = Math.floor(abs / GRAMS_PER_KG)
  const rem = abs % GRAMS_PER_KG
  const prefix = negative ? "-" : ""
  if (rem === 0) return `${prefix}${whole}`
  return `${prefix}${whole}.${String(rem).padStart(3, "0").replace(/0+$/, "")}`
}

export function formatWeightDisplay(kg: number): {
  kgText: string
  quintalsText: string
} {
  const kgFormatter = new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 3,
  })
  const quintalFormatter = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 3,
  })
  return {
    kgText: `${kgFormatter.format(kg)} kg`,
    quintalsText: `${quintalFormatter.format(kg / 100)} qtl`,
  }
}

export function computeNetWeightKg(grossKg: number, tareKg: number): number {
  const netGrams = kgToGrams(grossKg) - kgToGrams(tareKg)
  if (netGrams < 0) {
    throw new Error("Net weight cannot be negative (tare exceeds gross weight)")
  }
  return gramsToKg(netGrams)
}
