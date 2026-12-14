import { headers } from "next/headers"
import QRCode from "qrcode"

import { BagLabelsSheet } from "@/components/centres/bag-labels-sheet"
import { requireRole } from "@/lib/auth/session"
import { getServerI18n } from "@/lib/i18n/server"

export default async function BagLabelsPage() {
  const [, { t }, reqHeaders] = await Promise.all([
    requireRole(["operator", "centre_manager", "platform_admin"]),
    getServerI18n(),
    headers(),
  ])

  const host =
    reqHeaders.get("x-forwarded-host") ??
    reqHeaders.get("host") ??
    "localhost:3000"
  const proto = reqHeaders.get("x-forwarded-proto") ?? "http"
  const origin = `${proto}://${host}`

  const initialStickers = await Promise.all(
    Array.from({ length: 12 }, async (_, idx) => {
      const code = `BAG-${String(101 + idx).padStart(4, "0")}`
      const qrDataUrl = await QRCode.toDataURL(
        `${origin}/verify/${encodeURIComponent(code)}`,
        { width: 144, margin: 1 }
      )
      return { code, qrDataUrl }
    })
  )

  return (
    <BagLabelsSheet
      origin={origin}
      initialStickers={initialStickers}
      labels={{
        backLabel: t.centres.title,
        title: t.bags.printStickersNav,
        subtitle: t.bags.printStickersSubtitle,
        prefixLabel: t.bags.stickerPrefixLabel,
        startLabel: t.bags.stickerStartLabel,
        countLabel: t.bags.stickerCountLabel,
        generateLabel: t.bags.addRollButton,
        printLabel: t.bags.printStickersButton,
      }}
    />
  )
}
