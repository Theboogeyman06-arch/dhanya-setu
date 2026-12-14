import Link from "next/link"
import { FileSpreadsheetIcon, PlusCircleIcon, QrCodeIcon } from "lucide-react"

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
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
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

export default async function TransactionsPage() {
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
      is_demo_scenario,
      demo_scenario_label,
      created_at,
      farmers ( full_name, farmer_code ),
      crops ( name_en, name_kn ),
      procurement_centres ( name, name_kn ),
      weight_measurements ( net_kg, is_active )
    `
    )
    .order("created_at", { ascending: false })

  const canCreate = ["operator", "centre_manager", "buyer_admin"].includes(
    session.profile.role
  )

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            {t.transactions.title}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t.transactions.subtitle}
          </p>
        </div>

        {canCreate ? (
          <Button render={<Link href="/transactions/new" />} nativeButton={false}>
            <PlusCircleIcon data-icon="inline-start" />
            {t.transactions.newButton}
          </Button>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            All Accessible Transactions ({txns?.length ?? 0})
          </CardTitle>
          <CardDescription>
            Every transaction pins its exact policy version and maintains an
            append-only audit chain.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!txns || txns.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <FileSpreadsheetIcon />
                </EmptyMedia>
                <EmptyTitle>No transactions yet</EmptyTitle>
                <EmptyDescription>
                  Initiate a new procurement transaction to record weights,
                  quality, and calculations.
                </EmptyDescription>
              </EmptyHeader>
              {canCreate ? (
                <EmptyContent>
                  <Button
                    render={<Link href="/transactions/new" />}
                    nativeButton={false}
                  >
                    <PlusCircleIcon data-icon="inline-start" />
                    {t.transactions.newButton}
                  </Button>
                </EmptyContent>
              ) : null}
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>{t.farmers.fullName}</TableHead>
                  <TableHead>{t.transactions.selectCrop}</TableHead>
                  <TableHead>{t.nav.centres}</TableHead>
                  <TableHead className="text-right">Net Weight</TableHead>
                  <TableHead className="text-right">
                    {t.transactions.netPayable}
                  </TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {txns.map((row) => {
                  const farmer = row.farmers as unknown as {
                    full_name: string
                    farmer_code: string
                  } | null
                  const crop = row.crops as unknown as {
                    name_en: string
                    name_kn: string
                  } | null
                  const centre = row.procurement_centres as unknown as {
                    name: string
                    name_kn: string | null
                  } | null
                  const activeWeight = (
                    row.weight_measurements as unknown as Array<{
                      net_kg: number
                      is_active: boolean
                    }> | null
                  )?.find((w) => w.is_active)
                  const weightDisplay = activeWeight
                    ? formatWeightDisplay(Number(activeWeight.net_kg))
                    : null

                  return (
                    <TableRow key={row.id}>
                      <TableCell>
                        <div className="flex flex-col gap-0.5">
                          <span className="font-mono text-xs">
                            {row.transaction_code}
                          </span>
                          {row.is_demo_scenario && row.demo_scenario_label ? (
                            <span className="text-[11px] text-muted-foreground">
                              {row.demo_scenario_label}
                            </span>
                          ) : null}
                        </div>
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
                      <TableCell className="text-xs text-muted-foreground">
                        {locale === "kn" && centre?.name_kn
                          ? centre.name_kn
                          : centre?.name}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {weightDisplay ? weightDisplay.quintalsText : "—"}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {row.net_payable_paise > 0
                          ? formatINR(Number(row.net_payable_paise))
                          : "—"}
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
          )}
        </CardContent>
      </Card>
    </div>
  )
}
