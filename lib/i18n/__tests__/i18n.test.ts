import { describe, expect, it } from "vitest"

import { enDictionary } from "../dictionaries/en"
import { knDictionary } from "../dictionaries/kn"

function flattenKeys(
  obj: Record<string, unknown>,
  prefix = ""
): Array<[string, string]> {
  const entries: Array<[string, string]> = []
  for (const [key, val] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key
    if (val && typeof val === "object" && !Array.isArray(val)) {
      entries.push(...flattenKeys(val as Record<string, unknown>, fullKey))
    } else {
      entries.push([fullKey, String(val ?? "")])
    }
  }
  return entries
}

describe("English / Kannada i18n dictionary parity", () => {
  it("contains non-empty Kannada translations for every English key", () => {
    const enEntries = flattenKeys(enDictionary)
    const knMap = new Map(flattenKeys(knDictionary))

    for (const [key, enValue] of enEntries) {
      expect(enValue.trim().length, `Empty EN key: ${key}`).toBeGreaterThan(0)
      const knValue = knMap.get(key)
      expect(knValue, `Missing KN key: ${key}`).toBeDefined()
      expect(
        knValue!.trim().length,
        `Empty KN key: ${key}`
      ).toBeGreaterThan(0)
    }

    expect(knMap.size).toBe(enEntries.length)
  })
})
