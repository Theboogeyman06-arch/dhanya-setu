"use client"

import { useActionState, useMemo, useState } from "react"
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  PlusIcon,
  QrCodeIcon,
  XIcon,
} from "lucide-react"

import {
  initiateTransactionAction,
  type TransactionActionState,
} from "@/app/actions/transactions"
import { RegisterFarmerDialog } from "@/components/farmers/register-farmer-dialog"
import { QrScannerDialog } from "@/components/shared/qr-scanner-dialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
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
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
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
import { expandBagCodeRange, normalizeBagCode } from "@/lib/engine/bags"
import { formatINR } from "@/lib/engine/money"
import type { Locale } from "@/lib/i18n/types"

export type FarmerOption = {
  id: string
  farmer_code: string
  full_name: string
  village: string
}

export type CentreOption = {
  id: string
  organization_id: string
  name: string
  name_kn: string | null
  org_name: string
  org_name_kn: string | null
  buyer_category: string
}

export type CropOption = {
  id: string
  code: string
  name_en: string
  name_kn: string
}

export type VarietyOption = {
  id: string
  crop_id: string
  name_en: string
  name_kn: string
}

export type PolicyOption = {
  id: string
  organization_id: string
  crop_id: string
  policy_type: string
  title_en: string
  title_kn: string
  is_demo_sample: boolean
  latest_version_id: string
  latest_version_number: number
  rate_per_quintal_paise: number
  rate_source: string
}

