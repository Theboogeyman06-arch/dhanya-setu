"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

import {
  DEMO_ACCOUNTS,
  getDefaultRouteForRole,
  type UserRole,
} from "@/lib/auth/roles"
import { createClient } from "@/lib/supabase/server"
import { LoginSchema } from "@/lib/validators/auth"

export type LoginActionState = {
  error?: string
  fieldErrors?: {
    email?: string[]
    password?: string[]
  }
}

async function resolvePostLoginPath(
  nextPath: string | undefined
): Promise<string> {
  if (nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")) {
    return nextPath
  }
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return "/dashboard"

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle()

  const role = (profile?.role as UserRole | undefined) ?? "operator"
  return getDefaultRouteForRole(role)
}

export async function signInAction(
  _prevState: LoginActionState | undefined,
  formData: FormData
): Promise<LoginActionState> {
  const parsed = LoginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") || undefined,
  })

  if (!parsed.success) {
    return {
      fieldErrors: parsed.error.flatten().fieldErrors,
    }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  })

  if (error) {
    return { error: error.message }
  }

  const destination = await resolvePostLoginPath(parsed.data.next)
  revalidatePath("/", "layout")
  redirect(destination)
}

export async function signInDemoRoleAction(formData: FormData): Promise<void> {
  if (process.env.NEXT_PUBLIC_DEMO_MODE !== "true") {
    redirect("/login")
  }

  const role = formData.get("role")
  const account = DEMO_ACCOUNTS.find((a) => a.role === role)
  if (!account) {
    redirect("/login")
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({
    email: account.email,
    password: account.password,
  })

  if (error) {
    redirect(`/login?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath("/", "layout")
  redirect(getDefaultRouteForRole(account.role))
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient()
  await supabase.auth.signOut()
  revalidatePath("/", "layout")
  redirect("/login")
}
