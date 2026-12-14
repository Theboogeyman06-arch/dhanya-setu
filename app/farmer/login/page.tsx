import Link from "next/link"
import { ArrowLeftIcon, WheatIcon } from "lucide-react"

import { FarmerLoginForm } from "@/components/farmer/farmer-login-form"
import { LanguageSwitcher } from "@/components/shared/language-switcher"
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
import { Separator } from "@/components/ui/separator"
import { getServerI18n } from "@/lib/i18n/server"

export default async function FarmerLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>
}) {
  const [{ locale, t }, params] = await Promise.all([
    getServerI18n(),
    searchParams,
  ])

  return (
    <main className="mx-auto flex min-h-svh max-w-md flex-col justify-center gap-6 px-4 py-8 sm:px-6">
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
            <WheatIcon className="size-5 text-primary" />
            <Badge variant="secondary">{t.brand.regionBadge}</Badge>
          </div>
          <CardTitle className="text-2xl">{t.farmerPortal.loginTitle}</CardTitle>
          <CardDescription>{t.farmerPortal.loginSubtitle}</CardDescription>
        </CardHeader>

        <CardContent>
          <FarmerLoginForm
            nextPath={params.next}
            labels={{
              passwordTab: t.farmerPortal.passwordTab,
              otpTab: t.farmerPortal.otpTab,
              identifierLabel: t.farmerPortal.identifierLabel,
              identifierPlaceholder: t.farmerPortal.identifierPlaceholder,
              passwordLabel: t.auth.passwordLabel,
              passwordSignInButton: t.auth.submitButton,
              signingIn: t.auth.signingIn,
              sendOtpButton: t.farmerPortal.sendOtpButton,
              sendingOtp: t.farmerPortal.sendingOtp,
              otpLabel: t.farmerPortal.otpLabel,
              otpSentTo: t.farmerPortal.otpSentTo,
              otpCodeHint: t.farmerPortal.otpCodeHint,
              verifyOtpButton: t.farmerPortal.verifyOtpButton,
              verifyingOtp: t.farmerPortal.verifyingOtp,
              resendOtp: t.farmerPortal.resendOtp,
            }}
          />
        </CardContent>

        <Separator />

        <CardFooter className="flex items-center justify-between gap-2 pt-4 text-xs text-muted-foreground">
          <span>{t.farmerPortal.staffLoginPrompt}</span>
          <Link href="/login" className="font-medium text-primary underline">
            {t.farmerPortal.staffLoginLink}
          </Link>
        </CardFooter>
      </Card>
    </main>
  )
}
