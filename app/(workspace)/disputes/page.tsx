import Link from "next/link"
import { ShieldAlertIcon } from "lucide-react"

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
import { requireRole } from "@/lib/auth/session"
import { formatINR } from "@/lib/engine/money"
import { getServerI18n } from "@/lib/i18n/server"
import { createClient } from "@/lib/supabase/server"

export default async function DisputesPage() {
  const [, { t }, supabase] = await Promise.all([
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

  const { data: disputes } = await supabase
    .from("disputes")
    .select(
      "id, dispute_code, component, disputed_amount_paise, status, description, created_at, procurement_transactions ( id, transaction_code )"
    )
    .order("created_at", { ascending: false })

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <ShieldAlertIcon className="size-5 text-primary" />
          {t.nav.disputes}
        </h1>
        <p className="text-sm text-muted-foreground">
          Component-level disputes preserve original measurements and track
          disputed vs. undisputed portions. Full dispute resolution &amp;
          evidence upload UI arrives in Phase 4.
        </p>
      </div>

      <div className="grid gap-4">
        {(disputes ?? []).map((d) => {
          const txn = d.procurement_transactions as unknown as {
            id: string
            transaction_code: string
          } | null
          return (
            <Card key={d.id}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CardTitle className="font-mono text-base">
                      {d.dispute_code}
                    </CardTitle>
                    <Badge variant="outline">{d.component}</Badge>
                    <StatusBadge
                      status={d.status}
                      label={
                        t.statuses[d.status as keyof typeof t.statuses] ??
                        d.status
                      }
                    />
                  </div>
                  <span className="font-mono text-base font-semibold text-destructive tabular-nums">
                    {formatINR(Number(d.disputed_amount_paise))}
                  </span>
                </div>
                <CardDescription>
                  Transaction {txn?.transaction_code} ·{" "}
                  {new Date(d.created_at).toLocaleDateString("en-IN")}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <p className="text-muted-foreground">{d.description}</p>
                {txn ? (
                  <Button
                    size="xs"
                    variant="outline"
                    render={<Link href={`/transactions/${txn.id}`} />}
                    nativeButton={false}
                  >
                    {t.common.viewDetails}
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
