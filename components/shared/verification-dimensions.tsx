import { StatusBadge } from "./status-badge"

export type VerificationDimensions = {
  identity: string
  operational: string
  measurement: string
  integrity: string
  payment_accountability: string
}

export function VerificationDimensionsGrid({
  dimensions,
  dimensionLabels,
  statusLabels,
}: {
  dimensions: VerificationDimensions
  dimensionLabels: {
    identity: string
    operational: string
    measurement: string
    integrity: string
    payment_accountability: string
  }
  statusLabels: Record<string, string>
}) {
  const entries: Array<{
    key: keyof VerificationDimensions
    label: string
    status: string
  }> = [
    {
      key: "identity",
      label: dimensionLabels.identity,
      status: dimensions.identity,
    },
    {
      key: "operational",
      label: dimensionLabels.operational,
      status: dimensions.operational,
    },
    {
      key: "measurement",
      label: dimensionLabels.measurement,
      status: dimensions.measurement,
    },
    {
      key: "integrity",
      label: dimensionLabels.integrity,
      status: dimensions.integrity,
    },
    {
      key: "payment_accountability",
      label: dimensionLabels.payment_accountability,
      status: dimensions.payment_accountability,
    },
  ]

  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
      {entries.map((entry) => (
        <div
          key={entry.key}
          className="flex flex-col justify-between gap-2 rounded-lg border bg-card p-3"
        >
          <span className="text-xs font-medium text-muted-foreground">
            {entry.label}
          </span>
          <StatusBadge
            status={entry.status}
            label={statusLabels[entry.status] ?? entry.status}
          />
        </div>
      ))}
    </div>
  )
}
