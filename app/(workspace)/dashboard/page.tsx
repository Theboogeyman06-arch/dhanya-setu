import Link from "next/link"
import { redirect } from "next/navigation"
import { PlusCircleIcon, QrCodeIcon } from "lucide-react"

import { StatusBadge } from "@/components/shared/status-badge"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { requireAuth } from "@/lib/auth/session"
import { formatINR } from "@/lib/engine/money"
import { formatWeightDisplay } from "@/lib/engine/weight"
import { getServerI18n } from "@/lib/i18n/server"
import { createClient } from "@/lib/supabase/server"

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ crop?: string; status?: string }>
}) {
  const [session, { locale, t }, params, supabase] = await Promise.all([
    requireAuth(),
    getServerI18n(),
    searchParams,
    createClient(),
  ])

  if (session.profile.role === "farmer") {
    redirect("/farmer")
  }

  const [{ data: txns }, { data: crops }] = await Promise.all([
    supabase
      .from("procurement_transactions")
      .select(
        `
      id,
      transaction_code,
      verification_token,
      status,
      crop_id,
      net_payable_paise,
      created_at,
      farmers ( full_name, farmer_code ),
      crops ( id, code, name_en, name_kn ),
      procurement_centres ( name, name_kn ),
      weight_measurements ( net_kg, is_active ),
      payments ( status, amount_paise ),
      disputes ( status, disputed_amount_paise )
    `
      )
      .order("created_at", { ascending: false })
      .limit(50),
    supabase.from("crops").select("id, code, name_en, name_kn").order("name_en"),
  ])

  const allRows = txns ?? []

  // Aggregate operational metrics across all accessible transactions
  let totalNetKg = 0
  let totalValuePaise = 0
  let activeDisputesCount = 0
  let totalDisputedPaise = 0
  let pendingAckCount = 0
  let pendingPaymentsPaise = 0
  let completedPaymentsPaise = 0

  const cropTotals = new Map<
    string,
    { label: string; kg: number; valuePaise: number; count: number }
  >()

  for (const row of allRows) {
    const activeWeight = (
      row.weight_measurements as unknown as Array<{
        net_kg: number
        is_active: boolean
      }> | null
    )?.find((w) => w.is_active)
    const rowKg = Number(activeWeight?.net_kg ?? 0)
    const rowPaise = Number(row.net_payable_paise ?? 0)

    totalNetKg += rowKg
    totalValuePaise += rowPaise

    if (["initiated", "weighed", "assessed", "calculated"].includes(row.status)) {
      pendingAckCount += 1
    }

    const rowDisputes =
      (row.disputes as unknown as Array<{
        status: string
        disputed_amount_paise: number
      }> | null) ?? []
    for (const d of rowDisputes) {
      if (["raised", "evidence_preserved", "under_review"].includes(d.status)) {
        activeDisputesCount += 1
        totalDisputedPaise += Number(d.disputed_amount_paise)
      }
    }

    const rowPayments =
      (row.payments as unknown as Array<{
        status: string
        amount_paise: number
      }> | null) ?? []
    for (const p of rowPayments) {
      if (p.status === "completed") {
        completedPaymentsPaise += Number(p.amount_paise)
      } else if (["pending", "initiated", "processing"].includes(p.status)) {
        pendingPaymentsPaise += Number(p.amount_paise)
      }
    }

    const crop = row.crops as unknown as {
      id: string
      name_en: string
      name_kn: string
    } | null
    if (crop) {
      const label = locale === "kn" ? crop.name_kn : crop.name_en
      const prev = cropTotals.get(crop.id) ?? {
        label,
        kg: 0,
        valuePaise: 0,
        count: 0,
      }
      cropTotals.set(crop.id, {
        label,
        kg: prev.kg + rowKg,
        valuePaise: prev.valuePaise + rowPaise,
        count: prev.count + 1,
      })
    }
  }

  const cropBreakdown = Array.from(cropTotals.values()).sort(
    (a, b) => b.valuePaise - a.valuePaise
  )

  const filteredRows = allRows.filter((row) => {
    if (params.crop && row.crop_id !== params.crop) return false
    if (params.status && row.status !== params.status) return false
    return true
  })

  const weightSummary = formatWeightDisplay(totalNetKg)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            {t.nav.dashboard}
          </h1>
          <p className="text-sm text-muted-foreground">
            {session.profile.full_name} · {t.roles[session.profile.role]}
          </p>
        </div>
        {["operator", "centre_manager", "buyer_admin"].includes(
          session.profile.role
        ) ? (
          <Button render={<Link href="/transactions/new" />} nativeButton={false}>
            <PlusCircleIcon data-icon="inline-start" />
            {t.transactions.newButton}
          </Button>
        ) : null}
      </div>

      {/* Primary Operational Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <CardDescription>{t.dashboard.totalTransactions}</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {allRows.length}
            </CardTitle>
            <CardDescription className="text-xs">
              {pendingAckCount} {t.dashboard.pendingAck}
            </CardDescription>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>{t.dashboard.totalProduce}</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {weightSummary.quintalsText}
            </CardTitle>
            <CardDescription className="text-xs tabular-nums">
              {weightSummary.kgText}
            </CardDescription>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>{t.dashboard.totalValue}</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {formatINR(totalValuePaise)}
            </CardTitle>
            <CardDescription className="text-xs text-destructive tabular-nums">
              {activeDisputesCount} {t.dashboard.activeDisputes} (
              {formatINR(totalDisputedPaise)})
            </CardDescription>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>{t.dashboard.completedPayments}</CardDescription>
            <CardTitle className="text-2xl text-primary tabular-nums">
              {formatINR(completedPaymentsPaise)}
            </CardTitle>
            <CardDescription className="text-xs tabular-nums">
              {t.dashboard.pendingPayments}: {formatINR(pendingPaymentsPaise)}
            </CardDescription>
          </CardHeader>
        </Card>
      </div>

      {/* Data-Driven Multi-Crop Breakdown */}
      {cropBreakdown.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {t.dashboard.cropBreakdown}
            </CardTitle>
            <CardDescription>
              {t.dashboard.cropBreakdownDesc}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {cropBreakdown.map((item) => {
              const pct =
                totalValuePaise > 0
                  ? Math.max(
                      4,
                      Math.round((item.valuePaise / totalValuePaise) * 100)
                    )
                  : 0
              const w = formatWeightDisplay(item.kg)
              return (
                <div key={item.label} className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium">
                      {item.label} ({item.count} {t.dashboard.lotsLabel})
                    </span>
                    <span className="font-mono text-muted-foreground tabular-nums">
                      {w.quintalsText} · {formatINR(item.valuePaise)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      ) : null}

      {/* Filterable Recent Transactions */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>{t.nav.transactions}</CardTitle>
              <CardDescription>
                {t.dashboard.recentSalesDesc}
              </CardDescription>
            </div>

            <form method="GET" className="flex flex-wrap items-center gap-2">
              <select
                name="crop"
                defaultValue={params.crop ?? ""}
                aria-label="Filter by crop"
                className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs"
              >
                <option value="">{t.dashboard.allCrops}</option>
                {(crops ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {locale === "kn" ? c.name_kn : c.name_en}
                  </option>
                ))}
              </select>

              <select
                name="status"
                defaultValue={params.status ?? ""}
                aria-label="Filter by status"
                className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs"
              >
                <option value="">{t.dashboard.allStatuses}</option>
                {[
                  "initiated",
                  "weighed",
                  "assessed",
                  "calculated",
                  "acknowledged",
                  "disputed",
                  "finalized",
                ].map((st) => (
                  <option key={st} value={st}>
                    {t.statuses[st as keyof typeof t.statuses] ?? st}
                  </option>
                ))}
              </select>

              <Button type="submit" variant="outline" size="xs">
                {t.dashboard.filterButton}
              </Button>
            </form>
          </div>
        </CardHeader>

        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>{t.farmers.fullName}</TableHead>
                <TableHead>{t.transactions.selectCrop}</TableHead>
                <TableHead className="text-right">
                  {t.transactions.netWeightKg}
                </TableHead>
                <TableHead className="text-right">
                  {t.transactions.netPayable}
                </TableHead>
                <TableHead>{t.common.statusCol}</TableHead>
                <TableHead className="text-right">
                  {t.common.actionsCol}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRows.map((row) => {
                const farmer = row.farmers as unknown as {
                  full_name: string
                  farmer_code: string
                } | null
                const crop = row.crops as unknown as {
                  name_en: string
                  name_kn: string
                } | null
                const activeWeight = (
                  row.weight_measurements as unknown as Array<{
                    net_kg: number
                    is_active: boolean
                  }> | null
                )?.find((w) => w.is_active)
                const weightInfo = activeWeight
                  ? formatWeightDisplay(Number(activeWeight.net_kg))
                  : null

                return (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-xs">
                      {row.transaction_code}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-medium">
                          {farmer?.full_name ?? "—"}
                        </span>
                        <span className="font-mono text-xs text-muted-foreground">
                          {farmer?.farmer_code}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {locale === "kn" ? crop?.name_kn : crop?.name_en}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {weightInfo ? weightInfo.quintalsText : "—"}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatINR(Number(row.net_payable_paise ?? 0))}
                    </TableCell>
                    <TableCell>
                      <StatusBadge
                        status={row.status}
                        label={
                          t.statuses[row.status as keyof typeof t.statuses] ??
                          row.status
                        }
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          size="xs"
                          variant="outline"
                          render={<Link href={`/transactions/${row.id}`} />}
                          nativeButton={false}
                        >
                          {t.common.viewDetails}
                        </Button>
                        <Button
                          size="xs"
                          variant="ghost"
                          render={
                            <Link href={`/verify/${row.verification_token}`} />
                          }
                          nativeButton={false}
                        >
                          <QrCodeIcon data-icon="inline-start" />
                          QR
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
