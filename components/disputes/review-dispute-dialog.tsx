"use client"

import { useActionState, useState } from "react"
import { GavelIcon } from "lucide-react"

import {
  reviewDisputeAction,
  type DisputeActionState,
} from "@/app/actions/disputes"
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

const DECISIONS = [
  { value: "under_review", label: "Mark Under Review" },
  { value: "upheld", label: "Uphold Dispute" },
  { value: "partially_resolved", label: "Partially Resolve" },
  { value: "rejected", label: "Reject Dispute" },
]

export function ReviewDisputeDialog({
  disputeId,
  disputeCode,
}: {
  disputeId: string
  disputeCode: string
}) {
  const [open, setOpen] = useState(false)
  const [decision, setDecision] = useState<string>("upheld")
  const [state, action, isPending] = useActionState<
    DisputeActionState | undefined,
    FormData
  >(async (prev, formData) => {
    const res = await reviewDisputeAction(prev, formData)
    if (res?.success) {
      setOpen(false)
    }
    return res
  }, undefined)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="xs" />}>
        <GavelIcon data-icon="inline-start" />
        Review
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Review Dispute · {disputeCode}</DialogTitle>
          <DialogDescription>
            Original measurements remain preserved. If upholding a reading
            change, also record a formal adjustment on the transaction.
          </DialogDescription>
        </DialogHeader>

        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="disputeId" value={disputeId} />
          <input type="hidden" name="decision" value={decision} />

          {state?.error ? (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          ) : null}

          <FieldGroup>
            <Field>
              <FieldLabel>Decision</FieldLabel>
              <Select
                items={DECISIONS}
                value={decision}
                onValueChange={(v) => v && setDecision(v)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {DECISIONS.map((d) => (
                      <SelectItem key={d.value} value={d.value}>
                        {d.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel htmlFor={`adj-${disputeId}`}>
                Approved Settlement Adjustment (INR)
              </FieldLabel>
              <Input
                id={`adj-${disputeId}`}
                name="approvedAdjustmentRupees"
                defaultValue="0"
                required
              />
            </Field>

            <Field>
              <FieldLabel htmlFor={`notes-${disputeId}`}>
                Resolution Notes
              </FieldLabel>
              <Input
                id={`notes-${disputeId}`}
                name="resolutionNotes"
                placeholder="Explain evidence checked and decision basis"
                required
              />
            </Field>
          </FieldGroup>

          <DialogFooter showCloseButton>
            <Button type="submit" disabled={isPending}>
              {isPending ? (
                <>
                  <Spinner data-icon="inline-start" />
                  Saving...
                </>
              ) : (
                "Record Decision"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
