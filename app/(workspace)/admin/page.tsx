import Link from "next/link"
import {
  Building2Icon,
  ShieldAlertIcon,
  ShieldCheckIcon,
} from "lucide-react"

import { VerificationDimensionsGrid } from "@/components/shared/verification-dimensions"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { requireRole } from "@/lib/auth/session"
import { getServerI18n } from "@/lib/i18n/server"
import { createClient } from "@/lib/supabase/server"

export default async function AdminOverviewPage() {
  const [, { locale, t }, supabase] = await Promise.all([
    requireRole(["platform_admin", "auditor"]),
    getServerI18n(),
    createClient(),
  ])

  const [{ data: orgs }, { count: txnCount }, { count: disputeCount }] =
    await Promise.all([
      supabase.from("organizations").select("*").order("org_code"),
      supabase
        .from("procurement_transactions")
        .select("*", { count: "exact", head: true }),
      supabase.from("disputes").select("*", { count: "exact", head: true }),
    ])

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <ShieldCheckIcon className="size-5 text-primary" />
            {t.nav.admin} &amp; {t.nav.audit}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t.admin.overviewSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            render={<Link href="/admin/buyers" />}
            nativeButton={false}
          >
            <Building2Icon data-icon="inline-start" />
            {t.nav.buyers}
          </Button>
          <Button
            variant="outline"
            size="sm"
            render={<Link href="/admin/verification" />}
            nativeButton={false}
          >
            <ShieldCheckIcon data-icon="inline-start" />
            {t.nav.verification}
          </Button>
          <Button
            variant="outline"
            size="sm"
            render={<Link href="/admin/audit" />}
            nativeButton={false}
          >
            <ShieldAlertIcon data-icon="inline-start" />
            {t.nav.audit}
          </Button>
          <Button
            variant="outline"
            size="sm"
            render={<Link href="/admin/grievances" />}
            nativeButton={false}
          >
            {t.nav.adminGrievances}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>{t.admin.registeredBuyers}</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {orgs?.length ?? 0}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>{t.admin.totalPlatformSales}</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {txnCount ?? 0}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>{t.admin.totalDisputes}</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {disputeCount ?? 0}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <div className="grid gap-4">
        {(orgs ?? []).map((org) => (
          <Card key={org.id}>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>
                  {locale === "kn" && org.name_kn ? org.name_kn : org.name}
                </CardTitle>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="font-mono text-xs">
                    {org.org_code}
                  </Badge>
                  <Badge variant="secondary">
                    {t.buyerCategories[
                      org.buyer_category as keyof typeof t.buyerCategories
                    ] ?? org.buyer_category}
                  </Badge>
                </div>
              </div>
              <CardDescription>
                {t.farmers.identityRefValue}: {org.registration_ref ?? "—"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <VerificationDimensionsGrid
                dimensions={{
                  identity: org.identity_status,
                  operational: org.operational_status,
                  measurement: org.measurement_status,
                  integrity: org.integrity_status,
                  payment_accountability: org.payment_accountability_status,
                }}
                dimensionLabels={t.verificationDimensions}
                statusLabels={t.dimensionStatus}
              />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
