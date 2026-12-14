import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"

import {
  buildCanonicalEventEnvelope,
  computeEventHash,
  GENESIS_HASH,
} from "@/lib/engine/hash-chain"
import { createClient } from "@/lib/supabase/server"

export async function appendTransactionEvent(params: {
  transactionId: string
  eventType: string
  actorId: string | null
  actorRole: string
  payload: Record<string, unknown>
  client?: SupabaseClient
}) {
  const supabase = params.client ?? (await createClient())

  const { data: lastEvent } = await supabase
    .from("transaction_events")
    .select("sequence_no, event_hash")
    .eq("transaction_id", params.transactionId)
    .order("sequence_no", { ascending: false })
    .limit(1)
    .maybeSingle()

  const sequenceNo = (lastEvent?.sequence_no ?? 0) + 1
  const prevHash = lastEvent?.event_hash ?? GENESIS_HASH
  const createdAt = new Date().toISOString()

  const payloadCanonicalJson = buildCanonicalEventEnvelope({
    transactionId: params.transactionId,
    sequenceNo,
    eventType: params.eventType,
    actorId: params.actorId,
    actorRole: params.actorRole,
    createdAt,
    payload: params.payload,
  })

  const eventHash = computeEventHash(prevHash, payloadCanonicalJson)

  const { error } = await supabase.from("transaction_events").insert({
    transaction_id: params.transactionId,
    sequence_no: sequenceNo,
    event_type: params.eventType,
    actor_id: params.actorId,
    actor_role: params.actorRole,
    payload_canonical_json: payloadCanonicalJson,
    prev_hash: prevHash,
    event_hash: eventHash,
    created_at: createdAt,
  })

  if (error) {
    throw new Error(`Failed to append transaction event: ${error.message}`)
  }

  return { sequenceNo, eventHash }
}
