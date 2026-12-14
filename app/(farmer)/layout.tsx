import { redirect } from "next/navigation"

import { FarmerShell } from "@/components/farmer/farmer-shell"
import { getCurrentSession } from "@/lib/auth/session"
import { getServerI18n } from "@/lib/i18n/server"

export default async function FarmerPortalLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const [session, { locale, t }] = await Promise.all([
    getCurrentSession(),
    getServerI18n(),
  ])

  if (!session) {
    redirect("/farmer/login")
  }

  return (
    <FarmerShell
      locale={locale}
      farmerName={session.profile.full_name}
      brandName={t.brand.name}
      signOutLabel={t.nav.signOut}
      navLabels={{
        home: t.farmerPortal.navHome,
        sales: t.farmerPortal.navSales,
        grievances: t.farmerPortal.navGrievances,
      }}
    >
      {children}
    </FarmerShell>
  )
}
