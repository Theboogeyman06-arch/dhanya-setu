"use client"

import { useActionState, useState } from "react"
import Link from "next/link"
import {
  ArrowUpRightIcon,
  CheckCircle2Icon,
  ClockIcon,
  SendIcon,
  ShieldCheckIcon,
} from "lucide-react"

import {
  addGrievanceMessageAction,
  escalateGrievanceAction,
  submitGrievanceFeedbackAction,
  triageGrievanceAction,
  type GrievanceActionState,
} from "@/app/actions/grievances"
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
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"

export function GrievanceDetailView({
  grievance,
  messages,
  events,
  hashValid,
  slaBreached,
  canTriage,
  isReporter,
  allowInternalNotes,
  labels,
}: {
  grievance: {
    id: string
    grievance_code: string
    tracking_token: string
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
    centre_label: string | null
    transaction_code: string | null
  }
  messages: Array<{
    id: string
    author_role: string
    message_text: string
    is_internal: boolean
    created_at: string
  }>
  events: Array<{
    id: string
    sequence_no: number
    event_type: string
    actor_role: string
    event_hash: string
    created_at: string
  }>
  hashValid: boolean
  slaBreached: boolean
  canTriage: boolean
  isReporter: boolean
  allowInternalNotes: boolean
  labels: {
    categoryLabel: string
    statusLabel: string
    priorityLabel: string
    slaDue: string
    slaBreached: string
    escalationLevel: string
    atrTitle: string
    escalateButton: string
    triageTitle: string
    updateStatusLabel: string
    publicUpdateLabel: string
    saveTriage: string
    confirmOrReopenTitle: string
    acceptAndClose: string
    reopenPlaceholder: string
    reopenButton: string
    messagesTitle: string
    internalBadge: string
    replyPlaceholder: string
    postMessageButton: string
    internalNoteLabel: string
    trackingLinkLabel: string
    auditTrailTitle: string
    savingLabel: string
    sendingLabel: string
    eventsCheckedLabel: string
    integrityIssueLabel: string
    triageStatuses: Array<{ value: string; label: string }>
    roleLabels: Record<string, string>
  }
}) {
  const [triageStatus, setTriageStatus] = useState<string>("under_investigation")
  const [triageState, triageAction, triagePending] = useActionState<
    GrievanceActionState | undefined,
    FormData
  >(triageGrievanceAction, undefined)

  const [msgState, msgAction, msgPending] = useActionState<
    GrievanceActionState | undefined,
    FormData
  >(addGrievanceMessageAction, undefined)

  const [escState, escAction, escPending] = useActionState<
    GrievanceActionState | undefined,
    FormData
  >(escalateGrievanceAction, undefined)

  const [fbState, fbAction, fbPending] = useActionState<
    GrievanceActionState | undefined,
    FormData
  >(submitGrievanceFeedbackAction, undefined)

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="font-mono text-lg">
                  {grievance.grievance_code}
                </CardTitle>
                <StatusBadge
                  status={grievance.status}
                  label={labels.statusLabel}
                />
                <Badge variant="outline">
                  {labels.escalationLevel} {grievance.escalation_level}
                </Badge>
                {slaBreached ? (
                  <Badge variant="destructive">
                    <ClockIcon data-icon="inline-start" />
                    {labels.slaBreached}
                  </Badge>
                ) : null}
              </div>
              <CardDescription>
                {labels.categoryLabel} · {labels.priorityLabel} ·{" "}
                {new Date(grievance.created_at).toLocaleString("en-IN")}
              </CardDescription>
            </div>

            <Button
              size="xs"
              variant="outline"
              render={<Link href={`/grievances/track/${grievance.tracking_token}`} />}
              nativeButton={false}
            >
              <ArrowUpRightIcon data-icon="inline-start" />
              {labels.trackingLinkLabel}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-4 text-sm">
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-semibold">{grievance.subject}</h2>
            <p className="whitespace-pre-wrap text-muted-foreground">
              {grievance.description}
            </p>
          </div>

          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
            <span>
              {labels.slaDue}:{" "}
              {new Date(grievance.sla_due_at).toLocaleDateString("en-IN")}
            </span>
            {grievance.centre_label ? (
              <span>· {grievance.centre_label}</span>
            ) : null}
            {grievance.transaction_code ? (
              <span className="font-mono">· {grievance.transaction_code}</span>
            ) : null}
          </div>

          {grievance.atr_summary ? (
            <Alert>
              <CheckCircle2Icon />
              <AlertTitle>{labels.atrTitle}</AlertTitle>
              <AlertDescription>{grievance.atr_summary}</AlertDescription>
            </Alert>
          ) : null}

          {grievance.escalation_level < 3 &&
          !["resolved", "closed"].includes(grievance.status) &&
          (isReporter || canTriage) ? (
            <form action={escAction} className="flex items-center gap-2">
              <input type="hidden" name="grievanceId" value={grievance.id} />
              <Button
                type="submit"
                size="xs"
                variant="outline"
                disabled={escPending}
              >
                {escPending ? <Spinner data-icon="inline-start" /> : null}
                {labels.escalateButton}
              </Button>
              {escState?.error ? (
                <span className="text-xs text-destructive">
                  {escState.error}
                </span>
              ) : null}
            </form>
          ) : null}
        </CardContent>
      </Card>

      {/* Triage Panel for Managers / Platform Admins */}
      {canTriage ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{labels.triageTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <form action={triageAction} className="flex flex-col gap-4">
              <input type="hidden" name="grievanceId" value={grievance.id} />
              <input type="hidden" name="status" value={triageStatus} />

              {triageState?.error ? (
                <Alert variant="destructive">
                  <AlertDescription>{triageState.error}</AlertDescription>
                </Alert>
              ) : null}

              <FieldGroup>
                <Field>
                  <FieldLabel>{labels.updateStatusLabel}</FieldLabel>
                  <Select
                    items={labels.triageStatuses}
                    value={triageStatus}
                    onValueChange={(v) => v && setTriageStatus(v)}
                  >
                    <SelectTrigger className="w-full sm:max-w-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {labels.triageStatuses.map((s) => (
                          <SelectItem key={s.value} value={s.value}>
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>

                <Field>
                  <FieldLabel htmlFor="atrSummary">{labels.atrTitle}</FieldLabel>
                  <Textarea
                    id="atrSummary"
                    name="atrSummary"
                    rows={3}
                    defaultValue={grievance.atr_summary ?? ""}
                    placeholder={labels.atrTitle}
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="publicNote">
                    {labels.publicUpdateLabel}
                  </FieldLabel>
                  <Input
                    id="publicNote"
                    name="publicNote"
                    placeholder={labels.publicUpdateLabel}
                  />
                </Field>
              </FieldGroup>

              <div>
                <Button type="submit" size="sm" disabled={triagePending}>
                  {triagePending ? (
                    <>
                      <Spinner data-icon="inline-start" />
                      {labels.savingLabel}
                    </>
                  ) : (
                    labels.saveTriage
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Reporter Feedback / Reopen when Resolved */}
      {isReporter && grievance.status === "resolved" ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {labels.confirmOrReopenTitle}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {fbState?.error ? (
              <Alert variant="destructive">
                <AlertDescription>{fbState.error}</AlertDescription>
              </Alert>
            ) : null}
            <div className="flex flex-wrap gap-3">
              <form action={fbAction}>
                <input type="hidden" name="grievanceId" value={grievance.id} />
                <input type="hidden" name="actionType" value="rate" />
                <input type="hidden" name="rating" value="5" />
                <Button type="submit" size="sm" disabled={fbPending}>
                  {labels.acceptAndClose}
                </Button>
              </form>
              <form action={fbAction} className="flex gap-2">
                <input type="hidden" name="grievanceId" value={grievance.id} />
                <input type="hidden" name="actionType" value="reopen" />
                <Input
                  name="reopenReason"
                  placeholder={labels.reopenPlaceholder}
                  className="h-8"
                  required
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="destructive"
                  disabled={fbPending}
                >
                  {labels.reopenButton}
                </Button>
              </form>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Conversation Thread */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {labels.messagesTitle} ({messages.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {messages.map((m) => (
            <div
              key={m.id}
              className="flex flex-col gap-1 rounded-lg border p-3 text-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="outline">
                    {labels.roleLabels[m.author_role] ?? m.author_role}
                  </Badge>
                  {m.is_internal ? (
                    <Badge variant="secondary">{labels.internalBadge}</Badge>
                  ) : null}
                </div>
                <span className="text-xs text-muted-foreground">
                  {new Date(m.created_at).toLocaleString("en-IN")}
                </span>
              </div>
              <p className="text-sm">{m.message_text}</p>
            </div>
          ))}

          <Separator />

          <form action={msgAction} className="flex flex-col gap-3">
            <input type="hidden" name="grievanceId" value={grievance.id} />
            {msgState?.error ? (
              <Alert variant="destructive">
                <AlertDescription>{msgState.error}</AlertDescription>
              </Alert>
            ) : null}
            <Textarea
              name="messageText"
              rows={2}
              placeholder={labels.replyPlaceholder}
              required
            />
            {allowInternalNotes ? (
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input type="checkbox" name="isInternal" />
                <span>{labels.internalNoteLabel}</span>
              </label>
            ) : null}
            <div>
              <Button type="submit" size="sm" disabled={msgPending}>
                {msgPending ? (
                  <>
                    <Spinner data-icon="inline-start" />
                    {labels.sendingLabel}
                  </>
                ) : (
                  <>
                    <SendIcon data-icon="inline-start" />
                    {labels.postMessageButton}
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Append-Only Event Chain */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheckIcon className="size-4 text-primary" />
              {labels.auditTrailTitle}
            </CardTitle>
            <StatusBadge
              status={hashValid ? "verified" : "rejected"}
              label={
                hashValid
                  ? `${events.length} ${labels.eventsCheckedLabel}`
                  : labels.integrityIssueLabel
              }
            />
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {events.map((ev) => (
            <div
              key={ev.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="font-mono">
                  #{ev.sequence_no}
                </Badge>
                <span className="font-medium">{ev.event_type}</span>
                <Badge variant="secondary">
                  {labels.roleLabels[ev.actor_role] ?? ev.actor_role}
                </Badge>
              </div>
              <span className="font-mono text-[11px] text-muted-foreground">
                {ev.event_hash.slice(0, 12)}… ·{" "}
                {new Date(ev.created_at).toLocaleString("en-IN")}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
