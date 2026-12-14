import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon, PlusCircleIcon, QrCodeIcon } from "lucide-react"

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
import { requireRole } from "@/lib/auth/session"
import { formatINR } from "@/lib/engine/money"
import { getServerI18n } from "@/lib/i18n/server"
import { createClient } from "@/lib/supabase/server"

export default async function FarmerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const [{ id }, session, { locale, t }, supabase] = await Promise.all([
    params,
    requireRole([
      "operator",
      "centre_manager",
      "buyer_admin",
      "auditor",
      "platform_admin",
    ]),
    getServerI18n(),
    createClient(),
  ])

  const { data: farmer } = await supabase
    .from("farmers")
    .select("*")
    .eq("id", id)
    .maybeSingle()

  if (!farmer) {
    notFound()
  }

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
      procurement_centres ( name, name_kn )
    `
    )
    .eq("farmer_id", id)
    .order("created_at", { ascending: false })

  const canCreate = ["operator", "centre_manager", "buyer_admin"].includes(
    session.profile.role
  )

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="ghost"
          size="sm"
          render={<Link href="/farmers" />}
          nativeButton={false}
        >
          <ArrowLeftIcon data-icon="inline-start" />
          {t.farmers.title}
        </Button>

        {canCreate ? (
          <Button
            size="sm"
            render={<Link href={`/transactions/new?farmerId=${farmer.id}`} />}
            nativeButton={false}
          >
            <PlusCircleIcon data-icon="inline-start" />
            {t.transactions.newButton}
          </Button>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col gap-1">
              <CardTitle>{farmer.full_name}</CardTitle>
              <CardDescription className="font-mono">
                {farmer.farmer_code} · {farmer.village}, {farmer.taluk},{" "}
                {farmer.district}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline">
                {farmer.identity_ref_type}: {farmer.identity_ref_masked}
              </Badge>
              <Badge variant="secondary">
                {farmer.identity_verified_status === "assisted_checked"
                  ? t.farmers.assisted_checked
                  : farmer.identity_verified_status === "verified"
                    ? t.farmers.verified
                    : t.farmers.unverified_entry}
              </Badge>
            </div>
          </div>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t.farmers.lotsTitle} ({txns?.length ?? 0})
          </CardTitle>
          <CardDescription>{t.farmers.sameDayNote}</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>{t.farmers.dateCol}</TableHead>
                <TableHead>{t.transactions.selectCrop}</TableHead>
                <TableHead>{t.nav.centres}</TableHead>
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
              {(txns ?? []).map((row) => {
                const crop = row.crops as unknown as {
                  name_en: string
                  name_kn: string
                } | null
                const centre = row.procurement_centres as unknown as {
                  name: string
                  name_kn: string | null
                } | null

                return (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-xs">
                      {row.transaction_code}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(row.created_at).toLocaleDateString("en-IN")}
                    </TableCell>
                    <TableCell>
                      {locale === "kn" ? crop?.name_kn : crop?.name_en}
                    </TableCell>
                    <TableCell>
                      {locale === "kn" && centre?.name_kn
                        ? centre.name_kn
                        : centre?.name}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatINR(Number(row.net_payable_paise))}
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
