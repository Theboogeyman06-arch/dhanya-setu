"use client"

import { useActionState, useMemo, useState } from "react"
import { ArrowRightIcon } from "lucide-react"

import {
  initiateTransactionAction,
  type TransactionActionState,
} from "@/app/actions/transactions"
import { RegisterFarmerDialog } from "@/components/farmers/register-farmer-dialog"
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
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
    selectPolicy: string
    createAndContinue: string
  }
}) {
  const [farmers, setFarmers] = useState<FarmerOption[]>(initialFarmers)
  const [farmerId, setFarmerId] = useState<string>(
    initialFarmerId && initialFarmers.some((f) => f.id === initialFarmerId)
      ? initialFarmerId
      : (initialFarmers[0]?.id ?? "")
  )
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
    { value: "", label: "Standard / Unspecified" },
    ...filteredVarieties.map((v) => ({
      value: v.id,
      label: locale === "kn" ? v.name_kn : v.name_en,
    })),
  ]

  const policyItems = filteredPolicies.map((p) => ({
    value: p.latest_version_id,
    label: `${locale === "kn" ? p.title_kn : p.title_en} (v${p.latest_version_number} · ${formatINR(p.rate_per_quintal_paise)}/qtl)`,
  }))

  return (
    <form action={action}>
      <Card>
        <CardHeader>
          <CardTitle>Step 1 · Transaction Setup</CardTitle>
          <CardDescription>
            Each initiation creates a unique transaction ID and pins the
            selected policy version so future policy updates never alter this
            record.
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-5">
          {state?.error ? (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          ) : null}

          <FieldGroup>
            <Field>
              <div className="flex items-center justify-between gap-2">
                <FieldLabel>{labels.selectFarmer}</FieldLabel>
                <RegisterFarmerDialog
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
              <input type="hidden" name="farmerId" value={farmerId} />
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

            <Field>
              <FieldLabel>{labels.selectCentre}</FieldLabel>
              <input type="hidden" name="centreId" value={centreId} />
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
                <input type="hidden" name="cropId" value={cropId} />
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
                <input type="hidden" name="varietyId" value={varietyId} />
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

            <Field>
              <FieldLabel>{labels.selectPolicy}</FieldLabel>
              <input
                type="hidden"
                name="policyVersionId"
                value={effectivePolicyVersionId}
              />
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
                  <AlertDescription>
                    No active procurement policy configured for this crop yet.
                    Select Paddy, Maize, or Ragi (or add a policy first).
                  </AlertDescription>
                </Alert>
              )}
            </Field>
          </FieldGroup>

          {activePolicy ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 p-3 text-xs">
              <div className="flex flex-col gap-0.5">
                <span className="font-medium">
                  Pinned Policy: v{activePolicy.latest_version_number} ·{" "}
                  {formatINR(activePolicy.rate_per_quintal_paise)}/qtl
                </span>
                <span className="text-muted-foreground">
                  {activePolicy.rate_source}
                </span>
              </div>
              <div className="flex gap-2">
                <Badge variant="outline">{activePolicy.policy_type}</Badge>
                {activePolicy.is_demo_sample ? (
                  <Badge variant="secondary">Demo Sample Policy</Badge>
                ) : null}
              </div>
            </div>
          ) : null}
        </CardContent>

        <CardFooter className="justify-end">
          <Button
            type="submit"
            disabled={isPending || !farmerId || !effectivePolicyVersionId}
          >
            {isPending ? (
              <>
                <Spinner data-icon="inline-start" />
                Initiating...
              </>
            ) : (
              <>
                {labels.createAndContinue}
                <ArrowRightIcon data-icon="inline-end" />
              </>
            )}
          </Button>
        </CardFooter>
      </Card>
    </form>
  )
}
