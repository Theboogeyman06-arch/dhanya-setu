"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowLeftIcon, PrinterIcon, QrCodeIcon } from "lucide-react"
import QRCode from "qrcode"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

export type BagStickerItem = {
  code: string
  qrDataUrl: string
}

export function BagLabelsSheet({
  origin,
  initialStickers,
  labels,
}: {
  origin: string
  initialStickers: BagStickerItem[]
  labels: {
    backLabel: string
    title: string
    subtitle: string
    prefixLabel: string
    startLabel: string
    countLabel: string
    generateLabel: string
    printLabel: string
  }
}) {
  const [prefix, setPrefix] = useState("BAG-")
  const [startNum, setStartNum] = useState("101")
  const [count, setCount] = useState("12")
  const [stickers, setStickers] = useState<BagStickerItem[]>(initialStickers)
  const [generating, setGenerating] = useState(false)

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault()
    const cleanPrefix = prefix.trim().toUpperCase() || "BAG-"
    const base = Math.max(1, Number.parseInt(startNum, 10) || 1)
    const total = Math.min(60, Math.max(1, Number.parseInt(count, 10) || 12))
    const padLen = Math.max(4, startNum.trim().length)

    setGenerating(true)
    try {
      const next = await Promise.all(
        Array.from({ length: total }, async (_, idx) => {
          const code = `${cleanPrefix}${String(base + idx).padStart(padLen, "0")}`
          const url = `${origin}/verify/${encodeURIComponent(code)}`
          const qrDataUrl = await QRCode.toDataURL(url, {
            width: 144,
            margin: 1,
          })
          return { code, qrDataUrl }
        })
      )
      setStickers(next)
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="ghost"
          size="sm"
          render={<Link href="/centres" />}
          nativeButton={false}
        >
          <ArrowLeftIcon data-icon="inline-start" />
          {labels.backLabel}
        </Button>

        <Button
          type="button"
          size="sm"
          onClick={() => window.print()}
          disabled={stickers.length === 0}
        >
          <PrinterIcon data-icon="inline-start" />
          {labels.printLabel}
        </Button>
      </div>

      <Card className="no-print">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <QrCodeIcon className="size-4 text-primary" />
            {labels.title}
          </CardTitle>
          <CardDescription>{labels.subtitle}</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleGenerate}
            className="grid items-end gap-3 sm:grid-cols-4"
          >
            <Field>
              <FieldLabel htmlFor="stickerPrefix">
                {labels.prefixLabel}
              </FieldLabel>
              <Input
                id="stickerPrefix"
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="stickerStart">
                {labels.startLabel}
              </FieldLabel>
              <Input
                id="stickerStart"
                type="number"
                min={1}
                value={startNum}
                onChange={(e) => setStartNum(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="stickerCount">
                {labels.countLabel}
              </FieldLabel>
              <Input
                id="stickerCount"
                type="number"
                min={1}
                max={60}
                value={count}
                onChange={(e) => setCount(e.target.value)}
              />
            </Field>
            <Button type="submit" variant="outline" disabled={generating}>
              {labels.generateLabel}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {stickers.map((s) => (
          <div
            key={s.code}
            className="flex flex-col items-center gap-1.5 rounded-lg border bg-white p-3 text-black"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.qrDataUrl} alt={s.code} className="size-28" />
            <span className="font-mono text-xs font-bold tracking-wider">
              {s.code}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
