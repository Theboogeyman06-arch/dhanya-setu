# Dhanya-setu — Account Login & Verification Reference

> Use these seeded credentials for signing into the **Farmer Portal** (`/farmer/login`), the **Buyer / Operator / Admin Workspace** (`/login`), and for checking **Public QR Receipt & Grievance Trackers** (`/verify/[token]`, `/grievances/track/[token]`).

---

## 1. Staff, Buyer Manager & Admin Accounts (`/login`)

| Role | Full Name | Email | Password | Permissions |
|---|---|---|---|---|
| **Centre Staff** (`operator`) | Ramesh Gowda | `operator@dhanya-setu.in` | `DemoUser@2026!` | Create lots, record weights & quality, initiate payments, issue QR receipts |
| **Buyer Manager** (`centre_manager`) | Lakshmi Narayana | `manager@dhanya-setu.in` | `DemoUser@2026!` | Manages Govt & Private buyer centres; reviews disputes, approves adjustments, confirms payments, edits pricing rules |
| **Platform Admin** (`platform_admin`) | Platform Oversight Admin | `admin@dhanya-setu.in` | `DemoUser@2026!` | Buyer verification, tamper-check audit oversight, escalated grievances |

---

## 2. Farmer / Seller Portal Accounts (`/farmer/login`)

Farmers can sign in using **either** their **Password** or **6-Digit OTP** at `/farmer/login`:

| Farmer Name | Farmer Code | Mobile Number | Email (also works with Password) | Password |
|---|---|---|---|---|
| **Basavaraju M.** | `FRM-MDY-1001` | `9876544321` | `farmer@dhanya-setu.in` | `DemoUser@2026!` |
| **Savithramma K.** | `FRM-MYS-1002` | `9876547845` | *(auto-provisioned on first OTP login; password optional)* | — |
| **Puttaraju S.** | `FRM-MDY-1003` | `9876549103` | *(auto-provisioned on first OTP login; password optional)* | — |

---

## 3. Direct Public Verification & Grievance Tracking Tokens

| Purpose | URL Path | Summary |
|---|---|---|
| **Receipt Verify (Maize — Paid)** | `/verify/demo-maize-normal-a` | `FT-2026-1001` · 50 qtl Maize · `₹1,12,500` paid |
| **Receipt Verify (Paddy — Moisture Dispute)** | `/verify/demo-paddy-dispute-b` | `FT-2026-1002` · 100 qtl Paddy · `₹2,18,500` net (`₹8,000` disputed, `₹2,10,500` undisputed) |
| **Receipt Verify (Paddy — Payment Pending)** | `/verify/demo-payment-pending-c` | `FT-2026-1003` · 40 qtl Paddy · `₹90,600` FTO initiated (awaiting confirmation) |
| **Grievance Tracker (Farmer Ticket)** | `/grievances/track/track-grv-farmer-4001` | `GRV-2026-4001` · Token wait delay at Mandya APMC |
| **Grievance Tracker (Buyer/Centre Ticket)** | `/grievances/track/track-grv-buyer-4002` | `GRV-2026-4002` · Scale calibration verification pending |

---

## 4. Database Setup Commands (If Not Yet Run)

1. Run `supabase/migrations/006_grievances_and_farmer_portal.sql` in **Supabase Dashboard → SQL Editor**.
2. Run `pnpm seed` from `/home/themoonvyy/my-projects/FoodTrace`.
