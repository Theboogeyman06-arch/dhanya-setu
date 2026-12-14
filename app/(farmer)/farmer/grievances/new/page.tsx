import Link from "next/link"
import { ArrowLeftIcon } from "lucide-react"

import { SubmitGrievanceForm } from "@/components/grievances/submit-grievance-form"
import { Button } from "@/components/ui/button"
import { requireAuth } from "@/lib/auth/session"
import { getServerI18n } from "@/lib/i18n/server"
import { createClient } from "@/lib/supabase/server"

export default async function FarmerNewGrievancePage({
  searchParams,
}: {
  searchParams: Promise<{ transactionId?: string }>
}) {
  const [, { locale, t }, params, supabase] = await Promise.all([
    requireAuth(),
    getServerI18n(),
    searchParams,
    createClient(),
  ])

  const [{ data: centres }, { data: txns }] = await Promise.all([
    supabase
      .from("procurement_centres")
      .select("id, name, name_kn")
      .order("name"),
    supabase
      .from("procurement_transactions")
      .select("id, transaction_code, created_at")
      .order("created_at", { ascending: false })
      .limit(20),
  ])

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Button
          variant="ghost"
          size="sm"
          render={<Link href="/farmer/grievances" />}
          nativeButton={false}
        >
          <ArrowLeftIcon data-icon="inline-start" />
          {t.farmerPortal.navGrievances}
        </Button>
      </div>

      <SubmitGrievanceForm
        audience="farmer"
        centres={(centres ?? []).map((c) => ({
          id: c.id,
          label: locale === "kn" && c.name_kn ? c.name_kn : c.name,
        }))}
        transactions={(txns ?? []).map((tx) => ({
          id: tx.id,
          label: `${tx.transaction_code} (${new Date(tx.created_at).toLocaleDateString("en-IN")})`,
        }))}
        initialTransactionId={params.transactionId}
        labels={{
          title: t.grievances.submitTitle,
          subtitle: t.grievances.submitSubtitle,
          categoryLabel: t.grievances.categoryLabel,
          priorityLabel: t.grievances.priorityLabel,
          centreLabel: t.grievances.centreLabel,
          transactionLabel: t.grievances.transactionLabel,
          subjectLabel: t.grievances.subjectLabel,
          descriptionLabel: t.grievances.descriptionLabel,
          attachmentLabel: t.grievances.attachmentLabel,
          submitTicket: t.grievances.submitTicket,
          submittingLabel: t.transparency.submitting,
          daysUnit: locale === "kn" ? " ದಿನ" : "d",
          noneGeneralLabel: locale === "kn" ? "ಯಾವುದೂ ಇಲ್ಲ / ಸಾಮಾನ್ಯ" : "None / General",
          noneTxnLabel: locale === "kn" ? "ಯಾವುದೂ ಇಲ್ಲ" : "None / General issue",
          categories: t.grievances.categories,
          priorities: t.grievances.priorities,
        }}
      />
    </div>
  )
}
