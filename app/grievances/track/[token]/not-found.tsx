import Link from "next/link"
import { MessageSquareWarningIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { getServerI18n } from "@/lib/i18n/server"

export default async function GrievanceTrackNotFound() {
  const { t } = await getServerI18n()

  return (
    <main className="mx-auto flex min-h-svh max-w-xl flex-col justify-center px-4 py-12">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MessageSquareWarningIcon />
          </EmptyMedia>
          <EmptyTitle>{t.grievances.ticketNotFoundTitle}</EmptyTitle>
          <EmptyDescription>
            {t.grievances.ticketNotFoundBody}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button render={<Link href="/" />} nativeButton={false}>
            {t.common.backHome}
          </Button>
        </EmptyContent>
      </Empty>
    </main>
  )
}
