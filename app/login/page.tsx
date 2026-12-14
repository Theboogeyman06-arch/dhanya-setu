import Link from "next/link"
import { ArrowLeftIcon, WheatIcon } from "lucide-react"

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

  return (
    <main className="mx-auto flex min-h-svh max-w-md flex-col justify-center gap-6 px-4 py-10 sm:px-6">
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

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <WheatIcon className="size-4 text-primary" />
            <Badge variant="secondary">{t.brand.regionBadge}</Badge>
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
    </main>
  )
}
