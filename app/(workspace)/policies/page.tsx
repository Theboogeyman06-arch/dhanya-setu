import { ScaleIcon } from "lucide-react"

import { PublishPolicyVersionDialog } from "@/components/policies/publish-version-dialog"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { requireRole } from "@/lib/auth/session"
import { formatINR } from "@/lib/engine/money"
import type {
  BonusRuleDefinition,
  DeductionRuleDefinition,
  QualityParameterDefinition,
} from "@/lib/engine/policy-calculator"
import { getServerI18n } from "@/lib/i18n/server"
import { createClient } from "@/lib/supabase/server"

export default async function PoliciesPage() {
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

  const { data: policies } = await supabase
    .from("procurement_policies")
    .select(
      `
      id,
      policy_code,
      policy_type,
      title_en,
      title_kn,
      is_demo_sample,
      organizations ( name, name_kn ),
      crops ( name_en, name_kn ),
      policy_versions (
        id,
        version_number,
        effective_from,
        rate_per_quintal_paise,
        rate_source,
        quality_parameters_json,
        deduction_rules_json,
        bonus_rules_json,
        notes_en
      )
    `
    )
    .order("policy_code")

  const canPublish = [
    "centre_manager",
    "buyer_admin",
    "platform_admin",
  ].includes(session.profile.role)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t.policies.title}
        </h1>
        <p className="text-sm text-muted-foreground">{t.policies.subtitle}</p>
      </div>

      <div className="grid gap-4">
        {(policies ?? []).map((policy) => {
          const org = policy.organizations as unknown as {
            name: string
            name_kn: string | null
          } | null
          const crop = policy.crops as unknown as {
            name_en: string
            name_kn: string
          } | null
          const versions = (
            (policy.policy_versions as unknown as Array<{
              id: string
              version_number: number
              effective_from: string
              rate_per_quintal_paise: number
              rate_source: string
              quality_parameters_json: QualityParameterDefinition[]
              deduction_rules_json: DeductionRuleDefinition[]
              bonus_rules_json: BonusRuleDefinition[]
              notes_en: string | null
            }>) ?? []
          ).sort((a, b) => b.version_number - a.version_number)

          const latest = versions[0]
          if (!latest) return null

          const title = locale === "kn" ? policy.title_kn : policy.title_en

          return (
            <Card key={policy.id}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ScaleIcon className="size-4 text-primary" />
                    <CardTitle>{title}</CardTitle>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="default">
                      {t.policies.version} v{latest.version_number}
                    </Badge>
                    <Badge variant="secondary">
                      {locale === "kn" ? crop?.name_kn : crop?.name_en}
                    </Badge>
                    <Badge variant="outline">{policy.policy_type}</Badge>
                    {policy.is_demo_sample ? (
                      <Badge variant="outline">
                        {t.policies.demoSampleBadge}
                      </Badge>
                    ) : null}
                  </div>
                </div>
                <CardDescription>
                  {locale === "kn" && org?.name_kn ? org.name_kn : org?.name} ·{" "}
                  {latest.rate_source} · Effective {latest.effective_from}
                </CardDescription>
              </CardHeader>

              <CardContent className="grid gap-4 md:grid-cols-3">
                <div className="flex flex-col gap-1 rounded-lg border p-3">
                  <span className="text-xs text-muted-foreground">
                    {t.policies.ratePerQuintal}
                  </span>
                  <span className="text-xl font-semibold tabular-nums">
                    {formatINR(Number(latest.rate_per_quintal_paise))}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {versions.length} total version(s)
                  </span>
                </div>

                <div className="flex flex-col gap-1 rounded-lg border p-3">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t.policies.qualityParams}
                  </span>
                  <ul className="flex flex-col gap-1 text-xs">
                    {latest.quality_parameters_json.map((q) => (
                      <li key={q.code} className="flex justify-between gap-2">
                        <span>{locale === "kn" ? q.nameKn : q.nameEn}</span>
                        <span className="font-mono text-muted-foreground">
                          ≤ {q.thresholdValue}
                          {q.unit}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-col gap-1 rounded-lg border p-3">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t.policies.deductionRules}
                  </span>
                  <ul className="flex flex-col gap-1 text-xs">
                    {latest.deduction_rules_json.map((d) => (
                      <li key={d.code}>
                        {locale === "kn" ? d.labelKn : d.labelEn}
                      </li>
                    ))}
                    {latest.bonus_rules_json.map((b) => (
                      <li key={b.code} className="text-primary">
                        + {locale === "kn" ? b.labelKn : b.labelEn}
                      </li>
                    ))}
                  </ul>
                </div>
              </CardContent>

              {canPublish ? (
                <CardFooter className="justify-between gap-2">
                  <span className="text-xs text-muted-foreground">
                    {latest.notes_en}
                  </span>
                  <PublishPolicyVersionDialog
                    policyId={policy.id}
                    policyTitle={title}
                    currentRateRupees={String(
                      Number(latest.rate_per_quintal_paise) / 100
                    )}
                    nextVersionNumber={latest.version_number + 1}
                    buttonLabel={t.policies.publishNewVersion}
                    rateLabel={t.policies.newRateLabel}
                    notesLabel={t.policies.versionNotesLabel}
                  />
                </CardFooter>
              ) : null}
            </Card>
          )
        })}
      </div>
    </div>
  )
}
