"use client"

import { useActionState, useState } from "react"
import { CheckCircle2Icon } from "lucide-react"

import {
  reconcilePaymentAction,
  type PaymentActionState,
} from "@/app/actions/payments"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"

const RECONCILE_STATUSES = [
  { value: "completed", label: "Completed (Confirmed Received)" },
  { value: "failed", label: "Failed" },
  { value: "reversed", label: "Reversed" },
]

export function ReconcilePaymentDialog({
  paymentId,
  paymentCode,
}: {
  paymentId: string
  paymentCode: string
}) {
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState<string>("completed")
  const [state, action, isPending] = useActionState<
    PaymentActionState | undefined,
    FormData
  >(async (prev, formData) => {
    const res = await reconcilePaymentAction(prev, formData)
    if (res?.success) {
      setOpen(false)
    }
    return res
  }, undefined)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="xs" />}>
        <CheckCircle2Icon data-icon="inline-start" />
        Reconcile
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reconcile Payment · {paymentCode}</DialogTitle>
          <DialogDescription>
            Confirm only when funds settlement is verified. Simulated action for
            prototype demonstration.
          </DialogDescription>
        </DialogHeader>

        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="paymentId" value={paymentId} />
          <input type="hidden" name="status" value={status} />

          {state?.error ? (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          ) : null}

          <FieldGroup>
            <Field>
              <FieldLabel>Settlement Outcome</FieldLabel>
              <Select
                items={RECONCILE_STATUSES}
                value={status}
                onValueChange={(v) => v && setStatus(v)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {RECONCILE_STATUSES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel htmlFor={`rec-${paymentId}`}>
                Reconciliation / UTR Confirmation Note
              </FieldLabel>
              <Input
                id={`rec-${paymentId}`}
                name="reconciliationNotes"
                defaultValue="Simulated UTR settlement confirmed"
                required
              />
            </Field>
          </FieldGroup>

          <DialogFooter showCloseButton>
            <Button type="submit" disabled={isPending}>
              {isPending ? (
                <>
                  <Spinner data-icon="inline-start" />
                  Updating...
                </>
              ) : (
                "Update Status"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
