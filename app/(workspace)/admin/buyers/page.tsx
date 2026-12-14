import Link from "next/link"
import { ArrowLeftIcon } from "lucide-react"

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
import { getServerI18n } from "@/lib/i18n/server"
import { createClient } from "@/lib/supabase/server"

export default async function AdminBuyersPage() {
  const [, { locale, t }, supabase] = await Promise.all([
    requireRole(["platform_admin", "auditor"]),
    getServerI18n(),
    createClient(),
  ])

  const { data: orgs } = await supabase
    .from("organizations")
    .select(
      `
      *,
      procurement_centres ( id ),
      procurement_transactions ( id )
    `
    )
    .order("org_code")

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          render={<Link href="/admin" />}
          nativeButton={false}
        >
          <ArrowLeftIcon data-icon="inline-start" />
          {t.nav.admin}
        </Button>
      </div>

      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t.admin.buyersTitle}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t.admin.buyersSubtitle}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t.admin.buyersTitle}</CardTitle>
          <CardDescription>{t.admin.buyersSubtitle}</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>{t.admin.registeredBuyers}</TableHead>
                <TableHead>{t.farmers.identityRefType}</TableHead>
                <TableHead className="text-right">{t.nav.centres}</TableHead>
                <TableHead className="text-right">
                  {t.nav.transactions}
                </TableHead>
                <TableHead>{t.verificationDimensions.identity}</TableHead>
                <TableHead className="text-right">
                  {t.common.actionsCol}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(orgs ?? []).map((org) => {
                const centreCount =
                  (org.procurement_centres as unknown as Array<{ id: string }> | null)
                    ?.length ?? 0
                const txnCount =
                  (
                    org.procurement_transactions as unknown as Array<{
                      id: string
                    }> | null
                  )?.length ?? 0

                return (
                  <TableRow key={org.id}>
                    <TableCell className="font-mono text-xs">
                      {org.org_code}
                    </TableCell>
                    <TableCell className="font-medium">
                      {locale === "kn" && org.name_kn ? org.name_kn : org.name}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {t.buyerCategories[
                          org.buyer_category as keyof typeof t.buyerCategories
                        ] ?? org.buyer_category}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {centreCount}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {txnCount}
                    </TableCell>
                    <TableCell>
                      <StatusBadge
                        status={org.identity_status}
                        label={
                          t.dimensionStatus[
                            org.identity_status as keyof typeof t.dimensionStatus
                          ] ?? org.identity_status
                        }
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="xs"
                        variant="outline"
                        render={<Link href="/admin/verification" />}
                        nativeButton={false}
                      >
                        {t.nav.verification}
                      </Button>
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
