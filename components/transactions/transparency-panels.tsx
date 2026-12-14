"use client"

import { useActionState, useState } from "react"
import {
  AlertTriangleIcon,
  ShieldAlertIcon,
  WalletIcon,
  WrenchIcon,
} from "lucide-react"

import {
  recordFormalAdjustmentAction,
  type AdjustmentActionState,
} from "@/app/actions/adjustments"
import {
  raiseDisputeAction,
  type DisputeActionState,
} from "@/app/actions/disputes"
import {
  initiatePaymentAction,
  type PaymentActionState,
} from "@/app/actions/payments"
import { ReviewDisputeDialog } from "@/components/disputes/review-dispute-dialog"
import { ReconcilePaymentDialog } from "@/components/payments/reconcile-payment-dialog"
import { StatusBadge } from "@/components/shared/status-badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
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
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { formatINR } from "@/lib/engine/money"
import type { SettlementSummary } from "@/lib/engine/policy-calculator"

const DISPUTE_COMPONENTS = [
  { value: "moisture", label: "Moisture Reading" },
  { value: "weight", label: "Weight Measurement" },
  { value: "quality", label: "Quality Assessment" },
  { value: "deduction", label: "Deduction Rule" },
  { value: "rate", label: "Procurement Rate" },
  { value: "payment", label: "Payment Not Received" },
]

const PAYMENT_METHODS = [
  { value: "bank_transfer", label: "Bank Transfer (NEFT/IMPS)" },
  { value: "upi", label: "UPI" },
  { value: "govt_fto", label: "Government FTO Workflow" },
  { value: "cash", label: "Cash at Centre" },
]

