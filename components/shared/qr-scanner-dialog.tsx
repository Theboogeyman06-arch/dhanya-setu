"use client"

import { useEffect, useRef, useState } from "react"
import jsQR from "jsqr"
import { CameraIcon, CheckCircle2Icon } from "lucide-react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

export function QrScannerDialog({
  triggerLabel,
  title,
  hint,
  cameraErrorLabel,
  closeLabel,
  continuous = false,
  buttonVariant = "outline",
  buttonSize = "sm",
  onScanned,
}: {
  triggerLabel?: string
  title: string
  hint: string
  cameraErrorLabel: string
  closeLabel: string
  continuous?: boolean
  buttonVariant?: "default" | "outline" | "ghost"
  buttonSize?: "sm" | "lg" | "default" | "icon-sm"
  onScanned: (decoded: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [lastScanned, setLastScanned] = useState<string | null>(null)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const onScannedRef = useRef(onScanned)
  const cooldownRef = useRef<{ value: string; at: number }>({ value: "", at: 0 })

  useEffect(() => {
    onScannedRef.current = onScanned
  }, [onScanned])

  useEffect(() => {
    if (!open) return

    let cancelled = false
    let rafId = 0
    let stream: MediaStream | null = null

    async function startCamera() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          if (!cancelled) setCameraError(cameraErrorLabel)
          return
        }

        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        })

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }

        setCameraError(null)
        const video = videoRef.current
        if (!video) return
        video.srcObject = stream
        await video.play()

        const tick = () => {
          if (cancelled) return
          const v = videoRef.current
          const canvas = canvasRef.current
          if (v && canvas && v.readyState >= 2 && v.videoWidth > 0) {
            canvas.width = v.videoWidth
            canvas.height = v.videoHeight
            const ctx = canvas.getContext("2d", { willReadFrequently: true })
            if (ctx) {
              ctx.drawImage(v, 0, 0, canvas.width, canvas.height)
              const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
              const result = jsQR(img.data, img.width, img.height, {
                inversionAttempts: "dontInvert",
              })
              if (result?.data) {
                const now = Date.now()
                const sameWithinCooldown =
                  cooldownRef.current.value === result.data &&
                  now - cooldownRef.current.at < 1500
                if (!sameWithinCooldown) {
                  cooldownRef.current = { value: result.data, at: now }
                  setLastScanned(result.data)
                  onScannedRef.current(result.data)
                  if (!continuous) {
                    setOpen(false)
                    return
                  }
                }
              }
            }
          }
          rafId = requestAnimationFrame(tick)
        }

        rafId = requestAnimationFrame(tick)
      } catch {
        if (!cancelled) {
          setCameraError(cameraErrorLabel)
        }
      }
    }

    void startCamera()

    return () => {
      cancelled = true
      if (rafId) cancelAnimationFrame(rafId)
      if (stream) {
        stream.getTracks().forEach((t) => t.stop())
      }
    }
  }, [open, continuous, cameraErrorLabel])

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setCameraError(null)
          setLastScanned(null)
        }
        setOpen(next)
      }}
    >
      <DialogTrigger
        render={
          <Button
            type="button"
            variant={buttonVariant}
            size={buttonSize}
            aria-label={title}
          />
        }
      >
        <CameraIcon
          data-icon={triggerLabel ? "inline-start" : undefined}
        />
        {triggerLabel ?? null}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{hint}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          {cameraError ? (
            <Alert variant="destructive">
              <AlertDescription>{cameraError}</AlertDescription>
            </Alert>
          ) : (
            <div className="relative aspect-square w-full overflow-hidden rounded-lg border bg-black">
              <video
                ref={videoRef}
                playsInline
                muted
                className="size-full object-cover"
              />
              <canvas ref={canvasRef} className="hidden" />
              <div className="pointer-events-none absolute inset-8 rounded-lg border-2 border-primary/70" />
            </div>
          )}

          {lastScanned ? (
            <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-xs">
              <CheckCircle2Icon className="size-4 shrink-0 text-primary" />
              <span className="truncate font-mono">{lastScanned}</span>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
          >
            {closeLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
