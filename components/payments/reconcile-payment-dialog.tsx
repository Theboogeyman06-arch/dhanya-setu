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

export function ReconcilePaymentDialog({
  paymentId,
  paymentCode,
  labels,
}: {
  paymentId: string
  paymentCode: string
  labels: {
    reconcileButton: string
    reconcileTitle: string
    reconcileDesc: string
    outcomeLabel: string
    notesLabel: string
    saveButton: string
    savingLabel: string
    outcomes: Array<{ value: string; label: string }>
  }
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
        {labels.reconcileButton}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {labels.reconcileTitle} · {paymentCode}
          </DialogTitle>
          <DialogDescription>{labels.reconcileDesc}</DialogDescription>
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
              <FieldLabel>{labels.outcomeLabel}</FieldLabel>
              <Select
                items={labels.outcomes}
                value={status}
                onValueChange={(v) => v && setStatus(v)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {labels.outcomes.map((s) => (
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
                {labels.notesLabel}
              </FieldLabel>
              <Input
                id={`rec-${paymentId}`}
                name="reconciliationNotes"
                placeholder={labels.notesLabel}
                required
              />
            </Field>
          </FieldGroup>

          <DialogFooter showCloseButton>
            <Button type="submit" disabled={isPending}>
              {isPending ? (
                <>
                  <Spinner data-icon="inline-start" />
                  {labels.savingLabel}
                </>
              ) : (
                labels.saveButton
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
