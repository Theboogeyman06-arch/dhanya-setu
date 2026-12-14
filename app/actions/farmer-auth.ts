"use server"

import { createHash, randomInt } from "node:crypto"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import {
  FarmerLookupSchema,
  FarmerOtpVerifySchema,
  FarmerPasswordLoginSchema,
} from "@/lib/validators/grievances"

export type FarmerLoginState = {
  step: "lookup" | "verify"
  error?: string
  challengeId?: string
  farmerLabel?: string
  maskedPhone?: string
  otpPreview?: string
}

export type FarmerPasswordLoginState = {
  error?: string
}

function hashValue(val: string): string {
  return createHash("sha256").update(val.trim()).digest("hex")
}

async function resolveFarmerByIdentifier(rawInput: string) {
  const raw = rawInput.trim()
  const digitsOnly = raw.replace(/\D/g, "")
  const admin = createAdminClient()

  if (/^\d{10}$/.test(digitsOnly)) {
    const phoneHash = hashValue(digitsOnly)
    const { data } = await admin
      .from("farmers")
      .select("id, farmer_code, full_name, village, phone_last4, profile_id")
      .eq("phone_lookup_hash", phoneHash)
      .maybeSingle()
    if (data) return data
  }

  const { data } = await admin
    .from("farmers")
    .select("id, farmer_code, full_name, village, phone_last4, profile_id")
    .ilike("farmer_code", raw)
    .maybeSingle()

  return data
}

export async function signInFarmerPasswordAction(
  _prev: FarmerPasswordLoginState | undefined,
  formData: FormData
): Promise<FarmerPasswordLoginState> {
  const parsed = FarmerPasswordLoginSchema.safeParse({
    identifier: formData.get("identifier"),
    password: formData.get("password"),
  })

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check your login details",
    }
  }

  const raw = parsed.data.identifier.trim()
  let emailToUse: string | null = raw.includes("@") ? raw : null

  if (!emailToUse) {
    const farmer = await resolveFarmerByIdentifier(raw)
    if (farmer?.profile_id) {
      const admin = createAdminClient()
      const { data: userRes } = await admin.auth.admin.getUserById(
        farmer.profile_id
      )
      emailToUse = userRes.user?.email ?? null
    }
  }

  if (!emailToUse) {
    return { error: "Invalid mobile number, Farmer Code, or password." }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({
    email: emailToUse,
    password: parsed.data.password,
  })

  if (error) {
    return { error: "Invalid credentials. Please check and try again." }
  }

  const nextPath = String(formData.get("next") ?? "/farmer")
  const safeNext =
    nextPath.startsWith("/farmer") && !nextPath.startsWith("//")
      ? nextPath
      : "/farmer"

  revalidatePath("/", "layout")
  redirect(safeNext)
}

export async function requestFarmerOtpAction(
  _prev: FarmerLoginState,
  formData: FormData
): Promise<FarmerLoginState> {
  const parsed = FarmerLookupSchema.safeParse({
    identifier: formData.get("identifier"),
  })

  if (!parsed.success) {
    return {
      step: "lookup",
      error: parsed.error.issues[0]?.message ?? "Enter mobile or Farmer Code",
    }
  }

  const admin = createAdminClient()
  const farmer = await resolveFarmerByIdentifier(parsed.data.identifier)

  if (!farmer) {
    return {
      step: "lookup",
      error:
        "No farmer profile matched that mobile number or Farmer Code. Ask your procurement centre to register you, or check a receipt with its QR code.",
    }
  }

  if (!farmer.profile_id) {
    const syntheticEmail = `${farmer.farmer_code.toLowerCase()}@farmer.dhanya-setu.in`
    const legacySyntheticEmail = `${farmer.farmer_code.toLowerCase()}@farmer.foodtrace.local`
    const { data: existingUsers } = await admin.auth.admin.listUsers()
    const existing = existingUsers?.users.find(
      (u) => u.email === syntheticEmail || u.email === legacySyntheticEmail
    )
    let profileId = existing?.id
    if (existing && existing.email === legacySyntheticEmail) {
      await admin.auth.admin.updateUserById(existing.id, {
        email: syntheticEmail,
        email_confirm: true,
      })
    }
    if (!profileId) {
      const { data: created, error: createErr } =
        await admin.auth.admin.createUser({
          email: syntheticEmail,
          email_confirm: true,
          user_metadata: { full_name: farmer.full_name, role: "farmer" },
        })
      if (createErr || !created.user) {
        return { step: "lookup", error: "Unable to initialize farmer access" }
      }
      profileId = created.user.id
    }

    await admin.from("profiles").upsert({
      id: profileId,
      full_name: farmer.full_name,
      role: "farmer",
      phone_masked: farmer.phone_last4 ? `••••••${farmer.phone_last4}` : null,
      preferred_locale: "en",
    })
    await admin
      .from("farmers")
      .update({ profile_id: profileId })
      .eq("id", farmer.id)
  }

  const otp = String(randomInt(100000, 999999))
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString()

  const { data: challenge, error: chErr } = await admin
    .from("farmer_otp_challenges")
    .insert({
      farmer_id: farmer.id,
      code_hash: hashValue(otp),
      expires_at: expiresAt,
    })
    .select("id")
    .single()

  if (chErr || !challenge) {
    return { step: "lookup", error: "Could not issue verification code" }
  }

  const smsEnabled = process.env.ENABLE_SMS_OTP === "true"

  return {
    step: "verify",
    challengeId: challenge.id,
    farmerLabel: `${farmer.full_name} (${farmer.village})`,
    maskedPhone: farmer.phone_last4
      ? `••••••${farmer.phone_last4}`
      : "Registered account",
    otpPreview: smsEnabled ? undefined : otp,
  }
}

