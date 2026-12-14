"use server"

import { randomBytes } from "node:crypto"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

import { requireAuth, requireRole } from "@/lib/auth/session"
import {
  computeSlaDueAt,
  getInitialEscalationLevel,
  type GrievanceCategory,
  type GrievancePriority,
} from "@/lib/engine/grievance-sla"
import { appendGrievanceEvent } from "@/lib/grievances/events"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import {
  GrievanceFeedbackSchema,
  GrievanceMessageSchema,
  SubmitGrievanceSchema,
  TriageGrievanceSchema,
} from "@/lib/validators/grievances"

export type GrievanceActionState = {
  error?: string
  success?: boolean
}

export async function submitGrievanceAction(
  _prev: GrievanceActionState | undefined,
  formData: FormData
): Promise<GrievanceActionState> {
  const session = await requireAuth()

  const parsed = SubmitGrievanceSchema.safeParse({
    category: formData.get("category"),
    priority: formData.get("priority") || "normal",
    subject: formData.get("subject"),
    description: formData.get("description"),
    centreId: formData.get("centreId") || "",
    transactionId: formData.get("transactionId") || "",
  })

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check grievance fields",
    }
  }

  const supabase = await createClient()
  const category = parsed.data.category as GrievanceCategory
  const priority = parsed.data.priority as GrievancePriority

  let farmerId: string | null = null
  let organizationId: string | null = null
  const centreId: string | null = parsed.data.centreId || null
  const transactionId: string | null = parsed.data.transactionId || null

  if (session.profile.role === "farmer") {
    const { data: farmerRow } = await supabase
      .from("farmers")
      .select("id")
      .eq("profile_id", session.userId)
      .maybeSingle()
    farmerId = farmerRow?.id ?? null
  }

  if (centreId) {
    const { data: centre } = await supabase
      .from("procurement_centres")
      .select("organization_id")
      .eq("id", centreId)
      .maybeSingle()
    organizationId = centre?.organization_id ?? null
  } else if (transactionId) {
    const { data: txn } = await supabase
      .from("procurement_transactions")
      .select("organization_id, centre_id")
      .eq("id", transactionId)
      .maybeSingle()
    if (txn) {
      organizationId = txn.organization_id
    }
  } else if (session.profile.role !== "farmer") {
    const { data: mem } = await supabase
      .from("organization_memberships")
      .select("organization_id")
      .eq("profile_id", session.userId)
      .limit(1)
      .maybeSingle()
    organizationId = mem?.organization_id ?? null
  }

  const grievanceCode = `GRV-${new Date().getFullYear()}-${randomBytes(2)
    .toString("hex")
    .toUpperCase()}`
  const trackingToken = `trk-${randomBytes(10).toString("base64url")}`
  const escalationLevel = getInitialEscalationLevel(category)
  const slaDueAt = computeSlaDueAt(category, priority).toISOString()

  const reporterType =
    session.profile.role === "farmer"
      ? "farmer"
      : session.profile.role === "operator" ||
          session.profile.role === "centre_manager" ||
          session.profile.role === "buyer_admin"
        ? session.profile.role
        : "other"

  const { data: created, error } = await supabase
    .from("grievances")
    .insert({
      grievance_code: grievanceCode,
      tracking_token: trackingToken,
      reporter_type: reporterType,
      reporter_profile_id: session.userId,
      farmer_id: farmerId,
      organization_id: organizationId,
      centre_id: centreId,
      transaction_id: transactionId,
      category,
      priority,
      subject: parsed.data.subject,
      description: parsed.data.description,
      status: "submitted",
      escalation_level: escalationLevel,
      sla_due_at: slaDueAt,
    })
    .select("id")
    .single()

  if (error || !created) {
    return { error: error?.message ?? "Failed to submit grievance" }
  }

  const attachment = formData.get("attachment")
  if (attachment instanceof File && attachment.size > 0) {
    const admin = createAdminClient()
    const ext = attachment.name.split(".").pop() || "jpg"
    const storagePath = `${created.id}/${Date.now()}.${ext}`
    const buffer = Buffer.from(await attachment.arrayBuffer())
    await admin.storage
      .from("grievance-evidence")
      .upload(storagePath, buffer, {
        contentType: attachment.type || "application/octet-stream",
      })

    await supabase.from("grievance_attachments").insert({
      grievance_id: created.id,
      storage_path: storagePath,
      file_name: attachment.name,
      uploaded_by: session.userId,
    })
  }

  await appendGrievanceEvent({
    grievanceId: created.id,
    eventType: "GRIEVANCE_SUBMITTED",
    actorId: session.userId,
    actorRole: session.profile.role,
    payload: {
      grievanceCode,
      category,
      priority,
      escalationLevel,
      slaDueAt,
    },
  })

  revalidatePath("/farmer")
  revalidatePath("/farmer/grievances")
  revalidatePath("/grievances")
  revalidatePath("/admin/grievances")

  if (session.profile.role === "farmer") {
    redirect(`/farmer/grievances/${created.id}`)
  }
  redirect(`/grievances/${created.id}`)
}

