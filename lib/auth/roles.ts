export type UserRole =
  | "farmer"
  | "operator"
  | "centre_manager"
  | "platform_admin"

export function normalizeRole(raw: string | null | undefined): UserRole {
  if (raw === "farmer") return "farmer"
  if (raw === "centre_manager" || raw === "buyer_admin") return "centre_manager"
  if (raw === "platform_admin" || raw === "auditor") return "platform_admin"
  return "operator"
}

export function getRoleLabel(
  roles: Record<UserRole, string>,
  raw: string | null | undefined
): string {
  if (!raw) return roles.operator
  if (raw === "buyer_admin") return roles.centre_manager
  if (raw === "auditor") return roles.platform_admin
  if (raw in roles) return roles[raw as UserRole]
  return raw
}

export type DemoAccountSpec = {
  role: UserRole
  email: string
  password: string
  fullName: string
  labelEn: string
  labelKn: string
  descriptionEn: string
  descriptionKn: string
  orgCode?: string
  centreCode?: string
}

/**
 * Seeded account credentials mapped to the 4 core platform roles:
 * farmer, operator (Centre Staff), centre_manager (Buyer Manager), platform_admin (Platform Admin).
 */
export const DEMO_ACCOUNTS: DemoAccountSpec[] = [
  {
    role: "operator",
    email: "operator@dhanya-setu.in",
    password: "DemoUser@2026!",
    fullName: "Ramesh Gowda",
    labelEn: "Centre Staff",
    labelKn: "ಕೇಂದ್ರ ಸಿಬ್ಬಂದಿ",
    descriptionEn:
      "Record weights, quality readings, payments, and QR receipts at buying centres",
    descriptionKn:
      "ಖರೀದಿ ಕೇಂದ್ರಗಳಲ್ಲಿ ತೂಕ, ಗುಣಮಟ್ಟ, ಪಾವತಿ ಮತ್ತು QR ರಶೀದಿಗಳನ್ನು ದಾಖಲಿಸಿ",
    orgCode: "ORG-KARNATAKA-GOV",
    centreCode: "CTR-MANDYA-01",
  },
  {
    role: "centre_manager",
    email: "manager@dhanya-setu.in",
    password: "DemoUser@2026!",
    fullName: "Lakshmi Narayana",
    labelEn: "Buyer Manager",
    labelKn: "ಖರೀದಿದಾರ ವ್ಯವಸ್ಥಾಪಕರು",
    descriptionEn:
      "Review disputes, approve formal adjustments, confirm payments, and manage pricing rules",
    descriptionKn:
      "ವಿವಾದಗಳನ್ನು ಪರಿಶೀಲಿಸಿ, ತಿದ್ದುಪಡಿಗಳಿಗೆ ಅನುಮೋದನೆ ನೀಡಿ, ಪಾವತಿ ದೃಢೀಕರಿಸಿ ಮತ್ತು ದರ ನಿಯಮಗಳನ್ನು ನಿರ್ವಹಿಸಿ",
    orgCode: "ORG-KARNATAKA-GOV",
    centreCode: "CTR-MANDYA-01",
  },
  {
    role: "platform_admin",
    email: "admin@dhanya-setu.in",
    password: "DemoUser@2026!",
    fullName: "Platform Oversight Admin",
    labelEn: "Platform Admin",
    labelKn: "ವೇದಿಕೆ ನಿರ್ವಾಹಕರು",
    descriptionEn:
      "Oversee buyer verification, audit logs, and escalated grievances",
    descriptionKn:
      "ಖರೀದಿದಾರರ ಪರಿಶೀಲನೆ, ದಾಖಲೆ ಪರಿಶೀಲನೆ ಮತ್ತು ಮೇಲ್ಮಟ್ಟದ ದೂರುಗಳನ್ನು ನಿರ್ವಹಿಸಿ",
  },
  {
    role: "farmer",
    email: "farmer@dhanya-setu.in",
    password: "DemoUser@2026!",
    fullName: "Basavaraju M.",
    labelEn: "Farmer",
    labelKn: "ರೈತರು",
    descriptionEn:
      "View personal sales, confirm or dispute receipts, and raise grievances",
    descriptionKn:
      "ಸ್ವಂತ ಮಾರಾಟ ದಾಖಲೆಗಳನ್ನು ನೋಡಿ, ರಶೀದಿ ದೃಢೀಕರಿಸಿ ಅಥವಾ ದೂರು ಸಲ್ಲಿಸಿ",
  },
]

export function getDefaultRouteForRole(role: UserRole): string {
  switch (role) {
    case "platform_admin":
      return "/admin"
    case "farmer":
      return "/farmer"
    default:
      return "/dashboard"
  }
}
