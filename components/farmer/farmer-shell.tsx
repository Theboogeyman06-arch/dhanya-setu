"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  HomeIcon,
  LogOutIcon,
  MessageSquareWarningIcon,
  ReceiptTextIcon,
  WheatIcon,
} from "lucide-react"

import { signOutAction } from "@/app/actions/auth"
import { LanguageSwitcher } from "@/components/shared/language-switcher"
import { Button } from "@/components/ui/button"
import type { Locale } from "@/lib/i18n/types"
import { cn } from "@/lib/utils"

export function FarmerShell({
  children,
  locale,
  farmerName,
  brandName,
  signOutLabel,
  navLabels,
}: {
  children: React.ReactNode
  locale: Locale
  farmerName: string
  brandName: string
  signOutLabel: string
  navLabels: {
    home: string
    sales: string
    grievances: string
  }
}) {
  const pathname = usePathname()

  const items = [
    { href: "/farmer", label: navLabels.home, icon: HomeIcon },
    { href: "/farmer/sales", label: navLabels.sales, icon: ReceiptTextIcon },
    {
      href: "/farmer/grievances",
      label: navLabels.grievances,
      icon: MessageSquareWarningIcon,
    },
  ]

  return (
    <div className="flex min-h-svh flex-col bg-background pb-20 sm:pb-8">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4">
          <Link href="/farmer" className="flex items-center gap-2">
            <WheatIcon className="size-5 text-primary" />
            <span className="font-semibold">{brandName}</span>
          </Link>

          <div className="flex items-center gap-2">
            <LanguageSwitcher locale={locale} />
            <form action={signOutAction}>
              <Button type="submit" variant="ghost" size="sm">
                <LogOutIcon data-icon="inline-start" />
                <span className="sr-only sm:not-sr-only">{signOutLabel}</span>
              </Button>
            </form>
          </div>
        </div>
      </header>

      {/* Desktop / Tablet horizontal pill nav */}
      <div className="mx-auto hidden w-full max-w-3xl items-center justify-between gap-3 px-4 pt-5 sm:flex">
        <nav className="flex items-center gap-2">
          {items.map((item) => {
            const Icon = item.icon
            const active =
              item.href === "/farmer"
                ? pathname === "/farmer"
                : pathname.startsWith(item.href)
            return (
              <Button
                key={item.href}
                variant={active ? "default" : "outline"}
                size="sm"
                render={<Link href={item.href} />}
                nativeButton={false}
              >
                <Icon data-icon="inline-start" />
                {item.label}
              </Button>
            )
          })}
        </nav>
        <span className="text-xs text-muted-foreground">{farmerName}</span>
      </div>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-5">
        {children}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t bg-background sm:hidden">
        {items.map((item) => {
          const Icon = item.icon
          const active =
            item.href === "/farmer"
              ? pathname === "/farmer"
              : pathname.startsWith(item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-1 py-2.5 text-xs",
                active
                  ? "font-semibold text-primary"
                  : "text-muted-foreground"
              )}
            >
              <Icon className="size-5" />
              <span>{item.label}</span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
