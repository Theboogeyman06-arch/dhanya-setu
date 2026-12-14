import Link from "next/link"
import { QrCodeIcon } from "lucide-react"

import { StatusBadge } from "@/components/shared/status-badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { requireAuth } from "@/lib/auth/session"
import { formatINR } from "@/lib/engine/money"
import { formatWeightDisplay } from "@/lib/engine/weight"
import { getServerI18n } from "@/lib/i18n/server"
import { createClient } from "@/lib/supabase/server"

export default async function FarmerSalesPage() {
  const [, { locale, t }, supabase] = await Promise.all([
    requireAuth(),
    getServerI18n(),
    createClient(),
  ])

  const { data: txns } = await supabase
    .from("procurement_transactions")
    .select(
      `
      id,
      transaction_code,
      verification_token,
      status,
      net_payable_paise,
      created_at,
      crops ( name_en, name_kn ),
      procurement_centres ( name, name_kn ),
      weight_measurements ( net_kg, is_active ),
      payments ( status, amount_paise )
    `
    )
    .order("created_at", { ascending: false })

  const lots = txns ?? []

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-xl font-semibold">{t.farmerPortal.navSales}</h1>

      {lots.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            {t.farmerPortal.emptySales}
          </CardContent>
        </Card>
      ) : (
        lots.map((lot) => {
          const crop = lot.crops as unknown as {
            name_en: string
            name_kn: string
          } | null
          const centre = lot.procurement_centres as unknown as {
            name: string
            name_kn: string | null
          } | null
          const activeWeight = (
            lot.weight_measurements as unknown as Array<{
              net_kg: number
              is_active: boolean
            }> | null
          )?.find((w) => w.is_active)
          const weight = activeWeight
            ? formatWeightDisplay(Number(activeWeight.net_kg))
            : null
          const payments =
            (lot.payments as unknown as Array<{
              status: string
              amount_paise: number
            }> | null) ?? []
          const paidPaise = payments
            .filter((p) => p.status === "completed")
            .reduce((s, p) => s + Number(p.amount_paise), 0)
          const initiatedPaise = payments
            .filter((p) =>
              ["pending", "initiated", "processing"].includes(p.status)
            )
            .reduce((s, p) => s + Number(p.amount_paise), 0)

          return (
            <Card key={lot.id}>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-col gap-1">
                    <CardTitle className="text-base">
                      {locale === "kn" ? crop?.name_kn : crop?.name_en}
                      {weight
                        ? ` · ${weight.kgText} (${weight.quintalsText})`
                        : ""}
                    </CardTitle>
                    <CardDescription>
                      {locale === "kn" && centre?.name_kn
                        ? centre.name_kn
                        : centre?.name}{" "}
                      · {lot.transaction_code}
                    </CardDescription>
                  </div>
                  <StatusBadge
                    status={lot.status}
                    label={
                      t.statuses[lot.status as keyof typeof t.statuses] ??
                      lot.status
                    }
                  />
                </div>
              </CardHeader>

              <CardContent className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-lg border p-2.5">
                  <div className="text-muted-foreground">
                    {t.transactions.netPayable}
                  </div>
                  <div className="font-semibold tabular-nums">
                    {formatINR(Number(lot.net_payable_paise))}
                  </div>
                </div>
                <div className="rounded-lg border p-2.5">
                  <div className="text-muted-foreground">
                    {t.farmerPortal.moneyReceived}
                  </div>
                  <div className="font-semibold text-primary tabular-nums">
                    {formatINR(paidPaise)}
                  </div>
                </div>
                <div className="rounded-lg border p-2.5">
                  <div className="text-muted-foreground">
                    {t.farmerPortal.waitingPayment}
                  </div>
                  <div className="font-semibold tabular-nums">
                    {formatINR(
                      Math.max(
                        initiatedPaise,
                        Number(lot.net_payable_paise) - paidPaise
                      )
                    )}
                  </div>
                </div>
              </CardContent>

              <CardFooter className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  render={<Link href={`/verify/${lot.verification_token}`} />}
                  nativeButton={false}
                >
                  <QrCodeIcon data-icon="inline-start" />
                  {t.farmerPortal.viewReceiptQr}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  render={
                    <Link
                      href={`/farmer/grievances/new?transactionId=${lot.id}`}
                    />
                  }
                  nativeButton={false}
                >
                  {t.farmerPortal.quickReportButton}
                </Button>
              </CardFooter>
            </Card>
          )
        })
      )}
    </div>
  )
}
