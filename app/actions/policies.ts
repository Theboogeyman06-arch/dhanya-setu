"use server"

import { revalidatePath } from "next/cache"

import { requireRole } from "@/lib/auth/session"
import { rupeesToPaise } from "@/lib/engine/money"
import { createClient } from "@/lib/supabase/server"
import { PublishPolicyVersionSchema } from "@/lib/validators/procurement"

export type PublishVersionState = {
  error?: string
  success?: boolean
}

export async function publishPolicyVersionAction(
  _prev: PublishVersionState | undefined,
  formData: FormData
): Promise<PublishVersionState> {
  const session = await requireRole([
    "centre_manager",
    "buyer_admin",
    "platform_admin",
  ])

  const parsed = PublishPolicyVersionSchema.safeParse({
    policyId: formData.get("policyId"),
    ratePerQuintalRupees: formData.get("ratePerQuintalRupees"),
    notesEn: formData.get("notesEn"),
  })

  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ?? "Invalid policy version inputs",
    }
  }

  const supabase = await createClient()
  const { data: latest } = await supabase
    .from("policy_versions")
    .select("*")
    .eq("policy_id", parsed.data.policyId)
    .order("version_number", { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!latest) {
    return { error: "Base policy version not found" }
  }

  const nextVersionNumber = Number(latest.version_number) + 1
  const newRatePaise = rupeesToPaise(parsed.data.ratePerQuintalRupees)

  const { error } = await supabase.from("policy_versions").insert({
    policy_id: parsed.data.policyId,
    version_number: nextVersionNumber,
    effective_from: new Date().toISOString().slice(0, 10),
    rate_per_quintal_paise: newRatePaise,
    rate_source: latest.rate_source,
    quality_parameters_json: latest.quality_parameters_json,
    deduction_rules_json: latest.deduction_rules_json,
    bonus_rules_json: latest.bonus_rules_json,
    notes_en: parsed.data.notesEn,
    notes_kn: latest.notes_kn,
    published_by: session.userId,
  })

  if (error) {
    return { error: error.message }
  }

  revalidatePath("/policies")
  revalidatePath("/transactions/new")
  return { success: true }
}
