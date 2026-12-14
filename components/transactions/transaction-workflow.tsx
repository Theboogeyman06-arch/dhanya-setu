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
    ackMethods: Array<{ value: string; label: string }>
    statusLabels: Record<string, string>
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
          <AlertTitle>{labels.reackTitle}</AlertTitle>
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
                {labels.step2Title}
              </CardTitle>
              {activeWeight ? (
                <ProvenanceBadge
                  provenance={activeWeight.provenance}
                  label={labels.provenanceLabels[activeWeight.provenance]}
                />
              ) : (
                <Badge variant="outline">{labels.pendingEntry}</Badge>
              )}
            </div>
            <CardDescription>{labels.step2Desc}</CardDescription>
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
        </Card>

        {/* Step 3: Quality Assessment */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <WheatIcon className="size-4 text-primary" />
                {labels.step3Title}
              </CardTitle>
              {activeQuality[0] ? (
                <ProvenanceBadge
                  provenance={activeQuality[0].provenance}
                  label={labels.provenanceLabels[activeQuality[0].provenance]}
                />
              ) : (
                <Badge variant="outline">{labels.pendingEntry}</Badge>
              )}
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
        </Card>
      </div>

      {/* Step 4: Transparent Calculation Breakdown */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalculatorIcon className="size-4 text-primary" />
                {labels.step4Title}
              </CardTitle>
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
      </Card>

      {/* Step 5: Farmer Acknowledgement & Finalization */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CheckCircle2Icon className="size-4 text-primary" />
            {labels.ackSectionTitle}
          </CardTitle>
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

        {isLocked ? (
          <CardFooter className="text-xs text-muted-foreground">
            <StatusBadge
              status={transaction.status}
              label={
                labels.statusLabels[transaction.status] ?? transaction.status
              }
            />
            <span className="ml-2">{labels.lockedFooterNote}</span>
          </CardFooter>
        ) : null}
      </Card>
    </div>
  )
}
