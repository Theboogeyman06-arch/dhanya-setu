import Link from "next/link"
import { ArrowLeftIcon } from "lucide-react"

import {
  NewTransactionForm,
  type CentreOption,
  type PolicyOption,
} from "@/components/transactions/new-transaction-form"
import { Button } from "@/components/ui/button"
import { requireRole } from "@/lib/auth/session"
import { getServerI18n } from "@/lib/i18n/server"
import { createClient } from "@/lib/supabase/server"

export default async function NewTransactionPage({
  searchParams,
}: {
  searchParams: Promise<{ farmerId?: string }>
}) {
  const [, { locale, t }, params, supabase] = await Promise.all([
    requireRole(["operator", "centre_manager"]),
    getServerI18n(),
    searchParams,
    createClient(),
  ])

  const [
    { data: farmers },
    { data: centres },
    { data: crops },
    { data: varieties },
    { data: policies },
  ] = await Promise.all([
    supabase
      .from("farmers")
      .select("id, farmer_code, full_name, village")
      .order("full_name"),
    supabase
      .from("procurement_centres")
      .select(
        "id, organization_id, name, name_kn, organizations ( name, name_kn, buyer_category )"
      )
      .order("name"),
    supabase
      .from("crops")
      .select("id, code, name_en, name_kn")
      .eq("is_active", true)
      .order("name_en"),
    supabase
      .from("crop_varieties")
      .select("id, crop_id, name_en, name_kn")
      .order("name_en"),
    supabase
      .from("procurement_policies")
      .select(
        `
        id,
        organization_id,
        crop_id,
        policy_type,
        title_en,
        title_kn,
        is_demo_sample,
        policy_versions (
          id,
          version_number,
          rate_per_quintal_paise,
          rate_source
        )
      `
      )
      .eq("is_active", true),
  ])

  const centreOptions: CentreOption[] = (centres ?? []).map((c) => {
    const org = c.organizations as unknown as {
      name: string
      name_kn: string | null
      buyer_category: string
    } | null
    return {
      id: c.id,
      organization_id: c.organization_id,
      name: c.name,
      name_kn: c.name_kn,
      org_name: org?.name ?? "",
      org_name_kn: org?.name_kn ?? null,
      buyer_category: org?.buyer_category ?? "private_org",
    }
  })

  const policyOptions: PolicyOption[] = (policies ?? [])
    .map((p) => {
      const versions = (
        (p.policy_versions as unknown as Array<{
          id: string
          version_number: number
          rate_per_quintal_paise: number
          rate_source: string
        }>) ?? []
      ).sort((a, b) => b.version_number - a.version_number)
      const latest = versions[0]
      if (!latest) return null
      return {
        id: p.id,
        organization_id: p.organization_id,
        crop_id: p.crop_id,
        policy_type: p.policy_type,
        title_en: p.title_en,
        title_kn: p.title_kn,
        is_demo_sample: p.is_demo_sample,
        latest_version_id: latest.id,
        latest_version_number: latest.version_number,
        rate_per_quintal_paise: Number(latest.rate_per_quintal_paise),
        rate_source: latest.rate_source,
      }
    })
    .filter((p): p is PolicyOption => p !== null)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="sm"
          render={<Link href="/transactions" />}
          nativeButton={false}
        >
          <ArrowLeftIcon data-icon="inline-start" />
          {t.nav.transactions}
        </Button>
      </div>

      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t.transactions.initiateTitle}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t.transactions.initiateSubtitle}
        </p>
      </div>

      <NewTransactionForm
        locale={locale}
        initialFarmers={farmers ?? []}
        initialFarmerId={params.farmerId}
        centres={centreOptions}
        crops={crops ?? []}
        varieties={varieties ?? []}
        policies={policyOptions}
        labels={{
          selectFarmer: t.transactions.selectFarmer,
          registerFarmer: t.farmers.registerButton,
          selectCentre: t.transactions.selectCentre,
          selectCrop: t.transactions.selectCrop,
          selectVariety: t.transactions.selectVariety,
          standardVariety: t.transactions.standardVariety,
          selectPolicy: t.transactions.selectPolicy,
          step1SetupTitle: t.transactions.step1SetupTitle,
          step1SetupDesc: t.transactions.step1SetupDesc,
          wizardStepFarmer: t.transactions.wizardStepFarmer,
          wizardStepBags: t.transactions.wizardStepBags,
          wizardStepCentreCrop: t.transactions.wizardStepCentreCrop,
          wizardStepRule: t.transactions.wizardStepRule,
          pinnedRulePreview: t.transactions.pinnedRulePreview,
          createAndContinue: t.transactions.createAndContinue,
          initiating: t.transactions.initiating,
          previousLabel: t.common.previous,
          nextLabel: t.common.next,
          stepLabel: t.common.stepLabel,
          ofLabel: t.common.ofLabel,
          quintalsLabel: t.common.quintals,
          noPolicyAlert: t.transactions.emptyBody,
          closeLabel: t.common.cancel,
          bagLabels: {
            gateDesc: t.bags.gateDesc,
            scanQrButton: t.bags.scanQrButton,
            singleTagLabel: t.bags.singleTagLabel,
            singleTagPlaceholder: t.bags.singleTagPlaceholder,
            addTagButton: t.bags.addTagButton,
            rollRangeTitle: t.bags.rollRangeTitle,
            rollStartLabel: t.bags.rollStartLabel,
            rollCountLabel: t.bags.rollCountLabel,
            addRollButton: t.bags.addRollButton,
            taggedCountLabel: t.bags.taggedCountLabel,
            atLeastOneBag: t.bags.atLeastOneBag,
            duplicateTagError: t.bags.duplicateTagError,
            scannerTitle: t.bags.scannerTitle,
            scannerHint: t.bags.scannerHint,
            cameraError: t.bags.cameraError,
            removeTagLabel: t.bags.removeTagLabel,
          },
        }}
      />
    </div>
  )
}
