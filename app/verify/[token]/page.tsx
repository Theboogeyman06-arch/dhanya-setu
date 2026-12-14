import Link from "next/link"
import { notFound } from "next/navigation"
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  QrCodeIcon,
  ScaleIcon,
  ShieldCheckIcon,
  WheatIcon,
} from "lucide-react"

import { LanguageSwitcher } from "@/components/shared/language-switcher"
import {
  ProvenanceBadge,
  type ProvenanceType,
} from "@/components/shared/provenance-badge"
import { StatusBadge } from "@/components/shared/status-badge"
import {
  VerificationDimensionsGrid,
  type VerificationDimensions,
} from "@/components/shared/verification-dimensions"
import { PublicVerifyActions } from "@/components/verify/public-verify-actions"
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
import { Separator } from "@/components/ui/separator"
import { verifyTransactionHashChain } from "@/lib/engine/hash-chain"
import { formatINR } from "@/lib/engine/money"
import { calculateSettlementSummary } from "@/lib/engine/policy-calculator"
import { formatWeightDisplay } from "@/lib/engine/weight"
import { getServerI18n } from "@/lib/i18n/server"
import { createClient } from "@/lib/supabase/server"

type PublicVerificationDTO = {
  matched_bag_code?: string | null
  transaction: {
    transaction_code: string
    status: string
    gross_value_paise: number
    total_deductions_paise: number
    total_bonuses_paise: number
    net_payable_paise: number
    requires_reacknowledgement: boolean
    is_demo_scenario: boolean
    demo_scenario_label: string | null
    created_at: string
    finalized_at: string | null
  }
  farmer: {
    farmer_code: string
    full_name: string
    village: string
    taluk: string
    district: string
    identity_verified_status: string
  }
  buyer: {
    name: string
    name_kn: string | null
    buyer_category: string
    verification_dimensions: VerificationDimensions
  }
  centre: {
    centre_code: string
    name: string
    name_kn: string | null
    district: string
    taluk: string
  }
  crop: {
    code: string
    name_en: string
    name_kn: string
    variety_name_en: string | null
    variety_name_kn: string | null
  }
  policy: {
    title_en: string
    title_kn: string
    policy_type: string
    version_number: number
    rate_per_quintal_paise: number
    rate_source: string
    is_demo_sample: boolean
  }
  weights: Array<{
    gross_kg: number
    tare_kg: number
    net_kg: number
    accepted_kg: number
    provenance: ProvenanceType
    is_active: boolean
    adjustment_reason: string | null
    recorded_at: string
  }>
  bags?: Array<{
    bag_code: string
    sequence_no: number
    gross_kg: number | null
    tare_kg: number
    net_kg: number | null
    weighed_at: string | null
  }>
  quality_assessments: Array<{
    parameter_code: string
    parameter_name_en: string
    parameter_name_kn: string
    measured_value: number
    unit: string
    threshold_value: number
    provenance: ProvenanceType
    is_active: boolean
    adjustment_reason: string | null
    recorded_at: string
  }>
  deductions: Array<{
    rule_code: string
    entry_kind: string
    deduction_type: string
    label_en: string
    label_kn: string
    reason_en: string
    reason_kn: string
    amount_paise: number
    calculation_basis: string
  }>
  acknowledgements: Array<{
    method: string
    acknowledged_by_label: string
    is_simulated: boolean
    acknowledged_at: string
  }>
  disputes: Array<{
    dispute_code: string
    component: string
    disputed_amount_paise: number
    status: string
    description: string
    created_at: string
    resolved_at: string | null
  }>
  payments: Array<{
    payment_code: string
    amount_paise: number
    method: string
    status: string
    is_simulated: boolean
    initiated_at: string
    reconciled_at: string | null
  }>
  events: Array<{
    sequence_no: number
    event_type: string
    actor_role: string
    payload_canonical_json: string
    prev_hash: string
    event_hash: string
    created_at: string
  }>
}

