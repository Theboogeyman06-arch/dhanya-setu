import Link from "next/link"
import { WalletIcon } from "lucide-react"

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
import { formatINR } from "@/lib/engine/money"
import { getServerI18n } from "@/lib/i18n/server"
import { createClient } from "@/lib/supabase/server"

export default async function PaymentsPage() {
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

  const { data: payments } = await supabase
    .from("payments")
    .select(
      "id, payment_code, amount_paise, method, reference_no, status, is_simulated, initiated_at, reconciled_at, procurement_transactions ( id, transaction_code )"
    )
    .order("initiated_at", { ascending: false })

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <WalletIcon className="size-5 text-primary" />
          {t.nav.payments}
        </h1>
        <p className="text-sm text-muted-foreground">
          Payment initiation is strictly separated from payment completion. Full
          payment initiation &amp; reconciliation actions arrive in Phase 4.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Payment Ledger</CardTitle>
          <CardDescription>
            Initiated/pending records are never marked green/completed until
            reconciled.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Payment ID</TableHead>
                <TableHead>Transaction</TableHead>
                <TableHead>Method</TableHead>
                <TableHead>Reference</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(payments ?? []).map((p) => {
                const txn = p.procurement_transactions as unknown as {
                  id: string
                  transaction_code: string
                } | null
                return (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-xs">
                      {p.payment_code}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {txn?.transaction_code ?? "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{p.method}</Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {p.reference_no ?? "—"}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatINR(Number(p.amount_paise))}
                    </TableCell>
                    <TableCell>
                      <StatusBadge
                        status={p.status}
                        label={
                          t.statuses[p.status as keyof typeof t.statuses] ??
                          p.status
                        }
                      />
                    </TableCell>
                    <TableCell className="text-right">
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
