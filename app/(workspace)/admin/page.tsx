import Link from "next/link"
import { ShieldCheckIcon } from "lucide-react"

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

  const { data: orgs } = await supabase
    .from("organizations")
    .select("*")
    .order("org_code")

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <ShieldCheckIcon className="size-5 text-primary" />
            {t.nav.admin} &amp; {t.nav.audit}
          </h1>
          <p className="text-sm text-muted-foreground">
            Oversight across registered buyers and 5-dimension verification
            statuses. Full admin controls &amp; system audit views arrive in
            Phase 5.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          render={<Link href="/transactions" />}
          nativeButton={false}
        >
          Inspect Transactions
        </Button>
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
                Registration Ref: {org.registration_ref ?? "—"}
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
