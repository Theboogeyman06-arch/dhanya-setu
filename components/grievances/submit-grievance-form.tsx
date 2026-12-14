"use client"

import { useActionState, useState } from "react"
import { SendIcon } from "lucide-react"

import {
  submitGrievanceAction,
  type GrievanceActionState,
} from "@/app/actions/grievances"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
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
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import {
  GRIEVANCE_CATEGORY_SPECS,
  type GrievanceCategory,
} from "@/lib/engine/grievance-sla"

export function SubmitGrievanceForm({
  audience,
  centres,
  transactions,
  initialTransactionId,
  labels,
}: {
  audience: "farmer" | "staff"
  centres: Array<{ id: string; label: string }>
  transactions: Array<{ id: string; label: string }>
  initialTransactionId?: string
  labels: {
    title: string
    subtitle: string
    categoryLabel: string
    priorityLabel: string
    centreLabel: string
    transactionLabel: string
    subjectLabel: string
    descriptionLabel: string
    attachmentLabel: string
    submitTicket: string
    submittingLabel: string
    daysUnit: string
    noneGeneralLabel: string
    noneTxnLabel: string
    categories: Record<GrievanceCategory, string>
    priorities: { normal: string; high: string; urgent: string }
  }
}) {
  const categoryItems = (
    Object.keys(GRIEVANCE_CATEGORY_SPECS) as GrievanceCategory[]
  )
    .filter((code) => {
      const spec = GRIEVANCE_CATEGORY_SPECS[code]
      if (audience === "farmer") {
        return spec.audience === "farmer" || spec.audience === "both"
      }
      return true
    })
    .map((code) => ({
      value: code,
      label: `${labels.categories[code]} (${GRIEVANCE_CATEGORY_SPECS[code].slaWorkingDays}${labels.daysUnit})`,
    }))

  const priorityItems = [
    { value: "normal", label: labels.priorities.normal },
    { value: "high", label: labels.priorities.high },
    { value: "urgent", label: labels.priorities.urgent },
  ]

  const centreItems = [
    { value: "", label: labels.noneGeneralLabel },
    ...centres.map((c) => ({ value: c.id, label: c.label })),
  ]

  const txnItems = [
    { value: "", label: labels.noneTxnLabel },
    ...transactions.map((t) => ({ value: t.id, label: t.label })),
  ]

  const [category, setCategory] = useState<string>(
    categoryItems[0]?.value ?? "other"
  )
  const [priority, setPriority] = useState<string>("normal")
  const [centreId, setCentreId] = useState<string>("")
  const [transactionId, setTransactionId] = useState<string>(
    initialTransactionId ?? ""
  )

  const [state, action, isPending] = useActionState<
    GrievanceActionState | undefined,
    FormData
  >(submitGrievanceAction, undefined)

  return (
    <form action={action}>
      <input type="hidden" name="category" value={category} />
      <input type="hidden" name="priority" value={priority} />
      <input type="hidden" name="centreId" value={centreId} />
      <input type="hidden" name="transactionId" value={transactionId} />

      <Card>
        <CardHeader>
          <CardTitle>{labels.title}</CardTitle>
          <CardDescription>{labels.subtitle}</CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {state?.error ? (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          ) : null}

          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel>{labels.categoryLabel}</FieldLabel>
                <Select
                  items={categoryItems}
                  value={category}
                  onValueChange={(v) => v && setCategory(v)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {categoryItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel>{labels.priorityLabel}</FieldLabel>
                <Select
                  items={priorityItems}
                  value={priority}
                  onValueChange={(v) => v && setPriority(v)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {priorityItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel>{labels.centreLabel}</FieldLabel>
                <Select
                  items={centreItems}
                  value={centreId}
                  onValueChange={(v) => v !== null && setCentreId(v)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {centreItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel>{labels.transactionLabel}</FieldLabel>
                <Select
                  items={txnItems}
                  value={transactionId}
                  onValueChange={(v) => v !== null && setTransactionId(v)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {txnItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="subject">{labels.subjectLabel}</FieldLabel>
              <Input
                id="subject"
                name="subject"
                placeholder={labels.subjectLabel}
                required
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="description">
                {labels.descriptionLabel}
              </FieldLabel>
              <Textarea
                id="description"
                name="description"
                rows={4}
                placeholder={labels.descriptionLabel}
                required
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="attachment">
                {labels.attachmentLabel}
              </FieldLabel>
              <Input
                id="attachment"
                name="attachment"
                type="file"
                accept="image/*,application/pdf"
              />
            </Field>
          </FieldGroup>
        </CardContent>

        <CardFooter className="justify-end">
          <Button type="submit" disabled={isPending}>
            {isPending ? (
              <>
                <Spinner data-icon="inline-start" />
                {labels.submittingLabel}
              </>
            ) : (
              <>
                <SendIcon data-icon="inline-start" />
                {labels.submitTicket}
              </>
            )}
          </Button>
        </CardFooter>
      </Card>
    </form>
  )
}
