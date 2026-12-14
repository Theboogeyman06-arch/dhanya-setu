# FoodTrace — Grievance Portal & Simplified Farmer Portal Plan

> **Context:** Extension plan building on [`MASTER.md`](./MASTER.md) and [`EXECUTION_PLAN.md`](./EXECUTION_PLAN.md).  
> **Stack:** Next.js 16 (App Router, `proxy.ts`), TypeScript, Tailwind CSS v4, shadcn/ui (Base UI), Zod, Supabase (PostgreSQL, Auth, Storage, RLS), English & Kannada (`Noto Sans Kannada`).

---

## 1. Research Summary & Domain Rationale

### 1.1 Why a Grievance Portal Is Needed Alongside Transaction Disputes
FoodTrace currently supports **transaction-level disputes** (`disputes`), which challenge a specific component (`weight`, `moisture`, `quality`, `deduction`, `rate`, `payment`) on an already-created `procurement_transactions` record.

In Indian agricultural procurement (Karnataka APMC/ReMS, FRUITS, MSP centres, and private mills), both **farmers/sellers** and **buyers/operators/others** face issues that occur **before, outside, or across** individual transactions:

| User Group | Real-World Grievances Outside Single-Lot Disputes |
|---|---|
| **Farmers / Sellers** | Procurement centre closed or refusal to weigh produce; token/slot denial; excessive wait times; FRUITS ID / farmer registration mismatch; quality rejection at gate without creating a record; missing QR receipt; recurring delayed DBT/FTO payments; commission agent / unfair gate practices; escalating an unresolved lot dispute past SLA. |
| **Buyers / Operators / Centre Staff** | Uncalibrated or malfunctioning weighbridge/moisture meter; bank/FTO gateway settlement delays; verification hold (`needs_information` / `suspended`) appeal; policy/rate mismatch; wrongful or abusive dispute escalation; system access or role issues. |

### 1.2 Transaction Dispute vs. Grievance Ticket

| Dimension | Transaction Dispute (`disputes`) | Grievance Ticket (`grievances`) |
|---|---|---|
| **Scope** | Tied to 1 existing `procurement_transactions` row | Standalone OR linked to a transaction, dispute, centre, or buyer |
| **Core Purpose** | Isolate disputed INR portion (`₹8,000` disputed vs. `₹2,10,500` undisputed) | Accountability, operational redressal, SLA enforcement, and escalation |
| **Who Can Raise** | Farmer or operator/manager on a lot | Farmer/Seller, Operator, Buyer Admin, Centre Manager, or Public Reporter |
| **Resolution Artifact** | `dispute_resolutions` + formal `ADJUSTMENT` event | Multi-tier triage, **Action Taken Report (ATR)**, escalation level, feedback |

### 1.3 Simplified Farmer (Seller) Portal vs. Buyer (Gov/Private) Portal
Rural agricultural UX research (Karnataka FRUITS, e-NAM, PM-KISAN patterns) highlights key constraints for farmers:
- **Zero password fatigue:** Passwords and corporate email addresses create high drop-off for farmers. Mobile-number / Farmer-Code / FRUITS-ID OTP entry with large numeric input boxes (`InputOTP`, `inputMode="numeric"`) and **no-login QR verification** (`/verify/[token]`) are far more accessible.
- **High-contrast, low-density mobile UI:** Farmers frequently check portals outdoors on mobile devices with variable connectivity. They need 3–4 clear icon-driven actions ("My Sales", "Payments", "Report a Problem / ದೂರು ಸಲ್ಲಿಸಿ", "Verify Receipt") rather than an enterprise sidebar with Policies, Centres, and Admin tools.
- **Kannada-first / plain-language labels:** Replace procurement jargon ("Provenance", "Policy Version Pinning") with plain terms ("How Weight Was Recorded", "Rate Rule Used", "Money Received vs. Waiting").
- **Buyer / Gov / Private Portal Separation:** Procurement operators, centre managers, buyer admins, auditors, and platform admins continue using the full desktop/tablet workspace (`/login` $\rightarrow$ `/dashboard`, `/transactions`, `/policies`, `/centres`, `/grievances`, `/admin`).

---

## 2. Architecture Overview

### 2.1 Dual-Portal Routing & Role Separation

