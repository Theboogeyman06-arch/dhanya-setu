import { gramsToKg, kgToGrams } from "./weight"

export type BagWeightRow = {
  gross_kg: number | null
  tare_kg: number | null
  net_kg?: number | null
}

export type BagWeightSummary = {
  totalBags: number
  weighedCount: number
  allWeighed: boolean
  grossKg: number
  tareKg: number
  netKg: number
}

/**
 * Extracts and normalizes a bag QR code from raw text (`BAG-0101`) or a scanned URL (`.../verify/BAG-0101`).
 */
export function normalizeBagCode(raw: string): string | null {
  let candidate = raw.trim()
  if (!candidate) return null

  if (/^https?:\/\//i.test(candidate) || candidate.includes("/")) {
    try {
      const parsed = /^https?:\/\//i.test(candidate)
        ? new URL(candidate)
        : new URL(candidate, "https://dhanya-setu.local")
      const queryBag = parsed.searchParams.get("bag")
      if (queryBag) {
        candidate = queryBag.trim()
      } else {
        const parts = parsed.pathname.split("/").filter(Boolean)
        candidate = parts[parts.length - 1] ?? ""
      }
    } catch {
      const parts = candidate.split("/").filter(Boolean)
      candidate = parts[parts.length - 1] ?? ""
    }
  }

  const normalized = candidate.trim().toUpperCase()
  if (!/^[A-Z0-9][A-Z0-9_-]{2,47}$/.test(normalized)) {
    return null
  }
  return normalized
}

/**
 * Expands a pre-printed sequential bag roll (e.g. start `BAG-0101`, count `20`).
 */
export function expandBagCodeRange(startRaw: string, count: number): string[] {
  const start = normalizeBagCode(startRaw)
  if (!start) {
    throw new Error("Enter a valid starting bag code (e.g. BAG-0101)")
  }
  if (!Number.isInteger(count) || count < 1 || count > 500) {
    throw new Error("Bag count must be between 1 and 500")
  }

  const match = start.match(/^(.*?)(\d+)$/)
  if (!match) {
    throw new Error(
      "Starting bag code must end with digits to expand a roll (e.g. BAG-0101)"
    )
  }

  const [, prefix, digits] = match
  const baseNum = Number.parseInt(digits, 10)
  const padLen = digits.length

  const codes: string[] = []
  for (let i = 0; i < count; i += 1) {
    const numStr = String(baseNum + i).padStart(padLen, "0")
    codes.push(`${prefix}${numStr}`)
  }
  return codes
}

/**
 * Aggregates bag weights using exact integer-gram arithmetic.
 */
export function aggregateBagWeights(bags: BagWeightRow[]): BagWeightSummary {
  const totalBags = bags.length
  let weighedCount = 0
  let grossGrams = 0
  let tareGrams = 0
  let netGrams = 0

  for (const bag of bags) {
    if (bag.gross_kg !== null && bag.gross_kg !== undefined) {
      const gGrams = kgToGrams(Number(bag.gross_kg))
      const tGrams = kgToGrams(Number(bag.tare_kg ?? 0))
      const nGrams =
        bag.net_kg !== null && bag.net_kg !== undefined
          ? kgToGrams(Number(bag.net_kg))
          : gGrams - tGrams

      if (gGrams > 0 && nGrams > 0) {
        weighedCount += 1
        grossGrams += gGrams
        tareGrams += tGrams
        netGrams += nGrams
      }
    }
  }

  return {
    totalBags,
    weighedCount,
    allWeighed: totalBags > 0 && weighedCount === totalBags,
    grossKg: gramsToKg(grossGrams),
    tareKg: gramsToKg(tareGrams),
    netKg: gramsToKg(netGrams),
  }
}
