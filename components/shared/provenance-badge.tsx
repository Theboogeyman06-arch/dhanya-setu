import { CpuIcon, FilePenLineIcon, GlobeIcon, WrenchIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"

export type ProvenanceType = "DEVICE" | "OPERATOR" | "EXTERNAL" | "ADJUSTMENT"

export function ProvenanceBadge({
  provenance,
  label,
}: {
  provenance: ProvenanceType
  label: string
}) {
  switch (provenance) {
    case "DEVICE":
      return (
        <Badge variant="default">
          <CpuIcon data-icon="inline-start" />
          {label}
        </Badge>
      )
    case "ADJUSTMENT":
      return (
        <Badge className="bg-warning text-warning-foreground">
          <WrenchIcon data-icon="inline-start" />
          {label}
        </Badge>
      )
    case "EXTERNAL":
      return (
        <Badge variant="secondary">
          <GlobeIcon data-icon="inline-start" />
          {label}
        </Badge>
      )
    case "OPERATOR":
    default:
      return (
        <Badge variant="outline">
          <FilePenLineIcon data-icon="inline-start" />
          {label}
        </Badge>
      )
  }
}