```text
Public / Unauthenticated
├── /                         Landing: Verify Receipt by Token | Farmer Portal | Buyer/Partner Sign In
├── /verify/[token]           No-login mobile receipt verification (already built)
├── /grievances/track/[token] Public read-only grievance ticket status tracker (no PII)
├── /farmer/login             Simple Farmer Login (Mobile / Farmer Code + OTP; Kannada-friendly)
└── /login                    Buyer / Operator / Manager / Auditor / Admin Email+Password Login

Farmer Portal (Mobile-First Shell — role: 'farmer')
├── /farmer                   Simple Home: Recent Sales, Pending Payments, Quick Actions
├── /farmer/sales             All lots sold with plain-language breakdown & QR links
├── /farmer/grievances        Farmer's grievances + 1-tap visual "Raise Grievance" wizard
└── /farmer/grievances/[id]   Ticket timeline, ATR responses, evidence, Escalate / Feedback

Buyer, Operator, Auditor & Admin Workspace (Existing WorkspaceShell)
├── /dashboard                Operational metrics (augmented with Open/Overdue Grievances count)
├── /grievances               Role-scoped Grievance Desk (Submit buyer/staff grievance + Triage Farmer/Centre tickets)
├── /grievances/new           Detailed Grievance submission (Buyer/Operator/Centre/System issues)
├── /grievances/[id]          Investigation thread, internal notes, SLA timer, ATR & Escalation
└── /admin/grievances         Platform-wide SLA monitor, Level-2/3 escalated queue, Auditor read-only view
```

### 2.2 Proxy & Session Routing (`proxy.ts`)
- Update `proxy.ts` to protect `/farmer` and `/farmer/*` (except `/farmer/login`):
  - Unauthenticated access to `/farmer/*` redirects to `/farmer/login`.
  - Unauthenticated access to `/dashboard`, `/grievances`, `/admin/*`, etc. continues redirecting to `/login`.
  - Authenticated `farmer` visiting `/dashboard` is automatically routed to `/farmer` (keep `/transactions/[id]` or `/verify/[token]` accessible when needed, while keeping the primary farmer UX inside `/farmer`).

---

## 3. Simplified Farmer Authentication Design

### 3.1 Production vs. Current Environment Strategy
1. **Production Path (Supabase Phone Auth / SMS OTP):**
   - `supabase.auth.signInWithOtp({ phone })` + `supabase.auth.verifyOtp({ phone, token, type: 'sms' })` using Twilio/MSG91/Kaleyra configured in Supabase Auth.
2. **Immediate Working Flow (Zero-External-SMS-Cost Implementation):**
   - Support **Farmer Login (`/farmer/login`)** with two clean, realistic steps:
     - **Step 1:** Single input accepting **Mobile Number** (or **Farmer Code** e.g. `FRM-MDY-1001` / **FRUITS Reference**). Server looks up matching farmer account cleanly without exposing PII to the client before verification.
     - **Step 2:** **6-Digit OTP Input** (`shadcn` `InputOTP` with `inputMode="numeric"`).
     - When an SMS provider is configured (`ENABLE_SMS_OTP=true`), triggers real Supabase Phone OTP. Otherwise, uses server-generated short-lived OTP verification (or verified mobile last-4 + OTP session handshake via `createAdminClient()` / Supabase Auth `signInWithPassword` / `verifyOtp` magic token) to issue a real authenticated Supabase session for that `farmer` profile!
   - **Self-Registration Fallback for New Farmers:** If a farmer has a receipt token (`/verify/[token]`) or hasn't logged in before, allow creating/linking a farmer portal session directly via **Mobile + Name + Village** or from a receipt verification token.

### 3.2 Farmer Login UX Guardrails
- Numeric keypad auto-triggered (`inputMode="numeric"`).
- Prominent `EN | ಕನ್ನಡ` switcher in the header.
- Large touch targets (`h-11` / `h-12` buttons), clear error messages in plain Kannada & English (never raw error codes).
- Zero email/password fields shown on `/farmer/login` (with a small subtle link at the bottom: *"Buyer / Procurement Staff? Sign in here → `/login`"*).

---

## 4. Grievance Portal Data Model & SLA Rules

### 4.1 Database Schema (`supabase/migrations/006_grievances.sql`)

