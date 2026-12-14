import Link from "next/link"
import { notFound } from "next/navigation"
import { CheckCircle2Icon, ClockIcon, ShieldCheckIcon, WheatIcon } from "lucide-react"

import { LanguageSwitcher } from "@/components/shared/language-switcher"
import { StatusBadge } from "@/components/shared/status-badge"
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
import { isGrievanceSlaBreached } from "@/lib/engine/grievance-sla"
import { verifyTransactionHashChain } from "@/lib/engine/hash-chain"
import { getServerI18n } from "@/lib/i18n/server"
import { createClient } from "@/lib/supabase/server"

type PublicGrievanceDTO = {
  grievance: {
    grievance_code: string
    reporter_type: string
    category: string
    priority: string
    subject: string
    description: string
    status: string
    escalation_level: number
    sla_due_at: string
    atr_summary: string | null
    satisfaction_rating: number | null
    created_at: string
    acknowledged_at: string | null
    resolved_at: string | null
    centre_name: string | null
    centre_name_kn: string | null
    org_name: string | null
    org_name_kn: string | null
    transaction_code: string | null
  }
  messages: Array<{
    author_role: string
    message_text: string
    created_at: string
  }>
  events: Array<{
    sequence_no: number
    event_type: string
    actor_role: string
    payload_canonical_json: string
    prev_hash: string
    event_hash: string
    created_at: string
  }>
}

export default async function PublicGrievanceTrackPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const [{ token }, { locale, t }, supabase] = await Promise.all([
    params,
    getServerI18n(),
    createClient(),
  ])

  const { data } = await supabase.rpc("get_public_grievance_by_token", {
    p_token: token,
  })

  if (!data) {
    notFound()
  }

  const dto = data as PublicGrievanceDTO
  const g = dto.grievance
  const breached = isGrievanceSlaBreached(g.sla_due_at, g.status)
  const hashCheck = verifyTransactionHashChain(
    dto.events.map((e) => ({
      sequenceNo: e.sequence_no,
      eventType: e.event_type,
      actorId: null,
      actorRole: e.actor_role,
      createdAt: e.created_at,
      payloadCanonicalJson: e.payload_canonical_json,
      prevHash: e.prev_hash,
      eventHash: e.event_hash,
    }))
  )

  return (
    <main className="mx-auto flex min-h-svh max-w-2xl flex-col gap-5 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <WheatIcon className="size-5 text-primary" />
          <span className="font-semibold">{t.brand.name}</span>
          <Badge variant="secondary">{t.brand.regionBadge}</Badge>
        </div>
        <div className="flex items-center gap-2">
          <LanguageSwitcher locale={locale} />
          <Button
            variant="ghost"
            size="xs"
            render={<Link href="/" />}
            nativeButton={false}
          >
            {t.auth.backHome}
          </Button>
        </div>
      </header>

      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">
          {t.grievances.publicTrackerTitle}
        </h1>
        <p className="text-xs text-muted-foreground">
          {t.grievances.publicTrackerSubtitle}
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="font-mono text-lg">
              {g.grievance_code}
            </CardTitle>
            <StatusBadge
              status={g.status}
              label={t.statuses[g.status as keyof typeof t.statuses] ?? g.status}
            />
            <Badge variant="outline">
              {t.grievances.escalationLevel} {g.escalation_level}
            </Badge>
            {breached ? (
              <Badge variant="destructive">
                <ClockIcon data-icon="inline-start" />
                {t.grievances.slaBreached}
              </Badge>
            ) : null}
          </div>
          <CardDescription>
            {t.grievances.categories[
              g.category as keyof typeof t.grievances.categories
            ] ?? g.category}{" "}
            · {t.grievances.slaDue}:{" "}
            {new Date(g.sla_due_at).toLocaleDateString("en-IN")}
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-4 text-sm">
          <div>
            <h2 className="font-semibold">{g.subject}</h2>
            <p className="mt-1 text-muted-foreground">{g.description}</p>
          </div>

          {g.centre_name || g.transaction_code ? (
            <div className="text-xs text-muted-foreground">
              {locale === "kn" && g.centre_name_kn
                ? g.centre_name_kn
                : g.centre_name}
              {g.transaction_code ? ` · ${g.transaction_code}` : ""}
            </div>
          ) : null}

          {g.atr_summary ? (
            <Alert>
              <CheckCircle2Icon />
              <AlertTitle>{t.grievances.atrTitle}</AlertTitle>
              <AlertDescription>{g.atr_summary}</AlertDescription>
            </Alert>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t.grievances.messagesTitle} ({dto.messages.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {dto.messages.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {t.grievances.noPublicUpdates}
            </p>
          ) : (
            dto.messages.map((m, idx) => (
              <div
                key={`${m.created_at}-${idx}`}
                className="flex flex-col gap-1 rounded-lg border p-3 text-sm"
              >
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <Badge variant="outline">
                    {t.roles[m.author_role as keyof typeof t.roles] ??
                      m.author_role}
                  </Badge>
                  <span>
                    {new Date(m.created_at).toLocaleString("en-IN")}
                  </span>
                </div>
                <p>{m.message_text}</p>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheckIcon className="size-4 text-primary" />
              {t.transparency.hashChainIntact}
            </CardTitle>
            <StatusBadge
              status={hashCheck.valid ? "verified" : "rejected"}
              label={
                hashCheck.valid
                  ? `${hashCheck.checkedCount}/${dto.events.length} ${t.common.eventsChecked}`
                  : t.transactions.integrityIssue
              }
            />
          </div>
        </CardHeader>
      </Card>
    </main>
  )
}
