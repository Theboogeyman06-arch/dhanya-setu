"use server"

import { randomBytes } from "node:crypto"
import { revalidatePath } from "next/cache"

import { requireRole } from "@/lib/auth/session"
import { rupeesToPaise } from "@/lib/engine/money"
import { createClient } from "@/lib/supabase/server"
import { appendTransactionEvent } from "@/lib/transactions/events"
import {
  ReconcilePaymentSchema,
  RecordPaymentSchema,
} from "@/lib/validators/procurement"

export type PaymentActionState = {
  error?: string
  success?: boolean
}

export async function initiatePaymentAction(
  _prev: PaymentActionState | undefined,
  formData: FormData
): Promise<PaymentActionState> {
  const session = await requireRole([
    "operator",
    "centre_manager",
    "buyer_admin",
  ])

  const parsed = RecordPaymentSchema.safeParse({
    transactionId: formData.get("transactionId"),
    amountRupees: formData.get("amountRupees"),
    method: formData.get("method"),
    referenceNo: formData.get("referenceNo"),
    notes: formData.get("notes") || undefined,
  })

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid payment details",
    }
  }

  const supabase = await createClient()
  const { data: txn } = await supabase
    .from("procurement_transactions")
    .select("id, verification_token, net_payable_paise")
    .eq("id", parsed.data.transactionId)
    .maybeSingle()

  if (!txn) return { error: "Transaction not found" }

  const amountPaise = rupeesToPaise(parsed.data.amountRupees)
  if (amountPaise <= 0) {
    return { error: "Payment amount must be greater than zero" }
  }

  const paymentCode = `PAY-${new Date().getFullYear()}-${randomBytes(2)
    .toString("hex")
    .toUpperCase()}`

  // Initiation NEVER marks completed automatically
  const { error } = await supabase.from("payments").insert({
    payment_code: paymentCode,
    transaction_id: txn.id,
    amount_paise: amountPaise,
    method: parsed.data.method,
    reference_no: parsed.data.referenceNo,
    status: "initiated",
    is_simulated: true,
    initiated_by: session.userId,
    reconciliation_notes:
      parsed.data.notes ??
      "Simulated payment initiated; awaiting settlement confirmation",
  })

  if (error) return { error: error.message }

  await appendTransactionEvent({
    transactionId: txn.id,
    eventType: "PAYMENT_INITIATED",
    actorId: session.userId,
    actorRole: session.profile.role,
    payload: {
      paymentCode,
      amountPaise,
      method: parsed.data.method,
      referenceNo: parsed.data.referenceNo,
      status: "initiated",
      isSimulated: true,
    },
  })

  revalidatePath(`/transactions/${txn.id}`)
  revalidatePath(`/verify/${txn.verification_token}`)
  revalidatePath("/payments")
  revalidatePath("/dashboard")
  return { success: true }
}

export async function reconcilePaymentAction(
  _prev: PaymentActionState | undefined,
  formData: FormData
): Promise<PaymentActionState> {
  const session = await requireRole(["centre_manager", "buyer_admin"])

  const parsed = ReconcilePaymentSchema.safeParse({
    paymentId: formData.get("paymentId"),
    status: formData.get("status"),
    reconciliationNotes: formData.get("reconciliationNotes"),
  })

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid reconciliation input",
    }
  }

  const supabase = await createClient()
  const { data: payment } = await supabase
    .from("payments")
    .select(
      "id, payment_code, transaction_id, amount_paise, procurement_transactions ( verification_token )"
    )
    .eq("id", parsed.data.paymentId)
    .maybeSingle()

  if (!payment) return { error: "Payment record not found" }

  const now = new Date().toISOString()
  const { error } = await supabase
    .from("payments")
    .update({
      status: parsed.data.status,
      reconciled_at: parsed.data.status === "completed" ? now : null,
      reconciliation_notes: parsed.data.reconciliationNotes,
      updated_at: now,
    })
    .eq("id", payment.id)

  if (error) return { error: error.message }

  await appendTransactionEvent({
    transactionId: payment.transaction_id,
    eventType: "PAYMENT_RECONCILED",
    actorId: session.userId,
    actorRole: session.profile.role,
    payload: {
      paymentCode: payment.payment_code,
      amountPaise: payment.amount_paise,
      status: parsed.data.status,
      isSimulated: true,
    },
  })

  const txnRel = payment.procurement_transactions as unknown as {
    verification_token: string
  } | null
  revalidatePath(`/transactions/${payment.transaction_id}`)
  if (txnRel?.verification_token) {
    revalidatePath(`/verify/${txnRel.verification_token}`)
  }
  revalidatePath("/payments")
  revalidatePath("/dashboard")
  return { success: true }
}
