import Link from "next/link"
import { MessageSquareWarningIcon, PlusCircleIcon } from "lucide-react"

import { StatusBadge } from "@/components/shared/status-badge"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { requireAuth } from "@/lib/auth/session"
import { isGrievanceSlaBreached } from "@/lib/engine/grievance-sla"
import { getServerI18n } from "@/lib/i18n/server"
import { createClient } from "@/lib/supabase/server"

export default async function FarmerGrievancesPage() {
  const [, { t }, supabase] = await Promise.all([
    requireAuth(),
    getServerI18n(),
    createClient(),
  ])

  const { data: grievances } = await supabase
    .from("grievances")
    .select("*")
    .order("created_at", { ascending: false })

  const rows = grievances ?? []

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold">
            {t.farmerPortal.navGrievances}
          </h1>
          <p className="text-xs text-muted-foreground">
            {t.grievances.portalSubtitle}
          </p>
        </div>
        <Button
          size="sm"
          render={<Link href="/farmer/grievances/new" />}
          nativeButton={false}
        >
          <PlusCircleIcon data-icon="inline-start" />
          {t.farmerPortal.quickReportButton}
        </Button>
      </div>

      {rows.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <MessageSquareWarningIcon />
            </EmptyMedia>
            <EmptyTitle>{t.farmerPortal.emptyGrievances}</EmptyTitle>
            <EmptyDescription>
              {t.farmerPortal.quickReportBody}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              render={<Link href="/farmer/grievances/new" />}
              nativeButton={false}
            >
              {t.farmerPortal.quickReportButton}
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((g) => {
            const breached = isGrievanceSlaBreached(g.sla_due_at, g.status)
            return (
              <Card key={g.id}>
                <CardHeader>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold">
                          {g.grievance_code}
                        </span>
                        <StatusBadge
                          status={g.status}
                          label={
                            t.statuses[g.status as keyof typeof t.statuses] ??
                            g.status
                          }
                        />
                        {breached ? (
                          <Badge variant="destructive">
                            {t.grievances.slaBreached}
                          </Badge>
                        ) : null}
                      </div>
                      <CardTitle className="text-base">{g.subject}</CardTitle>
                      <CardDescription>
                        {t.grievances.categories[
                          g.category as keyof typeof t.grievances.categories
                        ] ?? g.category}{" "}
                        · {t.grievances.slaDue}:{" "}
                        {new Date(g.sla_due_at).toLocaleDateString("en-IN")}
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardFooter>
                  <Button
                    size="sm"
                    variant="outline"
                    render={<Link href={`/farmer/grievances/${g.id}`} />}
                    nativeButton={false}
                  >
                    {t.common.viewDetails}
                  </Button>
                </CardFooter>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
