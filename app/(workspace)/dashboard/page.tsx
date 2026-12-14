import Link from "next/link"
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

export default async function DashboardPage() {
  const [session, { locale, t }, supabase] = await Promise.all([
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
      farmers ( full_name, farmer_code ),
      crops ( name_en, name_kn ),
      procurement_centres ( name, name_kn ),
      weight_measurements ( net_kg, is_active ),
      payments ( status, amount_paise ),
      disputes ( status, disputed_amount_paise )
    `
    )
    .order("created_at", { ascending: false })
    .limit(20)

  const rows = txns ?? []
  const totalTxns = rows.length
  const totalNetKg = rows.reduce((sum, row) => {
    const activeWeight = (
      row.weight_measurements as Array<{ net_kg: number; is_active: boolean }> | null
    )?.find((w) => w.is_active)
    return sum + Number(activeWeight?.net_kg ?? 0)
  }, 0)
  const totalValuePaise = rows.reduce(
    (sum, row) => sum + Number(row.net_payable_paise ?? 0),
    0
  )
  const activeDisputes = rows.filter(
    (row) => row.status === "disputed"
  ).length
  const pendingAcknowledgements = rows.filter((row) =>
    ["initiated", "weighed", "assessed", "calculated"].includes(row.status)
  ).length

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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <CardDescription>Total Transactions</CardDescription>
            <CardTitle className="text-2xl tabular-nums">{totalTxns}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Total Produce Procured</CardDescription>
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
            <CardDescription>Total Procurement Value</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {formatINR(totalValuePaise)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Attention Needed</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {activeDisputes + pendingAcknowledgements}
            </CardTitle>
            <CardDescription className="text-xs">
              {activeDisputes} disputed · {pendingAcknowledgements} awaiting ack
            </CardDescription>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Procurement Transactions</CardTitle>
          <CardDescription>
            Live records from Supabase scoped to your role permissions.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>{t.farmers.fullName}</TableHead>
                <TableHead>{t.transactions.selectCrop}</TableHead>
                <TableHead className="text-right">Net Weight</TableHead>
                <TableHead className="text-right">
                  {t.transactions.netPayable}
                </TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const farmer = row.farmers as unknown as {
                  full_name: string
                  farmer_code: string
                } | null
                const crop = row.crops as unknown as {
                  name_en: string
                  name_kn: string
                } | null
                const activeWeight = (
                  row.weight_measurements as Array<{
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
