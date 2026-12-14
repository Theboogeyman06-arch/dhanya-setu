export type UserRole =
  | "farmer"
  | "operator"
  | "centre_manager"
  | "buyer_admin"
  | "auditor"
  | "platform_admin"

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
 * Prototype demo credentials for Shark Tank live presentation.
 * Clearly labeled as demo accounts in the UI; authenticated through real Supabase Auth + RLS.
 */
export const DEMO_ACCOUNTS: DemoAccountSpec[] = [
  {
    role: "operator",
    email: "operator@foodtrace.demo",
    password: "DemoUser@2026!",
    fullName: "Ramesh Gowda",
    labelEn: "Centre Operator",
    labelKn: "ಕೇಂದ್ರ ನಿರ್ವಾಹಕರು",
    descriptionEn: "Initiate transactions, record weights & moisture, issue QR receipts",
    descriptionKn: "ವಹಿವಾಟು ಪ್ರಾರಂಭಿಸಿ, ತೂಕ ಮತ್ತು ತೇವಾಂಶ ದಾಖಲಿಸಿ, QR ರಶೀದಿ ನೀಡಿ",
    orgCode: "ORG-KARNATAKA-GOV",
    centreCode: "CTR-MANDYA-01",
  },
  {
    role: "centre_manager",
    email: "manager@foodtrace.demo",
    password: "DemoUser@2026!",
    fullName: "Lakshmi Narayana",
    labelEn: "Centre Manager",
    labelKn: "ಕೇಂದ್ರ ವ್ಯವಸ್ಥಾಪಕರು",
    descriptionEn: "Review disputes, approve formal adjustments, reconcile payments",
    descriptionKn: "ವಿವಾದಗಳನ್ನು ಪರಿಶೀಲಿಸಿ, ತಿದ್ದುಪಡಿಗಳಿಗೆ ಅನುಮೋದನೆ ನೀಡಿ, ಪಾವತಿ ದೃಢೀಕರಿಸಿ",
    orgCode: "ORG-KARNATAKA-GOV",
    centreCode: "CTR-MANDYA-01",
  },
  {
    role: "buyer_admin",
    email: "buyer@foodtrace.demo",
    password: "DemoUser@2026!",
    fullName: "Kaveri Agro Mills Admin",
    labelEn: "Private Buyer Admin",
    labelKn: "ಖಾಸಗಿ ಖರೀದಿದಾರ ನಿರ್ವಾಹಕರು",
    descriptionEn: "Manage private mill procurement policies, centres, and settlements",
    descriptionKn: "ಖಾಸಗಿ ಮಿಲ್ ಖರೀದಿ ನೀತಿಗಳು, ಕೇಂದ್ರಗಳು ಮತ್ತು ಪಾವತಿಗಳನ್ನು ನಿರ್ವಹಿಸಿ",
    orgCode: "ORG-KAVERI-MILLS",
    centreCode: "CTR-MYSURU-01",
  },
  {
    role: "auditor",
    email: "auditor@foodtrace.demo",
    password: "DemoUser@2026!",
    fullName: "Dr. Kavitha Rao",
    labelEn: "Independent Auditor",
    labelKn: "ಸ್ವತಂತ್ರ ಲೆಕ್ಕಪರಿಶೋಧಕರು",
    descriptionEn: "Read-only inspection of transactions, hash chain, and policy versions",
    descriptionKn: "ವಹಿವಾಟು, ಹ್ಯಾಶ್ ಚೈನ್ ಮತ್ತು ನೀತಿ ಆವೃತ್ತಿಗಳ ಓದು-ಮಾತ್ರ ಪರಿಶೀಲನೆ",
  },
  {
    role: "platform_admin",
    email: "admin@foodtrace.demo",
    password: "DemoUser@2026!",
    fullName: "Platform Oversight Admin",
    labelEn: "Platform Admin",
    labelKn: "ವೇದಿಕೆ ನಿರ್ವಾಹಕರು",
    descriptionEn: "Manage buyer onboarding and 5-dimension verification statuses",
    descriptionKn: "ಖರೀದಿದಾರರ ನೋಂದಣಿ ಮತ್ತು 5-ಆಯಾಮದ ಪರಿಶೀಲನೆ ಸ್ಥಿತಿಗಳನ್ನು ನಿರ್ವಹಿಸಿ",
  },
  {
    role: "farmer",
    email: "farmer@foodtrace.demo",
    password: "DemoUser@2026!",
    fullName: "Basavaraju M.",
    labelEn: "Farmer (Account View)",
    labelKn: "ರೈತರು (ಖಾತೆ ನೋಟ)",
    descriptionEn: "View personal procurement records, acknowledge, or raise disputes",
    descriptionKn: "ಸ್ವಂತ ಖರೀದಿ ದಾಖಲೆಗಳನ್ನು ನೋಡಿ, ದೃಢೀಕರಿಸಿ ಅಥವಾ ವಿವಾದ ಸಲ್ಲಿಸಿ",
  },
]

export function getDefaultRouteForRole(role: UserRole): string {
  switch (role) {
    case "platform_admin":
      return "/admin"
    case "auditor":
      return "/admin/audit"
    case "farmer":
      return "/transactions"
    default:
      return "/dashboard"
  }
}