export async function addGrievanceMessageAction(
  _prev: GrievanceActionState | undefined,
  formData: FormData
): Promise<GrievanceActionState> {
  const session = await requireAuth()

  const parsed = GrievanceMessageSchema.safeParse({
    grievanceId: formData.get("grievanceId"),
    messageText: formData.get("messageText"),
    isInternal: formData.get("isInternal") === "on",
  })

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid message",
    }
  }

  // Farmers can never create internal staff notes
  const isInternal =
    session.profile.role === "farmer" ? false : parsed.data.isInternal

  const supabase = await createClient()
  const { error } = await supabase.from("grievance_messages").insert({
    grievance_id: parsed.data.grievanceId,
    author_profile_id: session.userId,
    author_role: session.profile.role,
    message_text: parsed.data.messageText,
    is_internal: isInternal,
  })

  if (error) return { error: error.message }

  await appendGrievanceEvent({
    grievanceId: parsed.data.grievanceId,
    eventType: isInternal ? "INTERNAL_NOTE_ADDED" : "PUBLIC_MESSAGE_ADDED",
    actorId: session.userId,
    actorRole: session.profile.role,
    payload: { isInternal },
  })

  revalidatePath(`/grievances/${parsed.data.grievanceId}`)
  revalidatePath(`/farmer/grievances/${parsed.data.grievanceId}`)
  return { success: true }
}

export async function triageGrievanceAction(
  _prev: GrievanceActionState | undefined,
  formData: FormData
): Promise<GrievanceActionState> {
  const session = await requireRole([
    "centre_manager",
    "buyer_admin",
    "platform_admin",
  ])

  const parsed = TriageGrievanceSchema.safeParse({
    grievanceId: formData.get("grievanceId"),
    status: formData.get("status"),
    atrSummary: formData.get("atrSummary") || undefined,
    publicNote: formData.get("publicNote") || undefined,
  })

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid triage update" }
  }

  const supabase = await createClient()
  const now = new Date().toISOString()

  const updateFields: Record<string, unknown> = {
    status: parsed.data.status,
    updated_at: now,
  }
  if (parsed.data.status === "acknowledged") {
    updateFields.acknowledged_at = now
  }
  if (parsed.data.atrSummary) {
    updateFields.atr_summary = parsed.data.atrSummary
  }
  if (["resolved", "closed"].includes(parsed.data.status)) {
    updateFields.resolved_at = now
  }

  const { error } = await supabase
    .from("grievances")
    .update(updateFields)
    .eq("id", parsed.data.grievanceId)

  if (error) return { error: error.message }

  if (parsed.data.publicNote) {
    await supabase.from("grievance_messages").insert({
      grievance_id: parsed.data.grievanceId,
      author_profile_id: session.userId,
      author_role: session.profile.role,
      message_text: parsed.data.publicNote,
      is_internal: false,
    })
  }

  await appendGrievanceEvent({
    grievanceId: parsed.data.grievanceId,
    eventType: parsed.data.atrSummary
      ? "ATR_RECORDED"
      : "GRIEVANCE_STATUS_UPDATED",
    actorId: session.userId,
    actorRole: session.profile.role,
    payload: {
      status: parsed.data.status,
      hasAtr: Boolean(parsed.data.atrSummary),
    },
  })

  revalidatePath(`/grievances/${parsed.data.grievanceId}`)
  revalidatePath(`/farmer/grievances/${parsed.data.grievanceId}`)
  revalidatePath("/grievances")
  revalidatePath("/admin/grievances")
  return { success: true }
}

