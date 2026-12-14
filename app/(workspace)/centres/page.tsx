import Link from "next/link"
import { Building2Icon, CpuIcon, QrCodeIcon } from "lucide-react"

import { VerificationDimensionsGrid } from "@/components/shared/verification-dimensions"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { requireRole } from "@/lib/auth/session"
import { getServerI18n } from "@/lib/i18n/server"
import { createClient } from "@/lib/supabase/server"

export default async function CentresPage() {
  const [, { locale, t }, supabase] = await Promise.all([
    requireRole(["operator", "centre_manager", "platform_admin"]),
    getServerI18n(),
    createClient(),
  ])

  const { data: centres } = await supabase
    .from("procurement_centres")
    .select(
      `
      id,
      centre_code,
      name,
      name_kn,
      district,
      taluk,
      address,
      operational_status,
      organizations (
        id,
        name,
        name_kn,
        buyer_category,
        is_demo_sample,
        identity_status,
        operational_status,
        measurement_status,
        integrity_status,
        payment_accountability_status
      ),
      centre_devices ( id, device_type, calibration_status )
    `
    )
    .order("centre_code")

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            {t.centres.title}
          </h1>
          <p className="text-sm text-muted-foreground">{t.centres.subtitle}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          render={<Link href="/centres/bag-labels" />}
          nativeButton={false}
        >
          <QrCodeIcon data-icon="inline-start" />
          {t.bags.printStickersNav}
        </Button>
      </div>

      <div className="grid gap-4">
        {(centres ?? []).map((centre) => {
          const org = centre.organizations as unknown as {
            id: string
            name: string
            name_kn: string | null
            buyer_category: string
            is_demo_sample: boolean
            identity_status: string
            operational_status: string
            measurement_status: string
            integrity_status: string
            payment_accountability_status: string
          } | null
          const devices =
            (centre.centre_devices as Array<{
              id: string
              device_type: string
              calibration_status: string
            }> | null) ?? []

          return (
            <Card key={centre.id}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Building2Icon className="size-4 text-primary" />
                    <CardTitle className="text-lg">
                      {locale === "kn" && centre.name_kn
                        ? centre.name_kn
                        : centre.name}
                    </CardTitle>
                    <Badge variant="outline" className="font-mono text-xs">
                      {centre.centre_code}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {org ? (
                      <Badge variant="secondary">
                        {t.buyerCategories[
                          org.buyer_category as keyof typeof t.buyerCategories
                        ] ?? org.buyer_category}
                      </Badge>
                    ) : null}
                  </div>
                </div>
                <CardDescription>
                  {locale === "kn" && org?.name_kn ? org.name_kn : org?.name} ·{" "}
                  {centre.address}
                </CardDescription>
              </CardHeader>

              <CardContent className="flex flex-col gap-4">
                {org ? (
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
                ) : null}

                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <CpuIcon className="size-3.5" />
                  <span>
                    {devices.length} {t.centres.registeredDevicesCount} (
                    {
                      devices.filter((d) => d.calibration_status === "calibrated")
                        .length
                    }{" "}
                    {t.centres.calibratedCount})
                  </span>
                </div>
              </CardContent>

              <CardFooter>
                <Button
                  variant="outline"
                  size="sm"
                  render={<Link href={`/centres/${centre.id}`} />}
                  nativeButton={false}
                >
                  {t.common.viewDetails}
                </Button>
              </CardFooter>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