1. **`grievances`**
   - `id uuid primary key`
   - `grievance_code text unique not null` (e.g. `GRV-2026-4001`)
   - `tracking_token text unique not null` (opaque token for `/grievances/track/[token]`)
   - `reporter_type text not null check (reporter_type in ('farmer', 'operator', 'centre_manager', 'buyer_admin', 'other'))`
   - `reporter_profile_id uuid references public.profiles(id)`
   - `farmer_id uuid references public.farmers(id)` (optional)
   - `organization_id uuid references public.organizations(id)` (optional)
   - `centre_id uuid references public.procurement_centres(id)` (optional)
   - `transaction_id uuid references public.procurement_transactions(id)` (optional)
   - `dispute_id uuid references public.disputes(id)` (optional)
   - `category text not null` (see Section 4.2)
   - `priority text not null default 'normal' check (priority in ('normal', 'high', 'urgent'))`
   - `subject text not null`
   - `description text not null`
   - `status text not null default 'submitted' check (status in ('submitted', 'acknowledged', 'under_investigation', 'action_taken', 'escalated', 'resolved', 'closed', 'reopened'))`
   - `escalation_level integer not null default 1 check (escalation_level in (1, 2, 3))`
     - Level 1: Centre Manager / Buyer Admin
     - Level 2: Nodal / Platform Oversight Admin
     - Level 3: Senior Escalation / Audit Review
   - `sla_due_at timestamptz not null`
   - `assigned_to_profile_id uuid references public.profiles(id)`
   - `atr_summary text` (Formal Action Taken Report)
   - `satisfaction_rating integer check (satisfaction_rating between 1 and 5)`
   - `created_at`, `acknowledged_at`, `resolved_at`, `updated_at`

2. **`grievance_messages`** (Conversation & official updates)
   - `id uuid primary key`
   - `grievance_id uuid references public.grievances(id) on delete cascade`
   - `author_profile_id uuid references public.profiles(id)`
   - `author_role text not null`
   - `message_text text not null`
   - `is_internal boolean not null default false` (internal staff investigation notes never shown to farmers or public trackers!)
   - `created_at timestamptz not null default now()`

3. **`grievance_attachments`**
   - `id uuid primary key`
   - `grievance_id uuid references public.grievances(id) on delete cascade`
   - `storage_path text not null` (stored in private `grievance-evidence` or `dispute-evidence` bucket)
   - `file_name text not null`
   - `uploaded_by uuid references public.profiles(id)`
   - `created_at timestamptz not null default now()`

4. **`grievance_events`** (Append-Only Audit Trail)
   - `id uuid primary key`
   - `grievance_id uuid references public.grievances(id) on delete cascade`
   - `sequence_no integer not null`
   - `event_type text not null` (`GRIEVANCE_SUBMITTED`, `ACKNOWLEDGED`, `ASSIGNED`, `INVESTIGATION_STARTED`, `ESCALATED`, `ATR_RECORDED`, `RESOLVED`, `REOPENED`, `CLOSED`)
   - `actor_id uuid`, `actor_role text`, `payload_canonical_json text`, `prev_hash text`, `event_hash text`, `created_at`
   - Protected by `BEFORE UPDATE OR DELETE` trigger (`prevent_grievance_event_mutation()`), matching `transaction_events`.

### 4.2 Grievance Categories & Default SLAs

