"use client"

import { useActionState, useState } from "react"
import {
  CalculatorIcon,
  CheckCircle2Icon,
  LockIcon,
  ScaleIcon,
  ShieldCheckIcon,
  WheatIcon,
} from "lucide-react"

import {
  acknowledgeTransactionAction,
  finalizeTransactionAction,
  generateCalculationAction,
  recordQualityAction,
  recordWeightAction,
  type TransactionActionState,
} from "@/app/actions/transactions"
import {
  ProvenanceBadge,
  type ProvenanceType,
} from "@/components/shared/provenance-badge"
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
import { formatINR } from "@/lib/engine/money"
import type { QualityParameterDefinition } from "@/lib/engine/policy-calculator"
import { formatWeightDisplay } from "@/lib/engine/weight"
import type { Locale } from "@/lib/i18n/types"

const ACK_METHODS = [
  { value: "SIMULATED_OTP", label: "Simulated Farmer OTP [Prototype]" },
  { value: "QR_ACK", label: "QR Screen Confirmation [Prototype]" },
  { value: "ASSISTED", label: "Assisted Centre Verification [Prototype]" },
]

export function TransactionWorkflow({
  locale,
  canOperate,
  transaction,
  farmerName,
  policyParams,
  ratePerQuintalPaise,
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
    grossWeightKg: string
    tareWeightKg: string
    netWeightKg: string
    acceptedWeightKg: string
    saveWeights: string
    saveQuality: string
    generateCalculation: string
    grossValue: string
    deductions: string
    bonuses: string
    netPayable: string
    ackSectionTitle: string
    ackDistinctNotice: string
    ackActionButton: string
    finalizeButton: string
    reackWarning: string
    provenanceLabels: Record<ProvenanceType, string>
  }
}) {
  const isLocked =
    transaction.status === "finalized" || transaction.status === "disputed"
  const editable = canOperate && !isLocked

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
  >(recordWeightAction, undefined)

  const [qualityState, qualityAction, qualityPending] = useActionState<
    TransactionActionState | undefined,
    FormData
  >(recordQualityAction, undefined)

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

  return (
    <div className="flex flex-col gap-6">
      {transaction.requires_reacknowledgement ? (
        <Alert variant="destructive">
          <AlertTitle>Re-Acknowledgement Required</AlertTitle>
          <AlertDescription>{labels.reackWarning}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Step 2: Weighing */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <ScaleIcon className="size-4 text-primary" />
                Step 2 · Weighing
              </CardTitle>
              {activeWeight ? (
                <ProvenanceBadge
                  provenance={activeWeight.provenance}
                  label={labels.provenanceLabels[activeWeight.provenance]}
                />
              ) : (
                <Badge variant="outline">Pending Entry</Badge>
              )}
            </div>
            <CardDescription>
              Gross, Tare, Net, and Accepted weight in kilograms. Manual entries
              are explicitly labeled as OPERATOR data.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            {weightState?.error ? (
              <Alert variant="destructive">
                <AlertDescription>{weightState.error}</AlertDescription>
              </Alert>
            ) : null}

            {editable ? (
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
                        placeholder="e.g. 10200"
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
                        placeholder="e.g. 200"
                        required
                      />
                    </Field>
                  </div>
                </FieldGroup>

                {previewNetKg !== null ? (
                  <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2 text-xs">
                    <span className="text-muted-foreground">
                      {labels.netWeightKg} (Wₙ = W_g − W_t)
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
                      Saving...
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
                No weights recorded yet.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Step 3: Quality Assessment */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <WheatIcon className="size-4 text-primary" />
                Step 3 · Quality Assessment
              </CardTitle>
              {activeQuality[0] ? (
                <ProvenanceBadge
                  provenance={activeQuality[0].provenance}
                  label={labels.provenanceLabels[activeQuality[0].provenance]}
                />
              ) : (
                <Badge variant="outline">Policy Parameters</Badge>
              )}
            </div>
            <CardDescription>
              Crop-specific parameters from the pinned policy version.
            </CardDescription>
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
                            Threshold: ≤ {param.thresholdValue}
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
                      Saving...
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
                          Threshold: {q.threshold_value}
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
                          {aboveThreshold ? "Above Limit" : "Within Limit"}
                        </Badge>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No quality readings recorded yet.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Step 4: Transparent Calculation Breakdown */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalculatorIcon className="size-4 text-primary" />
                Step 4 · Transparent Financial Calculation
              </CardTitle>
              <CardDescription>
                Deterministic integer-paise calculation from the pinned policy
                version (rate: {formatINR(ratePerQuintalPaise)}/qtl). Operators
                cannot add arbitrary unexplained deductions.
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
                      Calculating...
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
                Itemized Policy Line Items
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
      </Card>

      {/* Step 5: Farmer Acknowledgement & Finalization */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <CheckCircle2Icon className="size-4 text-primary" />
              {labels.ackSectionTitle}
            </CardTitle>
            <Badge variant="outline">Simulated Prototype Verification</Badge>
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
                    Acknowledged by {ack.acknowledged_by_label}
                  </AlertTitle>
                  <AlertDescription>
                    Method: {ack.method} ·{" "}
                    {new Date(ack.acknowledged_at).toLocaleString("en-IN")}{" "}
                    {ack.is_simulated ? "· [Simulated Prototype Action]" : ""}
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
                  value={`${farmerName} (Simulated OTP)`}
                />

                <FieldGroup>
                  <Field>
                    <FieldLabel>Acknowledgement Method</FieldLabel>
                    <Select
                      items={ACK_METHODS}
                      value={ackMethod}
                      onValueChange={(v) => v && setAckMethod(v)}
                    >
                      <SelectTrigger className="w-full sm:max-w-sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {ACK_METHODS.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    <FieldDescription>
                      Prototype feature: records an immutable acknowledgement
                      event without real SMS dispatch.
                    </FieldDescription>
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
                        Recording...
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
                      Finalizing...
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

        {isLocked ? (
          <CardFooter className="text-xs text-muted-foreground">
            <StatusBadge status={transaction.status} label={transaction.status} />
            <span className="ml-2">
              Record locked against silent overwrites. Corrections require a
              formal manager adjustment event.
            </span>
          </CardFooter>
        ) : null}
      </Card>
    </div>
  )
}
