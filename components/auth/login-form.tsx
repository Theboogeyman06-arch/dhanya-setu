"use client"

import { useActionState } from "react"
import { LogInIcon } from "lucide-react"

import { signInAction, type LoginActionState } from "@/app/actions/auth"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"

export function LoginForm({
  nextPath,
  labels,
  initialError,
}: {
  nextPath?: string
  initialError?: string
  labels: {
    emailLabel: string
    passwordLabel: string
    submitButton: string
    signingIn: string
  }
}) {
  const [state, action, isPending] = useActionState<
    LoginActionState | undefined,
    FormData
  >(signInAction, undefined)

  const displayError = state?.error ?? initialError

  return (
    <form action={action} className="flex flex-col gap-5">
      {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}

      {displayError ? (
        <Alert variant="destructive">
          <AlertDescription>{displayError}</AlertDescription>
        </Alert>
      ) : null}

      <FieldGroup>
        <Field data-invalid={Boolean(state?.fieldErrors?.email) || undefined}>
          <FieldLabel htmlFor="email">{labels.emailLabel}</FieldLabel>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="operator@foodtrace.demo"
            aria-invalid={Boolean(state?.fieldErrors?.email) || undefined}
            required
          />
          {state?.fieldErrors?.email?.[0] ? (
            <FieldDescription>{state.fieldErrors.email[0]}</FieldDescription>
          ) : null}
        </Field>

        <Field
          data-invalid={Boolean(state?.fieldErrors?.password) || undefined}
        >
          <FieldLabel htmlFor="password">{labels.passwordLabel}</FieldLabel>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            aria-invalid={Boolean(state?.fieldErrors?.password) || undefined}
            required
          />
          {state?.fieldErrors?.password?.[0] ? (
            <FieldDescription>
              {state.fieldErrors.password[0]}
            </FieldDescription>
          ) : null}
        </Field>
      </FieldGroup>

      <Button type="submit" disabled={isPending} className="w-full">
        {isPending ? (
          <>
            <Spinner data-icon="inline-start" />
            {labels.signingIn}
          </>
        ) : (
          <>
            <LogInIcon data-icon="inline-start" />
            {labels.submitButton}
          </>
        )}
      </Button>
    </form>
  )
}