| Category Code | Target Reporter | English / Kannada Label | Default SLA | Auto-Route Target |
|---|---|---|---|---|
| `procurement_denial` | Farmer | Produce Refused / Centre Closed · ಬೆಳೆ ಸ್ವೀಕಾರ ನಿರಾಕರಣೆ | 3 working days | Level 1 (Centre Manager) + Admin visibility |
| `slot_queue_issue` | Farmer | Token / Queue Delay · ಟೋಕನ್ / ಸರತಿ ವಿಳಂಬ | 3 working days | Level 1 (Centre Manager) |
| `weighing_measurement` | Farmer | Weighing / Quality Issue · ತೂಕ / ಗುಣಮಟ್ಟ ದೂರು | 5 working days | Level 1 (Centre Manager) |
| `payment_delay` | Farmer | Delayed / Failed Payment · ಪಾವತಿ ವಿಳಂಬ | 10 working days | Level 1 (Buyer Admin / Manager) |
| `receipt_missing` | Farmer | Missing Receipt / QR Link · ರಶೀದಿ / QR ನೀಡದಿರುವುದು | 3 working days | Level 1 (Centre Manager) |
| `identity_fruits_issue` | Farmer | Farmer ID / FRUITS Mismatch · ರೈತ ಗುರುತು ಸಮಸ್ಯೆ | 5 working days | Level 1 (Operator / Manager) |
| `equipment_calibration` | Operator / Buyer | Scale / Moisture Meter Fault · ಯಂತ್ರ ದೋಷ | 3 working days | Level 2 (Platform Admin / Tech) |
| `settlement_gateway` | Buyer / Manager | Bank / FTO Settlement Hold · ಬ್ಯಾಂಕ್ / FTO ವಿಳಂಬ | 10 working days | Level 2 (Platform Admin) |
| `verification_appeal` | Buyer | Verification Hold Appeal · ಪರಿಶೀಲನೆ ಮೇಲ್ಮನವಿ | 5 working days | Level 2 (Platform Admin) |
| `staff_conduct` | Farmer / Staff | Unfair Practice / Conduct · ಅನುಚಿತ ವರ್ತನೆ | 5 working days | Level 2 (Platform Admin — bypasses local manager!) |
| `other` | Any | Other Grievance · ಇತರೆ ದೂರು | 7 working days | Level 1 or Level 2 |

> **Governance Rule:** `staff_conduct` and `verification_appeal` automatically route to **Level 2 (Platform Admin)** so complaints about a local centre/manager are never trapped under that same manager!

### 4.3 Row Level Security (RLS) Rules
- **`farmers`:** `SELECT` & `INSERT` own grievances (`reporter_profile_id = auth.uid()` or matching `farmer_id`); can `SELECT` only non-internal `grievance_messages` (`is_internal = false`); can `UPDATE` only to submit satisfaction rating or `reopened` when currently `resolved`.
- **`operator` / `centre_manager` / `buyer_admin`:** Can `INSERT` grievances for themselves/their org; `centre_manager` & `buyer_admin` can `SELECT` and triage Level-1 grievances scoped to their `organization_id`/`centre_id`.
- **`platform_admin`:** Full triage & escalation access across all Level-1/2/3 grievances (cannot mutate/delete `grievance_events`).
- **`auditor`:** Global read-only `SELECT` across `grievances`, `grievance_messages`, `grievance_attachments`, `grievance_events`.
- **Public Tracker RPC (`get_public_grievance_by_token(p_token)`):** `SECURITY DEFINER` function returning sanitized ticket status, category, SLA due date, escalation level, non-internal public ATR summary, and event count — **zero** reporter phone/name/PII exposed.

---

## 5. Phase-Wise Execution Plan

### Phase G1 — Database Schema, RLS, Hash Chain & i18n Foundation
1. Write `supabase/migrations/006_grievances_and_farmer_portal.sql` (tables `grievances`, `grievance_messages`, `grievance_attachments`, `grievance_events`, immutability trigger, RLS policies, `get_public_grievance_by_token` RPC, and `grievance-evidence` storage bucket).
2. Add `farmer_mobile_lookup` / OTP verification table or support inside `profiles` + `farmers` (`phone_e164_hash` for safe lookup without exposing plaintext phone numbers).
3. Update `supabase/schema_combined.sql` and `scripts/seed.ts` to seed:
   - Sample farmer grievance (e.g., *Delayed Payment / Missing Receipt* or *Centre Gate Refusal* linked to Mandya Centre).
   - Sample buyer/operator grievance (e.g., *Platform Scale Calibration Service Request* at Mysuru Mill).
4. Expand `lib/i18n/dictionaries/en.ts` & `kn.ts` with complete Farmer Portal & Grievance Portal translations (verified by `i18n.test.ts`).
5. Add unit tests for SLA due-date calculation, escalation rules, and `grievance_events` hash-chain verification.

### Phase G2 — Simplified Farmer Login & Dedicated Farmer Portal (`/farmer/*`)
1. Build `components/farmer/farmer-shell.tsx` (lightweight mobile-first header + bottom navigation bar: *Home*, *My Sales*, *Payments*, *Grievances*).
2. Build `/farmer/login` (`app/farmer/login/page.tsx` + `app/actions/farmer-auth.ts`):
   - Single input: Mobile Number or Farmer Code (`inputMode="numeric"`/`text`).
   - Step 2: `shadcn` `InputOTP` (6 digits) with countdown resend and clear Kannada/English helpers.
   - Link to `/verify/[token]` for instant no-login single-receipt checks, and subtle link to `/login` for Buyer/Gov staff.
