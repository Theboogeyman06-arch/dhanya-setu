"use client"

import { AlertTriangleIcon } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

export default function WorkspaceError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="flex flex-col gap-4 py-8">
      <Alert variant="destructive">
        <AlertTriangleIcon />
        <AlertTitle>Something went wrong</AlertTitle>
        <AlertDescription>
          {error.message || "Unable to load this procurement view."}
        </AlertDescription>
      </Alert>
      <div>
        <Button variant="outline" size="sm" onClick={() => reset()}>
          Try Again
        </Button>
      </div>
    </div>
  )
}