export function NewTransactionForm({
  locale,
  initialFarmers,
  initialFarmerId,
  centres,
  crops,
  varieties,
  policies,
  labels,
}: {
  locale: Locale
  initialFarmers: FarmerOption[]
  initialFarmerId?: string
  centres: CentreOption[]
  crops: CropOption[]
  varieties: VarietyOption[]
  policies: PolicyOption[]
  labels: {
    selectFarmer: string
    registerFarmer: string
    selectCentre: string
    selectCrop: string
    selectVariety: string
    standardVariety: string
    selectPolicy: string
    step1SetupTitle: string
    step1SetupDesc: string
    wizardStepFarmer: string
    wizardStepBags: string
    wizardStepCentreCrop: string
    wizardStepRule: string
    pinnedRulePreview: string
    createAndContinue: string
    initiating: string
    previousLabel: string
    nextLabel: string
    stepLabel: string
    ofLabel: string
    quintalsLabel: string
    noPolicyAlert: string
    closeLabel: string
    bagLabels: {
      gateDesc: string
      scanQrButton: string
      singleTagLabel: string
      singleTagPlaceholder: string
      addTagButton: string
      rollRangeTitle: string
      rollStartLabel: string
      rollCountLabel: string
      addRollButton: string
      taggedCountLabel: string
      atLeastOneBag: string
      duplicateTagError: string
      scannerTitle: string
      scannerHint: string
      cameraError: string
      removeTagLabel: string
    }
  }
}) {
  const [wizardStep, setWizardStep] = useState<number>(0)
  const [farmers, setFarmers] = useState<FarmerOption[]>(initialFarmers)
  const [farmerId, setFarmerId] = useState<string>(
    initialFarmerId && initialFarmers.some((f) => f.id === initialFarmerId)
      ? initialFarmerId
      : (initialFarmers[0]?.id ?? "")
  )
  const [bagCodes, setBagCodes] = useState<string[]>([])
  const [singleBagInput, setSingleBagInput] = useState("")
  const [rollStartInput, setRollStartInput] = useState("BAG-0101")
  const [rollCountInput, setRollCountInput] = useState("5")
  const [bagInputError, setBagInputError] = useState<string | null>(null)
  const [centreId, setCentreId] = useState<string>(centres[0]?.id ?? "")
  const [cropId, setCropId] = useState<string>(crops[0]?.id ?? "")
  const [varietyId, setVarietyId] = useState<string>("")
  const [selectedPolicyVersionId, setSelectedPolicyVersionId] =
    useState<string>("")

  const [state, action, isPending] = useActionState<
    TransactionActionState | undefined,
    FormData
  >(initiateTransactionAction, undefined)

  const selectedCentre = centres.find((c) => c.id === centreId)

  const filteredVarieties = useMemo(
    () => varieties.filter((v) => v.crop_id === cropId),
    [varieties, cropId]
  )

  const filteredPolicies = useMemo(() => {
    const byCrop = policies.filter((p) => p.crop_id === cropId)
    if (!selectedCentre) return byCrop
    const matchingOrg = byCrop.filter(
      (p) => p.organization_id === selectedCentre.organization_id
    )
    return matchingOrg.length > 0 ? matchingOrg : byCrop
  }, [policies, cropId, selectedCentre])

  const effectivePolicyVersionId = useMemo(() => {
    if (
      filteredPolicies.some(
        (p) => p.latest_version_id === selectedPolicyVersionId
      )
    ) {
      return selectedPolicyVersionId
    }
    return filteredPolicies[0]?.latest_version_id ?? ""
  }, [filteredPolicies, selectedPolicyVersionId])

  const activePolicy = filteredPolicies.find(
    (p) => p.latest_version_id === effectivePolicyVersionId
  )

  const farmerItems = farmers.map((f) => ({
    value: f.id,
    label: `${f.full_name} (${f.farmer_code} · ${f.village})`,
  }))

  const centreItems = centres.map((c) => ({
    value: c.id,
    label: `${locale === "kn" && c.name_kn ? c.name_kn : c.name} — ${
      locale === "kn" && c.org_name_kn ? c.org_name_kn : c.org_name
    }`,
  }))

  const cropItems = crops.map((c) => ({
    value: c.id,
    label: locale === "kn" ? c.name_kn : c.name_en,
  }))

  const varietyItems = [
    { value: "", label: labels.standardVariety },
    ...filteredVarieties.map((v) => ({
      value: v.id,
      label: locale === "kn" ? v.name_kn : v.name_en,
    })),
  ]

  const policyItems = filteredPolicies.map((p) => ({
    value: p.latest_version_id,
    label: `${locale === "kn" ? p.title_kn : p.title_en} (v${p.latest_version_number} · ${formatINR(p.rate_per_quintal_paise)}/${labels.quintalsLabel})`,
  }))

  const selectedFarmer = farmers.find((f) => f.id === farmerId)
  const selectedCrop = crops.find((c) => c.id === cropId)

  const wizardSteps = [
    labels.wizardStepFarmer,
    labels.wizardStepBags,
    labels.wizardStepCentreCrop,
    labels.wizardStepRule,
  ]

  function addNormalizedBagCode(raw: string) {
    const code = normalizeBagCode(raw)
    if (!code) {
      setBagInputError(labels.bagLabels.singleTagPlaceholder)
      return
    }
    if (bagCodes.includes(code)) {
      setBagInputError(labels.bagLabels.duplicateTagError)
      return
    }
    setBagInputError(null)
    setBagCodes((prev) => [...prev, code])
  }

  function handleAddSingleBag() {
    if (!singleBagInput.trim()) return
    addNormalizedBagCode(singleBagInput)
    setSingleBagInput("")
  }

  function handleAddBagRoll() {
    try {
      const count = Number.parseInt(rollCountInput, 10)
      const expanded = expandBagCodeRange(rollStartInput, count)
      const newOnes = expanded.filter((c) => !bagCodes.includes(c))
      if (newOnes.length === 0) {
        setBagInputError(labels.bagLabels.duplicateTagError)
        return
      }
      setBagInputError(null)
      setBagCodes((prev) => [...prev, ...newOnes])
    } catch (err) {
      setBagInputError(err instanceof Error ? err.message : "Invalid roll range")
    }
  }

  const canAdvanceFromStep =
    wizardStep === 0
      ? Boolean(farmerId)
      : wizardStep === 1
        ? bagCodes.length >= 1
        : wizardStep === 2
          ? Boolean(centreId && cropId)
          : false

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="farmerId" value={farmerId} />
      <input
        type="hidden"
        name="bagCodesJson"
        value={JSON.stringify(bagCodes)}
      />
      <input type="hidden" name="centreId" value={centreId} />
      <input type="hidden" name="cropId" value={cropId} />
      <input type="hidden" name="varietyId" value={varietyId} />
      <input
        type="hidden"
        name="policyVersionId"
        value={effectivePolicyVersionId}
      />

      {/* Step progress header */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {wizardSteps.map((stepTitle, idx) => {
          const isCurrent = idx === wizardStep
          const isDone = idx < wizardStep
          const canJump =
            idx <= wizardStep ||
            (idx === 1 && Boolean(farmerId)) ||
            (idx === 2 && Boolean(farmerId) && bagCodes.length >= 1) ||
            (idx === 3 &&
              Boolean(farmerId) &&
              bagCodes.length >= 1 &&
              Boolean(centreId && cropId))
          return (
            <button
              key={stepTitle}
              type="button"
              onClick={() => {
                if (canJump) setWizardStep(idx)
              }}
              className={
                isCurrent
                  ? "flex items-center gap-2 rounded-lg border-2 border-primary bg-primary/10 px-3 py-2.5 text-left text-xs font-semibold text-primary transition-colors"
                  : isDone
                    ? "flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/5 px-3 py-2.5 text-left text-xs font-medium text-foreground transition-colors"
                    : "flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-xs text-muted-foreground transition-colors"
              }
            >
              {isDone ? (
                <CheckCircle2Icon className="size-3.5 shrink-0 text-primary" />
              ) : (
                <span className="flex size-4 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold">
                  {idx + 1}
                </span>
              )}
              <span className="truncate">{stepTitle}</span>
            </button>
          )
        })}
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>{wizardSteps[wizardStep]}</CardTitle>
            <Badge variant="outline" className="font-mono text-xs">
              {labels.stepLabel} {wizardStep + 1} {labels.ofLabel} 4
            </Badge>
          </div>
          <CardDescription>
            {wizardStep === 1
              ? labels.bagLabels.gateDesc
              : labels.step1SetupDesc}
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-5">
          {state?.error ? (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          ) : null}

          {wizardStep === 0 ? (
            <FieldGroup>
              <Field>
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel>{labels.selectFarmer}</FieldLabel>
                  <RegisterFarmerDialog
                    locale={locale}
                    buttonLabel={labels.registerFarmer}
                    onRegistered={(created) => {
                      const parts = created.label.split(" (")
                      const name = parts[0] ?? created.label
                      setFarmers((prev) => [
                        {
                          id: created.id,
                          full_name: name,
                          farmer_code: "NEW",
                          village: "Registered",
                        },
                        ...prev,
                      ])
                      setFarmerId(created.id)
                    }}
                  />
                </div>
                <Select
                  items={farmerItems}
                  value={farmerId}
                  onValueChange={(v) => v && setFarmerId(v)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {farmerItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </FieldGroup>
          ) : null}

          {wizardStep === 1 ? (
            <div className="flex flex-col gap-5">
              {bagInputError ? (
                <Alert variant="destructive">
                  <AlertDescription>{bagInputError}</AlertDescription>
                </Alert>
              ) : null}

              <div className="flex flex-col gap-3 rounded-lg border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <FieldLabel htmlFor="bagSingleInput">
                    {labels.bagLabels.singleTagLabel}
                  </FieldLabel>
                  <QrScannerDialog
                    triggerLabel={labels.bagLabels.scanQrButton}
                    title={labels.bagLabels.scannerTitle}
                    hint={labels.bagLabels.scannerHint}
                    cameraErrorLabel={labels.bagLabels.cameraError}
                    closeLabel={labels.closeLabel}
                    continuous
                    onScanned={(decoded) => addNormalizedBagCode(decoded)}
                  />
                </div>
                <div className="flex gap-2">
                  <Input
                    id="bagSingleInput"
                    value={singleBagInput}
                    onChange={(e) => setSingleBagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        handleAddSingleBag()
                      }
                    }}
                    placeholder={labels.bagLabels.singleTagPlaceholder}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleAddSingleBag}
                  >
                    <PlusIcon data-icon="inline-start" />
                    {labels.bagLabels.addTagButton}
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-3 rounded-lg border bg-muted/20 p-4">
                <span className="text-xs font-medium text-muted-foreground">
                  {labels.bagLabels.rollRangeTitle}
                </span>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field>
                    <FieldLabel htmlFor="rollStartInput">
                      {labels.bagLabels.rollStartLabel}
                    </FieldLabel>
                    <Input
                      id="rollStartInput"
                      value={rollStartInput}
                      onChange={(e) => setRollStartInput(e.target.value)}
                      placeholder="BAG-0101"
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="rollCountInput">
                      {labels.bagLabels.rollCountLabel}
                    </FieldLabel>
                    <Input
                      id="rollCountInput"
                      type="number"
                      min={1}
                      max={500}
                      value={rollCountInput}
                      onChange={(e) => setRollCountInput(e.target.value)}
                    />
                  </Field>
                  <div className="flex items-end">
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      onClick={handleAddBagRoll}
                    >
                      <QrCodeIcon data-icon="inline-start" />
                      {labels.bagLabels.addRollButton}
                    </Button>
                  </div>
                </div>
              </div>

              <Separator />

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">
                    {bagCodes.length} {labels.bagLabels.taggedCountLabel}
                  </span>
                  {bagCodes.length === 0 ? (
                    <span className="text-destructive">
                      {labels.bagLabels.atLeastOneBag}
                    </span>
                  ) : null}
                </div>

                {bagCodes.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {bagCodes.map((code, idx) => (
                      <Badge
                        key={code}
                        variant="secondary"
                        className="gap-1.5 py-1 pr-1.5 font-mono text-xs"
                      >
                        <span>
                          #{idx + 1} · {code}
                        </span>
                        <button
                          type="button"
                          aria-label={`${labels.bagLabels.removeTagLabel} ${code}`}
                          onClick={() =>
                            setBagCodes((prev) => prev.filter((c) => c !== code))
                          }
                          className="rounded-sm p-0.5 hover:bg-muted"
                        >
                          <XIcon className="size-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {wizardStep === 2 ? (
            <FieldGroup>
              <Field>
                <FieldLabel>{labels.selectCentre}</FieldLabel>
                <Select
                  items={centreItems}
                  value={centreId}
                  onValueChange={(v) => v && setCentreId(v)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {centreItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel>{labels.selectCrop}</FieldLabel>
                  <Select
                    items={cropItems}
                    value={cropId}
                    onValueChange={(v) => {
                      if (v) {
                        setCropId(v)
                        setVarietyId("")
                      }
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {cropItems.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>

                <Field>
                  <FieldLabel>{labels.selectVariety}</FieldLabel>
                  <Select
                    items={varietyItems}
                    value={varietyId}
                    onValueChange={(v) => v !== null && setVarietyId(v)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {varietyItems.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
              </div>
            </FieldGroup>
          ) : null}

          {wizardStep === 3 ? (
            <div className="flex flex-col gap-4">
              <div className="grid gap-3 rounded-lg border bg-muted/30 p-3 text-xs sm:grid-cols-4">
                <div>
                  <div className="text-muted-foreground">
                    {labels.selectFarmer}
                  </div>
                  <div className="font-medium">
                    {selectedFarmer?.full_name ?? "—"}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">
                    {labels.wizardStepBags}
                  </div>
                  <div className="font-medium">
                    {bagCodes.length} {labels.bagLabels.taggedCountLabel}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">
                    {labels.selectCentre}
                  </div>
                  <div className="font-medium">
                    {selectedCentre
                      ? locale === "kn" && selectedCentre.name_kn
                        ? selectedCentre.name_kn
                        : selectedCentre.name
                      : "—"}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">
                    {labels.selectCrop}
                  </div>
                  <div className="font-medium">
                    {selectedCrop
                      ? locale === "kn"
                        ? selectedCrop.name_kn
                        : selectedCrop.name_en
                      : "—"}
                  </div>
                </div>
              </div>

              <FieldGroup>
                <Field>
                  <FieldLabel>{labels.selectPolicy}</FieldLabel>
                  {policyItems.length > 0 ? (
                    <Select
                      items={policyItems}
                      value={effectivePolicyVersionId}
                      onValueChange={(v) => v && setSelectedPolicyVersionId(v)}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {policyItems.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  ) : (
                    <Alert variant="destructive">
                      <AlertDescription>{labels.noPolicyAlert}</AlertDescription>
                    </Alert>
                  )}
                </Field>
              </FieldGroup>

              {activePolicy ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 p-3 text-xs">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-medium">
                      {labels.pinnedRulePreview}: v
                      {activePolicy.latest_version_number} ·{" "}
                      {formatINR(activePolicy.rate_per_quintal_paise)}/
                      {labels.quintalsLabel}
                    </span>
                    <span className="text-muted-foreground">
                      {activePolicy.rate_source}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <Badge variant="outline">{activePolicy.policy_type}</Badge>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </CardContent>

        <CardFooter className="justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={wizardStep === 0 || isPending}
            onClick={() => setWizardStep((s) => Math.max(0, s - 1))}
          >
            <ArrowLeftIcon data-icon="inline-start" />
            {labels.previousLabel}
          </Button>

          {wizardStep < 3 ? (
            <Button
              type="button"
              disabled={!canAdvanceFromStep}
              onClick={() => setWizardStep((s) => Math.min(3, s + 1))}
            >
              {labels.nextLabel}
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          ) : (
            <Button
              type="submit"
              disabled={
                isPending ||
                !farmerId ||
                bagCodes.length < 1 ||
                !effectivePolicyVersionId
              }
            >
              {isPending ? (
                <>
                  <Spinner data-icon="inline-start" />
                  {labels.initiating}
                </>
              ) : (
                <>
                  {labels.createAndContinue}
                  <ArrowRightIcon data-icon="inline-end" />
                </>
              )}
            </Button>
          )}
        </CardFooter>
      </Card>
    </form>
  )
}
