"use client"

import { useActionState, useState } from "react"
import { CheckCircle2Icon, ShieldAlertIcon } from "lucide-react"

import {
  acknowledgeByTokenAction,
  raiseDisputeByTokenAction,
  type PublicVerifyActionState,
} from "@/app/actions/public-verify"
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
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"

const COMPONENTS = [
  { value: "moisture", label: "Moisture Reading / ತೇವಾಂಶ" },
  { value: "weight", label: "Weight / ತೂಕ" },
  { value: "quality", label: "Quality / ಗುಣಮಟ್ಟ" },
  { value: "deduction", label: "Deduction / ಕಡಿತ" },
  { value: "rate", label: "Rate / ದರ" },
  { value: "payment", label: "Payment / ಪಾವತಿ" },
]

export function PublicVerifyActions({
  token,
  hasCalculation,
  labels,
}: {
  token: string
  hasCalculation: boolean
  labels: {
    ackTitle: string
    ackNotice: string
    ackButton: string
    raiseDisputeTitle: string
    disputeComponent: string
    disputedRupees: string
    disputeReason: string
    evidencePhoto: string
    submitDispute: string
  }
}) {
  const [component, setComponent] = useState<string>("moisture")

  const [ackState, ackAction, ackPending] = useActionState<
    PublicVerifyActionState | undefined,
    FormData
  >(acknowledgeByTokenAction, undefined)

  const [dispState, dispAction, dispPending] = useActionState<
    PublicVerifyActionState | undefined,
    FormData
  >(raiseDisputeByTokenAction, undefined)

  if (!hasCalculation) {
    return null
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">{labels.ackTitle}</CardTitle>
          <Badge variant="outline">Simulated Prototype Action</Badge>
        </div>
        <CardDescription>{labels.ackNotice}</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        {ackState?.error ? (
          <Alert variant="destructive">
            <AlertDescription>{ackState.error}</AlertDescription>
          </Alert>
        ) : null}
        {ackState?.successMessage ? (
          <Alert>
            <CheckCircle2Icon />
            <AlertTitle>Recorded</AlertTitle>
            <AlertDescription>{ackState.successMessage}</AlertDescription>
          </Alert>
        ) : null}

        <form action={ackAction}>
          <input type="hidden" name="token" value={token} />
          <Button
            type="submit"
            disabled={ackPending}
            className="w-full sm:w-auto"
          >
            {ackPending ? (
              <>
                <Spinner data-icon="inline-start" />
                Recording...
              </>
            ) : (
              <>
                <CheckCircle2Icon data-icon="inline-start" />
                {labels.ackButton}
              </>
            )}
          </Button>
        </form>

        <Separator />

        <form action={dispAction} className="flex flex-col gap-4">
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="component" value={component} />

          <div className="flex items-center gap-2 text-sm font-medium">
            <ShieldAlertIcon className="size-4 text-destructive" />
            <span>{labels.raiseDisputeTitle}</span>
          </div>

          {dispState?.error ? (
            <Alert variant="destructive">
              <AlertDescription>{dispState.error}</AlertDescription>
            </Alert>
          ) : null}
          {dispState?.successMessage ? (
            <Alert>
              <CheckCircle2Icon />
              <AlertDescription>{dispState.successMessage}</AlertDescription>
            </Alert>
          ) : null}

          <FieldGroup>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel>{labels.disputeComponent}</FieldLabel>
                <Select
                  items={COMPONENTS}
                  value={component}
                  onValueChange={(v) => v && setComponent(v)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {COMPONENTS.map((c) => (
                        <SelectItem key={c.value} value={c.value}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel htmlFor="pubDisputedRupees">
                  {labels.disputedRupees}
                </FieldLabel>
                <Input
                  id="pubDisputedRupees"
                  name="disputedAmountRupees"
                  placeholder="e.g. 8000"
                  required
                />
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="pubDisputeDesc">
                {labels.disputeReason}
              </FieldLabel>
              <Input
                id="pubDisputeDesc"
                name="description"
                placeholder="Explain which reading or deduction you are disputing"
                required
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="pubEvidencePhoto">
                {labels.evidencePhoto}
              </FieldLabel>
              <Input
                id="pubEvidencePhoto"
                name="evidencePhoto"
                type="file"
                accept="image/*"
              />
            </Field>
          </FieldGroup>

          <div>
            <Button
              type="submit"
              variant="destructive"
              disabled={dispPending}
              className="w-full sm:w-auto"
            >
              {dispPending ? (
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
      </CardContent>
    </Card>
  )
}