export function TransparencyPanels({
  transactionId,
  settlement,
  canOperate,
  canManage,
  disputes,
  payments,
  statusLabels,
  labels,
}: {
  transactionId: string
  settlement: SettlementSummary
  canOperate: boolean
  canManage: boolean
  disputes: Array<{
    id: string
    dispute_code: string
    component: string
    disputed_amount_paise: number
    status: string
    description: string
    created_at: string
    evidenceCount: number
  }>
  payments: Array<{
    id: string
    payment_code: string
    amount_paise: number
    method: string
    reference_no: string | null
    status: string
    is_simulated: boolean
    initiated_at: string
    reconciled_at: string | null
    reconciliation_notes: string | null
  }>
  statusLabels: Record<string, string>
  labels: {
    totalCalculated: string
    disputedAmount: string
    undisputedAmount: string
    approvedSettlement: string
    completedPaid: string
    initiatedPending: string
    remainingPayable: string
    raiseDisputeTitle: string
    disputeComponent: string
    disputedRupees: string
    disputeReason: string
    evidencePhoto: string
    submitDispute: string
    paymentWarning: string
    recordPayment: string
    formalAdjustmentTitle: string
    formalAdjustmentNotice: string
  }
}) {
  const [component, setComponent] = useState<string>("moisture")
  const [method, setMethod] = useState<string>("bank_transfer")

  const [disputeState, disputeAction, disputePending] = useActionState<
    DisputeActionState | undefined,
    FormData
  >(raiseDisputeAction, undefined)

  const [paymentState, paymentAction, paymentPending] = useActionState<
    PaymentActionState | undefined,
    FormData
  >(initiatePaymentAction, undefined)

  const [adjState, adjAction, adjPending] = useActionState<
    AdjustmentActionState | undefined,
    FormData
  >(recordFormalAdjustmentAction, undefined)

  return (
    <div className="flex flex-col gap-6">
      {/* Partial Dispute & Settlement Breakdown */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <WalletIcon className="size-4 text-primary" />
              Settlement, Partial Disputes &amp; Payment Accountability
            </CardTitle>
            <Badge variant="outline">Simulated Prototype Payments</Badge>
          </div>
          <CardDescription>
            Disputing one component never invalidates undisputed portions.
            Initiated payments are strictly separated from completed receipts.
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-5">
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">
                {labels.totalCalculated}
              </div>
              <div className="font-semibold tabular-nums">
                {formatINR(settlement.totalCalculatedPaise)}
              </div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">
                {labels.disputedAmount}
              </div>
              <div className="font-semibold text-destructive tabular-nums">
                {formatINR(settlement.disputedPaise)}
              </div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">
                {labels.undisputedAmount}
              </div>
              <div className="font-semibold tabular-nums">
                {formatINR(settlement.undisputedPaise)}
              </div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">
                {labels.completedPaid}
              </div>
              <div className="font-semibold text-primary tabular-nums">
                {formatINR(settlement.completedPaidPaise)}
              </div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">
                {labels.initiatedPending}
              </div>
              <div className="font-semibold tabular-nums">
                {formatINR(settlement.initiatedPendingPaise)}
              </div>
            </div>
            <div className="rounded-lg border bg-muted/40 p-3">
              <div className="text-xs font-medium text-muted-foreground">
                {labels.remainingPayable}
              </div>
              <div className="font-bold tabular-nums">
                {formatINR(settlement.remainingPayablePaise)}
              </div>
            </div>
          </div>

          {settlement.initiatedPendingPaise > 0 ? (
            <Alert>
              <AlertTriangleIcon />
              <AlertTitle>Pending Settlement Confirmation</AlertTitle>
              <AlertDescription>{labels.paymentWarning}</AlertDescription>
            </Alert>
          ) : null}

          {payments.length > 0 ? (
            <div className="flex flex-col gap-2">
              {payments.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                >
                  <div className="flex flex-col gap-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-medium">
                        {p.payment_code}
                      </span>
                      <Badge variant="outline">{p.method}</Badge>
                      <StatusBadge
                        status={p.status}
                        label={statusLabels[p.status] ?? p.status}
                      />
                      {p.is_simulated ? (
                        <Badge variant="secondary">Simulated</Badge>
                      ) : null}
                    </div>
                    <span className="text-xs text-muted-foreground">
                      Ref: {p.reference_no ?? "—"} ·{" "}
                      {p.reconciliation_notes ?? ""}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono font-semibold tabular-nums">
                      {formatINR(Number(p.amount_paise))}
                    </span>
                    {canManage &&
                    ["pending", "initiated", "processing"].includes(
                      p.status
                    ) ? (
                      <ReconcilePaymentDialog
                        paymentId={p.id}
                        paymentCode={p.payment_code}
                      />
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {canOperate && settlement.totalCalculatedPaise > 0 ? (
            <>
              <Separator />
              <form
                action={paymentAction}
                className="flex flex-col gap-4 rounded-lg border bg-muted/20 p-4"
              >
                <input
                  type="hidden"
                  name="transactionId"
                  value={transactionId}
                />
                <input type="hidden" name="method" value={method} />
                <div className="text-sm font-medium">
                  {labels.recordPayment}
                </div>

                {paymentState?.error ? (
                  <Alert variant="destructive">
                    <AlertDescription>{paymentState.error}</AlertDescription>
                  </Alert>
                ) : null}

                <div className="grid gap-3 sm:grid-cols-3">
                  <Field>
                    <FieldLabel htmlFor="payAmount">Amount (INR)</FieldLabel>
                    <Input
                      id="payAmount"
                      name="amountRupees"
                      defaultValue={String(
                        Math.floor(settlement.remainingPayablePaise / 100) ||
                          Math.floor(settlement.undisputedPaise / 100)
                      )}
                      required
                    />
                  </Field>

                  <Field>
                    <FieldLabel>Payment Method</FieldLabel>
                    <Select
                      items={PAYMENT_METHODS}
                      value={method}
                      onValueChange={(v) => v && setMethod(v)}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {PAYMENT_METHODS.map((m) => (
                            <SelectItem key={m.value} value={m.value}>
                              {m.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="payRef">
                      Payment Reference (FTO / UTR)
                    </FieldLabel>
                    <Input
                      id="payRef"
                      name="referenceNo"
                      placeholder="e.g. SIM-FTO-10492"
                      required
                    />
                  </Field>
                </div>

                <div>
                  <Button type="submit" size="sm" disabled={paymentPending}>
                    {paymentPending ? (
                      <>
                        <Spinner data-icon="inline-start" />
                        Initiating...
                      </>
                    ) : (
                      labels.recordPayment
                    )}
                  </Button>
                </div>
              </form>
            </>
          ) : null}
        </CardContent>
      </Card>

      {/* Component-Level Disputes & Manager Formal Adjustment */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlertIcon className="size-4 text-primary" />
              Disputes &amp; Preserved Evidence ({disputes.length})
            </CardTitle>
            <CardDescription>
              Raising a dispute never deletes original measurements or
              calculations.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {disputes.map((d) => (
              <div
                key={d.id}
                className="flex flex-col gap-2 rounded-lg border p-3 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold">
                      {d.dispute_code}
                    </span>
                    <Badge variant="outline">{d.component}</Badge>
                    <StatusBadge
                      status={d.status}
                      label={statusLabels[d.status] ?? d.status}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-destructive tabular-nums">
                      {formatINR(Number(d.disputed_amount_paise))}
                    </span>
                    {canManage ? (
                      <ReviewDisputeDialog
                        disputeId={d.id}
                        disputeCode={d.dispute_code}
                      />
                    ) : null}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">{d.description}</p>
                <span className="text-[11px] text-muted-foreground">
                  {d.evidenceCount} evidence item(s) preserved
                </span>
              </div>
            ))}

            {settlement.totalCalculatedPaise > 0 ? (
              <form
                action={disputeAction}
                className="flex flex-col gap-3 rounded-lg border bg-muted/20 p-3"
              >
                <input
                  type="hidden"
                  name="transactionId"
                  value={transactionId}
                />
                <input type="hidden" name="component" value={component} />
                <div className="text-sm font-medium">
                  {labels.raiseDisputeTitle}
                </div>

                {disputeState?.error ? (
                  <Alert variant="destructive">
                    <AlertDescription>{disputeState.error}</AlertDescription>
                  </Alert>
                ) : null}

                <FieldGroup>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field>
                      <FieldLabel>{labels.disputeComponent}</FieldLabel>
                      <Select
                        items={DISPUTE_COMPONENTS}
                        value={component}
                        onValueChange={(v) => v && setComponent(v)}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {DISPUTE_COMPONENTS.map((c) => (
                              <SelectItem key={c.value} value={c.value}>
                                {c.label}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="disputedRupees">
                        {labels.disputedRupees}
                      </FieldLabel>
                      <Input
                        id="disputedRupees"
                        name="disputedAmountRupees"
                        placeholder="e.g. 8000"
                        required
                      />
                    </Field>
                  </div>

                  <Field>
                    <FieldLabel htmlFor="disputeDesc">
                      {labels.disputeReason}
                    </FieldLabel>
                    <Input
                      id="disputeDesc"
                      name="description"
                      placeholder="Explain the disputed measurement or deduction"
                      required
                    />
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="evidencePhoto">
                      {labels.evidencePhoto}
                    </FieldLabel>
                    <Input
                      id="evidencePhoto"
                      name="evidencePhoto"
                      type="file"
                      accept="image/*"
                    />
                  </Field>
                </FieldGroup>

                <div>
                  <Button
                    type="submit"
                    size="sm"
                    variant="destructive"
                    disabled={disputePending}
                  >
                    {disputePending ? (
                      <>
                        <Spinner data-icon="inline-start" />
                        Submitting...
                      </>
                    ) : (
                      labels.submitDispute
                    )}
                  </Button>
                </div>
              </form>
            ) : null}
          </CardContent>
        </Card>

        {canManage ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <WrenchIcon className="size-4 text-primary" />
                {labels.formalAdjustmentTitle}
              </CardTitle>
              <CardDescription>{labels.formalAdjustmentNotice}</CardDescription>
            </CardHeader>
            <CardContent>
              <form action={adjAction} className="flex flex-col gap-4">
                <input
                  type="hidden"
                  name="transactionId"
                  value={transactionId}
                />

                {adjState?.error ? (
                  <Alert variant="destructive">
                    <AlertDescription>{adjState.error}</AlertDescription>
                  </Alert>
                ) : null}
                {adjState?.success ? (
                  <Alert>
                    <AlertDescription>
                      Adjustment recorded. Farmer re-acknowledgement is now
                      required.
                    </AlertDescription>
                  </Alert>
                ) : null}

                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="adjMoisture">
                      Corrected Moisture Reading (%)
                    </FieldLabel>
                    <Input
                      id="adjMoisture"
                      name="moistureValue"
                      type="number"
                      step="0.1"
                      placeholder="e.g. 14.0"
                      required
                    />
                    <FieldDescription>
                      Emits a new ADJUSTMENT quality row and recalculates under
                      the pinned policy version.
                    </FieldDescription>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="adjReason">
                      Manager Approval Reason
                    </FieldLabel>
                    <Input
                      id="adjReason"
                      name="reason"
                      placeholder="e.g. Re-tested sealed moisture sample per dispute DSP-2026-2001"
                      required
                    />
                  </Field>
                </FieldGroup>

                <div>
                  <Button
                    type="submit"
                    size="sm"
                    variant="outline"
                    disabled={adjPending}
                  >
                    {adjPending ? (
                      <>
                        <Spinner data-icon="inline-start" />
                        Recording Adjustment...
                      </>
                    ) : (
                      "Apply Formal Adjustment"
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  )
}
