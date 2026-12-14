import { Badge } from "@/components/ui/badge"

export function StatusBadge({
  status,
  label,
}: {
  status: string
  label: string
}) {
  if (
    status === "completed" ||
    status === "finalized" ||
    status === "verified" ||
    status === "upheld"
  ) {
    return (
      <Badge className="bg-success text-success-foreground">{label}</Badge>
    )
  }

  if (
    status === "disputed" ||
    status === "raised" ||
    status === "failed" ||
    status === "rejected" ||
    status === "suspended"
  ) {
    return <Badge variant="destructive">{label}</Badge>
  }

  if (
    status === "initiated" ||
    status === "pending" ||
    status === "processing" ||
    status === "under_review" ||
    status === "needs_information" ||
    status === "partially_paid" ||
    status === "evidence_preserved"
  ) {
    return (
      <Badge className="bg-warning text-warning-foreground">{label}</Badge>
    )
  }

  return <Badge variant="secondary">{label}</Badge>
}
