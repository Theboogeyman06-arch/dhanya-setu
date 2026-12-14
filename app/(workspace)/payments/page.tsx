import Link from "next/link"
import { WalletIcon } from "lucide-react"

import { ReconcilePaymentDialog } from "@/components/payments/reconcile-payment-dialog"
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

  const { data: payments } = await supabase
    .from("payments")
    .select(
      "id, payment_code, amount_paise, method, reference_no, status, is_simulated, initiated_at, reconciled_at, procurement_transactions ( id, transaction_code )"
    )
    .order("initiated_at", { ascending: false })

  const rows = payments ?? []
  const canManage = ["centre_manager", "buyer_admin"].includes(
    session.profile.role
  )

  const completedTotal = rows
    .filter((r) => r.status === "completed")
    .reduce((sum, r) => sum + Number(r.amount_paise), 0)
  const initiatedTotal = rows
    .filter((r) => ["pending", "initiated", "processing"].includes(r.status))
    .reduce((sum, r) => sum + Number(r.amount_paise), 0)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <WalletIcon className="size-5 text-primary" />
          {t.nav.payments}
        </h1>
        <p className="text-sm text-muted-foreground">
          Payment initiation is strictly separated from payment completion.
          Initiated records use amber indicators until reconciled.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardDescription>{t.transparency.completedPaid}</CardDescription>
            <CardTitle className="text-2xl text-primary tabular-nums">
              {formatINR(completedTotal)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>{t.transparency.initiatedPending}</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {formatINR(initiatedTotal)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Payment Ledger</CardTitle>
          <CardDescription>
            Simulated prototype payment records clearly labeled.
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
              {rows.map((p) => {
                const txn = p.procurement_transactions as unknown as {
                  id: string
                  transaction_code: string
                } | null
                const canReconcile =
                  canManage &&
                  ["pending", "initiated", "processing"].includes(p.status)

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
                      <div className="flex justify-end gap-2">
                        {canReconcile ? (
                          <ReconcilePaymentDialog
                            paymentId={p.id}
                            paymentCode={p.payment_code}
                          />
                        ) : null}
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
                      </div>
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
