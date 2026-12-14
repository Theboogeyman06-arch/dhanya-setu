"use server"

import { randomBytes } from "node:crypto"
import { revalidatePath } from "next/cache"

import { requireRole } from "@/lib/auth/session"
import { rupeesToPaise } from "@/lib/engine/money"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { appendTransactionEvent } from "@/lib/transactions/events"
import {
  RaiseDisputeSchema,
  ResolveDisputeSchema,
} from "@/lib/validators/procurement"

export type DisputeActionState = {
  error?: string
  success?: boolean
}

export async function raiseDisputeAction(
  _prev: DisputeActionState | undefined,
  formData: FormData
): Promise<DisputeActionState> {
  const session = await requireRole([
    "operator",
    "centre_manager",
    "buyer_admin",
    "farmer",
  ])

  const transactionId = String(formData.get("transactionId") ?? "")
  const parsed = RaiseDisputeSchema.safeParse({
    component: formData.get("component"),
    disputedAmountRupees: formData.get("disputedAmountRupees"),
    description: formData.get("description"),
  })

  if (!transactionId || !parsed.success) {
    return {
      error: parsed.success
        ? "Missing transaction ID"
        : (parsed.error.issues[0]?.message ?? "Invalid dispute fields"),
    }
  }

  const supabase = await createClient()
  const { data: txn } = await supabase
    .from("procurement_transactions")
    .select("id, verification_token, net_payable_paise")
    .eq("id", transactionId)
    .maybeSingle()

  if (!txn) return { error: "Transaction not found" }

  const disputedPaise = rupeesToPaise(parsed.data.disputedAmountRupees)
  if (disputedPaise > Number(txn.net_payable_paise)) {
    return {
      error: "Disputed amount cannot exceed net payable amount",
    }
  }

  const disputeCode = `DSP-${new Date().getFullYear()}-${randomBytes(2)
    .toString("hex")
    .toUpperCase()}`

  const { data: dispute, error } = await supabase
    .from("disputes")
    .insert({
      dispute_code: disputeCode,
      transaction_id: txn.id,
      component: parsed.data.component,
      disputed_amount_paise: disputedPaise,
      status: "raised",
      description: parsed.data.description,
      raised_by_role: session.profile.role,
      raised_by_profile_id: session.userId,
    })
    .select("id")
    .single()

  if (error || !dispute) {
    return { error: error?.message ?? "Failed to create dispute" }
  }

  // Optional photo evidence upload to Supabase Storage
  let storagePath: string | null = null
  const fileEntry = formData.get("evidencePhoto")
  if (fileEntry instanceof File && fileEntry.size > 0) {
    const admin = createAdminClient()
    const ext = fileEntry.name.split(".").pop() || "jpg"
    storagePath = `${txn.id}/${dispute.id}-${Date.now()}.${ext}`
    const buffer = Buffer.from(await fileEntry.arrayBuffer())
    await admin.storage
      .from("dispute-evidence")
      .upload(storagePath, buffer, { contentType: fileEntry.type || "image/jpeg" })
  }

  await supabase.from("dispute_evidence").insert({
    dispute_id: dispute.id,
    evidence_type: storagePath ? "photo" : "written",
    notes: parsed.data.description,
    storage_path: storagePath,
    uploaded_by: session.userId,
  })

  await supabase
    .from("procurement_transactions")
    .update({ status: "disputed", updated_at: new Date().toISOString() })
    .eq("id", txn.id)

  await appendTransactionEvent({
    transactionId: txn.id,
    eventType: "DISPUTE_RAISED",
    actorId: session.userId,
    actorRole: session.profile.role,
    payload: {
      disputeCode,
      component: parsed.data.component,
      disputedAmountPaise: disputedPaise,
      hasPhotoEvidence: Boolean(storagePath),
    },
  })

  revalidatePath(`/transactions/${txn.id}`)
  revalidatePath(`/verify/${txn.verification_token}`)
  revalidatePath("/disputes")
  revalidatePath("/dashboard")
  return { success: true }
}

export async function reviewDisputeAction(
  _prev: DisputeActionState | undefined,
  formData: FormData
): Promise<DisputeActionState> {
  const session = await requireRole(["centre_manager", "buyer_admin"])

  const parsed = ResolveDisputeSchema.safeParse({
    disputeId: formData.get("disputeId"),
    decision: formData.get("decision"),
    approvedAdjustmentRupees: formData.get("approvedAdjustmentRupees") || "0",
    resolutionNotes: formData.get("resolutionNotes"),
  })

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid resolution inputs",
    }
  }

  const supabase = await createClient()
  const { data: dispute } = await supabase
    .from("disputes")
    .select("id, dispute_code, transaction_id, procurement_transactions ( verification_token )")
    .eq("id", parsed.data.disputeId)
    .maybeSingle()

  if (!dispute) return { error: "Dispute not found" }

  const adjPaise = rupeesToPaise(parsed.data.approvedAdjustmentRupees)
  const resolvedAt =
    parsed.data.decision === "under_review" ? null : new Date().toISOString()

  const { error: updErr } = await supabase
    .from("disputes")
    .update({
      status: parsed.data.decision,
      resolved_at: resolvedAt,
      updated_at: new Date().toISOString(),
    })
    .eq("id", dispute.id)

  if (updErr) return { error: updErr.message }

  await supabase.from("dispute_resolutions").insert({
    dispute_id: dispute.id,
    decision: parsed.data.decision,
    approved_adjustment_paise: adjPaise,
    resolution_notes: parsed.data.resolutionNotes,
    resolved_by: session.userId,
  })

  await appendTransactionEvent({
    transactionId: dispute.transaction_id,
    eventType:
      parsed.data.decision === "under_review"
        ? "DISPUTE_UNDER_REVIEW"
        : "DISPUTE_RESOLVED",
    actorId: session.userId,
    actorRole: session.profile.role,
    payload: {
      disputeCode: dispute.dispute_code,
      decision: parsed.data.decision,
      approvedAdjustmentPaise: adjPaise,
    },
  })

  const txnRel = dispute.procurement_transactions as unknown as {
    verification_token: string
  } | null
  revalidatePath(`/transactions/${dispute.transaction_id}`)
  if (txnRel?.verification_token) {
    revalidatePath(`/verify/${txnRel.verification_token}`)
  }
  revalidatePath("/disputes")
  revalidatePath("/dashboard")
  return { success: true }
}
