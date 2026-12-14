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

const REF_TYPES = [
  { label: "Mobile Number (Masked)", value: "MOBILE" },
  { label: "FRUITS ID", value: "FRUITS" },
  { label: "Cooperative Reference", value: "COOP_REF" },
  { label: "Assisted Registration", value: "ASSISTED" },
]

const VERIFY_STATUSES = [
  { label: "Unverified Entry (Default)", value: "unverified_entry" },
  { label: "Assisted Checked at Centre", value: "assisted_checked" },
]

export function RegisterFarmerDialog({
  buttonLabel,
  onRegistered,
}: {
  buttonLabel: string
  onRegistered?: (farmer: { id: string; label: string }) => void
}) {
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
          <DialogDescription>
            Avoid collecting unnecessary sensitive identity documents. Entering an
            ID reference does not mark identity as independently verified.
          </DialogDescription>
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
              <FieldLabel htmlFor="fullName">Full Name</FieldLabel>
              <Input
                id="fullName"
                name="fullName"
                placeholder="e.g. Shivanna Gowda"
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
                <FieldLabel htmlFor="village">Village</FieldLabel>
                <Input
                  id="village"
                  name="village"
                  placeholder="Kiragavalu"
                  required
                />
              </Field>
              <Field
                data-invalid={Boolean(state?.fieldErrors?.taluk) || undefined}
              >
                <FieldLabel htmlFor="taluk">Taluk</FieldLabel>
                <Input id="taluk" name="taluk" placeholder="Malavalli" required />
              </Field>
              <Field
                data-invalid={
                  Boolean(state?.fieldErrors?.district) || undefined
                }
              >
                <FieldLabel htmlFor="district">District</FieldLabel>
                <Input
                  id="district"
                  name="district"
                  placeholder="Mandya"
                  required
                />
              </Field>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel>Reference Type</FieldLabel>
                <input type="hidden" name="identityRefType" value={refType} />
                <Select
                  items={REF_TYPES}
                  value={refType}
                  onValueChange={(v) => v && setRefType(v)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {REF_TYPES.map((item) => (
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
                  Reference (Last 4 / Masked)
                </FieldLabel>
                <Input
                  id="identityRefInput"
                  name="identityRefInput"
                  placeholder="Last 4 digits or code"
                  required
                />
              </Field>
            </div>

            <Field>
              <FieldLabel>Identity Verification Classification</FieldLabel>
              <input
                type="hidden"
                name="identityVerifiedStatus"
                value={verifyStatus}
              />
              <Select
                items={VERIFY_STATUSES}
                value={verifyStatus}
                onValueChange={(v) => v && setVerifyStatus(v)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {VERIFY_STATUSES.map((item) => (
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
                  Saving...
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
