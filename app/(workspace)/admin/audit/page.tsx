import Link from "next/link"
import { ArrowLeftIcon, ShieldCheckIcon } from "lucide-react"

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
import { verifyTransactionHashChain } from "@/lib/engine/hash-chain"
import { getServerI18n } from "@/lib/i18n/server"
import { createClient } from "@/lib/supabase/server"

export default async function AdminAuditPage() {
  const [, { t }, supabase] = await Promise.all([
    requireRole(["platform_admin", "auditor"]),
    getServerI18n(),
    createClient(),
  ])

  const [{ data: txns }, { data: recentEvents }] = await Promise.all([
    supabase
      .from("procurement_transactions")
      .select(
        `
        id,
        transaction_code,
        status,
        requires_reacknowledgement,
        created_at,
        transaction_events ( * )
      `
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("transaction_events")
      .select(
        `
        id,
        sequence_no,
        event_type,
        actor_role,
        event_hash,
        created_at,
        procurement_transactions ( id, transaction_code )
      `
      )
      .order("created_at", { ascending: false })
      .limit(30),
  ])

  const chainAudits = (txns ?? []).map((txn) => {
    const events = (
      (txn.transaction_events as unknown as Array<{
        sequence_no: number
        event_type: string
        actor_id: string | null
        actor_role: string
        payload_canonical_json: string
        prev_hash: string
        event_hash: string
        created_at: string
      }>) ?? []
    ).map((e) => ({
      sequenceNo: e.sequence_no,
      eventType: e.event_type,
      actorId: e.actor_id,
      actorRole: e.actor_role,
      createdAt: e.created_at,
      payloadCanonicalJson: e.payload_canonical_json,
      prevHash: e.prev_hash,
      eventHash: e.event_hash,
    }))
    const check = verifyTransactionHashChain(events)
    return {
      id: txn.id,
      transaction_code: txn.transaction_code,
      status: txn.status,
      requires_reacknowledgement: txn.requires_reacknowledgement,
      eventCount: events.length,
      check,
    }
  })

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
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <ShieldCheckIcon className="size-5 text-primary" />
          {t.admin.auditTitle}
        </h1>
        <p className="text-sm text-muted-foreground">{t.admin.auditSubtitle}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t.transactions.activityTitle}
          </CardTitle>
          <CardDescription>{t.transactions.activityDesc}</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>{t.common.statusCol}</TableHead>
                <TableHead className="text-right">
                  {t.common.eventsChecked}
                </TableHead>
                <TableHead>{t.transactions.verifiedUnaltered}</TableHead>
                <TableHead className="text-right">
                  {t.common.actionsCol}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {chainAudits.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-mono text-xs">
                    {item.transaction_code}
                  </TableCell>
                  <TableCell>
                    <StatusBadge
                      status={item.status}
                      label={
                        t.statuses[item.status as keyof typeof t.statuses] ??
                        item.status
                      }
                    />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {item.eventCount}
                  </TableCell>
                  <TableCell>
                    <StatusBadge
                      status={item.check.valid ? "verified" : "rejected"}
                      label={
                        item.check.valid
                          ? `${t.transactions.verifiedUnaltered} (${item.check.checkedCount}/${item.eventCount})`
                          : (item.check.reason ?? t.transactions.integrityIssue)
                      }
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="xs"
                      variant="outline"
                      render={<Link href={`/transactions/${item.id}`} />}
                      nativeButton={false}
                    >
                      {t.common.viewDetails}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t.admin.recentActivityTitle}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {(recentEvents ?? []).map((ev) => {
            const txn = ev.procurement_transactions as unknown as {
              id: string
              transaction_code: string
            } | null
            return (
              <div
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-medium">
                    {txn?.transaction_code}
                  </span>
                  <Badge variant="outline" className="font-mono">
                    #{ev.sequence_no}
                  </Badge>
                  <span className="font-medium">{ev.event_type}</span>
                  <Badge variant="secondary">
                    {t.roles[ev.actor_role as keyof typeof t.roles] ??
                      ev.actor_role}
                  </Badge>
                </div>
                <div className="flex items-center gap-3 font-mono text-[11px] text-muted-foreground">
                  <span>{ev.event_hash.slice(0, 12)}…</span>
                  <span>{new Date(ev.created_at).toLocaleString("en-IN")}</span>
                </div>
              </div>
            )
          })}
        </CardContent>
      </Card>
    </div>
  )
}
