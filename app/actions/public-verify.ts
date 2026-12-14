"use server"

import { createHash, randomBytes } from "node:crypto"
import { revalidatePath } from "next/cache"

import { canonicalizeJson } from "@/lib/engine/hash-chain"
import { rupeesToPaise } from "@/lib/engine/money"
import { createAdminClient } from "@/lib/supabase/admin"
import { appendTransactionEvent } from "@/lib/transactions/events"
import { RaiseDisputeSchema } from "@/lib/validators/procurement"

export type PublicVerifyActionState = {
  error?: string
  successMessage?: string
}

/**
 * Token-scoped farmer acknowledgement action for /verify/[token].
 * Requires no account/app installation, validates the opaque verification token,
 * and records an immutable simulated acknowledgement event.
 */
async function resolvePublicTransaction(
  admin: ReturnType<typeof createAdminClient>,
  tokenOrBagCode: string
) {
  const { data: byToken } = await admin
    .from("procurement_transactions")
    .select(
      "id, status, gross_value_paise, total_deductions_paise, total_bonuses_paise, net_payable_paise, policy_version_id, verification_token, farmers ( full_name )"
    )
    .eq("verification_token", tokenOrBagCode)
    .maybeSingle()

  if (byToken) return byToken

  const { data: bagRow } = await admin
    .from("transaction_bags")
    .select("transaction_id")
    .ilike("bag_code", tokenOrBagCode.trim())
    .maybeSingle()

  if (!bagRow) return null

  const { data: byBag } = await admin
    .from("procurement_transactions")
    .select(
      "id, status, gross_value_paise, total_deductions_paise, total_bonuses_paise, net_payable_paise, policy_version_id, verification_token, farmers ( full_name )"
    )
    .eq("id", bagRow.transaction_id)
    .maybeSingle()

  return byBag
}

export async function acknowledgeByTokenAction(
  _prev: PublicVerifyActionState | undefined,
  formData: FormData
): Promise<PublicVerifyActionState> {
  const token = String(formData.get("token") ?? "").trim()
  if (!token) return { error: "Missing verification token" }

  const admin = createAdminClient()
  const txn = await resolvePublicTransaction(admin, token)

  if (!txn) return { error: "Invalid verification token" }

  const farmer = txn.farmers as unknown as { full_name: string } | null
  const snapshotHash = createHash("sha256")
    .update(
      canonicalizeJson({
        id: txn.id,
        gross: txn.gross_value_paise,
        deductions: txn.total_deductions_paise,
        bonuses: txn.total_bonuses_paise,
        net: txn.net_payable_paise,
        policyVersionId: txn.policy_version_id,
      })
    )
    .digest("hex")

  const { error } = await admin.from("farmer_acknowledgements").insert({
    transaction_id: txn.id,
    transaction_snapshot_hash: snapshotHash,
    method: "QR_ACK",
    acknowledged_by_label: `${farmer?.full_name ?? "Farmer"} (QR Verification)`,
    is_simulated: true,
  })

  if (error) return { error: error.message }

  await admin
    .from("procurement_transactions")
    .update({
      status: txn.status === "calculated" ? "acknowledged" : txn.status,
      requires_reacknowledgement: false,
      updated_at: new Date().toISOString(),
    })
    .eq("id", txn.id)

  await appendTransactionEvent({
    transactionId: txn.id,
    eventType: "FARMER_ACKNOWLEDGEMENT_RECORDED",
    actorId: null,
    actorRole: "farmer_qr_token",
    payload: {
      method: "QR_ACK",
      snapshotHash,
      isSimulated: true,
    },
    client: admin,
  })

  revalidatePath(`/verify/${token}`)
  revalidatePath(`/verify/${txn.verification_token}`)
  revalidatePath(`/transactions/${txn.id}`)
  return {
    successMessage: "Acknowledgement recorded.",
  }
}

/**
 * Token-scoped farmer dispute creation for /verify/[token].
 */
export async function raiseDisputeByTokenAction(
  _prev: PublicVerifyActionState | undefined,
  formData: FormData
): Promise<PublicVerifyActionState> {
  const token = String(formData.get("token") ?? "").trim()
  if (!token) return { error: "Missing verification token" }

  const parsed = RaiseDisputeSchema.safeParse({
    component: formData.get("component"),
    disputedAmountRupees: formData.get("disputedAmountRupees"),
    description: formData.get("description"),
  })

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid dispute fields",
    }
  }

  const admin = createAdminClient()
  const txn = await resolvePublicTransaction(admin, token)

  if (!txn) return { error: "Invalid verification token" }

  const disputedPaise = rupeesToPaise(parsed.data.disputedAmountRupees)
  if (disputedPaise > Number(txn.net_payable_paise)) {
    return { error: "Disputed amount cannot exceed net payable amount" }
  }

  const disputeCode = `DSP-${new Date().getFullYear()}-${randomBytes(2)
    .toString("hex")
    .toUpperCase()}`

  const { data: dispute, error } = await admin
    .from("disputes")
    .insert({
      dispute_code: disputeCode,
      transaction_id: txn.id,
      component: parsed.data.component,
      disputed_amount_paise: disputedPaise,
      status: "raised",
      description: parsed.data.description,
      raised_by_role: "farmer",
    })
    .select("id")
    .single()

  if (error || !dispute) {
    return { error: error?.message ?? "Failed to submit dispute" }
  }

  let storagePath: string | null = null
  const fileEntry = formData.get("evidencePhoto")
  if (fileEntry instanceof File && fileEntry.size > 0) {
    const ext = fileEntry.name.split(".").pop() || "jpg"
    storagePath = `${txn.id}/${dispute.id}-${Date.now()}.${ext}`
    const buffer = Buffer.from(await fileEntry.arrayBuffer())
    await admin.storage
      .from("dispute-evidence")
      .upload(storagePath, buffer, { contentType: fileEntry.type || "image/jpeg" })
  }

  await admin.from("dispute_evidence").insert({
    dispute_id: dispute.id,
    evidence_type: storagePath ? "photo" : "written",
    notes: parsed.data.description,
    storage_path: storagePath,
  })

  await admin
    .from("procurement_transactions")
    .update({ status: "disputed", updated_at: new Date().toISOString() })
    .eq("id", txn.id)

  await appendTransactionEvent({
    transactionId: txn.id,
    eventType: "DISPUTE_RAISED",
    actorId: null,
    actorRole: "farmer_qr_token",
    payload: {
      disputeCode,
      component: parsed.data.component,
      disputedAmountPaise: disputedPaise,
      hasPhotoEvidence: Boolean(storagePath),
    },
    client: admin,
  })

  revalidatePath(`/verify/${token}`)
  revalidatePath(`/verify/${txn.verification_token}`)
  revalidatePath(`/transactions/${txn.id}`)
  revalidatePath("/disputes")
  revalidatePath("/dashboard")

  return {
    successMessage: `Dispute ${disputeCode} submitted and original readings preserved.`,
  }
}
