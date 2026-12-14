import Link from "next/link"
import {
  CheckCircle2Icon,
  QrCodeIcon,
  ShieldCheckIcon,
  UserIcon,
  BriefcaseIcon,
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

  const pillars = [
    {
      icon: WheatIcon,
      title: t.landing.pillar1Title,
      body: t.landing.pillar1Body,
      footer: t.landing.pillar1Footer,
    },
    {
      icon: CheckCircle2Icon,
      title: t.landing.pillar2Title,
      body: t.landing.pillar2Body,
      footer: t.landing.pillar2Footer,
    },
    {
      icon: ShieldCheckIcon,
      title: t.landing.pillar3Title,
      body: t.landing.pillar3Body,
      footer: t.landing.pillar3Footer,
    },
  ]

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
              <WheatIcon className="size-4" />
            </div>
            <span className="text-lg font-semibold tracking-tight">
              {t.brand.name}
            </span>
          </div>

          <nav className="flex items-center gap-2">
            <LanguageSwitcher locale={locale} />
            <Button
              variant="outline"
              size="sm"
              render={<Link href="/farmer/login" />}
              nativeButton={false}
            >
              <UserIcon data-icon="inline-start" />
              {t.landing.ctaFarmerPortal}
            </Button>
            <Button
              size="sm"
              render={<Link href="/login" />}
              nativeButton={false}
            >
              <BriefcaseIcon data-icon="inline-start" />
              {t.landing.ctaWorkspaceSignIn}
            </Button>
          </nav>
        </div>
      </header>

      <main className="flex-1 bg-gradient-to-b from-primary/[0.04] via-background to-background">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-12 px-4 py-12 sm:px-6 lg:gap-16 lg:py-20">
          <section className="grid items-center gap-10 lg:grid-cols-12">
            <div className="flex flex-col gap-5 lg:col-span-7">
              <Badge variant="outline" className="w-fit bg-background">
                {t.brand.tagline}
              </Badge>
              <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl lg:text-5xl lg:leading-[1.12]">
                {t.landing.heroTitle}
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                {t.landing.heroSubtitle}
              </p>
            </div>

            <div className="lg:col-span-5">
              <Card className="border-primary/20 shadow-sm">
                <CardHeader className="gap-2">
                  <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <QrCodeIcon className="size-5" />
                  </div>
                  <CardTitle className="text-xl">
                    {t.landing.lookupCardTitle}
                  </CardTitle>
                  <CardDescription className="text-sm leading-relaxed">
                    {t.landing.lookupCardSubtitle}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <TokenVerifyLookup
                    placeholder={t.landing.tokenPlaceholder}
                    submitLabel={t.landing.tokenSubmit}
                    buttonVariant="default"
                    scannerLabels={{
                      title: t.bags.scannerTitle,
                      hint: t.bags.scannerHint,
                      cameraError: t.bags.cameraError,
                      closeLabel: t.common.cancel,
                    }}
                  />
                </CardContent>
              </Card>
            </div>
          </section>

          <section className="grid gap-5 sm:grid-cols-3">
            {pillars.map((pillar) => {
              const Icon = pillar.icon
              return (
                <Card
                  key={pillar.title}
                  className="flex h-full flex-col justify-between"
                >
                  <CardHeader className="gap-3">
                    <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Icon className="size-4" />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <CardTitle className="text-base">{pillar.title}</CardTitle>
                      <CardDescription className="text-sm leading-relaxed">
                        {pillar.body}
                      </CardDescription>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <Separator className="mb-3" />
                    <p className="text-xs font-medium text-muted-foreground">
                      {pillar.footer}
                    </p>
                  </CardContent>
                </Card>
              )
            })}
          </section>
        </div>
      </main>

      <footer className="border-t bg-muted/20">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-xs text-muted-foreground sm:px-6">
          <span>
            {t.brand.name} — {t.brand.tagline}
          </span>
        </div>
      </footer>
    </div>
  )
}
