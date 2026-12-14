"use client"

import { useActionState, useState } from "react"
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CalculatorIcon,
  CheckCircle2Icon,
  LockIcon,
  PlusIcon,
  ScaleIcon,
  ShieldCheckIcon,
  Trash2Icon,
  WheatIcon,
} from "lucide-react"

import {
  acknowledgeTransactionAction,
  addTransactionBagAction,
  commitBagWeightsAction,
  finalizeTransactionAction,
  generateCalculationAction,
  recordBagWeightAction,
  recordQualityAction,
  recordWeightAction,
  removeTransactionBagAction,
  type TransactionActionState,
} from "@/app/actions/transactions"
import {
  ProvenanceBadge,
  type ProvenanceType,
} from "@/components/shared/provenance-badge"
import { QrScannerDialog } from "@/components/shared/qr-scanner-dialog"
import { StatusBadge } from "@/components/shared/status-badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { aggregateBagWeights, normalizeBagCode } from "@/lib/engine/bags"
import { formatINR } from "@/lib/engine/money"
import type { QualityParameterDefinition } from "@/lib/engine/policy-calculator"
import { formatWeightDisplay } from "@/lib/engine/weight"
import type { Locale } from "@/lib/i18n/types"

export function TransactionWorkflow({
  locale,
  canOperate,
  transaction,
  farmerName,
  policyParams,
  ratePerQuintalPaise,
  bags,
  activeWeight,
  activeQuality,
  deductions,
  acknowledgements,
  labels,
}: {
  locale: Locale
  canOperate: boolean
  transaction: {
    id: string
    status: string
    gross_value_paise: number
    total_deductions_paise: number
    total_bonuses_paise: number
    net_payable_paise: number
    requires_reacknowledgement: boolean
  }
  farmerName: string
  policyParams: QualityParameterDefinition[]
  ratePerQuintalPaise: number
  bags: Array<{
    id: string
    bag_code: string
    sequence_no: number
    gross_kg: number | null
    tare_kg: number
    net_kg: number | null
    weighed_at: string | null
  }>
  activeWeight: {
    gross_kg: number
    tare_kg: number
    net_kg: number
    accepted_kg: number
    provenance: ProvenanceType
  } | null
  activeQuality: Array<{
    parameter_code: string
    parameter_name_en: string
    parameter_name_kn: string
    measured_value: number
    unit: string
    threshold_value: number
    provenance: ProvenanceType
  }>
  deductions: Array<{
    id: string
    rule_code: string
    entry_kind: string
    label_en: string
    label_kn: string
    reason_en: string
    reason_kn: string
    amount_paise: number
    calculation_basis: string
  }>
  acknowledgements: Array<{
    id: string
    method: string
    acknowledged_by_label: string
    is_simulated: boolean
    acknowledged_at: string
  }>
  labels: {
    step2Title: string
    step2Desc: string
    step3Title: string
    step3Desc: string
    step4Title: string
    step4Desc: string
    pendingEntry: string
    grossWeightKg: string
    tareWeightKg: string
    netWeightKg: string
    acceptedWeightKg: string
    saveWeights: string
    saveQuality: string
    thresholdPrefix: string
    withinLimit: string
    aboveLimit: string
    generateCalculation: string
    calculating: string
    grossValue: string
    deductions: string
    bonuses: string
    netPayable: string
    lineItemsTitle: string
    ackSectionTitle: string
    ackDistinctNotice: string
    ackMethodLabel: string
    ackHelperText: string
    ackActionButton: string
    acknowledgedByPrefix: string
    finalizeButton: string
    finalizing: string
    lockedFooterNote: string
    reackTitle: string
    reackWarning: string
    savingLabel: string
    quintalsLabel: string
    step2Label: string
    step3Label: string
    step4Label: string
    step5Label: string
    previousLabel: string
    nextLabel: string
    stepLabel: string
    ofLabel: string
    cancelLabel: string
    commonStatusCol: string
    bagLabels: {
      weighedProgress: string
      defaultTareLabel: string
      bagGrossLabel: string
      bagTareLabel: string
      saveBagWeight: string
      saveTotalFromBags: string
      weighAllFirstNotice: string
      notWeighed: string
      weighedBadge: string
      bagWeightsHeading: string
      bagCol: string
      codeCol: string
      scanQrButton: string
      singleTagPlaceholder: string
      addTagButton: string
      scannerTitle: string
      scannerHint: string
      cameraError: string
      removeTagLabel: string
    }
    ackMethods: Array<{ value: string; label: string }>
    statusLabels: Record<string, string>
    provenanceLabels: Record<ProvenanceType, string>
  }
}) {
  const isLocked =
    transaction.status === "finalized" || transaction.status === "disputed"
  const editable = canOperate && !isLocked

  const initialStep =
    transaction.status === "initiated"
      ? 0
      : transaction.status === "weighed"
        ? 1
        : transaction.status === "assessed"
          ? 2
          : 3

  const [activeStep, setActiveStep] = useState<number>(initialStep)
  const [selectedBagId, setSelectedBagId] = useState<string>("")
  const [defaultTare, setDefaultTare] = useState<string>("0.5")
  const [bagGrossInput, setBagGrossInput] = useState<string>("")
  const [bagTareInput, setBagTareInput] = useState<string>("")
  const [addBagInput, setAddBagInput] = useState<string>("")
  const [bagScanNotice, setBagScanNotice] = useState<string | null>(null)
  const [grossInput, setGrossInput] = useState<string>(
    activeWeight ? String(activeWeight.gross_kg) : ""
  )
  const [tareInput, setTareInput] = useState<string>(
    activeWeight ? String(activeWeight.tare_kg) : "0"
  )
  const [ackMethod, setAckMethod] = useState<string>("SIMULATED_OTP")

  const [weightState, weightAction, weightPending] = useActionState<
    TransactionActionState | undefined,
    FormData
  >(async (prev, formData) => {
    const res = await recordWeightAction(prev, formData)
    if (res?.success) setActiveStep(1)
    return res
  }, undefined)

  const [bagWeightState, bagWeightAction, bagWeightPending] = useActionState<
    TransactionActionState | undefined,
    FormData
  >(async (prev, formData) => {
    const res = await recordBagWeightAction(prev, formData)
    if (res?.success) {
      setSelectedBagId("")
      setBagGrossInput("")
      setBagTareInput("")
    }
    return res
  }, undefined)

  const [commitBagsState, commitBagsAction, commitBagsPending] = useActionState<
    TransactionActionState | undefined,
    FormData
  >(async (prev, formData) => {
    const res = await commitBagWeightsAction(prev, formData)
    if (res?.success) setActiveStep(1)
    return res
  }, undefined)

  const [addBagState, addBagAction, addBagPending] = useActionState<
    TransactionActionState | undefined,
    FormData
  >(async (prev, formData) => {
    const res = await addTransactionBagAction(prev, formData)
    if (res?.success) setAddBagInput("")
    return res
  }, undefined)

  const [removeBagState, removeBagAction, removeBagPending] = useActionState<
    TransactionActionState | undefined,
    FormData
  >(removeTransactionBagAction, undefined)

  const [qualityState, qualityAction, qualityPending] = useActionState<
    TransactionActionState | undefined,
    FormData
  >(async (prev, formData) => {
    const res = await recordQualityAction(prev, formData)
    if (res?.success) setActiveStep(2)
    return res
  }, undefined)

  const [calcState, calcAction, calcPending] = useActionState<
    TransactionActionState | undefined,
    FormData
  >(generateCalculationAction, undefined)

  const [ackState, ackAction, ackPending] = useActionState<
    TransactionActionState | undefined,
    FormData
  >(acknowledgeTransactionAction, undefined)

  const [finalState, finalAction, finalPending] = useActionState<
    TransactionActionState | undefined,
    FormData
  >(finalizeTransactionAction, undefined)

  const parsedGross = Number(grossInput)
  const parsedTare = Number(tareInput)
  const previewNetKg =
    Number.isFinite(parsedGross) &&
    Number.isFinite(parsedTare) &&
    parsedGross > parsedTare
      ? parsedGross - parsedTare
      : null

  const weightFormatted = activeWeight
    ? formatWeightDisplay(Number(activeWeight.net_kg))
    : null

  const hasBags = bags.length > 0
  const bagSummary = aggregateBagWeights(bags)
  const selectedBag =
    bags.find((b) => b.id === selectedBagId) ??
    bags.find((b) => b.gross_kg === null) ??
    bags[0] ??
    null

  function selectBagForWeighing(bag: (typeof bags)[number]) {
    setSelectedBagId(bag.id)
    setBagGrossInput(bag.gross_kg !== null ? String(bag.gross_kg) : "")
    setBagTareInput(
      bag.tare_kg > 0 ? String(bag.tare_kg) : defaultTare || "0"
    )
    setBagScanNotice(null)
  }

  function handleCameraScanInWeight(decoded: string) {
    const code = normalizeBagCode(decoded)
    if (!code) return
    const matched = bags.find((b) => b.bag_code === code)
    if (matched) {
      selectBagForWeighing(matched)
    } else {
      setAddBagInput(code)
      setBagScanNotice(code)
    }
  }

  const hasWeight = Boolean(activeWeight)
  const hasQuality = activeQuality.length > 0
  const hasCalculation =
    Number(transaction.net_payable_paise) > 0 ||
    ["calculated", "acknowledged", "finalized", "disputed"].includes(
      transaction.status
    )

  const stepDone = [hasWeight, hasQuality, hasCalculation, isLocked]
  const stepTitles = [
    labels.step2Label,
    labels.step3Label,
    labels.step4Label,
    labels.step5Label,
  ]

  const canGoNext =
    (activeStep === 0 && hasWeight) ||
    (activeStep === 1 && hasQuality) ||
    (activeStep === 2 && hasCalculation)

  return (
    <div className="flex flex-col gap-4">
      {transaction.requires_reacknowledgement ? (
        <Alert variant="destructive">
          <AlertTitle>{labels.reackTitle}</AlertTitle>
          <AlertDescription>{labels.reackWarning}</AlertDescription>
        </Alert>
      ) : null}

      {/* Step selector bar */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stepTitles.map((title, idx) => {
          const isCurrent = idx === activeStep
          const done = stepDone[idx]
          const stepLockedUntilWeighed =
            idx > 0 && !hasWeight && !isLocked
          return (
            <button
              key={title}
              type="button"
              disabled={stepLockedUntilWeighed}
              onClick={() => {
                if (!stepLockedUntilWeighed) setActiveStep(idx)
              }}
              className={
                isCurrent
                  ? "flex items-center gap-2 rounded-lg border-2 border-primary bg-primary/10 px-3 py-2.5 text-left text-xs font-semibold text-primary transition-colors"
                  : done
                    ? "flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/5 px-3 py-2.5 text-left text-xs font-medium text-foreground transition-colors"
                    : "flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-xs text-muted-foreground transition-colors disabled:cursor-not-allowed disabled:opacity-50"
              }
            >
              {done ? (
                <CheckCircle2Icon className="size-3.5 shrink-0 text-primary" />
              ) : (
                <span className="flex size-4 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold">
                  {idx + 1}
                </span>
              )}
              <span className="truncate">{title}</span>
            </button>
          )
        })}
      </div>

      {/* Step 1 Panel: Weighing */}
      {activeStep === 0 ? (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <ScaleIcon className="size-4 text-primary" />
                {labels.step2Title}
              </CardTitle>
              <div className="flex items-center gap-2">
                {activeWeight ? (
                  <ProvenanceBadge
                    provenance={activeWeight.provenance}
                    label={labels.provenanceLabels[activeWeight.provenance]}
                  />
                ) : (
                  <Badge variant="outline">{labels.pendingEntry}</Badge>
                )}
                <Badge variant="outline" className="font-mono text-xs">
                  {labels.stepLabel} 1 {labels.ofLabel} 4
                </Badge>
              </div>
            </div>
            <CardDescription>{labels.step2Desc}</CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-5">
            {weightState?.error ||
            bagWeightState?.error ||
            commitBagsState?.error ||
            addBagState?.error ||
            removeBagState?.error ? (
              <Alert variant="destructive">
                <AlertDescription>
                  {weightState?.error ??
                    bagWeightState?.error ??
                    commitBagsState?.error ??
                    addBagState?.error ??
                    removeBagState?.error}
                </AlertDescription>
              </Alert>
            ) : null}

            {hasBags ? (
              <div className="flex flex-col gap-5">
                {/* Bag Progress & Running Sum */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/30 p-3">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={bagSummary.allWeighed ? "default" : "secondary"}
                      className="font-mono"
                    >
                      {bagSummary.weighedCount} / {bagSummary.totalBags}{" "}
                      {labels.bagLabels.weighedProgress}
                    </Badge>
                    {!bagSummary.allWeighed ? (
                      <span className="text-xs text-muted-foreground">
                        {labels.bagLabels.weighAllFirstNotice}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-4 font-mono text-xs tabular-nums">
                    <span>
                      {labels.grossWeightKg}:{" "}
                      <strong>
                        {formatWeightDisplay(bagSummary.grossKg).kgText}
                      </strong>
                    </span>
                    <span>
                      {labels.tareWeightKg}:{" "}
                      <strong>
                        {formatWeightDisplay(bagSummary.tareKg).kgText}
                      </strong>
                    </span>
                    <span className="text-primary">
                      {labels.netWeightKg}:{" "}
                      <strong>
                        {formatWeightDisplay(bagSummary.netKg).kgText}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* Per-bag Weighing Entry */}
                {editable && selectedBag ? (
                  <div className="flex flex-col gap-4 rounded-lg border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="font-mono">
                          #{selectedBag.sequence_no}
                        </Badge>
                        <span className="font-mono text-sm font-semibold">
                          {selectedBag.bag_code}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1.5">
                          <label
                            htmlFor="defaultTareInput"
                            className="text-xs text-muted-foreground"
                          >
                            {labels.bagLabels.defaultTareLabel}
                          </label>
                          <Input
                            id="defaultTareInput"
                            type="number"
                            step="0.01"
                            min="0"
                            value={defaultTare}
                            onChange={(e) => setDefaultTare(e.target.value)}
                            className="h-8 w-20 font-mono text-xs"
                          />
                        </div>
                        <QrScannerDialog
                          triggerLabel={labels.bagLabels.scanQrButton}
                          title={labels.bagLabels.scannerTitle}
                          hint={labels.bagLabels.scannerHint}
                          cameraErrorLabel={labels.bagLabels.cameraError}
                          closeLabel={labels.cancelLabel}
                          onScanned={handleCameraScanInWeight}
                        />
                      </div>
                    </div>

                    {bagScanNotice ? (
                      <Alert>
                        <AlertDescription className="font-mono text-xs">
                          {bagScanNotice}
                        </AlertDescription>
                      </Alert>
                    ) : null}

                    <form
                      action={bagWeightAction}
                      className="grid items-end gap-3 sm:grid-cols-3"
                    >
                      <input
                        type="hidden"
                        name="transactionId"
                        value={transaction.id}
                      />
                      <input
                        type="hidden"
                        name="bagId"
                        value={selectedBag.id}
                      />
                      <Field>
                        <FieldLabel htmlFor="bagGrossInput">
                          {labels.bagLabels.bagGrossLabel}
                        </FieldLabel>
                        <Input
                          id="bagGrossInput"
                          name="grossKg"
                          type="number"
                          step="0.001"
                          min="0.001"
                          value={bagGrossInput}
                          onChange={(e) => setBagGrossInput(e.target.value)}
                          placeholder="50.5"
                          required
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="bagTareInput">
                          {labels.bagLabels.bagTareLabel}
                        </FieldLabel>
                        <Input
                          id="bagTareInput"
                          name="tareKg"
                          type="number"
                          step="0.001"
                          min="0"
                          value={
                            bagTareInput ||
                            (selectedBag.tare_kg > 0
                              ? String(selectedBag.tare_kg)
                              : defaultTare)
                          }
                          onChange={(e) => setBagTareInput(e.target.value)}
                          required
                        />
                      </Field>
                      <Button type="submit" disabled={bagWeightPending}>
                        {bagWeightPending ? (
                          <>
                            <Spinner data-icon="inline-start" />
                            {labels.savingLabel}
                          </>
                        ) : (
                          labels.bagLabels.saveBagWeight
                        )}
                      </Button>
                    </form>
                  </div>
                ) : null}

                {/* Tagged Bags Table */}
                <div className="rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{labels.bagLabels.bagCol}</TableHead>
                        <TableHead>{labels.bagLabels.codeCol}</TableHead>
                        <TableHead className="text-right">
                          {labels.bagLabels.bagGrossLabel}
                        </TableHead>
                        <TableHead className="text-right">
                          {labels.bagLabels.bagTareLabel}
                        </TableHead>
                        <TableHead className="text-right">
                          {labels.netWeightKg}
                        </TableHead>
                        <TableHead>{labels.commonStatusCol}</TableHead>
                        {editable ? <TableHead className="text-right" /> : null}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {bags.map((bag) => {
                        const isSelected = selectedBag?.id === bag.id
                        const weighed = bag.gross_kg !== null
                        return (
                          <TableRow
                            key={bag.id}
                            onClick={() => {
                              if (editable) selectBagForWeighing(bag)
                            }}
                            className={
                              editable
                                ? isSelected
                                  ? "cursor-pointer bg-primary/5"
                                  : "cursor-pointer hover:bg-muted/40"
                                : undefined
                            }
                          >
                            <TableCell className="font-mono text-xs">
                              #{bag.sequence_no}
                            </TableCell>
                            <TableCell className="font-mono text-xs font-medium">
                              {bag.bag_code}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs tabular-nums">
                              {bag.gross_kg !== null
                                ? `${Number(bag.gross_kg)}`
                                : "—"}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs tabular-nums">
                              {weighed ? `${Number(bag.tare_kg)}` : "—"}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                              {bag.net_kg !== null
                                ? `${Number(bag.net_kg)}`
                                : "—"}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={weighed ? "default" : "outline"}
                                className="text-[11px]"
                              >
                                {weighed
                                  ? labels.bagLabels.weighedBadge
                                  : labels.bagLabels.notWeighed}
                              </Badge>
                            </TableCell>
                            {editable ? (
                              <TableCell
                                className="text-right"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {bags.length > 1 ? (
                                  <form action={removeBagAction}>
                                    <input
                                      type="hidden"
                                      name="transactionId"
                                      value={transaction.id}
                                    />
                                    <input
                                      type="hidden"
                                      name="bagId"
                                      value={bag.id}
                                    />
                                    <Button
                                      type="submit"
                                      variant="ghost"
                                      size="icon-xs"
                                      disabled={removeBagPending}
                                      aria-label={
                                        labels.bagLabels.removeTagLabel
                                      }
                                    >
                                      <Trash2Icon />
                                    </Button>
                                  </form>
                                ) : null}
                              </TableCell>
                            ) : null}
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* Add Extra Missed Bag + Commit Final Lot Weight */}
                {editable ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <form
                      action={addBagAction}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="hidden"
                        name="transactionId"
                        value={transaction.id}
                      />
                      <Input
                        name="bagCode"
                        value={addBagInput}
                        onChange={(e) => setAddBagInput(e.target.value)}
                        placeholder={labels.bagLabels.singleTagPlaceholder}
                        className="h-8 w-44 font-mono text-xs"
                        required
                      />
                      <Button
                        type="submit"
                        size="xs"
                        variant="outline"
                        disabled={addBagPending}
                      >
                        <PlusIcon data-icon="inline-start" />
                        {labels.bagLabels.addTagButton}
                      </Button>
                    </form>

                    <form action={commitBagsAction}>
                      <input
                        type="hidden"
                        name="transactionId"
                        value={transaction.id}
                      />
                      <Button
                        type="submit"
                        disabled={!bagSummary.allWeighed || commitBagsPending}
                      >
                        {commitBagsPending ? (
                          <>
                            <Spinner data-icon="inline-start" />
                            {labels.savingLabel}
                          </>
                        ) : (
                          <>
                            {labels.bagLabels.saveTotalFromBags}
                            <ArrowRightIcon data-icon="inline-end" />
                          </>
                        )}
                      </Button>
                    </form>
                  </div>
                ) : null}
              </div>
            ) : editable ? (
              <form action={weightAction} className="flex flex-col gap-4">
                <input
                  type="hidden"
                  name="transactionId"
                  value={transaction.id}
                />
                <FieldGroup>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field>
                      <FieldLabel htmlFor="grossKg">
                        {labels.grossWeightKg}
                      </FieldLabel>
                      <Input
                        id="grossKg"
                        name="grossKg"
                        type="number"
                        step="0.001"
                        min="0.001"
                        value={grossInput}
                        onChange={(e) => setGrossInput(e.target.value)}
                        placeholder="10200"
                        required
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="tareKg">
                        {labels.tareWeightKg}
                      </FieldLabel>
                      <Input
                        id="tareKg"
                        name="tareKg"
                        type="number"
                        step="0.001"
                        min="0"
                        value={tareInput}
                        onChange={(e) => setTareInput(e.target.value)}
                        placeholder="200"
                        required
                      />
                    </Field>
                  </div>
                </FieldGroup>

                {previewNetKg !== null ? (
                  <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2 text-xs">
                    <span className="text-muted-foreground">
                      {labels.netWeightKg}
                    </span>
                    <span className="font-mono font-medium">
                      {formatWeightDisplay(previewNetKg).kgText} (
                      {formatWeightDisplay(previewNetKg).quintalsText})
                    </span>
                  </div>
                ) : null}

                <Button type="submit" size="sm" disabled={weightPending}>
                  {weightPending ? (
                    <>
                      <Spinner data-icon="inline-start" />
                      {labels.savingLabel}
                    </>
                  ) : (
                    labels.saveWeights
                  )}
                </Button>
              </form>
            ) : activeWeight ? (
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg border p-3">
                  <div className="text-xs text-muted-foreground">
                    {labels.grossWeightKg}
                  </div>
                  <div className="font-mono font-medium tabular-nums">
                    {formatWeightDisplay(Number(activeWeight.gross_kg)).kgText}
                  </div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-xs text-muted-foreground">
                    {labels.tareWeightKg}
                  </div>
                  <div className="font-mono font-medium tabular-nums">
                    {formatWeightDisplay(Number(activeWeight.tare_kg)).kgText}
                  </div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-xs text-muted-foreground">
                    {labels.netWeightKg}
                  </div>
                  <div className="font-mono font-semibold tabular-nums">
                    {weightFormatted?.kgText} ({weightFormatted?.quintalsText})
                  </div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-xs text-muted-foreground">
                    {labels.acceptedWeightKg}
                  </div>
                  <div className="font-mono font-semibold tabular-nums">
                    {
                      formatWeightDisplay(Number(activeWeight.accepted_kg))
                        .kgText
                    }
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                {labels.pendingEntry}
              </p>
            )}
          </CardContent>

          <CardFooter className="justify-between gap-2">
            <Button type="button" variant="outline" disabled>
              <ArrowLeftIcon data-icon="inline-start" />
              {labels.previousLabel}
            </Button>
            <Button
              type="button"
              disabled={!canGoNext}
              onClick={() => setActiveStep(1)}
            >
              {labels.nextLabel}
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </CardFooter>
        </Card>
      ) : null}

      {/* Step 2 Panel: Quality Assessment */}
      {activeStep === 1 ? (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <WheatIcon className="size-4 text-primary" />
                {labels.step3Title}
              </CardTitle>
              <div className="flex items-center gap-2">
                {activeQuality[0] ? (
                  <ProvenanceBadge
                    provenance={activeQuality[0].provenance}
                    label={labels.provenanceLabels[activeQuality[0].provenance]}
                  />
                ) : (
                  <Badge variant="outline">{labels.pendingEntry}</Badge>
                )}
                <Badge variant="outline" className="font-mono text-xs">
                  {labels.stepLabel} 2 {labels.ofLabel} 4
                </Badge>
              </div>
            </div>
            <CardDescription>{labels.step3Desc}</CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            {qualityState?.error ? (
              <Alert variant="destructive">
                <AlertDescription>{qualityState.error}</AlertDescription>
              </Alert>
            ) : null}

            {editable ? (
              <form action={qualityAction} className="flex flex-col gap-4">
                <input
                  type="hidden"
                  name="transactionId"
                  value={transaction.id}
                />
                <FieldGroup>
                  {policyParams.map((param) => {
                    const existing = activeQuality.find(
                      (q) => q.parameter_code === param.code
                    )
                    return (
                      <Field key={param.code}>
                        <div className="flex items-center justify-between gap-2">
                          <FieldLabel htmlFor={`param-${param.code}`}>
                            {locale === "kn" ? param.nameKn : param.nameEn} (
                            {param.unit})
                          </FieldLabel>
                          <span className="font-mono text-xs text-muted-foreground">
                            {labels.thresholdPrefix}: ≤ {param.thresholdValue}
                            {param.unit}
                          </span>
                        </div>
                        <Input
                          id={`param-${param.code}`}
                          name={`param_${param.code}`}
                          type="number"
                          step="0.01"
                          min="0"
                          defaultValue={
                            existing
                              ? String(existing.measured_value)
                              : String(param.thresholdValue)
                          }
                          required={param.required}
                        />
                      </Field>
                    )
                  })}
                </FieldGroup>

                <Button type="submit" size="sm" disabled={qualityPending}>
                  {qualityPending ? (
                    <>
                      <Spinner data-icon="inline-start" />
                      {labels.savingLabel}
                    </>
                  ) : (
                    labels.saveQuality
                  )}
                </Button>
              </form>
            ) : activeQuality.length > 0 ? (
              <div className="flex flex-col gap-2">
                {activeQuality.map((q) => {
                  const aboveThreshold =
                    Number(q.measured_value) > Number(q.threshold_value)
                  return (
                    <div
                      key={q.parameter_code}
                      className="flex items-center justify-between rounded-lg border p-3 text-sm"
                    >
                      <div className="flex flex-col">
                        <span className="font-medium">
                          {locale === "kn"
                            ? q.parameter_name_kn
                            : q.parameter_name_en}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {labels.thresholdPrefix}: {q.threshold_value}
                          {q.unit}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold tabular-nums">
                          {q.measured_value}
                          {q.unit}
                        </span>
                        <Badge
                          variant={aboveThreshold ? "destructive" : "secondary"}
                        >
                          {aboveThreshold ? labels.aboveLimit : labels.withinLimit}
                        </Badge>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                {labels.pendingEntry}
              </p>
            )}
          </CardContent>

          <CardFooter className="justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setActiveStep(0)}
            >
              <ArrowLeftIcon data-icon="inline-start" />
              {labels.previousLabel}
            </Button>
            <Button
              type="button"
              disabled={!canGoNext}
              onClick={() => setActiveStep(2)}
            >
              {labels.nextLabel}
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </CardFooter>
        </Card>
      ) : null}

      {/* Step 3 Panel: Transparent Calculation Breakdown */}
      {activeStep === 2 ? (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <CalculatorIcon className="size-4 text-primary" />
                    {labels.step4Title}
                  </CardTitle>
                  <Badge variant="outline" className="font-mono text-xs">
                    {labels.stepLabel} 3 {labels.ofLabel} 4
                  </Badge>
                </div>
                <CardDescription>
                  {labels.step4Desc} ({formatINR(ratePerQuintalPaise)}/
                  {labels.quintalsLabel})
                </CardDescription>
              </div>
            {editable ? (
              <form action={calcAction}>
                <input
                  type="hidden"
                  name="transactionId"
                  value={transaction.id}
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={calcPending || !activeWeight}
                >
                  {calcPending ? (
                    <>
                      <Spinner data-icon="inline-start" />
                      {labels.calculating}
                    </>
                  ) : (
                    labels.generateCalculation
                  )}
                </Button>
              </form>
            ) : null}
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {calcState?.error ? (
            <Alert variant="destructive">
              <AlertDescription>{calcState.error}</AlertDescription>
            </Alert>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">
                {labels.grossValue}
              </div>
              <div className="text-lg font-semibold tabular-nums">
                {formatINR(Number(transaction.gross_value_paise))}
              </div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">
                {labels.deductions}
              </div>
              <div className="text-lg font-semibold text-destructive tabular-nums">
                −{formatINR(Number(transaction.total_deductions_paise))}
              </div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-xs text-muted-foreground">
                {labels.bonuses}
              </div>
              <div className="text-lg font-semibold text-primary tabular-nums">
                +{formatINR(Number(transaction.total_bonuses_paise))}
              </div>
            </div>
            <div className="rounded-lg border bg-muted/40 p-3">
              <div className="text-xs font-medium text-muted-foreground">
                {labels.netPayable}
              </div>
              <div className="text-xl font-bold tabular-nums">
                {formatINR(Number(transaction.net_payable_paise))}
              </div>
            </div>
          </div>

          {deductions.length > 0 ? (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {labels.lineItemsTitle}
              </span>
              {deductions.map((line) => (
                <div
                  key={line.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                >
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">
                        {locale === "kn" ? line.label_kn : line.label_en}
                      </span>
                      <Badge variant="outline" className="font-mono text-[11px]">
                        {line.rule_code}
                      </Badge>
                    </div>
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
            </div>
          ) : null}
        </CardContent>

        <CardFooter className="justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setActiveStep(1)}
          >
            <ArrowLeftIcon data-icon="inline-start" />
            {labels.previousLabel}
          </Button>
          <Button
            type="button"
            disabled={!canGoNext}
            onClick={() => setActiveStep(3)}
          >
            {labels.nextLabel}
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </CardFooter>
      </Card>
      ) : null}

      {/* Step 4 Panel: Farmer Review & Completion */}
      {activeStep === 3 ? (
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <CheckCircle2Icon className="size-4 text-primary" />
              {labels.ackSectionTitle}
            </CardTitle>
            <Badge variant="outline" className="font-mono text-xs">
              {labels.stepLabel} 4 {labels.ofLabel} 4
            </Badge>
          </div>
          <CardDescription>{labels.ackDistinctNotice}</CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {ackState?.error ? (
            <Alert variant="destructive">
              <AlertDescription>{ackState.error}</AlertDescription>
            </Alert>
          ) : null}
          {finalState?.error ? (
            <Alert variant="destructive">
              <AlertDescription>{finalState.error}</AlertDescription>
            </Alert>
          ) : null}

          {acknowledgements.length > 0 ? (
            <div className="flex flex-col gap-2">
              {acknowledgements.map((ack) => (
                <Alert key={ack.id}>
                  <ShieldCheckIcon />
                  <AlertTitle>
                    {labels.acknowledgedByPrefix} {ack.acknowledged_by_label}
                  </AlertTitle>
                  <AlertDescription>
                    {ack.method} ·{" "}
                    {new Date(ack.acknowledged_at).toLocaleString("en-IN")}
                  </AlertDescription>
                </Alert>
              ))}
            </div>
          ) : null}

          {editable &&
          ["calculated", "acknowledged"].includes(transaction.status) ? (
            <div className="flex flex-col gap-4">
              <form action={ackAction} className="flex flex-col gap-3">
                <input
                  type="hidden"
                  name="transactionId"
                  value={transaction.id}
                />
                <input type="hidden" name="method" value={ackMethod} />
                <input
                  type="hidden"
                  name="acknowledgedByLabel"
                  value={farmerName}
                />

                <FieldGroup>
                  <Field>
                    <FieldLabel>{labels.ackMethodLabel}</FieldLabel>
                    <Select
                      items={labels.ackMethods}
                      value={ackMethod}
                      onValueChange={(v) => v && setAckMethod(v)}
                    >
                      <SelectTrigger className="w-full sm:max-w-sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {labels.ackMethods.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    <FieldDescription>{labels.ackHelperText}</FieldDescription>
                  </Field>
                </FieldGroup>

                <div className="flex flex-wrap gap-3">
                  <Button
                    type="submit"
                    variant="outline"
                    disabled={ackPending}
                  >
                    {ackPending ? (
                      <>
                        <Spinner data-icon="inline-start" />
                        {labels.savingLabel}
                      </>
                    ) : (
                      labels.ackActionButton
                    )}
                  </Button>
                </div>
              </form>

              <Separator />

              <form action={finalAction} className="flex items-center gap-3">
                <input
                  type="hidden"
                  name="transactionId"
                  value={transaction.id}
                />
                <Button type="submit" disabled={finalPending}>
                  {finalPending ? (
                    <>
                      <Spinner data-icon="inline-start" />
                      {labels.finalizing}
                    </>
                  ) : (
                    <>
                      <LockIcon data-icon="inline-start" />
                      {labels.finalizeButton}
                    </>
                  )}
                </Button>
              </form>
            </div>
          ) : null}
        </CardContent>

        <CardFooter className="flex-wrap justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setActiveStep(2)}
          >
            <ArrowLeftIcon data-icon="inline-start" />
            {labels.previousLabel}
          </Button>
          {isLocked ? (
            <div className="flex items-center text-xs text-muted-foreground">
              <StatusBadge
                status={transaction.status}
                label={
                  labels.statusLabels[transaction.status] ?? transaction.status
                }
              />
              <span className="ml-2">{labels.lockedFooterNote}</span>
            </div>
          ) : (
            <Button type="button" disabled>
              {labels.nextLabel}
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          )}
        </CardFooter>
      </Card>
      ) : null}
    </div>
  )
}
