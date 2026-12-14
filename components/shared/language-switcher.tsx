"use client"

import { useTransition } from "react"
import { LanguagesIcon } from "lucide-react"

import { setLocaleAction } from "@/app/actions/locale"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { Locale } from "@/lib/i18n/types"

export function LanguageSwitcher({ locale }: { locale: Locale }) {
  const [isPending, startTransition] = useTransition()

  function handleChange(values: string[]) {
    const next = values[0]
    if (!next || (next !== "en" && next !== "kn") || next === locale) {
      return
    }
    startTransition(async () => {
      await setLocaleAction(next)
    })
  }

  return (
    <div className="flex items-center gap-2">
      <LanguagesIcon className="size-4 text-muted-foreground" />
      <ToggleGroup
        value={[locale]}
        onValueChange={handleChange}
        variant="outline"
        size="sm"
        spacing={0}
        disabled={isPending}
        aria-label="Language"
      >
        <ToggleGroupItem value="en">EN</ToggleGroupItem>
        <ToggleGroupItem value="kn">ಕನ್ನಡ</ToggleGroupItem>
      </ToggleGroup>
    </div>
  )
}
