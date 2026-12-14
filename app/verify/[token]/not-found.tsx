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

export default function VerifyTokenNotFound() {
  return (
    <main className="mx-auto flex min-h-svh max-w-xl flex-col justify-center px-4 py-12">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <QrCodeIcon />
          </EmptyMedia>
          <EmptyTitle>Verification Record Not Found</EmptyTitle>
          <EmptyDescription>
            This QR code or verification token does not match an active
            procurement record.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button render={<Link href="/" />} nativeButton={false}>
            Back to Home
          </Button>
        </EmptyContent>
      </Empty>
    </main>
  )
}
