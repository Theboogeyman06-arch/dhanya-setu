import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon } from "lucide-react"

import { StatusBadge } from "@/components/shared/status-badge"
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

export default async function CentreDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const [{ id }, , { locale, t }, supabase] = await Promise.all([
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

  const { data: centre } = await supabase
    .from("procurement_centres")
    .select(
      `
      *,
      organizations (*),
      centre_devices (*)
    `
    )
    .eq("id", id)
    .maybeSingle()

  if (!centre) {
    notFound()
  }

  const org = centre.organizations as unknown as {
    name: string
    name_kn: string | null
    buyer_category: string
    registration_ref: string | null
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
      device_label: string
      serial_no: string
      calibration_status: string
      calibrated_until: string | null
    }> | null) ?? []

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          render={<Link href="/centres" />}
          nativeButton={false}
        >
          <ArrowLeftIcon data-icon="inline-start" />
          {t.centres.title}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col gap-1">
              <CardTitle>
                {locale === "kn" && centre.name_kn
                  ? centre.name_kn
                  : centre.name}
              </CardTitle>
              <CardDescription>
                {locale === "kn" && org?.name_kn ? org.name_kn : org?.name} ·{" "}
                {centre.address}
              </CardDescription>
            </div>
            <Badge variant="outline" className="font-mono">
              {centre.centre_code}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t.centres.devicesTitle}</CardTitle>
          <CardDescription>
            Manual entries during prototype workflows are still classified as
            OPERATOR rather than hardware-captured DEVICE readings.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Device</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>{t.centres.serialNo}</TableHead>
                <TableHead>{t.centres.calibration}</TableHead>
                <TableHead>Valid Until</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {devices.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="font-medium">
                    {d.device_label}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{d.device_type}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {d.serial_no}
                  </TableCell>
                  <TableCell>
                    <StatusBadge
                      status={
                        d.calibration_status === "calibrated"
                          ? "verified"
                          : d.calibration_status === "due"
                            ? "needs_information"
                            : "rejected"
                      }
                      label={d.calibration_status}
                    />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {d.calibrated_until ?? "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
