import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon } from "lucide-react"

import { GrievanceDetailView } from "@/components/grievances/grievance-detail-view"
import { Button } from "@/components/ui/button"
import { requireRole } from "@/lib/auth/session"
import { isGrievanceSlaBreached } from "@/lib/engine/grievance-sla"
import { verifyTransactionHashChain } from "@/lib/engine/hash-chain"
import { getServerI18n } from "@/lib/i18n/server"
import { createClient } from "@/lib/supabase/server"

export default async function WorkspaceGrievanceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const [{ id }, session, { locale, t }, supabase] = await Promise.all([
    params,
    requireRole(["operator", "centre_manager", "platform_admin"]),
    getServerI18n(),
    createClient(),
  ])

  const { data: g } = await supabase
    .from("grievances")
    .select(
      `
      *,
      procurement_centres ( name, name_kn ),
      procurement_transactions ( transaction_code ),
      grievance_messages ( * ),
      grievance_events ( * )
    `
    )
    .eq("id", id)
    .maybeSingle()

  if (!g) {
    notFound()
  }

  const centre = g.procurement_centres as unknown as {
    name: string
    name_kn: string | null
  } | null
  const txn = g.procurement_transactions as unknown as {
    transaction_code: string
  } | null

  const messages = (
    (g.grievance_messages as unknown as Array<{
      id: string
      author_role: string
      message_text: string
      is_internal: boolean
      created_at: string
    }>) ?? []
  ).sort(
    (a, b) =>
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  )

  const events = (
    (g.grievance_events as unknown as Array<{
      id: string
      sequence_no: number
      event_type: string
      actor_id: string | null
      actor_role: string
      payload_canonical_json: string
      prev_hash: string
      event_hash: string
      created_at: string
    }>) ?? []
  ).sort((a, b) => a.sequence_no - b.sequence_no)

  const hashCheck = verifyTransactionHashChain(
    events.map((e) => ({
      sequenceNo: e.sequence_no,
      eventType: e.event_type,
      actorId: e.actor_id,
      actorRole: e.actor_role,
      createdAt: e.created_at,
      payloadCanonicalJson: e.payload_canonical_json,
      prevHash: e.prev_hash,
      eventHash: e.event_hash,
    }))
  )

  const canTriage =
    session.profile.role === "platform_admin" ||
    (session.profile.role === "centre_manager" &&
      !(g.category === "staff_conduct" && Number(g.escalation_level) >= 2))

  const isReporter = g.reporter_profile_id === session.userId
  const allowInternalNotes = [
    "operator",
    "centre_manager",
    "platform_admin",
  ].includes(session.profile.role)

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          render={<Link href="/grievances" />}
          nativeButton={false}
        >
          <ArrowLeftIcon data-icon="inline-start" />
          {t.nav.grievances}
        </Button>
      </div>

      <GrievanceDetailView
        grievance={{
          id: g.id,
          grievance_code: g.grievance_code,
          tracking_token: g.tracking_token,
          reporter_type: g.reporter_type,
          category: g.category,
          priority: g.priority,
          subject: g.subject,
          description: g.description,
          status: g.status,
          escalation_level: Number(g.escalation_level),
          sla_due_at: g.sla_due_at,
          atr_summary: g.atr_summary,
          satisfaction_rating: g.satisfaction_rating,
          created_at: g.created_at,
          centre_label: centre
            ? locale === "kn" && centre.name_kn
              ? centre.name_kn
              : centre.name
            : null,
          transaction_code: txn?.transaction_code ?? null,
        }}
        messages={messages}
        events={events}
        hashValid={hashCheck.valid}
        slaBreached={isGrievanceSlaBreached(g.sla_due_at, g.status)}
        canTriage={canTriage}
        isReporter={isReporter}
        allowInternalNotes={allowInternalNotes}
        labels={{
          categoryLabel:
            t.grievances.categories[
              g.category as keyof typeof t.grievances.categories
            ] ?? g.category,
          statusLabel:
            t.statuses[g.status as keyof typeof t.statuses] ?? g.status,
          priorityLabel:
            t.grievances.priorities[
              g.priority as keyof typeof t.grievances.priorities
            ] ?? g.priority,
          slaDue: t.grievances.slaDue,
          slaBreached: t.grievances.slaBreached,
          escalationLevel: t.grievances.escalationLevel,
          atrTitle: t.grievances.atrTitle,
          escalateButton: t.grievances.escalateButton,
          triageTitle: t.grievances.triageTitle,
          updateStatusLabel: t.grievances.updateStatusLabel,
          publicUpdateLabel: t.grievances.publicUpdateLabel,
          saveTriage: t.grievances.saveTriage,
          confirmOrReopenTitle: t.grievances.confirmOrReopenTitle,
          acceptAndClose: t.grievances.acceptAndClose,
          reopenPlaceholder: t.grievances.reopenPlaceholder,
          reopenButton: t.grievances.reopenButton,
          messagesTitle: t.grievances.messagesTitle,
          internalBadge: t.grievances.internalBadge,
          replyPlaceholder: t.grievances.replyPlaceholder,
          postMessageButton: t.grievances.postMessageButton,
          internalNoteLabel: t.grievances.internalNoteLabel,
          trackingLinkLabel: t.grievances.trackingLinkLabel,
          auditTrailTitle: t.grievances.auditTrailTitle,
          savingLabel: t.common.saving,
          sendingLabel: t.farmerPortal.sendingOtp,
          eventsCheckedLabel: t.common.eventsChecked,
          integrityIssueLabel: t.transactions.integrityIssue,
          triageStatuses: [
            { value: "acknowledged", label: t.statuses.acknowledged },
            { value: "under_investigation", label: t.statuses.under_investigation },
            { value: "action_taken", label: t.statuses.action_taken },
            { value: "resolved", label: t.statuses.resolved },
            { value: "closed", label: t.statuses.closed },
          ],
          roleLabels: {
            ...t.roles,
            buyer_admin: t.roles.centre_manager,
            auditor: t.roles.platform_admin,
          },
        }}
      />
    </div>
  )
}
