import Link from "next/link"
import { ShieldAlertIcon } from "lucide-react"

import { ReviewDisputeDialog } from "@/components/disputes/review-dispute-dialog"
import { StatusBadge } from "@/components/shared/status-badge"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { requireRole } from "@/lib/auth/session"
import { formatINR } from "@/lib/engine/money"
import { getServerI18n } from "@/lib/i18n/server"
import { createClient } from "@/lib/supabase/server"

export default async function DisputesPage() {
  const [session, { locale, t }, supabase] = await Promise.all([
    requireRole([
      "operator",
      "centre_manager",
      "buyer_admin",
      "auditor",
      "platform_admin",
    ]),
    getServerI18n(),
    createClient(),
  ])

  const { data: disputes } = await supabase
    .from("disputes")
    .select(
      "id, dispute_code, component, disputed_amount_paise, status, description, created_at, procurement_transactions ( id, transaction_code ), dispute_evidence ( id )"
    )
    .order("created_at", { ascending: false })

  const canManage = ["centre_manager", "buyer_admin"].includes(
    session.profile.role
  )

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <ShieldAlertIcon className="size-5 text-primary" />
          {t.nav.disputes}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t.disputesPage.subtitle}
        </p>
      </div>

      <div className="grid gap-4">
        {(disputes ?? []).map((d) => {
          const txn = d.procurement_transactions as unknown as {
            id: string
            transaction_code: string
          } | null
          const evidenceCount =
            (d.dispute_evidence as unknown as Array<{ id: string }> | null)
              ?.length ?? 0
          const componentLabels: Record<string, string> =
            locale === "kn"
              ? {
                  moisture: "ತೇವಾಂಶ ಅಳತೆ",
                  weight: "ತೂಕ ಅಳತೆ",
                  quality: "ಗುಣಮಟ್ಟ",
                  deduction: "ಕಡಿತ",
                  rate: "ದರ",
                  payment: "ಪಾವತಿ",
                }
              : {
                  moisture: "Moisture Reading",
                  weight: "Weight",
                  quality: "Quality",
                  deduction: "Deduction",
                  rate: "Rate",
                  payment: "Payment",
                }

          return (
            <Card key={d.id}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="font-mono text-base">
                      {d.dispute_code}
                    </CardTitle>
                    <Badge variant="outline">
                      {componentLabels[d.component] ?? d.component}
                    </Badge>
                    <StatusBadge
                      status={d.status}
                      label={
                        t.statuses[d.status as keyof typeof t.statuses] ??
                        d.status
                      }
                    />
                  </div>
                  <span className="font-mono text-base font-semibold text-destructive tabular-nums">
                    {formatINR(Number(d.disputed_amount_paise))}
                  </span>
                </div>
                <CardDescription>
                  {txn?.transaction_code} ·{" "}
                  {new Date(d.created_at).toLocaleDateString("en-IN")} ·{" "}
                  {evidenceCount} {t.transparency.proofSavedCount}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <p className="text-muted-foreground">{d.description}</p>
                <div className="flex items-center gap-2">
                  {canManage ? (
                    <ReviewDisputeDialog
                      disputeId={d.id}
                      disputeCode={d.dispute_code}
                      labels={{
                        reviewButton: t.disputesPage.reviewButton,
                        reviewTitle: t.disputesPage.reviewTitle,
                        reviewDesc: t.disputesPage.reviewDesc,
                        decisionLabel: t.disputesPage.decisionLabel,
                        adjustmentAmountLabel:
                          t.disputesPage.adjustmentAmountLabel,
                        notesLabel: t.disputesPage.notesLabel,
                        saveDecision: t.disputesPage.saveDecision,
                        savingLabel: t.common.saving,
                        decisions: [
                          {
                            value: "under_review",
                            label: t.statuses.under_review,
                          },
                          { value: "upheld", label: t.statuses.upheld },
                          {
                            value: "partially_resolved",
                            label: t.statuses.partially_resolved,
                          },
                          { value: "rejected", label: t.statuses.rejected },
                        ],
                      }}
                    />
                  ) : null}
                  {txn ? (
                    <Button
                      size="xs"
                      variant="outline"
                      render={<Link href={`/transactions/${txn.id}`} />}
                      nativeButton={false}
                    >
                      {t.common.viewDetails}
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