export async function verifyFarmerOtpAction(
  prev: FarmerLoginState,
  formData: FormData
): Promise<FarmerLoginState> {
  const parsed = FarmerOtpVerifySchema.safeParse({
    challengeId: formData.get("challengeId"),
    otp: formData.get("otp"),
  })

  if (!parsed.success) {
    return {
      ...prev,
      step: "verify",
      error: parsed.error.issues[0]?.message ?? "Enter the 6-digit code",
    }
  }

  const admin = createAdminClient()
  const { data: challenge } = await admin
    .from("farmer_otp_challenges")
    .select("id, farmer_id, code_hash, expires_at, consumed_at")
    .eq("id", parsed.data.challengeId)
    .maybeSingle()

  if (!challenge || challenge.consumed_at) {
    return {
      ...prev,
      step: "verify",
      error: "Verification session expired. Request a new code.",
    }
  }

  if (new Date(challenge.expires_at).getTime() < Date.now()) {
    return {
      ...prev,
      step: "verify",
      error: "The verification code has expired. Request a new code.",
    }
  }

  if (hashValue(parsed.data.otp) !== challenge.code_hash) {
    return {
      ...prev,
      step: "verify",
      error: "Incorrect 6-digit verification code. Please try again.",
    }
  }

  const { data: farmer } = await admin
    .from("farmers")
    .select("profile_id")
    .eq("id", challenge.farmer_id)
    .single()

  if (!farmer?.profile_id) {
    return {
      ...prev,
      step: "verify",
      error: "Farmer profile not linked.",
    }
  }

  const { data: userRes } = await admin.auth.admin.getUserById(
    farmer.profile_id
  )
  const email = userRes.user?.email
  if (!email) {
    return {
      ...prev,
      step: "verify",
      error: "Farmer auth account unavailable.",
    }
  }

  const { data: linkData, error: linkErr } =
    await admin.auth.admin.generateLink({
      type: "magiclink",
      email,
    })

  if (linkErr || !linkData.properties?.hashed_token) {
    return {
      ...prev,
      step: "verify",
      error: "Could not start farmer session.",
    }
  }

  await admin
    .from("farmer_otp_challenges")
    .update({ consumed_at: new Date().toISOString() })
    .eq("id", challenge.id)

  const supabase = await createClient()
  const { error: verifyErr } = await supabase.auth.verifyOtp({
    token_hash: linkData.properties.hashed_token,
    type: "magiclink",
  })

  if (verifyErr) {
    return {
      ...prev,
      step: "verify",
      error: verifyErr.message,
    }
  }

  const nextPath = String(formData.get("next") ?? "/farmer")
  const safeNext =
    nextPath.startsWith("/farmer") && !nextPath.startsWith("//")
      ? nextPath
      : "/farmer"

  revalidatePath("/", "layout")
  redirect(safeNext)
}
