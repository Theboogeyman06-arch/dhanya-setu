import Link from "next/link"
import { SearchIcon, UsersIcon } from "lucide-react"

import { RegisterFarmerDialog } from "@/components/farmers/register-farmer-dialog"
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
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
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

export default async function FarmersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>
}) {
  const [session, { locale, t }, params, supabase] = await Promise.all([
    requireRole([
      "operator",
      "centre_manager",
      "buyer_admin",
      "auditor",
      "platform_admin",
    ]),
    getServerI18n(),
    searchParams,
    createClient(),
  ])

  const query = params.q?.trim() ?? ""
  let dbQuery = supabase
    .from("farmers")
    .select(
      "id, farmer_code, full_name, village, taluk, district, identity_ref_type, identity_ref_masked, identity_verified_status, procurement_transactions(count)"
    )
    .order("created_at", { ascending: false })

  if (query) {
    dbQuery = dbQuery.or(
      `full_name.ilike.%${query}%,farmer_code.ilike.%${query}%,village.ilike.%${query}%,district.ilike.%${query}%`
    )
  }

  const { data: farmers } = await dbQuery
  const canRegister = [
    "operator",
    "centre_manager",
    "buyer_admin",
    "platform_admin",
  ].includes(session.profile.role)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            {t.farmers.title}
          </h1>
          <p className="text-sm text-muted-foreground">{t.farmers.subtitle}</p>
        </div>
        {canRegister ? (
          <RegisterFarmerDialog
            locale={locale}
            buttonLabel={t.farmers.registerButton}
          />
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t.farmers.lookupTitle}</CardTitle>
          <CardDescription>{t.farmers.lookupSubtitle}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <form method="GET" className="flex gap-2">
            <Input
              name="q"
              defaultValue={query}
              placeholder={t.farmers.searchPlaceholder}
              className="max-w-sm"
            />
            <Button type="submit" variant="outline" size="sm">
              <SearchIcon data-icon="inline-start" />
              {t.farmers.searchButton}
            </Button>
          </form>

          {!farmers || farmers.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <UsersIcon />
                </EmptyMedia>
                <EmptyTitle>{t.farmers.emptyTitle}</EmptyTitle>
                <EmptyDescription>{t.farmers.emptyBody}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.farmers.farmerCode}</TableHead>
                  <TableHead>{t.farmers.fullName}</TableHead>
                  <TableHead>{t.farmers.village}</TableHead>
                  <TableHead>{t.farmers.identityRefType}</TableHead>
                  <TableHead>{t.farmers.identityStatus}</TableHead>
                  <TableHead className="text-right">
                    {t.farmers.transactionsCount}
                  </TableHead>
                  <TableHead className="text-right">
                    {t.common.actionsCol}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {farmers.map((f) => {
                  const txnCount =
                    (
                      f.procurement_transactions as unknown as Array<{
                        count: number
                      }>
                    )?.[0]?.count ?? 0
                  const statusLabel =
                    f.identity_verified_status === "assisted_checked"
                      ? t.farmers.assisted_checked
                      : f.identity_verified_status === "verified"
                        ? t.farmers.verified
                        : t.farmers.unverified_entry

                  return (
                    <TableRow key={f.id}>
                      <TableCell className="font-mono text-xs">
                        {f.farmer_code}
                      </TableCell>
                      <TableCell className="font-medium">
                        {f.full_name}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {f.village}, {f.taluk}, {f.district}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">{f.identity_ref_type}</Badge>
                          <span className="font-mono text-xs text-muted-foreground">
                            {f.identity_ref_masked}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          status={
                            f.identity_verified_status === "verified"
                              ? "verified"
                              : f.identity_verified_status === "assisted_checked"
                                ? "under_review"
                                : "needs_information"
                          }
                          label={statusLabel}
                        />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {txnCount}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="xs"
                          variant="outline"
                          render={<Link href={`/farmers/${f.id}`} />}
                          nativeButton={false}
                        >
                          {t.common.viewDetails}
                        </Button>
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
