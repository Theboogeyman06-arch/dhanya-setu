import { redirect } from "next/navigation"
import { cache } from "react"

import { createClient } from "@/lib/supabase/server"

import { normalizeRole, type UserRole } from "./roles"

export type AuthenticatedSession = {
  userId: string
  email: string
  profile: {
    id: string
    full_name: string
    role: UserRole
    phone_masked: string | null
    preferred_locale: "en" | "kn"
  }
}

/**
 * Cached per-request server session + profile lookup.
 * Always validates via Supabase Auth (getUser), never trusting client cookies alone.
 */
export const getCurrentSession = cache(
  async (): Promise<AuthenticatedSession | null> => {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return null
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, full_name, role, phone_masked, preferred_locale")
      .eq("id", user.id)
      .maybeSingle()

    if (!profile) {
      return null
    }

    return {
      userId: user.id,
      email: user.email ?? "",
      profile: {
        id: profile.id,
        full_name: profile.full_name,
        role: normalizeRole(profile.role),
        phone_masked: profile.phone_masked,
        preferred_locale:
          profile.preferred_locale === "kn" ? "kn" : "en",
      },
    }
  }
)

export async function requireAuth(): Promise<AuthenticatedSession> {
  const session = await getCurrentSession()
  if (!session) {
    redirect("/login")
  }
  return session
}

export async function requireRole(
  allowedRoles: UserRole[]
): Promise<AuthenticatedSession> {
  const session = await requireAuth()
  if (!allowedRoles.includes(session.profile.role)) {
    redirect("/dashboard")
  }
  return session
}
