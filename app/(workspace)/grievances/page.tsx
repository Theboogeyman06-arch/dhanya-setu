import Link from "next/link"
import { MessageSquareWarningIcon, PlusCircleIcon } from "lucide-react"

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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { requireRole } from "@/lib/auth/session"
import { isGrievanceSlaBreached } from "@/lib/engine/grievance-sla"
import { getServerI18n } from "@/lib/i18n/server"
import { createClient } from "@/lib/supabase/server"

export default async function WorkspaceGrievancesPage() {
  const [session, { t }, supabase] = await Promise.all([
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

  const { data: grievances } = await supabase
    .from("grievances")
    .select(
      `
      *,
      procurement_centres ( name, name_kn ),
      procurement_transactions ( transaction_code )
    `
    )
    .order("created_at", { ascending: false })

  const all = grievances ?? []
  const mine = all.filter((g) => g.reporter_profile_id === session.userId)
  const overdue = all.filter((g) =>
    isGrievanceSlaBreached(g.sla_due_at, g.status)
  )

  const canSubmit = [
    "operator",
    "centre_manager",
    "buyer_admin",
    "platform_admin",
  ].includes(session.profile.role)

  function renderTable(rows: typeof all) {
    if (rows.length === 0) {
      return (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {t.grievances.emptyQueue}
        </p>
      )
    }
    return (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>#</TableHead>
            <TableHead>{t.admin.roleLabel}</TableHead>
            <TableHead>{t.grievances.categoryLabel}</TableHead>
            <TableHead>{t.grievances.subjectLabel}</TableHead>
            <TableHead>{t.grievances.escalationLevel}</TableHead>
            <TableHead>{t.grievances.slaDue}</TableHead>
            <TableHead>{t.common.statusCol}</TableHead>
            <TableHead className="text-right">{t.common.actionsCol}</TableHead>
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
                <TableCell className="max-w-xs truncate font-medium">
                  {g.subject}
                </TableCell>
                <TableCell className="font-mono text-xs">
                  L{g.escalation_level}
                </TableCell>
                <TableCell className="text-xs">
                  {breached ? (
                    <Badge variant="destructive">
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
                      t.statuses[g.status as keyof typeof t.statuses] ?? g.status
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
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <MessageSquareWarningIcon className="size-5 text-primary" />
            {t.grievances.portalTitle}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t.grievances.portalSubtitle}
          </p>
        </div>

        {canSubmit ? (
          <Button render={<Link href="/grievances/new" />} nativeButton={false}>
            <PlusCircleIcon data-icon="inline-start" />
            {t.grievances.newButton}
          </Button>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t.grievances.queueTitle}</CardTitle>
          <CardDescription>{t.grievances.queueDesc}</CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="all">
            <TabsList>
              <TabsTrigger value="all">
                {t.grievances.tabAll} ({all.length})
              </TabsTrigger>
              <TabsTrigger value="mine">
                {t.grievances.tabMine} ({mine.length})
              </TabsTrigger>
              <TabsTrigger value="overdue">
                {t.grievances.tabOverdue} ({overdue.length})
              </TabsTrigger>
            </TabsList>
            <TabsContent value="all">{renderTable(all)}</TabsContent>
            <TabsContent value="mine">{renderTable(mine)}</TabsContent>
            <TabsContent value="overdue">{renderTable(overdue)}</TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}
