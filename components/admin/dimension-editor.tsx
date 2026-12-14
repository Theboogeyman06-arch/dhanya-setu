"use client"

import { useActionState, useState } from "react"

import {
  updateBuyerVerificationDimensionAction,
  type AdminActionState,
} from "@/app/actions/admin"
import { StatusBadge } from "@/components/shared/status-badge"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"

const STATUS_KEYS = [
  "draft",
  "submitted",
  "under_review",
  "needs_information",
  "verified",
  "rejected",
  "suspended",
  "expired",
] as const

export function DimensionEditor({
  organizationId,
  dimension,
  dimensionLabel,
  currentStatus,
  canEdit,
  statusLabels,
  saveLabel,
}: {
  organizationId: string
  dimension:
    | "identity_status"
    | "operational_status"
    | "measurement_status"
    | "integrity_status"
    | "payment_accountability_status"
  dimensionLabel: string
  currentStatus: string
  canEdit: boolean
  statusLabels: Record<string, string>
  saveLabel: string
}) {
  const statusItems = STATUS_KEYS.map((key) => ({
    value: key,
    label: statusLabels[key] ?? key,
  }))
  const [selected, setSelected] = useState(currentStatus)
  const [state, action, isPending] = useActionState<
    AdminActionState | undefined,
    FormData
  >(updateBuyerVerificationDimensionAction, undefined)

  return (
    <div className="flex flex-col justify-between gap-2 rounded-lg border p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">
          {dimensionLabel}
        </span>
        <StatusBadge
          status={currentStatus}
          label={statusLabels[currentStatus] ?? currentStatus}
        />
      </div>

      {canEdit ? (
        <form action={action} className="flex items-center gap-2">
          <input type="hidden" name="organizationId" value={organizationId} />
          <input type="hidden" name="dimension" value={dimension} />
          <input type="hidden" name="status" value={selected} />

          <Select
            items={statusItems}
            value={selected}
            onValueChange={(v) => v && setSelected(v)}
          >
            <SelectTrigger size="sm" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {statusItems.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>

          <Button
            type="submit"
            size="xs"
            variant="outline"
            disabled={isPending || selected === currentStatus}
          >
            {isPending ? <Spinner /> : saveLabel}
          </Button>
        </form>
      ) : null}

      {state?.error ? (
        <span className="text-[11px] text-destructive">{state.error}</span>
      ) : null}
    </div>
  )
}
