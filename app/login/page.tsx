import Link from "next/link"
import { ArrowLeftIcon, ShieldCheckIcon, UserCheckIcon } from "lucide-react"

import { signInDemoRoleAction } from "@/app/actions/auth"
import { LoginForm } from "@/components/auth/login-form"
import { LanguageSwitcher } from "@/components/shared/language-switcher"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { DEMO_ACCOUNTS } from "@/lib/auth/roles"
import { getServerI18n } from "@/lib/i18n/server"

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>
}) {
  const [{ locale, t }, params] = await Promise.all([
    getServerI18n(),
    searchParams,
  ])
  const isDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true"

  return (
    <main className="mx-auto flex min-h-svh max-w-5xl flex-col justify-center gap-6 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="ghost"
          size="sm"
          render={<Link href="/" />}
          nativeButton={false}
        >
          <ArrowLeftIcon data-icon="inline-start" />
          {t.auth.backHome}
        </Button>
        <LanguageSwitcher locale={locale} />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Badge variant="secondary">{t.brand.pilotBadge}</Badge>
            </div>
            <CardTitle className="text-xl">{t.auth.title}</CardTitle>
            <CardDescription>{t.auth.subtitle}</CardDescription>
          </CardHeader>
          <CardContent>
            <LoginForm
              nextPath={params.next}
              initialError={params.error}
              labels={{
                emailLabel: t.auth.emailLabel,
                passwordLabel: t.auth.passwordLabel,
                submitButton: t.auth.submitButton,
                signingIn: t.auth.signingIn,
              }}
            />
          </CardContent>
        </Card>

        {isDemoMode ? (
          <Card className="lg:col-span-3">
            <CardHeader>
              <div className="flex items-center gap-2">
                <ShieldCheckIcon className="size-4 text-primary" />
                <Badge variant="outline">Simulated Demo Access</Badge>
              </div>
              <CardTitle>{t.auth.demoSectionTitle}</CardTitle>
              <CardDescription>{t.auth.demoSectionHint}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((account) => (
                <form
                  key={account.role}
                  action={signInDemoRoleAction}
                  className="flex flex-col justify-between gap-3 rounded-lg border bg-card p-3"
                >
                  <input type="hidden" name="role" value={account.role} />
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">
                        {locale === "kn" ? account.labelKn : account.labelEn}
                      </span>
                      <Badge variant="secondary">{account.role}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {locale === "kn"
                        ? account.descriptionKn
                        : account.descriptionEn}
                    </p>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {account.email}
                    </p>
                  </div>
                  <Button type="submit" variant="outline" size="sm">
                    <UserCheckIcon data-icon="inline-start" />
                    {t.auth.loginAsRole}{" "}
                    {locale === "kn" ? account.labelKn : account.labelEn}
                  </Button>
                </form>
              ))}
            </CardContent>
          </Card>
        ) : null}
      </div>
    </main>
  )
}
