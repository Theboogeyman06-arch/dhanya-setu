import Link from "next/link"
import { ArrowLeftIcon } from "lucide-react"

import { DimensionEditor } from "@/components/admin/dimension-editor"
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

export default async function AdminVerificationPage() {
  const [session, { locale, t }, supabase] = await Promise.all([
    requireRole(["platform_admin", "auditor"]),
    getServerI18n(),
    createClient(),
  ])

  const { data: orgs } = await supabase
    .from("organizations")
    .select("*")
    .order("org_code")

  const canEdit = session.profile.role === "platform_admin"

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
          {t.admin.verificationTitle}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t.admin.verificationSubtitle}
        </p>
      </div>

      <div className="grid gap-4">
        {(orgs ?? []).map((org) => (
          <Card key={org.id}>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>
                  {locale === "kn" && org.name_kn ? org.name_kn : org.name}
                </CardTitle>
                <Badge variant="outline" className="font-mono text-xs">
                  {org.org_code}
                </Badge>
              </div>
              <CardDescription>
                {t.buyerCategories[
                  org.buyer_category as keyof typeof t.buyerCategories
                ] ?? org.buyer_category}{" "}
                · {t.farmers.identityRefValue}: {org.registration_ref ?? "—"}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <DimensionEditor
                organizationId={org.id}
                dimension="identity_status"
                dimensionLabel={t.verificationDimensions.identity}
                currentStatus={org.identity_status}
                canEdit={canEdit}
                statusLabels={t.dimensionStatus}
                saveLabel={t.common.save}
              />
              <DimensionEditor
                organizationId={org.id}
                dimension="operational_status"
                dimensionLabel={t.verificationDimensions.operational}
                currentStatus={org.operational_status}
                canEdit={canEdit}
                statusLabels={t.dimensionStatus}
                saveLabel={t.common.save}
              />
              <DimensionEditor
                organizationId={org.id}
                dimension="measurement_status"
                dimensionLabel={t.verificationDimensions.measurement}
                currentStatus={org.measurement_status}
                canEdit={canEdit}
                statusLabels={t.dimensionStatus}
                saveLabel={t.common.save}
              />
              <DimensionEditor
                organizationId={org.id}
                dimension="integrity_status"
                dimensionLabel={t.verificationDimensions.integrity}
                currentStatus={org.integrity_status}
                canEdit={canEdit}
                statusLabels={t.dimensionStatus}
                saveLabel={t.common.save}
              />
              <DimensionEditor
                organizationId={org.id}
                dimension="payment_accountability_status"
                dimensionLabel={t.verificationDimensions.payment_accountability}
                currentStatus={org.payment_accountability_status}
                canEdit={canEdit}
                statusLabels={t.dimensionStatus}
                saveLabel={t.common.save}
              />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
