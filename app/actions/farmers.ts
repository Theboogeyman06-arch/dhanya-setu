"use server"

import { randomBytes } from "node:crypto"
import { revalidatePath } from "next/cache"

import { requireRole } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"
import { RegisterFarmerSchema } from "@/lib/validators/procurement"

export type RegisterFarmerActionState = {
  error?: string
  fieldErrors?: Record<string, string[] | undefined>
  createdFarmerId?: string
  createdFarmerLabel?: string
}

function maskIdentityRef(
  refType: "FRUITS" | "MOBILE" | "COOP_REF" | "ASSISTED",
  rawInput: string
): { masked: string; phoneLast4: string | null } {
  const clean = rawInput.replace(/\s+/g, "")
  const last4 = clean.slice(-4)
  if (refType === "MOBILE") {
    return { masked: `MOB-••••-${last4}`, phoneLast4: last4 }
  }
  if (refType === "FRUITS") {
    return { masked: `FRUITS-••••-${last4}`, phoneLast4: null }
  }
  if (refType === "COOP_REF") {
    return { masked: `COOP-••••-${last4}`, phoneLast4: null }
  }
  return { masked: `AST-••••-${last4}`, phoneLast4: null }
}

export async function registerFarmerAction(
  _prev: RegisterFarmerActionState | undefined,
  formData: FormData
): Promise<RegisterFarmerActionState> {
  await requireRole([
    "operator",
    "centre_manager",
    "buyer_admin",
    "platform_admin",
  ])

  const parsed = RegisterFarmerSchema.safeParse({
    fullName: formData.get("fullName"),
    village: formData.get("village"),
    taluk: formData.get("taluk"),
    district: formData.get("district"),
    identityRefType: formData.get("identityRefType") || "MOBILE",
    identityRefInput: formData.get("identityRefInput"),
    identityVerifiedStatus:
      formData.get("identityVerifiedStatus") || "unverified_entry",
  })

  if (!parsed.success) {
    return {
      fieldErrors: parsed.error.flatten().fieldErrors,
    }
  }

  const supabase = await createClient()
  const { masked, phoneLast4 } = maskIdentityRef(
    parsed.data.identityRefType,
    parsed.data.identityRefInput
  )
  const suffix = randomBytes(2).toString("hex").toUpperCase()
  const farmerCode = `FRM-${parsed.data.district
    .slice(0, 3)
    .toUpperCase()}-${suffix}`

  const { data, error } = await supabase
    .from("farmers")
    .insert({
      farmer_code: farmerCode,
      full_name: parsed.data.fullName,
      village: parsed.data.village,
      taluk: parsed.data.taluk,
      district: parsed.data.district,
      phone_last4: phoneLast4,
      identity_ref_type: parsed.data.identityRefType,
      identity_ref_masked: masked,
      identity_verified_status: parsed.data.identityVerifiedStatus,
    })
    .select("id, full_name, farmer_code, village")
    .single()

  if (error || !data) {
    return { error: error?.message ?? "Failed to register farmer" }
  }

  revalidatePath("/farmers")
  revalidatePath("/transactions/new")

  return {
    createdFarmerId: data.id,
    createdFarmerLabel: `${data.full_name} (${data.farmer_code} · ${data.village})`,
  }
}
