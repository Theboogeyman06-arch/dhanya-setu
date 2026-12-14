import { createHash } from "node:crypto"

export const GENESIS_HASH = "0".repeat(64)

/**
 * Produces a deterministic JSON string with recursively sorted keys
 * so canonical event hashing is order-independent for object properties.
 */
export function canonicalizeJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalizeJson(item)).join(",")}]`
  }
  const record = value as Record<string, unknown>
  const sortedKeys = Object.keys(record).sort()
  const entries = sortedKeys
    .filter((key) => record[key] !== undefined)
    .map((key) => `${JSON.stringify(key)}:${canonicalizeJson(record[key])}`)
  return `{${entries.join(",")}}`
}

/**
 * Computes H_i = SHA256(H_{i-1} || canonicalEventJson)
 */
export function computeEventHash(
  prevHash: string,
  canonicalEventJson: string
): string {
  return createHash("sha256")
    .update(`${prevHash}|${canonicalEventJson}`, "utf8")
    .digest("hex")
}

export type HashChainEventRecord = {
  sequenceNo: number
  eventType: string
  actorId: string | null
  actorRole: string
  createdAt: string
  payloadCanonicalJson: string
  prevHash: string
  eventHash: string
}

export function buildCanonicalEventEnvelope(params: {
  transactionId: string
  sequenceNo: number
  eventType: string
  actorId: string | null
  actorRole: string
  createdAt: string
  payload: Record<string, unknown>
}): string {
  return canonicalizeJson({
    transactionId: params.transactionId,
    sequenceNo: params.sequenceNo,
    eventType: params.eventType,
    actorId: params.actorId,
    actorRole: params.actorRole,
    createdAt: params.createdAt,
    payload: params.payload,
  })
}

export type HashChainVerificationResult = {
  valid: boolean
  checkedCount: number
  brokenAtSequence: number | null
  reason: string | null
}

/**
 * Verifies sequence continuity, prev_hash chaining, and SHA-256 digests.
 * Note: Proves recorded data integrity since capture, not physical measurement truthfulness.
 */
export function verifyTransactionHashChain(
  events: HashChainEventRecord[]
): HashChainVerificationResult {
  if (events.length === 0) {
    return {
      valid: false,
      checkedCount: 0,
      brokenAtSequence: null,
      reason: "No events found in transaction history",
    }
  }

  const ordered = [...events].sort((a, b) => a.sequenceNo - b.sequenceNo)
  let expectedPrevHash = GENESIS_HASH

  for (let idx = 0; idx < ordered.length; idx++) {
    const event = ordered[idx]
    const expectedSeq = idx + 1

    if (event.sequenceNo !== expectedSeq) {
      return {
        valid: false,
        checkedCount: idx,
        brokenAtSequence: event.sequenceNo,
        reason: `Sequence gap: expected ${expectedSeq}, found ${event.sequenceNo}`,
      }
    }

    if (event.prevHash !== expectedPrevHash) {
      return {
        valid: false,
        checkedCount: idx,
        brokenAtSequence: event.sequenceNo,
        reason: `Broken chain link at sequence ${event.sequenceNo}`,
      }
    }

    const expectedHash = computeEventHash(
      event.prevHash,
      event.payloadCanonicalJson
    )
    if (event.eventHash !== expectedHash) {
      return {
        valid: false,
        checkedCount: idx,
        brokenAtSequence: event.sequenceNo,
        reason: `Hash mismatch at sequence ${event.sequenceNo}`,
      }
    }

    expectedPrevHash = event.eventHash
  }

  return {
    valid: true,
    checkedCount: ordered.length,
    brokenAtSequence: null,
    reason: null,
  }
}
