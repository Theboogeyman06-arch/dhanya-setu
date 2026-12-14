"use client"

import { useActionState, useState } from "react"
import {
  ArrowRightIcon,
  CheckCircle2Icon,
  LogInIcon,
  SmartphoneIcon,
} from "lucide-react"

import {
  requestFarmerOtpAction,
  signInFarmerPasswordAction,
  verifyFarmerOtpAction,
  type FarmerLoginState,
  type FarmerPasswordLoginState,
} from "@/app/actions/farmer-auth"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export function FarmerLoginForm({
  nextPath,
  labels,
}: {
  nextPath?: string
  labels: {
    passwordTab: string
    otpTab: string
    identifierLabel: string
    identifierPlaceholder: string
    passwordLabel: string
    passwordSignInButton: string
    signingIn: string
    sendOtpButton: string
    sendingOtp: string
    otpLabel: string
    otpSentTo: string
    otpCodeHint: string
    verifyOtpButton: string
    verifyingOtp: string
    resendOtp: string
  }
}) {
  const [otpValue, setOtpValue] = useState("")
  const [resetRequested, setResetRequested] = useState(false)

  const [pwdState, pwdAction, pwdPending] = useActionState<
    FarmerPasswordLoginState | undefined,
    FormData
  >(signInFarmerPasswordAction, undefined)

  const [lookupState, lookupAction, lookupPending] = useActionState<
    FarmerLoginState,
    FormData
  >(
    async (prev, formData) => {
      setResetRequested(false)
      setOtpValue("")
      return requestFarmerOtpAction(prev, formData)
    },
    { step: "lookup" }
  )

  const [verifyState, verifyAction, verifyPending] = useActionState<
    FarmerLoginState,
    FormData
  >(verifyFarmerOtpAction, { step: "verify" })

  const inVerifyStep =
    lookupState.step === "verify" &&
    Boolean(lookupState.challengeId) &&
    !resetRequested

  const otpError = inVerifyStep ? verifyState.error : lookupState.error

  return (
    <Tabs defaultValue="password" className="flex flex-col gap-4">
      <TabsList className="grid w-full grid-cols-2">
        <TabsTrigger value="password">{labels.passwordTab}</TabsTrigger>
        <TabsTrigger value="otp">{labels.otpTab}</TabsTrigger>
      </TabsList>

      <TabsContent value="password">
        <form action={pwdAction} className="flex flex-col gap-4">
          {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}

          {pwdState?.error ? (
            <Alert variant="destructive">
              <AlertDescription>{pwdState.error}</AlertDescription>
            </Alert>
          ) : null}

          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="pwd-identifier">
                {labels.identifierLabel}
              </FieldLabel>
              <Input
                id="pwd-identifier"
                name="identifier"
                placeholder={labels.identifierPlaceholder}
                className="h-11"
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="pwd-password">
                {labels.passwordLabel}
              </FieldLabel>
              <Input
                id="pwd-password"
                name="password"
                type="password"
                autoComplete="current-password"
                className="h-11"
                required
              />
            </Field>
          </FieldGroup>

          <Button type="submit" size="lg" disabled={pwdPending} className="w-full">
            {pwdPending ? (
              <>
                <Spinner data-icon="inline-start" />
                {labels.signingIn}
              </>
            ) : (
              <>
                <LogInIcon data-icon="inline-start" />
                {labels.passwordSignInButton}
              </>
            )}
          </Button>
        </form>
      </TabsContent>

      <TabsContent value="otp" className="flex flex-col gap-4">
        {otpError ? (
          <Alert variant="destructive">
            <AlertDescription>{otpError}</AlertDescription>
          </Alert>
        ) : null}

        {!inVerifyStep ? (
          <form action={lookupAction} className="flex flex-col gap-4">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="otp-identifier">
                  {labels.identifierLabel}
                </FieldLabel>
                <Input
                  id="otp-identifier"
                  name="identifier"
                  placeholder={labels.identifierPlaceholder}
                  autoComplete="tel"
                  className="h-11"
                  required
                />
              </Field>
            </FieldGroup>

            <Button
              type="submit"
              size="lg"
              disabled={lookupPending}
              className="w-full"
            >
              {lookupPending ? (
                <>
                  <Spinner data-icon="inline-start" />
                  {labels.sendingOtp}
                </>
              ) : (
                <>
                  <SmartphoneIcon data-icon="inline-start" />
                  {labels.sendOtpButton}
                </>
              )}
            </Button>
          </form>
        ) : (
          <form action={verifyAction} className="flex flex-col gap-4">
            <input
              type="hidden"
              name="challengeId"
              value={lookupState.challengeId}
            />
            <input type="hidden" name="otp" value={otpValue} />
            {nextPath ? (
              <input type="hidden" name="next" value={nextPath} />
            ) : null}

            <div className="rounded-lg border bg-muted/40 p-3 text-sm">
              <div className="font-medium">{lookupState.farmerLabel}</div>
              <div className="text-xs text-muted-foreground">
                {labels.otpSentTo} {lookupState.maskedPhone}
              </div>
              {lookupState.otpPreview ? (
                <div className="mt-2 font-mono text-xs">
                  {labels.otpCodeHint}:{" "}
                  <strong>{lookupState.otpPreview}</strong>
                </div>
              ) : null}
            </div>

            <FieldGroup>
              <Field>
                <FieldLabel>{labels.otpLabel}</FieldLabel>
                <InputOTP
                  maxLength={6}
                  value={otpValue}
                  onChange={setOtpValue}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                >
                  <InputOTPGroup>
                    {[0, 1, 2, 3, 4, 5].map((index) => (
                      <InputOTPSlot
                        key={index}
                        index={index}
                        className="size-11 text-base font-semibold"
                      />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
              </Field>
            </FieldGroup>

            <Button
              type="submit"
              size="lg"
              disabled={verifyPending || otpValue.length !== 6}
              className="w-full"
            >
              {verifyPending ? (
                <>
                  <Spinner data-icon="inline-start" />
                  {labels.verifyingOtp}
                </>
              ) : (
                <>
                  <CheckCircle2Icon data-icon="inline-start" />
                  {labels.verifyOtpButton}
                  <ArrowRightIcon data-icon="inline-end" />
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setResetRequested(true)}
            >
              {labels.resendOtp}
            </Button>
          </form>
        )}
      </TabsContent>
    </Tabs>
  )
}
