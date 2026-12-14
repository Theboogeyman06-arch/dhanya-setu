import Link from "next/link"
import { notFound } from "next/navigation"
import {
  ArrowLeftIcon,
  PrinterIcon,
  QrCodeIcon,
  ShieldCheckIcon,
} from "lucide-react"

import type { ProvenanceType } from "@/components/shared/provenance-badge"
import { StatusBadge } from "@/components/shared/status-badge"
import { TransactionWorkflow } from "@/components/transactions/transaction-workflow"
import { TransparencyPanels } from "@/components/transactions/transparency-panels"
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
import { getRoleLabel } from "@/lib/auth/roles"
import { requireAuth } from "@/lib/auth/session"
import { verifyTransactionHashChain } from "@/lib/engine/hash-chain"
import { formatINR } from "@/lib/engine/money"
import {
  calculateSettlementSummary,
  type QualityParameterDefinition,
} from "@/lib/engine/policy-calculator"
import { getServerI18n } from "@/lib/i18n/server"
import { createClient } from "@/lib/supabase/server"

export default async function TransactionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const [{ id }, session, { locale, t }, supabase] = await Promise.all([
    params,
    requireAuth(),
    getServerI18n(),
    createClient(),
  ])

  const [{ data: txn }, { data: bagsData }] = await Promise.all([
    supabase
      .from("procurement_transactions")
      .select(
        `
      *,
      farmers ( id, farmer_code, full_name, village, taluk, district ),
      organizations ( name, name_kn, buyer_category ),
      procurement_centres ( centre_code, name, name_kn ),
      crops ( name_en, name_kn ),
      crop_varieties ( name_en, name_kn ),
      policy_versions (
        id,
        version_number,
        rate_per_quintal_paise,
        rate_source,
        quality_parameters_json,
        procurement_policies ( title_en, title_kn, policy_type, is_demo_sample )
      ),
      weight_measurements ( * ),
      quality_assessments ( * ),
      transaction_deductions ( * ),
      farmer_acknowledgements ( * ),
      transaction_events ( * ),
      disputes ( *, dispute_evidence ( id ), dispute_resolutions ( approved_adjustment_paise ) ),
      payments ( * )
    `
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("transaction_bags")
      .select("id, bag_code, sequence_no, gross_kg, tare_kg, net_kg, weighed_at")
      .eq("transaction_id", id)
      .order("sequence_no", { ascending: true }),
  ])

  if (!txn) {
    notFound()
  }

  const bags = (bagsData ?? []).map((b) => ({
    id: b.id,
    bag_code: b.bag_code,
    sequence_no: Number(b.sequence_no),
    gross_kg: b.gross_kg !== null ? Number(b.gross_kg) : null,
    tare_kg: Number(b.tare_kg ?? 0),
    net_kg: b.net_kg !== null ? Number(b.net_kg) : null,
    weighed_at: b.weighed_at,
  }))

  const farmer = txn.farmers as unknown as {
    id: string
    farmer_code: string
    full_name: string
    village: string
    taluk: string
    district: string
  } | null
  const org = txn.organizations as unknown as {
    name: string
    name_kn: string | null
    buyer_category: string
  } | null
  const centre = txn.procurement_centres as unknown as {
    centre_code: string
    name: string
    name_kn: string | null
  } | null
  const crop = txn.crops as unknown as {
    name_en: string
    name_kn: string
  } | null
  const variety = txn.crop_varieties as unknown as {
    name_en: string
    name_kn: string
  } | null
  const pv = txn.policy_versions as unknown as {
    id: string
    version_number: number
    rate_per_quintal_paise: number
    rate_source: string
    quality_parameters_json: QualityParameterDefinition[]
    procurement_policies: {
      title_en: string
      title_kn: string
      policy_type: string
      is_demo_sample: boolean
    } | null
  }

  const activeWeight =
    (
      txn.weight_measurements as unknown as Array<{
        gross_kg: number
        tare_kg: number
        net_kg: number
        accepted_kg: number
        provenance: ProvenanceType
        is_active: boolean
      }>
    )?.find((w) => w.is_active) ?? null

  const activeQuality = (
    (txn.quality_assessments as unknown as Array<{
      parameter_code: string
      parameter_name_en: string
      parameter_name_kn: string
      measured_value: number
      unit: string
      threshold_value: number
      provenance: ProvenanceType
      is_active: boolean
    }>) ?? []
  ).filter((q) => q.is_active)

  const activeDeductions = (
    (txn.transaction_deductions as unknown as Array<{
      id: string
      rule_code: string
      entry_kind: string
      label_en: string
      label_kn: string
      reason_en: string
      reason_kn: string
      amount_paise: number
      calculation_basis: string
      is_active: boolean
    }>) ?? []
  ).filter((d) => d.is_active)

  const acknowledgements = (
    (txn.farmer_acknowledgements as unknown as Array<{
      id: string
      method: string
      acknowledged_by_label: string
      is_simulated: boolean
      acknowledged_at: string
    }>) ?? []
  ).sort(
    (a, b) =>
      new Date(b.acknowledged_at).getTime() -
      new Date(a.acknowledged_at).getTime()
  )

  const rawEvents = (
    (txn.transaction_events as unknown as Array<{
      id: string
      sequence_no: number
      event_type: string
      actor_id: string | null
      actor_role: string
      payload_canonical_json: string
      prev_hash: string
      event_hash: string
      created_at: string
    }>) ?? []
  ).sort((a, b) => a.sequence_no - b.sequence_no)

  const hashCheck = verifyTransactionHashChain(
    rawEvents.map((e) => ({
      sequenceNo: e.sequence_no,
      eventType: e.event_type,
      actorId: e.actor_id,
      actorRole: e.actor_role,
      createdAt: e.created_at,
      payloadCanonicalJson: e.payload_canonical_json,
      prevHash: e.prev_hash,
      eventHash: e.event_hash,
    }))
  )

  const disputesRaw =
    (txn.disputes as unknown as Array<{
      id: string
      dispute_code: string
      component: string
      disputed_amount_paise: number
      status: string
      description: string
      created_at: string
      dispute_evidence: Array<{ id: string }> | null
      dispute_resolutions: Array<{ approved_adjustment_paise: number }> | null
    }>) ?? []

  const paymentsRaw =
    (txn.payments as unknown as Array<{
      id: string
      payment_code: string
      amount_paise: number
      method: string
      reference_no: string | null
      status: string
      is_simulated: boolean
      initiated_at: string
      reconciled_at: string | null
      reconciliation_notes: string | null
    }>) ?? []

  const settlement = calculateSettlementSummary({
    netPayablePaise: Number(txn.net_payable_paise),
    disputes: disputesRaw.map((d) => ({
      status: d.status,
      disputedAmountPaise: Number(d.disputed_amount_paise),
      approvedAdjustmentPaise:
        d.dispute_resolutions?.[0]?.approved_adjustment_paise ?? 0,
    })),
    payments: paymentsRaw.map((p) => ({
      status: p.status,
      amountPaise: Number(p.amount_paise),
    })),
  })

  const canOperate = ["operator", "centre_manager"].includes(
    session.profile.role
  )
  const canManage = session.profile.role === "centre_manager"

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="ghost"
          size="sm"
          render={<Link href="/transactions" />}
          nativeButton={false}
        >
          <ArrowLeftIcon data-icon="inline-start" />
          {t.nav.transactions}
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            render={<Link href={`/transactions/${txn.id}/receipt`} />}
            nativeButton={false}
          >
            <PrinterIcon data-icon="inline-start" />
            {t.transactions.receiptLink}
          </Button>
          <Button
            variant="outline"
            size="sm"
            render={<Link href={`/verify/${txn.verification_token}`} />}
            nativeButton={false}
          >
            <QrCodeIcon data-icon="inline-start" />
            {t.transactions.publicVerifyLink}
          </Button>
        </div>
      </div>

      {/* Transaction Header Card */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="font-mono text-xl">
                  {txn.transaction_code}
                </CardTitle>
                <StatusBadge
                  status={txn.status}
                  label={
                    t.statuses[txn.status as keyof typeof t.statuses] ??
                    txn.status
                  }
                />
              </div>
              <CardDescription>
                {farmer?.full_name} ({farmer?.farmer_code} · {farmer?.village})
                {" · "}
                {locale === "kn" && centre?.name_kn
                  ? centre.name_kn
                  : centre?.name}{" "}
                ({locale === "kn" && org?.name_kn ? org.name_kn : org?.name})
              </CardDescription>
            </div>

            <div className="text-right">
              <div className="text-xs text-muted-foreground">
                {locale === "kn" ? crop?.name_kn : crop?.name_en}
                {variety
                  ? ` · ${locale === "kn" ? variety.name_kn : variety.name_en}`
                  : ""}
              </div>
              <div className="text-lg font-semibold tabular-nums">
                {txn.net_payable_paise > 0
                  ? formatINR(Number(txn.net_payable_paise))
                  : t.transactions.pendingEntry}
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 p-3 text-xs">
            <span>
              {t.transactions.pinnedRulePreview}:{" "}
              <strong>
                {locale === "kn"
                  ? pv.procurement_policies?.title_kn
                  : pv.procurement_policies?.title_en}
              </strong>{" "}
              (v{pv.version_number})
            </span>
            <span className="font-mono">
              {formatINR(Number(pv.rate_per_quintal_paise))}/{t.common.quintals}
            </span>
          </div>
        </CardContent>
      </Card>

      <TransactionWorkflow
        locale={locale}
        canOperate={canOperate}
        transaction={{
          id: txn.id,
          status: txn.status,
          gross_value_paise: Number(txn.gross_value_paise),
          total_deductions_paise: Number(txn.total_deductions_paise),
          total_bonuses_paise: Number(txn.total_bonuses_paise),
          net_payable_paise: Number(txn.net_payable_paise),
          requires_reacknowledgement: Boolean(txn.requires_reacknowledgement),
        }}
        farmerName={farmer?.full_name ?? "Farmer"}
        policyParams={pv.quality_parameters_json ?? []}
        ratePerQuintalPaise={Number(pv.rate_per_quintal_paise)}
        bags={bags}
        activeWeight={activeWeight}
        activeQuality={activeQuality}
        deductions={activeDeductions}
        acknowledgements={acknowledgements}
        labels={{
          step2Title: t.transactions.step2Title,
          step2Desc: t.transactions.step2Desc,
          step3Title: t.transactions.step3Title,
          step3Desc: t.transactions.step3Desc,
          step4Title: t.transactions.step4Title,
          step4Desc: t.transactions.step4Desc,
          pendingEntry: t.transactions.pendingEntry,
          grossWeightKg: t.transactions.grossWeightKg,
          tareWeightKg: t.transactions.tareWeightKg,
          netWeightKg: t.transactions.netWeightKg,
          acceptedWeightKg: t.transactions.acceptedWeightKg,
          saveWeights: t.transactions.saveWeights,
          saveQuality: t.transactions.saveQuality,
          thresholdPrefix: t.transactions.thresholdPrefix,
          withinLimit: t.transactions.withinLimit,
          aboveLimit: t.transactions.aboveLimit,
          generateCalculation: t.transactions.generateCalculation,
          calculating: t.transactions.calculating,
          grossValue: t.transactions.grossValue,
          deductions: t.transactions.deductions,
          bonuses: t.transactions.bonuses,
          netPayable: t.transactions.netPayable,
          lineItemsTitle: t.transactions.lineItemsTitle,
          ackSectionTitle: t.transactions.ackSectionTitle,
          ackDistinctNotice: t.transactions.ackDistinctNotice,
          ackMethodLabel: t.transactions.ackMethodLabel,
          ackHelperText: t.transactions.ackHelperText,
          ackActionButton: t.transactions.ackActionButton,
          acknowledgedByPrefix: t.transactions.acknowledgedByPrefix,
          finalizeButton: t.transactions.finalizeButton,
          finalizing: t.transactions.finalizing,
          lockedFooterNote: t.transactions.lockedFooterNote,
          reackTitle: t.transactions.reackTitle,
          reackWarning: t.transactions.reackWarning,
          savingLabel: t.common.saving,
          quintalsLabel: t.common.quintals,
          step2Label: t.transactions.step2,
          step3Label: t.transactions.step3,
          step4Label: t.transactions.step4,
          step5Label: t.transactions.step5,
          previousLabel: t.common.previous,
          nextLabel: t.common.next,
          stepLabel: t.common.stepLabel,
          ofLabel: t.common.ofLabel,
          cancelLabel: t.common.cancel,
          commonStatusCol: t.common.statusCol,
          bagLabels: {
            weighedProgress: t.bags.weighedProgress,
            defaultTareLabel: t.bags.defaultTareLabel,
            bagGrossLabel: t.bags.bagGrossLabel,
            bagTareLabel: t.bags.bagTareLabel,
            saveBagWeight: t.bags.saveBagWeight,
            saveTotalFromBags: t.bags.saveTotalFromBags,
            weighAllFirstNotice: t.bags.weighAllFirstNotice,
            notWeighed: t.bags.notWeighed,
            weighedBadge: t.bags.weighedBadge,
            bagWeightsHeading: t.bags.bagWeightsHeading,
            bagCol: t.bags.bagCol,
            codeCol: t.bags.codeCol,
            scanQrButton: t.bags.scanQrButton,
            singleTagPlaceholder: t.bags.singleTagPlaceholder,
            addTagButton: t.bags.addTagButton,
            scannerTitle: t.bags.scannerTitle,
            scannerHint: t.bags.scannerHint,
            cameraError: t.bags.cameraError,
            removeTagLabel: t.bags.removeTagLabel,
          },
          ackMethods: [
            { value: "SIMULATED_OTP", label: t.transactions.ackMethodOtp },
            { value: "QR_ACK", label: t.transactions.ackMethodQr },
            { value: "ASSISTED", label: t.transactions.ackMethodAssisted },
          ],
          statusLabels: t.statuses,
          provenanceLabels: t.provenance,
        }}
      />

      <TransparencyPanels
        transactionId={txn.id}
        settlement={settlement}
        canOperate={canOperate}
        canManage={canManage}
        disputes={disputesRaw.map((d) => ({
          id: d.id,
          dispute_code: d.dispute_code,
          component: d.component,
          disputed_amount_paise: Number(d.disputed_amount_paise),
          status: d.status,
          description: d.description,
          created_at: d.created_at,
          evidenceCount: d.dispute_evidence?.length ?? 0,
        }))}
        payments={paymentsRaw}
        statusLabels={t.statuses}
        labels={{
          settlementCardTitle: t.transparency.settlementCardTitle,
          settlementCardDesc: t.transparency.settlementCardDesc,
          totalCalculated: t.transparency.totalCalculated,
          disputedAmount: t.transparency.disputedAmount,
          undisputedAmount: t.transparency.undisputedAmount,
          approvedSettlement: t.transparency.approvedSettlement,
          completedPaid: t.transparency.completedPaid,
          initiatedPending: t.transparency.initiatedPending,
          remainingPayable: t.transparency.remainingPayable,
          disputesListTitle: t.transparency.disputesListTitle,
          disputesListDesc: t.transparency.disputesListDesc,
          proofSavedCount: t.transparency.proofSavedCount,
          raiseDisputeTitle: t.transparency.raiseDisputeTitle,
          disputeComponent: t.transparency.disputeComponent,
          disputedRupees: t.transparency.disputedRupees,
          disputeReason: t.transparency.disputeReason,
          evidencePhoto: t.transparency.evidencePhoto,
          submitDispute: t.transparency.submitDispute,
          submittingLabel: t.transparency.submitting,
          paymentWarningTitle: t.transparency.paymentWarningTitle,
          paymentWarning: t.transparency.paymentWarning,
          recordPayment: t.transparency.recordPayment,
          amountInr: t.transparency.amountInr,
          paymentMethod: t.transparency.paymentMethod,
          paymentRef: t.transparency.paymentRef,
          formalAdjustmentTitle: t.transparency.formalAdjustmentTitle,
          formalAdjustmentNotice: t.transparency.formalAdjustmentNotice,
          correctedMoistureLabel: t.transparency.correctedMoistureLabel,
          adjustmentReasonLabel: t.transparency.adjustmentReasonLabel,
          applyAdjustmentButton: t.transparency.applyAdjustmentButton,
          adjustmentSaved: t.transparency.adjustmentSaved,
          savingLabel: t.common.saving,
          componentOptions:
            locale === "kn"
              ? [
                  { value: "moisture", label: "ತೇವಾಂಶ ಅಳತೆ" },
                  { value: "weight", label: "ತೂಕ ಅಳತೆ" },
                  { value: "quality", label: "ಗುಣಮಟ್ಟ ಪರಿಶೀಲನೆ" },
                  { value: "deduction", label: "ಕಡಿತ ನಿಯಮ" },
                  { value: "rate", label: "ಖರೀದಿ ದರ" },
                  { value: "payment", label: "ಪಾವತಿ ಬಂದಿಲ್ಲ" },
                ]
              : [
                  { value: "moisture", label: "Moisture Reading" },
                  { value: "weight", label: "Weight Measurement" },
                  { value: "quality", label: "Quality Assessment" },
                  { value: "deduction", label: "Deduction Rule" },
                  { value: "rate", label: "Procurement Rate" },
                  { value: "payment", label: "Payment Not Received" },
                ],
          paymentMethodOptions:
            locale === "kn"
              ? [
                  { value: "bank_transfer", label: "ಬ್ಯಾಂಕ್ ವರ್ಗಾವಣೆ (NEFT/IMPS)" },
                  { value: "upi", label: "UPI" },
                  { value: "govt_fto", label: "ಸರ್ಕಾರಿ ನೇರ ಬ್ಯಾಂಕ್ ವರ್ಗಾವಣೆ" },
                  { value: "cash", label: "ಕೇಂದ್ರದಲ್ಲಿ ನಗದು" },
                ]
              : [
                  { value: "bank_transfer", label: "Bank Transfer (NEFT/IMPS)" },
                  { value: "upi", label: "UPI" },
                  { value: "govt_fto", label: "Government Direct Bank Transfer" },
                  { value: "cash", label: "Cash at Centre" },
                ],
          reviewDialogLabels: {
            reviewButton: t.disputesPage.reviewButton,
            reviewTitle: t.disputesPage.reviewTitle,
            reviewDesc: t.disputesPage.reviewDesc,
            decisionLabel: t.disputesPage.decisionLabel,
            adjustmentAmountLabel: t.disputesPage.adjustmentAmountLabel,
            notesLabel: t.disputesPage.notesLabel,
            saveDecision: t.disputesPage.saveDecision,
            savingLabel: t.common.saving,
            decisions: [
              { value: "under_review", label: t.statuses.under_review },
              { value: "upheld", label: t.statuses.upheld },
              { value: "partially_resolved", label: t.statuses.partially_resolved },
              { value: "rejected", label: t.statuses.rejected },
            ],
          },
          reconcileDialogLabels: {
            reconcileButton: t.transparency.reconcileButton,
            reconcileTitle: t.transparency.reconcileTitle,
            reconcileDesc: t.transparency.reconcileDesc,
            outcomeLabel: t.common.statusCol,
            notesLabel: t.disputesPage.notesLabel,
            saveButton: t.common.save,
            savingLabel: t.common.saving,
            outcomes: [
              { value: "completed", label: t.statuses.completed },
              { value: "failed", label: t.statuses.failed },
              { value: "reversed", label: t.statuses.reversed },
            ],
          },
        }}
      />

      {/* Append-only Event History & Hash Chain Status */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheckIcon className="size-4 text-primary" />
              {t.transactions.activityTitle}
            </CardTitle>
            <StatusBadge
              status={hashCheck.valid ? "verified" : "rejected"}
              label={
                hashCheck.valid
                  ? `${t.transactions.verifiedUnaltered} (${hashCheck.checkedCount}/${rawEvents.length})`
                  : t.transactions.integrityIssue
              }
            />
          </div>
          <CardDescription>{t.transactions.activityDesc}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {!hashCheck.valid && hashCheck.reason ? (
            <Alert variant="destructive">
              <AlertTitle>{t.transactions.integrityIssue}</AlertTitle>
              <AlertDescription>{hashCheck.reason}</AlertDescription>
            </Alert>
          ) : null}

          {rawEvents.map((ev) => (
            <div
              key={ev.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="font-mono">
                  #{ev.sequence_no}
                </Badge>
                <span className="font-medium">{ev.event_type}</span>
                <Badge variant="secondary">
                  {getRoleLabel(t.roles, ev.actor_role)}
                </Badge>
              </div>
              <div className="flex items-center gap-3 font-mono text-[11px] text-muted-foreground">
                <span>{ev.event_hash.slice(0, 12)}…</span>
                <span>{new Date(ev.created_at).toLocaleString("en-IN")}</span>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