3. Build `/farmer` (`app/(farmer)/farmer/page.tsx`):
   - Plain-language summary cards: Total Sold, Money Received, Waiting for Payment, Active Grievances.
   - Direct "Report a Problem / ದೂರು ಸಲ್ಲಿಸಿ" CTA and "Scan / Enter Receipt Token" input.
4. Build `/farmer/sales` (`app/(farmer)/farmer/sales/page.tsx`) & `/farmer/payments`:
   - Card-based lot list showing Crop, Net Weight (`kg` & `qtl`), Net Payable, clear Payment warning if initiated-not-completed, and 1-tap "Open Receipt / Verify".
5. Update `proxy.ts` and `lib/auth/roles.ts` (`getDefaultRouteForRole('farmer') -> '/farmer'`).

### Phase G3 — Grievance Submission, Evidence Upload & Public Tracker
1. Build Zod validators in `lib/validators/grievances.ts`.
2. Build Server Actions (`app/actions/grievances.ts`):
   - `submitGrievanceAction` (for both Farmers and Buyers/Operators): computes SLA deadline, auto-routes Level 1 vs Level 2 (e.g., `staff_conduct` routes straight to Level 2), uploads attachments to Supabase Storage, generates `GRV-YYYY-XXXX` & `tracking_token`, and appends `GRIEVANCE_SUBMITTED` hash-chained event.
   - `addGrievanceMessageAction`: posts public response or internal staff investigation note.
   - `triageGrievanceAction` (`centre_manager`, `buyer_admin`, `platform_admin`): updates status (`acknowledged`, `under_investigation`, `action_taken`, `resolved`), records Action Taken Report (`atr_summary`), logs event.
   - `escalateGrievanceAction`: bumps `escalation_level` (1 $\rightarrow$ 2 $\rightarrow$ 3) when SLA is breached or reporter requests escalation.
   - `submitGrievanceFeedbackAction`: lets reporter rate resolution (1–5) or reopen if dissatisfied.
3. Build Farmer Grievance Wizard (`/farmer/grievances` & `/farmer/grievances/new`):
   - Visual category cards (icon + simple EN/KN title), optional lot selector from farmer's past transactions, plain description box, photo upload, and instant ticket confirmation card with `GRV-...` ID.
4. Build Public Ticket Tracker (`/grievances/track/[token]`): read-only mobile view showing ticket progress, SLA status, and public ATR updates without exposing personal identity.

### Phase G4 — Buyer/Staff Grievance Desk & Admin SLA Oversight
1. Build `/grievances`, `/grievances/new`, and `/grievances/[id]` inside `app/(workspace)/`:
   - Tabs: *Assigned to My Centre/Org*, *Submitted by Me*, *Overdue SLA*.
   - Buyer/Operator submission form supporting equipment, settlement gateway, verification appeal, and operational categories.
   - Manager investigation view with internal vs. public response toggle, evidence viewer, ATR submission, and Escalation action.
2. Build `/admin/grievances` (`app/(workspace)/admin/grievances/page.tsx`):
   - Platform-wide SLA breach monitor, Level-2/3 escalated queue, cross-centre grievance breakdown, and Auditor read-only inspection.
3. Update `WorkspaceShell` sidebar with `Grievances` (and `Admin Grievances` for `platform_admin` / `auditor`) and add open/overdue grievance counts to `/dashboard`.

### Phase G5 — Validation, Security & UX Verification
1. Verify RLS isolation:
   - Farmer A cannot read Farmer B's grievances or internal staff notes (`is_internal = true`).
   - Local centre manager cannot alter/delete `grievance_events` or hijack `staff_conduct` tickets assigned to Level 2.
   - `anon` public tracker `/grievances/track/[token]` leaks zero PII.
2. Verify `i18n.test.ts` passes 100% EN/KN parity across all new Farmer Portal & Grievance screens.
3. Verify mobile viewport (`360px–390px`) ergonomics for `/farmer/login`, `/farmer`, `/farmer/grievances/new`, and `/grievances/track/[token]`, plus `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm build`.
