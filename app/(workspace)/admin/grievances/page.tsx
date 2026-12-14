import Link from "next/link"
import { ArrowLeftIcon, ClockIcon } from "lucide-react"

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
import { isGrievanceSlaBreached } from "@/lib/engine/grievance-sla"
import { getServerI18n } from "@/lib/i18n/server"
import { createClient } from "@/lib/supabase/server"

export default async function AdminGrievancesSlaPage() {
  const [, { t }, supabase] = await Promise.all([
    requireRole(["platform_admin", "auditor"]),
    getServerI18n(),
    createClient(),
  ])

  const { data: grievances } = await supabase
    .from("grievances")
    .select(
      `
      *,
      organizations ( name, org_code ),
      procurement_centres ( name )
    `
    )
    .order("sla_due_at", { ascending: true })

  const rows = grievances ?? []
  const openRows = rows.filter(
    (g) => !["resolved", "closed"].includes(g.status)
  )
  const escalatedRows = rows.filter((g) => Number(g.escalation_level) >= 2)
  const breachedRows = rows.filter((g) =>
    isGrievanceSlaBreached(g.sla_due_at, g.status)
  )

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
          {t.nav.adminGrievances}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t.admin.grievancesSlaSubtitle}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>{t.admin.openComplaints}</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {openRows.length}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>{t.admin.escalatedTickets}</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {escalatedRows.length}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>{t.grievances.slaBreached}</CardDescription>
            <CardTitle className="text-2xl text-destructive tabular-nums">
              {breachedRows.length}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t.grievances.queueTitle}</CardTitle>
          <CardDescription>{t.admin.grievancesSlaSubtitle}</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>{t.admin.roleLabel}</TableHead>
                <TableHead>{t.grievances.categoryLabel}</TableHead>
                <TableHead>{t.grievances.escalationLevel}</TableHead>
                <TableHead>{t.grievances.slaDue}</TableHead>
                <TableHead>{t.common.statusCol}</TableHead>
                <TableHead className="text-right">
                  {t.common.actionsCol}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((g) => {
                const breached = isGrievanceSlaBreached(g.sla_due_at, g.status)
                return (
                  <TableRow key={g.id}>
                    <TableCell className="font-mono text-xs">
                      {g.grievance_code}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {t.roles[g.reporter_type as keyof typeof t.roles] ??
                          g.reporter_type}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      {t.grievances.categories[
                        g.category as keyof typeof t.grievances.categories
                      ] ?? g.category}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {t.grievances.escalationLevel} {g.escalation_level}
                    </TableCell>
                    <TableCell className="text-xs">
                      {breached ? (
                        <Badge variant="destructive">
                          <ClockIcon data-icon="inline-start" />
                          {t.grievances.slaBreached}
                        </Badge>
                      ) : (
                        new Date(g.sla_due_at).toLocaleDateString("en-IN")
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusBadge
                        status={g.status}
                        label={
                          t.statuses[g.status as keyof typeof t.statuses] ??
                          g.status
                        }
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="xs"
                        variant="outline"
                        render={<Link href={`/grievances/${g.id}`} />}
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
        </CardContent>
      </Card>
    </div>
  )
}
