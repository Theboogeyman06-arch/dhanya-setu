import { LanguageSwitcher } from "@/components/shared/language-switcher"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { requireAuth } from "@/lib/auth/session"
import { getServerI18n } from "@/lib/i18n/server"

export default async function SettingsPage() {
  const [session, { locale, t }] = await Promise.all([
    requireAuth(),
    getServerI18n(),
  ])

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t.admin.settingsTitle}
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage interface language and view authenticated account details.
        </p>
      </div>

      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>{session.profile.full_name}</CardTitle>
          <CardDescription>{session.email}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Role</span>
            <Badge variant="secondary">{t.roles[session.profile.role]}</Badge>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">
              Language / ಭಾಷೆ
            </span>
            <LanguageSwitcher locale={locale} />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