export async function escalateGrievanceAction(
  _prev: GrievanceActionState | undefined,
  formData: FormData
): Promise<GrievanceActionState> {
  const session = await requireAuth()
  const grievanceId = String(formData.get("grievanceId") ?? "")
  if (!grievanceId) return { error: "Missing grievance ID" }

  const supabase = await createClient()
  const { data: grv } = await supabase
    .from("grievances")
    .select("id, escalation_level")
    .eq("id", grievanceId)
    .maybeSingle()

  if (!grv) return { error: "Grievance not found" }

  const nextLevel = Math.min(3, Number(grv.escalation_level) + 1)
  const { error } = await supabase
    .from("grievances")
    .update({
      escalation_level: nextLevel,
      status: "escalated",
      updated_at: new Date().toISOString(),
    })
    .eq("id", grv.id)

  if (error) return { error: error.message }

  await appendGrievanceEvent({
    grievanceId: grv.id,
    eventType: "GRIEVANCE_ESCALATED",
    actorId: session.userId,
    actorRole: session.profile.role,
    payload: { newEscalationLevel: nextLevel },
  })

  revalidatePath(`/grievances/${grv.id}`)
  revalidatePath(`/farmer/grievances/${grv.id}`)
  revalidatePath("/grievances")
  revalidatePath("/admin/grievances")
  return { success: true }
}

export async function submitGrievanceFeedbackAction(
  _prev: GrievanceActionState | undefined,
  formData: FormData
): Promise<GrievanceActionState> {
  const session = await requireAuth()
  const parsed = GrievanceFeedbackSchema.safeParse({
    grievanceId: formData.get("grievanceId"),
    actionType: formData.get("actionType"),
    rating: formData.get("rating") || undefined,
    reopenReason: formData.get("reopenReason") || undefined,
  })

  if (!parsed.success) {
    return { error: "Invalid feedback parameters" }
  }

  const supabase = await createClient()
  if (parsed.data.actionType === "rate") {
    const { error } = await supabase
      .from("grievances")
      .update({
        satisfaction_rating: parsed.data.rating ?? 5,
        status: "closed",
        updated_at: new Date().toISOString(),
      })
      .eq("id", parsed.data.grievanceId)
    if (error) return { error: error.message }

    await appendGrievanceEvent({
      grievanceId: parsed.data.grievanceId,
      eventType: "GRIEVANCE_CLOSED",
      actorId: session.userId,
      actorRole: session.profile.role,
      payload: { rating: parsed.data.rating ?? 5 },
    })
  } else {
    const reason = parsed.data.reopenReason || "Reporter requested re-examination"
    const { error } = await supabase
      .from("grievances")
      .update({
        status: "reopened",
        updated_at: new Date().toISOString(),
      })
      .eq("id", parsed.data.grievanceId)
    if (error) return { error: error.message }

    await supabase.from("grievance_messages").insert({
      grievance_id: parsed.data.grievanceId,
      author_profile_id: session.userId,
      author_role: session.profile.role,
      message_text: `Reopened: ${reason}`,
      is_internal: false,
    })

    await appendGrievanceEvent({
      grievanceId: parsed.data.grievanceId,
      eventType: "GRIEVANCE_REOPENED",
      actorId: session.userId,
      actorRole: session.profile.role,
      payload: { reason },
    })
  }

  revalidatePath(`/grievances/${parsed.data.grievanceId}`)
  revalidatePath(`/farmer/grievances/${parsed.data.grievanceId}`)
  return { success: true }
}
