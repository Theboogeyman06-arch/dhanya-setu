import Link from "next/link"
import {
  ArrowRightIcon,
  CheckCircle2Icon,
  QrCodeIcon,
  ShieldCheckIcon,
  WheatIcon,
} from "lucide-react"

import { TokenVerifyLookup } from "@/components/landing/token-verify-lookup"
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
import { Separator } from "@/components/ui/separator"
import { getServerI18n } from "@/lib/i18n/server"

export default async function HomePage() {
  const { locale, t } = await getServerI18n()

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="border-b bg-background/95">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <WheatIcon className="size-4" />
            </div>
            <span className="text-lg font-semibold tracking-tight">
              {t.brand.name}
            </span>
            <Badge variant="secondary" className="hidden sm:inline-flex">
              {t.brand.regionBadge}
            </Badge>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <LanguageSwitcher locale={locale} />
            <Button
              variant="outline"
              size="sm"
              render={<Link href="/farmer/login" />}
              nativeButton={false}
            >
              {t.landing.ctaFarmerPortal}
            </Button>
            <Button
              size="sm"
              render={<Link href="/login" />}
              nativeButton={false}
            >
              {t.nav.signIn}
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-12 px-4 py-12 sm:px-6 lg:py-16">
        <section className="grid items-center gap-8 lg:grid-cols-12">
          <div className="flex flex-col gap-5 lg:col-span-7">
            <Badge variant="outline" className="w-fit">
              {t.brand.tagline}
            </Badge>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl">
              {t.landing.heroTitle}
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
              {t.landing.heroSubtitle}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                size="lg"
                render={<Link href="/farmer/login" />}
                nativeButton={false}
              >
                {t.landing.ctaFarmerPortal}
                <ArrowRightIcon data-icon="inline-end" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                render={<Link href="/login" />}
                nativeButton={false}
              >
                {t.landing.ctaWorkspaceSignIn}
              </Button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <QrCodeIcon className="size-5 text-primary" />
                  {t.landing.lookupCardTitle}
                </CardTitle>
                <CardDescription>
                  {t.landing.lookupCardSubtitle}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <TokenVerifyLookup
                  placeholder={t.landing.tokenPlaceholder}
                  submitLabel={t.landing.tokenSubmit}
                />
                <Separator />
                <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                  <Badge variant="secondary">{t.landing.badgeNoApp}</Badge>
                  <Badge variant="secondary">{t.landing.badgeLanguages}</Badge>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <WheatIcon className="size-4 text-primary" />
                {t.landing.pillar1Title}
              </CardTitle>
              <CardDescription>{t.landing.pillar1Body}</CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {t.landing.pillar1Footer}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CheckCircle2Icon className="size-4 text-primary" />
                {t.landing.pillar2Title}
              </CardTitle>
              <CardDescription>{t.landing.pillar2Body}</CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {t.landing.pillar2Footer}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheckIcon className="size-4 text-primary" />
                {t.landing.pillar3Title}
              </CardTitle>
              <CardDescription>{t.landing.pillar3Body}</CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {t.landing.pillar3Footer}
            </CardContent>
          </Card>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-muted-foreground sm:px-6">
          <span>
            {t.brand.name} — {t.brand.tagline}
          </span>
          <span>{t.brand.regionBadge} · {t.landing.badgeLanguages}</span>
        </div>
      </footer>
    </div>
  )
}
