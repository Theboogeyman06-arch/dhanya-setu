import Link from "next/link"
import { QrCodeIcon } from "lucide-react"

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

export default async function VerifyTokenNotFound() {
  const { t } = await getServerI18n()

  return (
    <main className="mx-auto flex min-h-svh max-w-xl flex-col justify-center px-4 py-12">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <QrCodeIcon />
          </EmptyMedia>
          <EmptyTitle>{t.common.receiptNotFoundTitle}</EmptyTitle>
          <EmptyDescription>{t.common.receiptNotFoundBody}</EmptyDescription>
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
