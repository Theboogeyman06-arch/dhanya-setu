/**
 * Monetary utilities using integer paise (1 INR = 100 paise).
 * Never uses floating-point arithmetic for monetary storage or calculations.
 */

export function assertSafePaise(paise: number, label = "amount"): number {
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError(`Expected safe integer paise for ${label}, got ${paise}`)
  }
  return paise
}

/**
 * Parses a decimal rupee string (e.g. "2300", "2300.5", "2300.50") into integer paise
 * using exact string manipulation rather than floating-point multiplication.
 */
export function rupeesToPaise(input: string | number): number {
  const raw = typeof input === "number" ? input.toString() : input.trim()
  if (!/^-?\d+(\.\d+)?$/.test(raw)) {
    throw new Error(`Invalid rupee amount: "${raw}"`)
  }
  const negative = raw.startsWith("-")
  const unsigned = negative ? raw.slice(1) : raw
  const [wholePart, fracPart = ""] = unsigned.split(".")
  const paddedFrac = (fracPart + "00").slice(0, 2)
  const extraDigit = fracPart.length > 2 ? Number(fracPart[2]) : 0

  let paise = Number(wholePart) * 100 + Number(paddedFrac)
  if (extraDigit >= 5) {
    paise += 1
  }
  const result = negative ? -paise : paise
  return assertSafePaise(result, "rupeesToPaise")
}

/**
 * Deterministic half-up integer division for BigInt numerators and denominators.
 */
export function divideRoundHalfUp(numerator: bigint, denominator: bigint): number {
  if (denominator <= BigInt(0)) {
    throw new RangeError("Denominator must be positive")
  }
  const negative = numerator < BigInt(0)
  const absNum = negative ? -numerator : numerator
  const quotient = absNum / denominator
  const remainder = absNum % denominator
  const rounded = remainder * BigInt(2) >= denominator ? quotient + BigInt(1) : quotient
  const signed = negative ? -rounded : rounded
  const asNumber = Number(signed)
  return assertSafePaise(asNumber, "divideRoundHalfUp")
}

/**
 * Formats integer paise into Indian Rupee (INR) display string (e.g. "₹2,18,500").
 */
export function formatINR(
  paise: number,
  options: { showDecimals?: boolean } = {}
): string {
  assertSafePaise(paise, "formatINR")
  const wholeRupees = Math.trunc(paise / 100)
  const remPaise = Math.abs(paise % 100)
  const showDecimals = options.showDecimals ?? remPaise !== 0

  if (!showDecimals) {
    const formattedWhole = new Intl.NumberFormat("en-IN", {
      maximumFractionDigits: 0,
    }).format(wholeRupees)
    return `₹${formattedWhole}`
  }

  const sign = paise < 0 && wholeRupees === 0 ? "-" : ""
  const formattedWhole = new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(Math.abs(wholeRupees))
  const prefix = paise < 0 ? "-₹" : "₹"
  return `${sign}${prefix}${formattedWhole}.${String(remPaise).padStart(2, "0")}`
}
