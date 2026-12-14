import { LogOutIcon, ShieldCheckIcon } from "lucide-react"

import { signOutAction } from "@/app/actions/auth"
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
import { requireAuth } from "@/lib/auth/session"
import { getServerI18n } from "@/lib/i18n/server"

export default async function DashboardPage() {
  const [session, { locale, t }] = await Promise.all([
    requireAuth(),
    getServerI18n(),
  ])

  return (
    <main className="mx-auto flex min-h-svh max-w-4xl flex-col gap-6 px-4 py-10 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheckIcon className="size-5 text-primary" />
          <h1 className="text-xl font-semibold">{t.nav.dashboard}</h1>
          <Badge variant="secondary">{t.roles[session.profile.role]}</Badge>
        </div>
        <div className="flex items-center gap-3">
          <LanguageSwitcher locale={locale} />
          <form action={signOutAction}>
            <Button type="submit" variant="outline" size="sm">
              <LogOutIcon data-icon="inline-start" />
              {t.nav.signOut}
            </Button>
          </form>
        </div>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>{session.profile.full_name}</CardTitle>
          <CardDescription>{session.email}</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Authenticated via Supabase Auth &amp; PostgreSQL RLS. Core procurement
          workflows, transaction creation, disputes, and payment tracking will be
          mounted here in Phases 3–5.
        </CardContent>
      </Card>
    </main>
  )
}
