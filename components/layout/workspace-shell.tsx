"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Building2Icon,
  FileSpreadsheetIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  MenuIcon,
  PlusCircleIcon,
  ScaleIcon,
  SettingsIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  UsersIcon,
  WalletIcon,
  WheatIcon,
} from "lucide-react"

import { signOutAction } from "@/app/actions/auth"
import { LanguageSwitcher } from "@/components/shared/language-switcher"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import type { UserRole } from "@/lib/auth/roles"
import type { Locale } from "@/lib/i18n/types"
import { cn } from "@/lib/utils"

type NavItem = {
  href: string
  label: string
  icon: React.ComponentType
  roles: UserRole[]
}

function NavLinks({
  navItems,
  pathname,
}: {
  navItems: NavItem[]
  pathname: string
}) {
  return (
    <nav className="flex flex-col gap-1">
      {navItems.map((item) => {
        const Icon = item.icon
        const active =
          pathname === item.href ||
          (item.href === "/admin" && pathname.startsWith("/admin/buyers")) ||
          (item.href !== "/dashboard" &&
            item.href !== "/transactions" &&
            item.href !== "/admin" &&
            pathname.startsWith(`${item.href}/`)) ||
          (item.href === "/transactions" &&
            pathname.startsWith("/transactions/") &&
            pathname !== "/transactions/new")

        return (
          <Button
            key={item.href}
            variant={active ? "secondary" : "ghost"}
            size="sm"
            className={cn(
              "justify-start",
              active && "font-medium text-foreground"
            )}
            render={<Link href={item.href} />}
            nativeButton={false}
          >
            <Icon />
            <span>{item.label}</span>
          </Button>
        )
      })}
    </nav>
  )
}

export function WorkspaceShell({
  children,
  locale,
  userName,
  userRole,
  roleLabel,
  brandName,
  demoBanner,
  signOutLabel,
  navLabels,
}: {
  children: React.ReactNode
  locale: Locale
  userName: string
  userRole: UserRole
  roleLabel: string
  brandName: string
  demoBanner: string
  signOutLabel: string
  navLabels: {
    dashboard: string
    transactions: string
    newTransaction: string
    farmers: string
    disputes: string
    payments: string
    centres: string
    policies: string
    admin: string
    audit: string
    verification: string
    settings: string
  }
}) {
  const pathname = usePathname()

  const allNavItems: NavItem[] = [
    {
      href: "/dashboard",
      label: navLabels.dashboard,
      icon: LayoutDashboardIcon,
      roles: ["operator", "centre_manager", "buyer_admin", "auditor", "platform_admin"],
    },
    {
      href: "/transactions",
      label: navLabels.transactions,
      icon: FileSpreadsheetIcon,
      roles: [
        "operator",
        "centre_manager",
        "buyer_admin",
        "auditor",
        "platform_admin",
        "farmer",
      ],
    },
    {
      href: "/transactions/new",
      label: navLabels.newTransaction,
      icon: PlusCircleIcon,
      roles: ["operator", "centre_manager", "buyer_admin"],
    },
    {
      href: "/farmers",
      label: navLabels.farmers,
      icon: UsersIcon,
      roles: ["operator", "centre_manager", "buyer_admin", "auditor", "platform_admin"],
    },
    {
      href: "/centres",
      label: navLabels.centres,
      icon: Building2Icon,
      roles: ["operator", "centre_manager", "buyer_admin", "auditor", "platform_admin"],
    },
    {
      href: "/policies",
      label: navLabels.policies,
      icon: ScaleIcon,
      roles: ["operator", "centre_manager", "buyer_admin", "auditor", "platform_admin"],
    },
    {
      href: "/disputes",
      label: navLabels.disputes,
      icon: ShieldAlertIcon,
      roles: ["operator", "centre_manager", "buyer_admin", "auditor", "platform_admin"],
    },
    {
      href: "/payments",
      label: navLabels.payments,
      icon: WalletIcon,
      roles: ["operator", "centre_manager", "buyer_admin", "auditor", "platform_admin"],
    },
    {
      href: "/admin",
      label: navLabels.admin,
      icon: ShieldCheckIcon,
      roles: ["platform_admin", "auditor"],
    },
    {
      href: "/admin/verification",
      label: navLabels.verification,
      icon: ShieldCheckIcon,
      roles: ["platform_admin"],
    },
    {
      href: "/admin/audit",
      label: navLabels.audit,
      icon: ShieldAlertIcon,
      roles: ["platform_admin", "auditor"],
    },
    {
      href: "/settings",
      label: navLabels.settings,
      icon: SettingsIcon,
      roles: [
        "operator",
        "centre_manager",
        "buyer_admin",
        "auditor",
        "platform_admin",
        "farmer",
      ],
    },
  ]

  const navItems = allNavItems.filter((item) => item.roles.includes(userRole))

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="no-print sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Sheet>
              <SheetTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="lg:hidden"
                    aria-label="Menu"
                  />
                }
              >
                <MenuIcon />
              </SheetTrigger>
              <SheetContent side="left" className="w-64">
                <SheetHeader>
                  <SheetTitle className="flex items-center gap-2">
                    <WheatIcon className="size-4 text-primary" />
                    {brandName}
                  </SheetTitle>
                </SheetHeader>
                <div className="flex flex-col gap-4 px-2 py-4">
                  <NavLinks navItems={navItems} pathname={pathname} />
                </div>
              </SheetContent>
            </Sheet>

            <Link href="/" className="flex items-center gap-2">
              <WheatIcon className="size-5 text-primary" />
              <span className="font-semibold tracking-tight">{brandName}</span>
            </Link>
            <Badge variant="outline" className="hidden sm:inline-flex">
              {roleLabel}
            </Badge>
          </div>

          <div className="flex items-center gap-3">
            <LanguageSwitcher locale={locale} />
            <span className="hidden text-xs text-muted-foreground md:inline">
              {userName}
            </span>
            <form action={signOutAction}>
              <Button type="submit" variant="outline" size="sm">
                <LogOutIcon data-icon="inline-start" />
                <span className="hidden sm:inline">{signOutLabel}</span>
              </Button>
            </form>
          </div>
        </div>
        {process.env.NEXT_PUBLIC_DEMO_MODE === "true" ? (
          <div className="border-t bg-muted/50 px-4 py-1 text-center text-[11px] text-muted-foreground">
            {demoBanner}
          </div>
        ) : null}
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-6 px-4 py-6 sm:px-6">
        <aside className="no-print hidden w-56 shrink-0 flex-col gap-4 lg:flex">
          <NavLinks navItems={navItems} pathname={pathname} />
          <Separator />
          <div className="flex flex-col gap-1 px-2 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{userName}</span>
            <span>{roleLabel}</span>
          </div>
        </aside>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  )
}
