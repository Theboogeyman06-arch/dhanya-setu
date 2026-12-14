"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { QrCodeIcon } from "lucide-react"

import { QrScannerDialog } from "@/components/shared/qr-scanner-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

function extractLookupCode(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ""
  if (/^https?:\/\//i.test(trimmed) || trimmed.includes("/verify/")) {
    try {
      const parsed = /^https?:\/\//i.test(trimmed)
        ? new URL(trimmed)
        : new URL(trimmed, "https://dhanya-setu.local")
      const parts = parsed.pathname.split("/").filter(Boolean)
      const last = parts[parts.length - 1]
      if (last) return last
    } catch {
      const parts = trimmed.split("/").filter(Boolean)
      return parts[parts.length - 1] ?? trimmed
    }
  }
  return trimmed
}

export function TokenVerifyLookup({
  placeholder,
  submitLabel,
  buttonVariant = "outline",
  scannerLabels,
}: {
  placeholder: string
  submitLabel: string
  buttonVariant?: "default" | "outline"
  scannerLabels?: {
    title: string
    hint: string
    cameraError: string
    closeLabel: string
  }
}) {
  const router = useRouter()
  const [token, setToken] = useState("")

  function goToCode(raw: string) {
    const clean = extractLookupCode(raw)
    if (!clean) return
    router.push(`/verify/${encodeURIComponent(clean)}`)
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    goToCode(token)
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex w-full flex-col gap-2 sm:flex-row"
    >
      <div className="flex flex-1 gap-2">
        <Input
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="h-10 flex-1"
        />
        {scannerLabels ? (
          <QrScannerDialog
            title={scannerLabels.title}
            hint={scannerLabels.hint}
            cameraErrorLabel={scannerLabels.cameraError}
            closeLabel={scannerLabels.closeLabel}
            buttonVariant="outline"
            buttonSize="lg"
            onScanned={(decoded) => {
              const code = extractLookupCode(decoded)
              setToken(code)
              goToCode(decoded)
            }}
          />
        ) : null}
      </div>
      <Button type="submit" variant={buttonVariant} size="lg">
        <QrCodeIcon data-icon="inline-start" />
        {submitLabel}
      </Button>
    </form>
  )
}
