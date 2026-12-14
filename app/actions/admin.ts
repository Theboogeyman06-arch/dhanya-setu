"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { requireRole } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"

const UpdateDimensionSchema = z.object({
  organizationId: z.string().uuid(),
  dimension: z.enum([
    "identity_status",
    "operational_status",
    "measurement_status",
    "integrity_status",
    "payment_accountability_status",
  ]),
  status: z.enum([
    "draft",
    "submitted",
    "under_review",
    "needs_information",
    "verified",
    "rejected",
    "suspended",
    "expired",
  ]),
})

export type AdminActionState = {
  error?: string
  success?: boolean
}

export async function updateBuyerVerificationDimensionAction(
  _prev: AdminActionState | undefined,
  formData: FormData
): Promise<AdminActionState> {
  await requireRole(["platform_admin"])

  const parsed = UpdateDimensionSchema.safeParse({
    organizationId: formData.get("organizationId"),
    dimension: formData.get("dimension"),
    status: formData.get("status"),
  })

  if (!parsed.success) {
    return { error: "Invalid verification update parameters" }
  }

  const supabase = await createClient()
  const { error } = await supabase
    .from("organizations")
    .update({
      [parsed.data.dimension]: parsed.data.status,
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.organizationId)

  if (error) {
    return { error: error.message }
  }

  revalidatePath("/admin")
  revalidatePath("/admin/verification")
  revalidatePath("/admin/buyers")
  revalidatePath("/centres")
  return { success: true }
}
