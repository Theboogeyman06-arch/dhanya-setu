import Link from "next/link"
import {
  ArrowRightIcon,
  CheckCircle2Icon,
  QrCodeIcon,
  ShieldCheckIcon,
  WheatIcon,
} from "lucide-react"

import { LanguageSwitcher } from "@/components/shared/language-switcher"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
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
    <main className="mx-auto flex min-h-svh max-w-5xl flex-col justify-center gap-6 px-4 py-10 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <WheatIcon className="size-5 text-primary" />
          <span className="text-lg font-semibold">{t.brand.name}</span>
          <Badge variant="secondary">{t.brand.pilotBadge}</Badge>
        </div>
        <div className="flex items-center gap-3">
          <LanguageSwitcher locale={locale} />
          <Button
            size="sm"
            render={<Link href="/login" />}
            nativeButton={false}
          >
            {t.nav.signIn}
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </div>
      </header>

      <section className="flex flex-col gap-4 pt-4">
        <h1 className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">
          {t.landing.heroTitle}
        </h1>
        <p className="max-w-2xl text-base text-muted-foreground">
          {t.landing.heroSubtitle}
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button render={<Link href="/login" />} nativeButton={false}>
            {t.landing.ctaDemoLogin}
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
          <Button
            variant="outline"
            render={<Link href="/verify/demo-paddy-dispute-b" />}
            nativeButton={false}
          >
            <QrCodeIcon data-icon="inline-start" />
            {t.landing.ctaPublicVerify}
          </Button>
        </div>
      </section>

      <Alert>
        <ShieldCheckIcon />
        <AlertTitle>{t.brand.tagline}</AlertTitle>
        <AlertDescription>{t.brand.demoBanner}</AlertDescription>
      </Alert>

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
            Paddy · Maize · Wheat · Ragi · Groundnut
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
            English &amp; ಕನ್ನಡ · Mobile-first QR receipts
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
            SHA-256 Event Chain · OPERATOR vs DEVICE Provenance
          </CardContent>
        </Card>
      </section>

      <Separator />

      <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {t.brand.name} — {t.brand.tagline}
        </span>
        <span className="font-mono">Phase 2 Foundation · Supabase RLS</span>
      </footer>
    </main>
  )
}
