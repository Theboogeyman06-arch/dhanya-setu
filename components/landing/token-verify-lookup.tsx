"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { QrCodeIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export function TokenVerifyLookup({
  placeholder,
  submitLabel,
}: {
  placeholder: string
  submitLabel: string
}) {
  const router = useRouter()
  const [token, setToken] = useState("")

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const clean = token.trim()
    if (!clean) return
    router.push(`/verify/${encodeURIComponent(clean)}`)
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex w-full max-w-lg flex-col gap-2 sm:flex-row"
    >
      <Input
        value={token}
        onChange={(e) => setToken(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      <Button type="submit" variant="outline">
        <QrCodeIcon data-icon="inline-start" />
        {submitLabel}
      </Button>
    </form>
  )
}
