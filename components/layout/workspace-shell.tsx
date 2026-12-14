"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Building2Icon,
  FileSpreadsheetIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  MessageSquareWarningIcon,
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
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import type { UserRole } from "@/lib/auth/roles"
import type { Locale } from "@/lib/i18n/types"

type NavItem = {
  href: string
  label: string
  icon: React.ComponentType
  roles: UserRole[]
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length === 0) return "FT"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function isRouteActive(pathname: string, href: string): boolean {
  if (pathname === href) return true
  if (href === "/admin" && pathname.startsWith("/admin/buyers")) return true
  if (
    href !== "/dashboard" &&
    href !== "/transactions" &&
    href !== "/admin" &&
    pathname.startsWith(`${href}/`)
  ) {
    return true
  }
  if (
    href === "/transactions" &&
    pathname.startsWith("/transactions/") &&
    pathname !== "/transactions/new"
  ) {
    return true
  }
  return false
}

export function WorkspaceShell({
  children,
  locale,
  userName,
  userRole,
  roleLabel,
  brandName,
  signOutLabel,
  navLabels,
}: {
  children: React.ReactNode
  locale: Locale
  userName: string
  userRole: UserRole
  roleLabel: string
  brandName: string
  signOutLabel: string
  navLabels: {
    groupProcurement: string
    groupAccountability: string
    groupOversight: string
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
    grievances: string
    adminGrievances: string
    settings: string
  }
}) {
  const pathname = usePathname()

  const procurementItems = (
    [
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
        roles: ["operator", "centre_manager", "buyer_admin", "auditor", "platform_admin", "farmer"],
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
    ] satisfies NavItem[]
  ).filter((item) => item.roles.includes(userRole))

  const allAccountability: NavItem[] = [
    {
      href: "/disputes",
      label: navLabels.disputes,
      icon: ShieldAlertIcon,
      roles: ["operator", "centre_manager", "buyer_admin", "auditor", "platform_admin"],
    },
    {
      href: "/grievances",
      label: navLabels.grievances,
      icon: MessageSquareWarningIcon,
      roles: ["operator", "centre_manager", "buyer_admin", "auditor", "platform_admin"],
    },
    {
      href: "/payments",
      label: navLabels.payments,
      icon: WalletIcon,
      roles: ["operator", "centre_manager", "buyer_admin", "auditor", "platform_admin"],
    },
  ]
  const accountabilityItems = allAccountability.filter((item) =>
    item.roles.includes(userRole)
  )

  const oversightItems = (
    [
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
        href: "/admin/grievances",
        label: navLabels.adminGrievances,
        icon: MessageSquareWarningIcon,
        roles: ["platform_admin", "auditor"],
      },
      {
        href: "/settings",
        label: navLabels.settings,
        icon: SettingsIcon,
        roles: ["operator", "centre_manager", "buyer_admin", "auditor", "platform_admin", "farmer"],
      },
    ] satisfies NavItem[]
  ).filter((item) => item.roles.includes(userRole))

  function renderGroup(title: string, items: NavItem[]) {
    if (items.length === 0) return null
    return (
      <SidebarGroup>
        <SidebarGroupLabel>{title}</SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>
            {items.map((item) => {
              const Icon = item.icon
              const active = isRouteActive(pathname, item.href)
              return (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    isActive={active}
                    tooltip={item.label}
                    render={<Link href={item.href} />}
                  >
                    <Icon />
                    <span>{item.label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )
            })}
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    )
  }

  return (
    <SidebarProvider>
      <Sidebar variant="inset" className="no-print">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" render={<Link href="/" />}>
                <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <WheatIcon className="size-4" />
                </div>
                <div className="flex flex-col gap-0.5 leading-none">
                  <span className="font-semibold">{brandName}</span>
                  <span className="text-xs text-muted-foreground">
                    {roleLabel}
                  </span>
                </div>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent>
          {renderGroup(navLabels.groupProcurement, procurementItems)}
          {renderGroup(navLabels.groupAccountability, accountabilityItems)}
          {renderGroup(navLabels.groupOversight, oversightItems)}
        </SidebarContent>

        <SidebarFooter>
          <div className="flex items-center justify-between gap-2 rounded-lg border bg-card p-2">
            <div className="flex min-w-0 items-center gap-2">
              <Avatar className="size-8">
                <AvatarFallback className="text-xs">
                  {getInitials(userName)}
                </AvatarFallback>
              </Avatar>
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-xs font-medium">{userName}</span>
                <span className="truncate text-[11px] text-muted-foreground">
                  {roleLabel}
                </span>
              </div>
            </div>
            <form action={signOutAction}>
              <Button
                type="submit"
                variant="ghost"
                size="icon-sm"
                title={signOutLabel}
                aria-label={signOutLabel}
              >
                <LogOutIcon />
              </Button>
            </form>
          </div>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset>
        <header className="no-print sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b bg-background/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-2">
            <SidebarTrigger />
            <Separator orientation="vertical" className="mr-1 h-4" />
            <Badge variant="outline">{roleLabel}</Badge>
          </div>
          <LanguageSwitcher locale={locale} />
        </header>

        <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 sm:p-6">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
