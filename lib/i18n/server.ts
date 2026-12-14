import { cookies } from "next/headers"

import { enDictionary, type Dictionary } from "./dictionaries/en"
import { knDictionary } from "./dictionaries/kn"
import { LOCALE_COOKIE_NAME, normalizeLocale, type Locale } from "./types"

export async function getLocale(): Promise<Locale> {
  const cookieStore = await cookies()
  return normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value)
}

export function getDictionary(locale: Locale) {
  return locale === "kn" ? knDictionary : enDictionary
}

export async function getServerI18n(): Promise<{
  locale: Locale
  t: Dictionary | typeof knDictionary
}> {
  const locale = await getLocale()
  return {
    locale,
    t: getDictionary(locale),
  }
}
