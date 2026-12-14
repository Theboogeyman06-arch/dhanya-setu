"use client"

import { useActionState, useState } from "react"
import { UserPlusIcon } from "lucide-react"

import {
  registerFarmerAction,
  type RegisterFarmerActionState,
} from "@/app/actions/farmers"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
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
import { Spinner } from "@/components/ui/spinner"

import { enDictionary } from "@/lib/i18n/dictionaries/en"
import { knDictionary } from "@/lib/i18n/dictionaries/kn"
import type { Locale } from "@/lib/i18n/types"

export function RegisterFarmerDialog({
  locale = "en",
  buttonLabel,
  onRegistered,
}: {
  locale?: Locale
  buttonLabel: string
  onRegistered?: (farmer: { id: string; label: string }) => void
}) {
  const t = locale === "kn" ? knDictionary : enDictionary
  const refTypes =
    locale === "kn"
      ? [
          { label: "ಮೊಬೈಲ್ ಸಂಖ್ಯೆ (ಮರೆಮಾಡಿದ)", value: "MOBILE" },
          { label: "FRUITS ಐಡಿ", value: "FRUITS" },
          { label: "ಸಹಕಾರಿ ಉಲ್ಲೇಖ", value: "COOP_REF" },
          { label: "ಸಹಾಯಕ ನೋಂದಣಿ", value: "ASSISTED" },
        ]
      : [
          { label: "Mobile Number (Masked)", value: "MOBILE" },
          { label: "FRUITS ID", value: "FRUITS" },
          { label: "Cooperative Reference", value: "COOP_REF" },
          { label: "Assisted Registration", value: "ASSISTED" },
        ]
  const verifyStatuses = [
    { label: t.farmers.unverified_entry, value: "unverified_entry" },
    { label: t.farmers.assisted_checked, value: "assisted_checked" },
  ]
  const [open, setOpen] = useState(false)
  const [refType, setRefType] = useState<string>("MOBILE")
  const [verifyStatus, setVerifyStatus] = useState<string>("unverified_entry")

  const [state, action, isPending] = useActionState<
    RegisterFarmerActionState | undefined,
    FormData
  >(async (prev, formData) => {
    const result = await registerFarmerAction(prev, formData)
    if (result?.createdFarmerId && result.createdFarmerLabel) {
      onRegistered?.({
        id: result.createdFarmerId,
        label: result.createdFarmerLabel,
      })
      setOpen(false)
    }
    return result
  }, undefined)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <UserPlusIcon data-icon="inline-start" />
        {buttonLabel}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{buttonLabel}</DialogTitle>
          <DialogDescription>{t.farmers.subtitle}</DialogDescription>
        </DialogHeader>

        <form action={action} className="flex flex-col gap-4">
          {state?.error ? (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          ) : null}

          <FieldGroup>
            <Field
              data-invalid={Boolean(state?.fieldErrors?.fullName) || undefined}
            >
              <FieldLabel htmlFor="fullName">{t.farmers.fullName}</FieldLabel>
              <Input
                id="fullName"
                name="fullName"
                placeholder={t.farmers.fullName}
                required
              />
              {state?.fieldErrors?.fullName?.[0] ? (
                <FieldDescription>
                  {state.fieldErrors.fullName[0]}
                </FieldDescription>
              ) : null}
            </Field>

            <div className="grid gap-3 sm:grid-cols-3">
              <Field
                data-invalid={Boolean(state?.fieldErrors?.village) || undefined}
              >
                <FieldLabel htmlFor="village">{t.farmers.village}</FieldLabel>
                <Input
                  id="village"
                  name="village"
                  placeholder={t.farmers.village}
                  required
                />
              </Field>
              <Field
                data-invalid={Boolean(state?.fieldErrors?.taluk) || undefined}
              >
                <FieldLabel htmlFor="taluk">{t.farmers.taluk}</FieldLabel>
                <Input
                  id="taluk"
                  name="taluk"
                  placeholder={t.farmers.taluk}
                  required
                />
              </Field>
              <Field
                data-invalid={
                  Boolean(state?.fieldErrors?.district) || undefined
                }
              >
                <FieldLabel htmlFor="district">{t.farmers.district}</FieldLabel>
                <Input
                  id="district"
                  name="district"
                  placeholder={t.farmers.district}
                  required
                />
              </Field>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel>{t.farmers.identityRefType}</FieldLabel>
                <input type="hidden" name="identityRefType" value={refType} />
                <Select
                  items={refTypes}
                  value={refType}
                  onValueChange={(v) => v && setRefType(v)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {refTypes.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field
                data-invalid={
                  Boolean(state?.fieldErrors?.identityRefInput) || undefined
                }
              >
                <FieldLabel htmlFor="identityRefInput">
                  {t.farmers.identityRefValue}
                </FieldLabel>
                <Input
                  id="identityRefInput"
                  name="identityRefInput"
                  placeholder={t.farmers.identityRefValue}
                  required
                />
              </Field>
            </div>

            <Field>
              <FieldLabel>{t.farmers.identityStatus}</FieldLabel>
              <input
                type="hidden"
                name="identityVerifiedStatus"
                value={verifyStatus}
              />
              <Select
                items={verifyStatuses}
                value={verifyStatus}
                onValueChange={(v) => v && setVerifyStatus(v)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {verifyStatuses.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
          </FieldGroup>

          <DialogFooter showCloseButton>
            <Button type="submit" disabled={isPending}>
              {isPending ? (
                <>
                  <Spinner data-icon="inline-start" />
                  {t.common.saving}
                </>
              ) : (
                buttonLabel
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
