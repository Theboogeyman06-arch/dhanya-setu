"use client"

import { PrinterIcon } from "lucide-react"

import { Button } from "@/components/ui/button"

export function PrintReceiptButton({ label }: { label: string }) {
  return (
    <Button size="sm" onClick={() => window.print()}>
      <PrinterIcon data-icon="inline-start" />
      {label}
    </Button>
  )
}
