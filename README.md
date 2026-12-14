# Dhanya-setu

**Dhanya-setu** is an agricultural procurement transparency platform built with Next.js and Supabase. It connects farmers, buying centre staff, buyer managers, and platform oversight administrators around verifiable crop weighing, bag-level QR tagging, quality grading, pricing calculation, payment tracking, and grievance resolution.

---

## Core Capabilities

- **Gate Bag QR Tagging & Per-Bag Weighing**
  - Every new purchase requires at least one pre-printed bag QR tag (`BAG-...`) scanned via live camera (`jsqr`), USB scanner, or roll range.
  - Staff weigh each tagged bag individually (`gross_kg`, `tare_kg`, `net_kg`) on `/transactions/[id]`; quality inspection and payment steps remain locked until all tagged bags are weighed and summed.
  - Printable pre-numbered QR sticker sheets are available at `/centres/bag-labels`.
- **Transparent Quality, Pricing & Payment Ledger**
  - Moisture/foreign-matter assessments feed rule-based deduction and net payable calculations, logged alongside printable receipts (`/transactions/[id]/receipt`) and append-only audit events.
- **Public & Bag-Level QR Verification (`/verify/[token]`)**
  - Scanning any receipt QR token or linked bag QR tag resolves directly to the lot summary, highlighting the scanned bag tag, per-bag weights, quality breakdown, payment status, and farmer receipt confirmation/dispute options.
- **Simplified Farmer / Seller Portal (`/farmer`, `/farmer/login`)**
  - Farmers sign in with mobile number / Farmer Code (OTP or password) or email + password to view personal sales, confirm or dispute receipts, and track grievances in plain language.
- **Role-Based Procurement & Oversight Workspace**
  - **Centre Staff (`operator`):** Register farmers, start purchases with bag QR tags, weigh bags, record quality checks, and issue receipts.
  - **Buyer Manager (`centre_manager`):** Review disputes, approve adjustments, confirm payments, and manage buyer centres & crop price rules.
  - **Platform Admin (`platform_admin`):** Buyer verification, tamper-check audit oversight (`/admin/audit`), and escalated grievances (`/admin/grievances`).
- **Grievance Portal (`/grievances`, `/farmer/grievances`, `/grievances/track/[token]`)**
  - Supports ticket submission, evidence, SLA status tracking, public tracker tokens, and admin resolution workflows.
- **Bilingual Interface (`en` / `kn`)**
  - Full English and Kannada (`ಕನ್ನಡ`) language toggle across portals, public pages, and receipts.

---

## Tech Stack

- **Framework:** Next.js 16 (`App Router`, Turbopack), React 19, TypeScript
- **UI:** Tailwind CSS v4, shadcn/ui (`@base-ui/react`), Lucide Icons
- **Backend & Database:** Supabase (PostgreSQL, Row-Level Security, Auth, RPCs)
- **Validation & QR:** Zod, `qrcode` (QR generation), `jsqr` (live camera QR scanning)
- **Testing & Tooling:** Vitest, ESLint, Prettier, pnpm

---

## Local Development Setup

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Configure Environment Variables

Create `.env.local` in the project root with your Supabase project credentials:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_or_publishable_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_or_secret_key
```

### 3. Apply Database Schema & Migrations

In your **Supabase Dashboard → SQL Editor**, either:

- Run [`supabase/schema_combined.sql`](supabase/schema_combined.sql) on a fresh database, **or**
- Apply any pending files sequentially from [`supabase/migrations/`](supabase/migrations):
  1. `001_identity_org.sql`
  2. `002_crops_policies.sql`
  3. `003_transactions_audit.sql`
  4. `004_disputes_payments.sql`
  5. `005_rls_and_public_rpc.sql`
  6. `006_grievances_and_farmer_portal.sql`
  7. `007_transaction_bags.sql`

### 4. Seed Sample Data & Accounts

```bash
pnpm seed
```

See [`LOGIN_CREDENTIALS.md`](LOGIN_CREDENTIALS.md) for seeded account logins (`@dhanya-setu.in`), farmer login identifiers, and public verification/grievance tracker tokens.

### 5. Run the Development Server

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Scripts

| Command | Description |
|---|---|
| `pnpm dev` | Start Next.js development server |
| `pnpm build` | Build optimized production bundle |
| `pnpm start` | Start production server |
| `pnpm typecheck` | Run TypeScript compiler check (`tsc --noEmit`) |
| `pnpm lint` | Run ESLint |
| `pnpm test` | Run Vitest unit & i18n parity tests |
| `pnpm format` | Format TypeScript/TSX files with Prettier |
| `pnpm seed` | Seed Supabase Auth users, centres, transactions, bags, and grievances |

---

## Deploying to Vercel

1. Ensure all Supabase migrations (`001`–`007`) are applied and `pnpm seed` has been run if needed.
2. Push your branch to GitHub and import the repository in Vercel.
3. Keep the framework preset as **Next.js** (`pnpm install` / `pnpm build`).
4. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in **Vercel Project Settings → Environment Variables**.
5. After deployment, update **Site URL** and **Redirect URLs** (`https://<your-domain>.vercel.app/**`) under **Supabase Dashboard → Authentication → URL Configuration**.
