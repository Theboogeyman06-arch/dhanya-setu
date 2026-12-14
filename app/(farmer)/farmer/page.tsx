import Link from "next/link"
import {
  ArrowRightIcon,
  MessageSquareWarningIcon,
  QrCodeIcon,
} from "lucide-react"

import { TokenVerifyLookup } from "@/components/landing/token-verify-lookup"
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

export default async function FarmerHomePage() {
  const [session, { locale, t }, supabase] = await Promise.all([
    requireAuth(),
    getServerI18n(),
    createClient(),
  ])

  const [{ data: farmer }, { data: txns }, { data: grievances }] =
    await Promise.all([
      supabase
        .from("farmers")
        .select("id, farmer_code, full_name, village, taluk, district")
        .eq("profile_id", session.userId)
        .maybeSingle(),
      supabase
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
          weight_measurements ( net_kg, is_active ),
          payments ( status, amount_paise )
        `
        )
        .order("created_at", { ascending: false })
        .limit(10),
      supabase
        .from("grievances")
        .select("id, status")
        .not("status", "in", '("resolved","closed")'),
    ])

  const lots = txns ?? []
  let completedPaise = 0
  let waitingPaise = 0

  for (const lot of lots) {
    const payments =
      (lot.payments as unknown as Array<{
        status: string
        amount_paise: number
      }> | null) ?? []
    const paidForLot = payments
      .filter((p) => p.status === "completed")
      .reduce((s, p) => s + Number(p.amount_paise), 0)
    completedPaise += paidForLot
    waitingPaise += Math.max(0, Number(lot.net_payable_paise) - paidForLot)
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">
          {t.farmerPortal.welcomePrefix},{" "}
          {farmer?.full_name ?? session.profile.full_name}
        </h1>
        {farmer ? (
          <p className="text-sm text-muted-foreground">
            {farmer.farmer_code} · {farmer.village}, {farmer.taluk},{" "}
            {farmer.district}
          </p>
        ) : null}
      </div>

      {/* Plain-language KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardHeader>
            <CardDescription>{t.farmerPortal.totalSoldLots}</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {lots.length}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>{t.farmerPortal.moneyReceived}</CardDescription>
            <CardTitle className="text-xl text-primary tabular-nums">
              {formatINR(completedPaise)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>{t.farmerPortal.waitingPayment}</CardDescription>
            <CardTitle className="text-xl tabular-nums">
              {formatINR(waitingPaise)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>{t.farmerPortal.openGrievances}</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {grievances?.length ?? 0}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Quick Report Grievance CTA */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MessageSquareWarningIcon className="size-4 text-primary" />
            {t.farmerPortal.quickReportTitle}
          </CardTitle>
          <CardDescription>{t.farmerPortal.quickReportBody}</CardDescription>
        </CardHeader>
        <CardFooter className="flex flex-wrap gap-3">
          <Button
            render={<Link href="/farmer/grievances/new" />}
            nativeButton={false}
          >
            {t.farmerPortal.quickReportButton}
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
          <Button
            variant="outline"
            render={<Link href="/farmer/grievances" />}
            nativeButton={false}
          >
            {t.farmerPortal.navGrievances}
          </Button>
        </CardFooter>
      </Card>

      {/* Receipt Lookup */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t.landing.lookupCardTitle}</CardTitle>
        </CardHeader>
        <CardContent>
          <TokenVerifyLookup
            placeholder={t.landing.tokenPlaceholder}
            submitLabel={t.landing.tokenSubmit}
            scannerLabels={{
              title: t.bags.scannerTitle,
              hint: t.bags.scannerHint,
              cameraError: t.bags.cameraError,
              closeLabel: t.common.cancel,
            }}
          />
        </CardContent>
      </Card>

      {/* Recent Sales */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">
            {t.farmerPortal.recentLotsTitle}
          </h2>
          <Button
            variant="ghost"
            size="sm"
            render={<Link href="/farmer/sales" />}
            nativeButton={false}
          >
            {t.common.viewDetails}
          </Button>
        </div>

        {lots.length === 0 ? (
          <Card>
            <CardContent className="py-6 text-center text-sm text-muted-foreground">
              {t.farmerPortal.emptySales}
            </CardContent>
          </Card>
        ) : (
          lots.slice(0, 5).map((lot) => {
            const crop = lot.crops as unknown as {
              name_en: string
              name_kn: string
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

            return (
              <Card key={lot.id}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-col gap-1">
                      <CardTitle className="text-base">
                        {locale === "kn" ? crop?.name_kn : crop?.name_en}
                        {weight ? ` · ${weight.quintalsText}` : ""}
                      </CardTitle>
                      <CardDescription className="font-mono text-xs">
                        {lot.transaction_code} ·{" "}
                        {new Date(lot.created_at).toLocaleDateString("en-IN")}
                      </CardDescription>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold tabular-nums">
                        {formatINR(Number(lot.net_payable_paise))}
                      </div>
                      <StatusBadge
                        status={lot.status}
                        label={
                          t.statuses[lot.status as keyof typeof t.statuses] ??
                          lot.status
                        }
                      />
                    </div>
                  </div>
                </CardHeader>
                <CardFooter>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full sm:w-auto"
                    render={<Link href={`/verify/${lot.verification_token}`} />}
                    nativeButton={false}
                  >
                    <QrCodeIcon data-icon="inline-start" />
                    {t.farmerPortal.viewReceiptQr}
                  </Button>
                </CardFooter>
              </Card>
            )
          })
        )}
      </div>
    </div>
  )
}
