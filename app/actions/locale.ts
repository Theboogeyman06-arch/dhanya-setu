"use server"

import { refresh } from "next/cache"
import { cookies } from "next/headers"

import { LOCALE_COOKIE_NAME, normalizeLocale, type Locale } from "@/lib/i18n/types"

export async function setLocaleAction(nextLocale: Locale) {
  const locale = normalizeLocale(nextLocale)
  const cookieStore = await cookies()
  cookieStore.set(LOCALE_COOKIE_NAME, locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  })
  refresh()
}