export default async function PublicVerifyPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const [{ token }, { locale, t }, supabase] = await Promise.all([
    params,
    getServerI18n(),
    createClient(),
  ])

  const { data } = await supabase.rpc("get_public_verification_by_token", {
    p_token: token,
  })

  if (!data) {
    notFound()
  }

  const dto = data as PublicVerificationDTO

  const hashCheck = verifyTransactionHashChain(
    dto.events.map((e) => ({
      sequenceNo: e.sequence_no,
      eventType: e.event_type,
      actorId: null,
      actorRole: e.actor_role,
      createdAt: e.created_at,
      payloadCanonicalJson: e.payload_canonical_json,
      prevHash: e.prev_hash,
      eventHash: e.event_hash,
    }))
  )

  const activeWeight =
    dto.weights.find((w) => w.is_active) ?? dto.weights[0] ?? null
  const activeQuality = dto.quality_assessments.filter((q) => q.is_active)
  const historicalQuality = dto.quality_assessments.filter((q) => !q.is_active)

  const settlement = calculateSettlementSummary({
    netPayablePaise: Number(dto.transaction.net_payable_paise),
    disputes: dto.disputes.map((d) => ({
      status: d.status,
      disputedAmountPaise: Number(d.disputed_amount_paise),
    })),
    payments: dto.payments.map((p) => ({
      status: p.status,
      amountPaise: Number(p.amount_paise),
    })),
  })

  const bags = dto.bags ?? []
  const matchedBag = dto.matched_bag_code
    ? bags.find(
        (b) => b.bag_code.toUpperCase() === dto.matched_bag_code?.toUpperCase()
      ) ?? null
    : null

  return (
    <main className="mx-auto flex min-h-svh max-w-3xl flex-col gap-5 px-4 py-6 sm:px-6">
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <WheatIcon className="size-5 text-primary" />
          <span className="font-semibold">{t.brand.name}</span>
        </div>
        <div className="flex items-center gap-2">
          <LanguageSwitcher locale={locale} />
          <Button
            variant="ghost"
            size="xs"
            render={<Link href="/" />}
            nativeButton={false}
          >
            {t.auth.backHome}
          </Button>
        </div>
      </header>

      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold sm:text-2xl">
          {t.transparency.publicVerifyTitle}
        </h1>
        <p className="text-xs text-muted-foreground sm:text-sm">
          {t.transparency.publicVerifySubtitle}
        </p>
      </div>

      {matchedBag ? (
        <Alert>
          <QrCodeIcon />
          <AlertTitle>
            {t.bags.matchedBagTitle}: {matchedBag.bag_code} (
            {t.bags.bagCol} {matchedBag.sequence_no} {t.common.ofLabel}{" "}
            {bags.length})
          </AlertTitle>
          <AlertDescription className="font-mono text-xs tabular-nums">
            {matchedBag.gross_kg !== null
              ? `${t.bags.bagGrossLabel}: ${matchedBag.gross_kg} ${t.common.kilograms} · ${t.bags.bagTareLabel}: ${matchedBag.tare_kg} ${t.common.kilograms} · ${t.transactions.netWeightKg}: ${matchedBag.net_kg} ${t.common.kilograms}`
              : t.bags.notWeighed}
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Re-acknowledgement / Pending payment / Demo Alerts */}
      {dto.transaction.requires_reacknowledgement ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>{t.transparency.publicReackTitle}</AlertTitle>
          <AlertDescription>
            {t.transparency.publicReackWarning}
          </AlertDescription>
        </Alert>
      ) : null}

      {settlement.initiatedPendingPaise > 0 ? (
        <Alert>
          <AlertTriangleIcon />
          <AlertTitle>{t.transparency.initiatedPending}</AlertTitle>
          <AlertDescription>
            {t.transparency.publicPaymentWarning}
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Core Transaction Summary */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="font-mono text-lg">
                  {dto.transaction.transaction_code}
                </CardTitle>
                <StatusBadge
                  status={dto.transaction.status}
                  label={
                    t.statuses[
                      dto.transaction.status as keyof typeof t.statuses
                    ] ?? dto.transaction.status
                  }
                />
              </div>
              <CardDescription>
                {new Date(dto.transaction.created_at).toLocaleString("en-IN")}
              </CardDescription>
            </div>
            <div className="text-right">
              <div className="text-xs text-muted-foreground">
                {t.transactions.netPayable}
              </div>
              <div className="text-2xl font-bold tabular-nums">
                {formatINR(Number(dto.transaction.net_payable_paise))}
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-4 text-sm">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">
                {t.transparency.publicSellerHeading}
              </div>
              <div className="font-medium">{dto.farmer.full_name}</div>
              <div className="text-xs text-muted-foreground">
                {dto.farmer.farmer_code} · {dto.farmer.village},{" "}
                {dto.farmer.taluk}, {dto.farmer.district}
              </div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">
                {t.transactions.selectCrop}
              </div>
              <div className="font-medium">
                {locale === "kn" ? dto.crop.name_kn : dto.crop.name_en}
                {dto.crop.variety_name_en
                  ? ` (${locale === "kn" ? dto.crop.variety_name_kn : dto.crop.variety_name_en})`
                  : ""}
              </div>
              <div className="text-xs text-muted-foreground">
                {formatINR(Number(dto.policy.rate_per_quintal_paise))}/
                {t.common.quintals} ·{" "}
                {locale === "kn" ? dto.policy.title_kn : dto.policy.title_en} (v
                {dto.policy.version_number})
              </div>
            </div>
          </div>

          <div className="rounded-lg border p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs text-muted-foreground">
                  {t.transparency.publicCentreHeading}
                </div>
                <div className="font-medium">
                  {locale === "kn" && dto.centre.name_kn
                    ? dto.centre.name_kn
                    : dto.centre.name}{" "}
                  (
                  {locale === "kn" && dto.buyer.name_kn
                    ? dto.buyer.name_kn
                    : dto.buyer.name}
                  )
                </div>
              </div>
              <Badge variant="outline">
                {t.buyerCategories[
                  dto.buyer.buyer_category as keyof typeof t.buyerCategories
                ] ?? dto.buyer.buyer_category}
              </Badge>
            </div>
            <VerificationDimensionsGrid
              dimensions={dto.buyer.verification_dimensions}
              dimensionLabels={t.verificationDimensions}
              statusLabels={t.dimensionStatus}
            />
          </div>
        </CardContent>
      </Card>

      {/* Weight & Quality Measurements with Provenance */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <ScaleIcon className="size-4 text-primary" />
              {t.transparency.weightsAndQualityHeading}
            </CardTitle>
            {activeWeight ? (
              <ProvenanceBadge
                provenance={activeWeight.provenance}
                label={t.provenance[activeWeight.provenance]}
              />
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {activeWeight ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">
                  {t.transactions.grossWeightKg}
                </div>
                <div className="font-mono font-semibold tabular-nums">
                  {formatWeightDisplay(Number(activeWeight.gross_kg)).kgText}
                </div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">
                  {t.transactions.tareWeightKg}
                </div>
                <div className="font-mono font-semibold tabular-nums">
                  {formatWeightDisplay(Number(activeWeight.tare_kg)).kgText}
                </div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">
                  {t.transactions.netWeightKg}
                </div>
                <div className="font-mono font-bold tabular-nums">
                  {formatWeightDisplay(Number(activeWeight.net_kg)).kgText}
                </div>
                <div className="font-mono text-xs text-muted-foreground">
                  {
                    formatWeightDisplay(Number(activeWeight.net_kg))
                      .quintalsText
                  }
                </div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground">
                  {t.transactions.acceptedWeightKg}
                </div>
                <div className="font-mono font-semibold tabular-nums">
                  {formatWeightDisplay(Number(activeWeight.accepted_kg)).kgText}
                </div>
              </div>
            </div>
          ) : null}

          {bags.length > 0 ? (
            <div className="flex flex-col gap-2">
              <div className="text-xs font-medium text-muted-foreground">
                {t.bags.bagWeightsHeading} ({bags.length})
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {bags.map((bag) => {
                  const isMatched =
                    matchedBag && bag.bag_code === matchedBag.bag_code
                  return (
                    <div
                      key={bag.bag_code}
                      className={
                        isMatched
                          ? "flex items-center justify-between rounded-lg border-2 border-primary bg-primary/5 px-3 py-2 text-xs"
                          : "flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                      }
                    >
                      <span className="font-mono font-medium">
                        #{bag.sequence_no} · {bag.bag_code}
                      </span>
                      <span className="font-mono tabular-nums">
                        {bag.net_kg !== null
                          ? `${bag.net_kg} ${t.common.kilograms}`
                          : t.bags.notWeighed}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : null}

          <div className="flex flex-col gap-2">
            {activeQuality.map((q) => (
              <div
                key={`${q.parameter_code}-${q.recorded_at}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
              >
                <div className="flex flex-col">
                  <span className="font-medium">
                    {locale === "kn"
                      ? q.parameter_name_kn
                      : q.parameter_name_en}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t.transactions.thresholdPrefix} ≤ {q.threshold_value}
                    {q.unit}
                    {q.adjustment_reason ? ` · ${q.adjustment_reason}` : ""}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <ProvenanceBadge
                    provenance={q.provenance}
                    label={t.provenance[q.provenance]}
                  />
                  <span className="font-mono font-semibold tabular-nums">
                    {q.measured_value}
                    {q.unit}
                  </span>
                </div>
              </div>
            ))}

            {historicalQuality.length > 0 ? (
              <div className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                {t.transparency.priorReadings}:{" "}
                {historicalQuality
                  .map(
                    (h) =>
                      `${locale === "kn" ? h.parameter_name_kn : h.parameter_name_en}: ${h.measured_value}${h.unit} (${t.provenance[h.provenance]})`
                  )
                  .join(" · ")}
              </div>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* Transparent Calculation & Itemized Deductions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t.transactions.lineItemsTitle}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-center justify-between text-sm">
            <span>{t.transactions.grossValue}</span>
            <span className="font-mono font-semibold tabular-nums">
              {formatINR(Number(dto.transaction.gross_value_paise))}
            </span>
          </div>
          <Separator />

          {dto.deductions.map((line) => (
            <div
              key={line.rule_code}
              className="flex flex-wrap items-start justify-between gap-2 text-sm"
            >
              <div className="flex flex-col">
                <span className="font-medium">
                  {locale === "kn" ? line.label_kn : line.label_en}
                </span>
                <span className="text-xs text-muted-foreground">
                  {locale === "kn" ? line.reason_kn : line.reason_en}
                </span>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {line.calculation_basis}
                </span>
              </div>
              <span
                className={
                  line.entry_kind === "bonus"
                    ? "font-mono font-semibold text-primary tabular-nums"
                    : "font-mono font-semibold text-destructive tabular-nums"
                }
              >
                {line.entry_kind === "bonus" ? "+" : "−"}
                {formatINR(Number(line.amount_paise))}
              </span>
            </div>
          ))}

          <Separator />
          <div className="flex items-center justify-between text-base font-bold">
            <span>{t.transactions.netPayable}</span>
            <span className="font-mono tabular-nums">
              {formatINR(Number(dto.transaction.net_payable_paise))}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Settlement, Disputes & Payment Status */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t.transparency.settlementCardTitle}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">
                {t.transparency.disputedAmount}
              </div>
              <div className="font-semibold text-destructive tabular-nums">
                {formatINR(settlement.disputedPaise)}
              </div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">
                {t.transparency.undisputedAmount}
              </div>
              <div className="font-semibold tabular-nums">
                {formatINR(settlement.undisputedPaise)}
              </div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">
                {t.transparency.completedPaid}
              </div>
              <div className="font-semibold text-primary tabular-nums">
                {formatINR(settlement.completedPaidPaise)}
              </div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">
                {t.transparency.initiatedPending}
              </div>
              <div className="font-semibold tabular-nums">
                {formatINR(settlement.initiatedPendingPaise)}
              </div>
            </div>
            <div className="rounded-lg border bg-muted/40 p-3 sm:col-span-2">
              <div className="text-xs text-muted-foreground">
                {t.transparency.remainingPayable}
              </div>
              <div className="text-lg font-bold tabular-nums">
                {formatINR(settlement.remainingPayablePaise)}
              </div>
            </div>
          </div>

          {dto.disputes.map((d) => (
            <div
              key={d.dispute_code}
              className="flex flex-col gap-1 rounded-lg border p-3 text-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-medium">
                    {d.dispute_code}
                  </span>
                  <StatusBadge
                    status={d.status}
                    label={
                      t.statuses[d.status as keyof typeof t.statuses] ??
                      d.status
                    }
                  />
                </div>
                <span className="font-mono font-semibold text-destructive tabular-nums">
                  {formatINR(Number(d.disputed_amount_paise))}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">{d.description}</p>
            </div>
          ))}

          {dto.payments.map((p) => (
            <div
              key={p.payment_code}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs">{p.payment_code}</span>
                <Badge variant="outline">{p.method}</Badge>
                <StatusBadge
                  status={p.status}
                  label={
                    t.statuses[p.status as keyof typeof t.statuses] ?? p.status
                  }
                />
              </div>
              <span className="font-mono font-semibold tabular-nums">
                {formatINR(Number(p.amount_paise))}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Farmer Interactive Actions */}
      <PublicVerifyActions
        token={token}
        hasCalculation={Number(dto.transaction.net_payable_paise) > 0}
        labels={{
          ackTitle: t.transparency.publicAckTitle,
          ackNotice: t.transparency.publicAckNotice,
          ackButton: t.transparency.publicAckButton,
          ackSavedMessage: t.transparency.publicAckSaved,
          disputeSavedMessage: t.transparency.publicDisputeSaved,
          recordedTitle: t.transparency.recordedTitle,
          savingLabel: t.common.saving,
          submittingLabel: t.transparency.submitting,
          raiseDisputeTitle: t.transparency.raiseDisputeTitle,
          disputeComponent: t.transparency.disputeComponent,
          disputedRupees: t.transparency.disputedRupees,
          disputeReason: t.transparency.disputeReason,
          evidencePhoto: t.transparency.evidencePhoto,
          submitDispute: t.transparency.submitDispute,
          componentOptions:
            locale === "kn"
              ? [
                  { value: "moisture", label: "ತೇವಾಂಶ ಅಳತೆ" },
                  { value: "weight", label: "ತೂಕ" },
                  { value: "quality", label: "ಗುಣಮಟ್ಟ" },
                  { value: "deduction", label: "ಕಡಿತ" },
                  { value: "rate", label: "ದರ" },
                  { value: "payment", label: "ಪಾವತಿ" },
                ]
              : [
                  { value: "moisture", label: "Moisture Reading" },
                  { value: "weight", label: "Weight" },
                  { value: "quality", label: "Quality" },
                  { value: "deduction", label: "Deduction" },
                  { value: "rate", label: "Rate" },
                  { value: "payment", label: "Payment" },
                ],
        }}
      />

      {/* Acknowledgements & Record Integrity */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheckIcon className="size-4 text-primary" />
              {t.transparency.hashChainIntact}
            </CardTitle>
            <StatusBadge
              status={hashCheck.valid ? "verified" : "rejected"}
              label={
                hashCheck.valid
                  ? `${hashCheck.checkedCount}/${dto.events.length} ${t.common.eventsChecked}`
                  : t.transactions.integrityIssue
              }
            />
          </div>
          <CardDescription>{t.transparency.hashChainDisclaimer}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-xs">
          {dto.acknowledgements.map((ack, idx) => (
            <div
              key={`${ack.acknowledged_at}-${idx}`}
              className="flex items-center gap-2 rounded-lg border p-2"
            >
              <CheckCircle2Icon className="size-4 text-primary" />
              <span>
                {ack.acknowledged_by_label} ·{" "}
                {new Date(ack.acknowledged_at).toLocaleString("en-IN")}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </main>
  )
}
