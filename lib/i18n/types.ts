export type Locale = "en" | "kn"

export const DEFAULT_LOCALE: Locale = "en"
export const LOCALE_COOKIE_NAME = "NEXT_LOCALE"

export function normalizeLocale(value: string | undefined | null): Locale {
  return value === "kn" ? "kn" : "en"
}
