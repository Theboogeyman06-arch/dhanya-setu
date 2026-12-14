"use client"

import { useActionState, useState } from "react"
import { GitBranchPlusIcon } from "lucide-react"

import {
  publishPolicyVersionAction,
  type PublishVersionState,
} from "@/app/actions/policies"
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
import { Spinner } from "@/components/ui/spinner"

export function PublishPolicyVersionDialog({
  policyId,
  policyTitle,
  currentRateRupees,
  nextVersionNumber,
  buttonLabel,
  rateLabel,
  notesLabel,
}: {
  policyId: string
  policyTitle: string
  currentRateRupees: string
  nextVersionNumber: number
  buttonLabel: string
  rateLabel: string
  notesLabel: string
}) {
  const [open, setOpen] = useState(false)
  const [state, action, isPending] = useActionState<
    PublishVersionState | undefined,
    FormData
  >(async (prev, formData) => {
    const result = await publishPolicyVersionAction(prev, formData)
    if (result?.success) {
      setOpen(false)
    }
    return result
  }, undefined)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <GitBranchPlusIcon data-icon="inline-start" />
        {buttonLabel} (v{nextVersionNumber})
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {buttonLabel} · v{nextVersionNumber}
          </DialogTitle>
          <DialogDescription>
            {policyTitle}. Historical transactions stay pinned to earlier
            versions.
          </DialogDescription>
        </DialogHeader>

        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="policyId" value={policyId} />

          {state?.error ? (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          ) : null}

          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={`rate-${policyId}`}>{rateLabel}</FieldLabel>
              <Input
                id={`rate-${policyId}`}
                name="ratePerQuintalRupees"
                defaultValue={currentRateRupees}
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`notes-${policyId}`}>
                {notesLabel}
              </FieldLabel>
              <Input
                id={`notes-${policyId}`}
                name="notesEn"
                placeholder="e.g. Updated seasonal commercial rate"
                required
              />
            </Field>
          </FieldGroup>

          <DialogFooter showCloseButton>
            <Button type="submit" disabled={isPending}>
              {isPending ? (
                <>
                  <Spinner data-icon="inline-start" />
                  Publishing...
                </>
              ) : (
                `Publish v${nextVersionNumber}`
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
