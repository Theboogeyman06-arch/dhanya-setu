import { WorkspaceShell } from "@/components/layout/workspace-shell"
import { requireAuth } from "@/lib/auth/session"
import { getServerI18n } from "@/lib/i18n/server"

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const [session, { locale, t }] = await Promise.all([
    requireAuth(),
    getServerI18n(),
  ])

  return (
    <WorkspaceShell
      locale={locale}
      userName={session.profile.full_name}
      userRole={session.profile.role}
      roleLabel={t.roles[session.profile.role]}
      brandName={t.brand.name}
      signOutLabel={t.nav.signOut}
      navLabels={{
        groupProcurement: t.nav.groupProcurement,
        groupAccountability: t.nav.groupAccountability,
        groupOversight: t.nav.groupOversight,
        dashboard: t.nav.dashboard,
        transactions: t.nav.transactions,
        newTransaction: t.nav.newTransaction,
        farmers: t.nav.farmers,
        disputes: t.nav.disputes,
        payments: t.nav.payments,
        centres: t.nav.centres,
        policies: t.nav.policies,
        admin: t.nav.admin,
        audit: t.nav.audit,
        verification: t.nav.verification,
        grievances: t.nav.grievances,
        adminGrievances: t.nav.adminGrievances,
        settings: t.nav.settings,
      }}
    >
      {children}
    </WorkspaceShell>
  )
}
