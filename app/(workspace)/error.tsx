"use client"

import { AlertTriangleIcon } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { enDictionary } from "@/lib/i18n/dictionaries/en"
import { knDictionary } from "@/lib/i18n/dictionaries/kn"

export default function WorkspaceError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const isKn =
    typeof document !== "undefined" && document.documentElement.lang === "kn"
  const t = isKn ? knDictionary : enDictionary

  return (
    <div className="flex flex-col gap-4 py-8">
      <Alert variant="destructive">
        <AlertTriangleIcon />
        <AlertTitle>{t.common.errorTitle}</AlertTitle>
        <AlertDescription>{error.message || t.common.errorBody}</AlertDescription>
      </Alert>
      <div>
        <Button variant="outline" size="sm" onClick={() => reset()}>
          {t.common.tryAgain}
        </Button>
      </div>
    </div>
  )
}
