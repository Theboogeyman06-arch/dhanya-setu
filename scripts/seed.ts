import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

import { createClient } from "@supabase/supabase-js"

import { DEMO_ACCOUNTS } from "../lib/auth/roles"
import { computeSlaDueAt } from "../lib/engine/grievance-sla"
import {
  buildCanonicalEventEnvelope,
  computeEventHash,
  GENESIS_HASH,
} from "../lib/engine/hash-chain"
import { rupeesToPaise } from "../lib/engine/money"
import { calculateProcurement } from "../lib/engine/policy-calculator"

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local")
  if (!existsSync(envPath)) return
  const lines = readFileSync(envPath, "utf8").split(/\r?\n/)
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const idx = trimmed.indexOf("=")
    if (idx === -1) continue
    const key = trimmed.slice(0, idx).trim()
    const value = trimmed.slice(idx + 1).trim()
    if (!process.env[key]) {
      process.env[key] = value
    }
  }
}

loadEnvLocal()

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment or .env.local"
  )
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

async function ensureSchemaReady() {
  const { error } = await supabase.from("crops").select("id").limit(1)
  if (error) {
    console.error("Database schema check failed:", error.message)
    console.error(
      "Please run supabase/schema_combined.sql in your Supabase SQL Editor first, then re-run pnpm seed."
    )
    process.exit(1)
  }
}

async function seedAuthUsers() {
  const { data: existingList, error: listErr } =
    await supabase.auth.admin.listUsers()
  if (listErr) throw listErr

  const userIdsByRole = new Map<string, string>()

  for (const account of DEMO_ACCOUNTS) {
    const legacyEmail = account.email.replace("@dhanya-setu.in", "@foodtrace.demo")
    const existing = existingList.users.find((u) => u.email === account.email)
    const legacyUser = !existing
      ? existingList.users.find((u) => u.email === legacyEmail)
      : undefined
    let userId: string

    if (existing) {
      userId = existing.id
    } else if (legacyUser) {
      const { error: migrateErr } = await supabase.auth.admin.updateUserById(
        legacyUser.id,
        {
          email: account.email,
          email_confirm: true,
          password: account.password,
          user_metadata: {
            full_name: account.fullName,
            role: account.role,
          },
        }
      )
      if (migrateErr) throw migrateErr
      userId = legacyUser.id
    } else {
      const { data: created, error: createErr } =
        await supabase.auth.admin.createUser({
          email: account.email,
          password: account.password,
          email_confirm: true,
          user_metadata: {
            full_name: account.fullName,
            role: account.role,
          },
        })
      if (createErr || !created.user) {
        throw createErr ?? new Error(`Failed creating user ${account.email}`)
      }
      userId = created.user.id
    }

    const { error: profileErr } = await supabase.from("profiles").upsert({
      id: userId,
      full_name: account.fullName,
      role: account.role,
      phone_masked: "••••••4321",
      preferred_locale: "en",
    })
    if (profileErr) throw profileErr

    userIdsByRole.set(account.role, userId)
  }

  return userIdsByRole
}

async function main() {
  console.log("Checking Supabase schema readiness...")
  await ensureSchemaReady()

  console.log("Seeding Auth users & profiles...")
  const userIds = await seedAuthUsers()
  const operatorId = userIds.get("operator")!
  const managerId = userIds.get("centre_manager")!
  const farmerProfileId = userIds.get("farmer")!

  console.log("Seeding Organizations, Centres, and Devices...")
  const { data: orgs, error: orgErr } = await supabase
    .from("organizations")
    .upsert(
      [
        {
          org_code: "ORG-KARNATAKA-GOV",
          name: "Karnataka State Procurement Agency (Demo Govt)",
          name_kn: "ಕರ್ನಾಟಕ ರಾಜ್ಯ ಖರೀದಿ ಸಂಸ್ಥೆ (ಡೆಮೊ ಸರ್ಕಾರಿ)",
          buyer_category: "government_agency",
          registration_ref: "DEMO-GOV-KA-001",
          is_demo_sample: true,
          identity_status: "verified",
          operational_status: "verified",
          measurement_status: "verified",
          integrity_status: "verified",
          payment_accountability_status: "under_review",
        },
        {
          org_code: "ORG-KAVERI-MILLS",
          name: "Kaveri Agro Mills Pvt. Ltd. (Demo Private)",
          name_kn: "ಕಾವೇರಿ ಆಗ್ರೋ ಮಿಲ್ಸ್ ಪ್ರೈ. ಲಿ. (ಡೆಮೊ ಖಾಸಗಿ)",
          buyer_category: "private_org",
          registration_ref: "DEMO-PVT-MYS-042",
          is_demo_sample: true,
          identity_status: "verified",
          operational_status: "verified",
          measurement_status: "needs_information",
          integrity_status: "verified",
          payment_accountability_status: "verified",
        },
      ],
      { onConflict: "org_code" }
    )
    .select()
  if (orgErr || !orgs) throw orgErr

  const govOrg = orgs.find((o) => o.org_code === "ORG-KARNATAKA-GOV")!
  const pvtOrg = orgs.find((o) => o.org_code === "ORG-KAVERI-MILLS")!

  await supabase.from("organization_memberships").upsert(
    [
      {
        organization_id: govOrg.id,
        profile_id: operatorId,
        org_role: "operator",
      },
      {
        organization_id: govOrg.id,
        profile_id: managerId,
        org_role: "centre_manager",
      },
      {
        organization_id: pvtOrg.id,
        profile_id: managerId,
        org_role: "centre_manager",
      },
      // Allow centre staff to also operate private mill transactions
      {
        organization_id: pvtOrg.id,
        profile_id: operatorId,
        org_role: "operator",
      },
    ],
    { onConflict: "organization_id,profile_id" }
  )

  const { data: centres, error: centreErr } = await supabase
    .from("procurement_centres")
    .upsert(
      [
        {
          organization_id: govOrg.id,
          centre_code: "CTR-MANDYA-01",
          name: "Mandya APMC Procurement Centre",
          name_kn: "ಮಂಡ್ಯ ಎಪಿಎಂಸಿ ಖರೀದಿ ಕೇಂದ್ರ",
          district: "Mandya",
          taluk: "Mandya",
          address: "Plot 14, APMC Yard, Mandya, Karnataka 571401",
          manager_profile_id: managerId,
          operational_status: "verified",
        },
        {
          organization_id: pvtOrg.id,
          centre_code: "CTR-MYSURU-01",
          name: "Kaveri Mill Gate — Mysuru",
          name_kn: "ಕಾವೇರಿ ಮಿಲ್ ಗೇಟ್ — ಮೈಸೂರು",
          district: "Mysuru",
          taluk: "Nanjangud",
          address: "Industrial Estate Phase II, Nanjangud Road, Mysuru 571301",
          manager_profile_id: managerId,
          operational_status: "verified",
        },
      ],
      { onConflict: "centre_code" }
    )
    .select()
  if (centreErr || !centres) throw centreErr

  const mandyaCentre = centres.find((c) => c.centre_code === "CTR-MANDYA-01")!
  const mysuruCentre = centres.find((c) => c.centre_code === "CTR-MYSURU-01")!

  await supabase.from("centre_memberships").upsert(
    [
      {
        centre_id: mandyaCentre.id,
        profile_id: operatorId,
        centre_role: "operator",
      },
      {
        centre_id: mandyaCentre.id,
        profile_id: managerId,
        centre_role: "centre_manager",
      },
      {
        centre_id: mysuruCentre.id,
        profile_id: managerId,
        centre_role: "centre_manager",
      },
    ],
    { onConflict: "centre_id,profile_id" }
  )

  const { count: deviceCount } = await supabase
    .from("centre_devices")
    .select("*", { count: "exact", head: true })
  if (!deviceCount) {
    await supabase.from("centre_devices").insert([
      {
        centre_id: mandyaCentre.id,
        device_type: "weighbridge",
        device_label: "Mandya Electronic Weighbridge #1",
        serial_no: "WB-MDY-2026-01",
        calibration_status: "calibrated",
        calibrated_until: "2027-06-30",
      },
      {
        centre_id: mandyaCentre.id,
        device_type: "moisture_meter",
        device_label: "Digital Grain Moisture Meter #2",
        serial_no: "MM-MDY-2026-02",
        calibration_status: "calibrated",
        calibrated_until: "2027-03-31",
      },
      {
        centre_id: mysuruCentre.id,
        device_type: "platform_scale",
        device_label: "Mill Platform Scale A",
        serial_no: "PS-MYS-2026-01",
        calibration_status: "due",
        calibrated_until: "2026-11-30",
      },
    ])
  }

  console.log("Seeding 5 Crops & Varieties...")
  const { data: crops, error: cropErr } = await supabase
    .from("crops")
    .upsert(
      [
        { code: "PADDY", name_en: "Paddy", name_kn: "ಭತ್ತ", default_unit: "kg" },
        { code: "MAIZE", name_en: "Maize", name_kn: "ಮೆಕ್ಕೆಜೋಳ", default_unit: "kg" },
        { code: "WHEAT", name_en: "Wheat", name_kn: "ಗೋಧಿ", default_unit: "kg" },
        { code: "RAGI", name_en: "Ragi", name_kn: "ರಾಗಿ", default_unit: "kg" },
        {
          code: "GROUNDNUT",
          name_en: "Groundnut",
          name_kn: "ಶೇಂಗಾ",
          default_unit: "kg",
        },
      ],
      { onConflict: "code" }
    )
    .select()
  if (cropErr || !crops) throw cropErr

  const paddy = crops.find((c) => c.code === "PADDY")!
  const maize = crops.find((c) => c.code === "MAIZE")!
  const ragi = crops.find((c) => c.code === "RAGI")!

  const { data: varieties } = await supabase
    .from("crop_varieties")
    .upsert(
      [
        {
          crop_id: paddy.id,
          code: "SONA_MASURI",
          name_en: "Sona Masuri",
          name_kn: "ಸೋನಾ ಮಸೂರಿ",
        },
        {
          crop_id: paddy.id,
          code: "IR_64",
          name_en: "IR-64",
          name_kn: "ಐಆರ್-64",
        },
        {
          crop_id: maize.id,
          code: "YELLOW_HYBRID",
          name_en: "Yellow Hybrid Maize",
          name_kn: "ಹಳದಿ ಹೈಬ್ರಿಡ್ ಮೆಕ್ಕೆಜೋಳ",
        },
        {
          crop_id: ragi.id,
          code: "GPU_28",
          name_en: "GPU-28 Ragi",
          name_kn: "ಜಿಪಿಯು-28 ರಾಗಿ",
        },
      ],
      { onConflict: "crop_id,code" }
    )
    .select()

  const sonaVariety = varieties?.find((v) => v.code === "SONA_MASURI")
  const maizeVariety = varieties?.find((v) => v.code === "YELLOW_HYBRID")
  const ragiVariety = varieties?.find((v) => v.code === "GPU_28")

  console.log("Seeding Procurement Policies & Pinned Versions...")
  const { data: policies, error: polErr } = await supabase
    .from("procurement_policies")
    .upsert(
      [
        {
          policy_code: "POL-DEMO-GOV-PADDY",
          organization_id: govOrg.id,
          crop_id: paddy.id,
          policy_type: "government",
          title_en: "Demo Sample Govt Paddy Procurement Policy (2026)",
          title_kn: "ಡೆಮೊ ಮಾದರಿ ಸರ್ಕಾರಿ ಭತ್ತ ಖರೀದಿ ನೀತಿ (2026)",
          is_demo_sample: true,
        },
        {
          policy_code: "POL-DEMO-PVT-MAIZE",
          organization_id: pvtOrg.id,
          crop_id: maize.id,
          policy_type: "private",
          title_en: "Demo Private Mill Maize Commercial Policy",
          title_kn: "ಡೆಮೊ ಖಾಸಗಿ ಮಿಲ್ ಮೆಕ್ಕೆಜೋಳ ವಾಣಿಜ್ಯ ನೀತಿ",
          is_demo_sample: true,
        },
        {
          policy_code: "POL-DEMO-GOV-RAGI",
          organization_id: govOrg.id,
          crop_id: ragi.id,
          policy_type: "government",
          title_en: "Demo Sample Govt Ragi Procurement Policy",
          title_kn: "ಡೆಮೊ ಮಾದರಿ ಸರ್ಕಾರಿ ರಾಗಿ ಖರೀದಿ ನೀತಿ",
          is_demo_sample: true,
        },
      ],
      { onConflict: "policy_code" }
    )
    .select()
  if (polErr || !policies) throw polErr

  const paddyPolicy = policies.find(
    (p) => p.policy_code === "POL-DEMO-GOV-PADDY"
  )!
  const maizePolicy = policies.find(
    (p) => p.policy_code === "POL-DEMO-PVT-MAIZE"
  )!
  const ragiPolicy = policies.find(
    (p) => p.policy_code === "POL-DEMO-GOV-RAGI"
  )!

  const paddyDeductions = [
    {
      code: "MOISTURE_EXCESS",
      deductionType: "moisture",
      labelEn: "Excess Moisture Deduction",
      labelKn: "ಹೆಚ್ಚುವರಿ ತೇವಾಂಶ ಕಡಿತ",
      reasonEn: "Moisture above 14% permissible standard",
      reasonKn: "14% ಅನುಮತಿಸಲಾದ ಮಿತಿಗಿಂತ ಹೆಚ್ಚಿನ ತೇವಾಂಶ",
      kind: "excess_quality_per_unit_per_quintal" as const,
      parameterCode: "moisture",
      thresholdValue: 14,
      ratePaisePerUnitPerQuintal: rupeesToPaise(40),
    },
    {
      code: "HANDLING_CHARGES",
      deductionType: "handling",
      labelEn: "Centre Weighing & Bagging Charge",
      labelKn: "ಕೇಂದ್ರದ ತೂಕ ಮತ್ತು ಚೀಲ ತುಂಬುವ ಶುಲ್ಕ",
      reasonEn: "Disclosed per-quintal handling charge under sample policy",
      reasonKn: "ಮಾದರಿ ನೀತಿಯಡಿ ಪ್ರತಿ ಕ್ವಿಂಟಲ್ ನಿರ್ವಹಣಾ ಶುಲ್ಕ",
      kind: "flat_per_quintal" as const,
      ratePaisePerQuintal: rupeesToPaise(35),
    },
  ]

  const paddyQualityParams = [
    {
      code: "moisture",
      nameEn: "Moisture Content",
      nameKn: "ತೇವಾಂಶದ ಪ್ರಮಾಣ",
      unit: "%",
      thresholdValue: 14,
      comparison: "max",
      required: true,
    },
    {
      code: "foreign_matter",
      nameEn: "Foreign Matter",
      nameKn: "ಬಾಹ್ಯ ಕಸ/ಕಲ್ಲು",
      unit: "%",
      thresholdValue: 2,
      comparison: "max",
      required: true,
    },
  ]

  const maizeQualityParams = [
    {
      code: "moisture",
      nameEn: "Moisture Content",
      nameKn: "ತೇವಾಂಶದ ಪ್ರಮಾಣ",
      unit: "%",
      thresholdValue: 14,
      comparison: "max",
      required: true,
    },
    {
      code: "damaged_grains",
      nameEn: "Damaged Grains",
      nameKn: "ಹಾನಿಗೊಳಗಾದ ಕಾಳುಗಳು",
      unit: "%",
      thresholdValue: 3,
      comparison: "max",
      required: true,
    },
  ]

  const maizeDeductions = [
    {
      code: "MOISTURE_EXCESS",
      deductionType: "moisture",
      labelEn: "Excess Moisture Deduction",
      labelKn: "ಹೆಚ್ಚುವರಿ ತೇವಾಂಶ ಕಡಿತ",
      reasonEn: "Moisture above 14% commercial specification",
      reasonKn: "14% ವಾಣಿಜ್ಯ ಮಾನದಂಡಕ್ಕಿಂತ ಹೆಚ್ಚಿನ ತೇವಾಂಶ",
      kind: "excess_quality_per_unit_per_quintal" as const,
      parameterCode: "moisture",
      thresholdValue: 14,
      ratePaisePerUnitPerQuintal: rupeesToPaise(30),
    },
  ]

  const maizeBonuses = [
    {
      code: "LOW_MOISTURE_BONUS",
      labelEn: "Dry Grain Quality Bonus",
      labelKn: "ಒಣ ಕಾಳು ಗುಣಮಟ್ಟದ ಬೋನಸ್",
      reasonEn: "Commercial quality bonus for moisture <= 12%",
      reasonKn: "12% ಅಥವಾ ಕಡಿಮೆ ತೇವಾಂಶಕ್ಕೆ ವಾಣಿಜ್ಯ ಬೋನಸ್",
      parameterCode: "moisture",
      maxValueInclusive: 12,
      ratePaisePerQuintal: rupeesToPaise(25),
    },
  ]

  const { data: policyVersions, error: pvErr } = await supabase
    .from("policy_versions")
    .upsert(
      [
        {
          policy_id: paddyPolicy.id,
          version_number: 1,
          effective_from: "2026-10-01",
          rate_per_quintal_paise: rupeesToPaise(2300),
          rate_source: "Demo Sample Govt Paddy Rate (Illustrative)",
          quality_parameters_json: paddyQualityParams,
          deduction_rules_json: paddyDeductions,
          bonus_rules_json: [],
          notes_en: "Illustrative hackathon sample policy — not official regulation",
          notes_kn: "ಪ್ರಾಯೋಗಿಕ ಪ್ರದರ್ಶನ ಮಾದರಿ ನೀತಿ",
          published_by: managerId,
        },
        {
          policy_id: maizePolicy.id,
          version_number: 1,
          effective_from: "2026-10-01",
          rate_per_quintal_paise: rupeesToPaise(2225),
          rate_source: "Kaveri Mills Commercial Rate Card (Demo)",
          quality_parameters_json: maizeQualityParams,
          deduction_rules_json: maizeDeductions,
          bonus_rules_json: maizeBonuses,
          notes_en: "Private commercial contract policy with dry-grain bonus",
          notes_kn: "ಒಣ ಕಾಳು ಬೋನಸ್ ಸಹಿತ ಖಾಸಗಿ ವಾಣಿಜ್ಯ ನೀತಿ",
          published_by: managerId,
        },
        {
          policy_id: ragiPolicy.id,
          version_number: 1,
          effective_from: "2026-10-01",
          rate_per_quintal_paise: rupeesToPaise(4290),
          rate_source: "Demo Sample Ragi Rate (Illustrative)",
          quality_parameters_json: paddyQualityParams,
          deduction_rules_json: [
            {
              code: "FOREIGN_MATTER_EXCESS",
              deductionType: "quality",
              labelEn: "Foreign Matter Excess",
              labelKn: "ಹೆಚ್ಚುವರಿ ಕಸ ಕಡಿತ",
              reasonEn: "Foreign matter above 2%",
              reasonKn: "2% ಕ್ಕಿಂತ ಹೆಚ್ಚಿನ ಕಸ",
              kind: "excess_quality_per_unit_per_quintal",
              parameterCode: "foreign_matter",
              thresholdValue: 2,
              ratePaisePerUnitPerQuintal: rupeesToPaise(50),
            },
          ],
          bonus_rules_json: [],
          published_by: managerId,
        },
      ],
      { onConflict: "policy_id,version_number" }
    )
    .select()
  if (pvErr || !policyVersions) throw pvErr

  const paddyPv = policyVersions.find((v) => v.policy_id === paddyPolicy.id)!
  const maizePv = policyVersions.find((v) => v.policy_id === maizePolicy.id)!

  console.log("Seeding Farmers...")
  const hashPhone = (phone: string) =>
    createHash("sha256").update(phone.trim()).digest("hex")

  const { data: farmers, error: farmerErr } = await supabase
    .from("farmers")
    .upsert(
      [
        {
          profile_id: farmerProfileId,
          farmer_code: "FRM-MDY-1001",
          full_name: "Basavaraju M.",
          village: "Kiragavalu",
          taluk: "Malavalli",
          district: "Mandya",
          phone_last4: "4321",
          phone_lookup_hash: hashPhone("9876544321"),
          identity_ref_type: "FRUITS",
          identity_ref_masked: "FRUITS-••••-8912",
          identity_verified_status: "assisted_checked",
        },
        {
          farmer_code: "FRM-MYS-1002",
          full_name: "Savithramma K.",
          village: "Hullahalli",
          taluk: "Nanjangud",
          district: "Mysuru",
          phone_last4: "7845",
          phone_lookup_hash: hashPhone("9876547845"),
          identity_ref_type: "MOBILE",
          identity_ref_masked: "MOB-••••-7845",
          identity_verified_status: "unverified_entry",
        },
        {
          farmer_code: "FRM-MDY-1003",
          full_name: "Puttaraju S.",
          village: "Maddur",
          taluk: "Maddur",
          district: "Mandya",
          phone_last4: "9103",
          phone_lookup_hash: hashPhone("9876549103"),
          identity_ref_type: "COOP_REF",
          identity_ref_masked: "COOP-MDY-441",
          identity_verified_status: "assisted_checked",
        },
      ],
      { onConflict: "farmer_code" }
    )
    .select()
  if (farmerErr || !farmers) throw farmerErr

  const basavaraju = farmers.find((f) => f.farmer_code === "FRM-MDY-1001")!
  const savithramma = farmers.find((f) => f.farmer_code === "FRM-MYS-1002")!
  const puttaraju = farmers.find((f) => f.farmer_code === "FRM-MDY-1003")!

  console.log("Seeding Hackathon Demo Scenarios A, B, and C...")

  async function seedTransactionWithEvents(opts: {
    transactionCode: string
    verificationToken: string
    demoLabel: string
    farmerId: string
    orgId: string
    centreId: string
    cropId: string
    varietyId: string | null
    policyVersionId: string
    policyVersionNumber: number
    ratePerQuintalPaise: number
    grossKg: number
    tareKg: number
    qualityReadings: Record<string, number>
    qualityDefs: typeof paddyQualityParams
    deductionRules: typeof paddyDeductions | typeof maizeDeductions
    bonusRules?: typeof maizeBonuses
    finalStatus: "finalized" | "disputed"
    ack?: { method: "SIMULATED_OTP" | "QR_ACK"; label: string }
    dispute?: {
      code: string
      component: "moisture"
      disputedAmountPaise: number
      description: string
    }
    payment?: {
      code: string
      amountPaise: number
      method: "bank_transfer" | "upi" | "govt_fto"
      status: "completed" | "initiated"
      ref: string
    }
  }) {
    const { data: existing } = await supabase
      .from("procurement_transactions")
      .select("id")
      .eq("transaction_code", opts.transactionCode)
      .maybeSingle()

    if (existing) {
      console.log(`  - ${opts.transactionCode} already exists, skipping.`)
      return
    }

    const calc = calculateProcurement({
      policyVersionId: opts.policyVersionId,
      policyVersionNumber: opts.policyVersionNumber,
      ratePerQuintalPaise: opts.ratePerQuintalPaise,
      grossKg: opts.grossKg,
      tareKg: opts.tareKg,
      qualityReadings: opts.qualityReadings,
      deductionRules: opts.deductionRules,
      bonusRules: opts.bonusRules,
    })

    const { data: txn, error: txnErr } = await supabase
      .from("procurement_transactions")
      .insert({
        transaction_code: opts.transactionCode,
        verification_token: opts.verificationToken,
        farmer_id: opts.farmerId,
        organization_id: opts.orgId,
        centre_id: opts.centreId,
        operator_id: operatorId,
        crop_id: opts.cropId,
        variety_id: opts.varietyId,
        policy_version_id: opts.policyVersionId,
        status: opts.finalStatus,
        gross_value_paise: calc.grossValuePaise,
        total_deductions_paise: calc.totalDeductionsPaise,
        total_bonuses_paise: calc.totalBonusesPaise,
        net_payable_paise: calc.netPayablePaise,
        is_demo_scenario: true,
        demo_scenario_label: opts.demoLabel,
        finalized_at: new Date().toISOString(),
      })
      .select()
      .single()
    if (txnErr || !txn) throw txnErr

    await supabase.from("weight_measurements").insert({
      transaction_id: txn.id,
      gross_kg: calc.grossKg,
      tare_kg: calc.tareKg,
      net_kg: calc.netKg,
      accepted_kg: calc.acceptedKg,
      provenance: "OPERATOR",
      recorded_by: operatorId,
      is_active: true,
    })

    await supabase.from("quality_assessments").insert(
      opts.qualityDefs.map((q) => ({
        transaction_id: txn.id,
        parameter_code: q.code,
        parameter_name_en: q.nameEn,
        parameter_name_kn: q.nameKn,
        measured_value: opts.qualityReadings[q.code] ?? q.thresholdValue,
        unit: q.unit,
        threshold_value: q.thresholdValue,
        provenance: "OPERATOR",
        recorded_by: operatorId,
        is_active: true,
      }))
    )

    const lineInserts = [
      ...calc.deductions.map((d) => ({
        transaction_id: txn.id,
        rule_code: d.ruleCode,
        entry_kind: "deduction",
        deduction_type: d.deductionType,
        label_en: d.labelEn,
        label_kn: d.labelKn,
        reason_en: d.reasonEn,
        reason_kn: d.reasonKn,
        amount_paise: d.amountPaise,
        calculation_basis: d.calculationBasis,
        policy_version_id: opts.policyVersionId,
      })),
      ...calc.bonuses.map((b) => ({
        transaction_id: txn.id,
        rule_code: b.ruleCode,
        entry_kind: "bonus",
        deduction_type: "quality_bonus",
        label_en: b.labelEn,
        label_kn: b.labelKn,
        reason_en: b.reasonEn,
        reason_kn: b.reasonKn,
        amount_paise: b.amountPaise,
        calculation_basis: b.calculationBasis,
        policy_version_id: opts.policyVersionId,
      })),
    ]
    if (lineInserts.length > 0) {
      await supabase.from("transaction_deductions").insert(lineInserts)
    }

    // Build real SHA-256 hash-chained event sequence
    const eventSpecs: Array<{
      eventType: string
      actorId: string | null
      actorRole: string
      payload: Record<string, unknown>
    }> = [
      {
        eventType: "TRANSACTION_INITIATED",
        actorId: operatorId,
        actorRole: "operator",
        payload: {
          transactionCode: opts.transactionCode,
          policyVersionId: opts.policyVersionId,
        },
      },
      {
        eventType: "WEIGHT_RECORDED",
        actorId: operatorId,
        actorRole: "operator",
        payload: {
          grossKg: calc.grossKg,
          tareKg: calc.tareKg,
          netKg: calc.netKg,
          provenance: "OPERATOR",
        },
      },
      {
        eventType: "QUALITY_ASSESSMENT_RECORDED",
        actorId: operatorId,
        actorRole: "operator",
        payload: {
          readings: opts.qualityReadings,
          provenance: "OPERATOR",
        },
      },
      {
        eventType: "CALCULATION_GENERATED",
        actorId: operatorId,
        actorRole: "operator",
        payload: {
          grossValuePaise: calc.grossValuePaise,
          totalDeductionsPaise: calc.totalDeductionsPaise,
          totalBonusesPaise: calc.totalBonusesPaise,
          netPayablePaise: calc.netPayablePaise,
        },
      },
    ]

    if (opts.ack) {
      await supabase.from("farmer_acknowledgements").insert({
        transaction_id: txn.id,
        transaction_snapshot_hash: `snap-${opts.verificationToken}`,
        method: opts.ack.method,
        acknowledged_by_label: opts.ack.label,
        is_simulated: true,
      })
      eventSpecs.push({
        eventType: "FARMER_ACKNOWLEDGEMENT_RECORDED",
        actorId: farmerProfileId,
        actorRole: "farmer",
        payload: { method: opts.ack.method, isSimulated: true },
      })
    }

    if (opts.dispute) {
      const { data: disputeRow, error: dispErr } = await supabase
        .from("disputes")
        .insert({
          dispute_code: opts.dispute.code,
          transaction_id: txn.id,
          component: opts.dispute.component,
          disputed_amount_paise: opts.dispute.disputedAmountPaise,
          status: "under_review",
          description: opts.dispute.description,
          raised_by_role: "farmer",
          raised_by_profile_id: farmerProfileId,
        })
        .select()
        .single()
      if (dispErr || !disputeRow) throw dispErr

      await supabase.from("dispute_evidence").insert({
        dispute_id: disputeRow.id,
        evidence_type: "written",
        notes:
          "Farmer requested independent re-check of moisture sample; original 16% operator reading preserved.",
        uploaded_by: farmerProfileId,
      })

      eventSpecs.push({
        eventType: "DISPUTE_RAISED",
        actorId: farmerProfileId,
        actorRole: "farmer",
        payload: {
          disputeCode: opts.dispute.code,
          component: opts.dispute.component,
          disputedAmountPaise: opts.dispute.disputedAmountPaise,
        },
      })
    }

    if (opts.payment) {
      await supabase.from("payments").insert({
        payment_code: opts.payment.code,
        transaction_id: txn.id,
        amount_paise: opts.payment.amountPaise,
        method: opts.payment.method,
        reference_no: opts.payment.ref,
        status: opts.payment.status,
        is_simulated: true,
        initiated_by: managerId,
        reconciled_at:
          opts.payment.status === "completed"
            ? new Date().toISOString()
            : null,
        reconciliation_notes:
          opts.payment.status === "completed"
            ? "Simulated settlement reconciled"
            : "Payment initiated; awaiting bank/FTO settlement confirmation",
      })

      eventSpecs.push({
        eventType:
          opts.payment.status === "completed"
            ? "PAYMENT_RECONCILED"
            : "PAYMENT_INITIATED",
        actorId: managerId,
        actorRole: "centre_manager",
        payload: {
          paymentCode: opts.payment.code,
          amountPaise: opts.payment.amountPaise,
          status: opts.payment.status,
          isSimulated: true,
        },
      })
    }

    let prevHash = GENESIS_HASH
    const baseTime = new Date("2026-12-14T06:00:00.000Z").getTime()
    const eventRows = eventSpecs.map((spec, idx) => {
      const sequenceNo = idx + 1
      const createdAt = new Date(baseTime + idx * 120_000).toISOString()
      const canonical = buildCanonicalEventEnvelope({
        transactionId: txn.id,
        sequenceNo,
        eventType: spec.eventType,
        actorId: spec.actorId,
        actorRole: spec.actorRole,
        createdAt,
        payload: spec.payload,
      })
      const eventHash = computeEventHash(prevHash, canonical)
      const row = {
        transaction_id: txn.id,
        sequence_no: sequenceNo,
        event_type: spec.eventType,
        actor_id: spec.actorId,
        actor_role: spec.actorRole,
        payload_canonical_json: canonical,
        prev_hash: prevHash,
        event_hash: eventHash,
        created_at: createdAt,
      }
      prevHash = eventHash
      return row
    })

    const { error: evErr } = await supabase
      .from("transaction_events")
      .insert(eventRows)
    if (evErr) throw evErr
  }

  // Scenario A: Normal Maize Procurement (Private Mill, Completed Payment + Quality Bonus)
  await seedTransactionWithEvents({
    transactionCode: "FT-2026-1001",
    verificationToken: "demo-maize-normal-a",
    demoLabel: "Scenario A: Normal Procurement (Maize)",
    farmerId: savithramma.id,
    orgId: pvtOrg.id,
    centreId: mysuruCentre.id,
    cropId: maize.id,
    varietyId: maizeVariety?.id ?? null,
    policyVersionId: maizePv.id,
    policyVersionNumber: 1,
    ratePerQuintalPaise: rupeesToPaise(2225),
    grossKg: 5100,
    tareKg: 100,
    qualityReadings: { moisture: 11.5, damaged_grains: 1.5 },
    qualityDefs: maizeQualityParams,
    deductionRules: maizeDeductions,
    bonusRules: maizeBonuses,
    finalStatus: "finalized",
    ack: { method: "SIMULATED_OTP", label: "Savithramma K. (Simulated OTP)" },
    payment: {
      code: "PAY-2026-1001",
      amountPaise: 11_250_000, // ₹1,12,500
      method: "upi",
      status: "completed",
      ref: "SIM-UPI-88412",
    },
  })

  // Scenario B: Disputed Moisture (Exact MASTER.md Section 20 Paddy ₹2,18,500 example)
  await seedTransactionWithEvents({
    transactionCode: "FT-2026-1002",
    verificationToken: "demo-paddy-dispute-b",
    demoLabel: "Scenario B: Disputed Moisture (Paddy)",
    farmerId: basavaraju.id,
    orgId: govOrg.id,
    centreId: mandyaCentre.id,
    cropId: paddy.id,
    varietyId: sonaVariety?.id ?? null,
    policyVersionId: paddyPv.id,
    policyVersionNumber: 1,
    ratePerQuintalPaise: rupeesToPaise(2300),
    grossKg: 10200,
    tareKg: 200,
    qualityReadings: { moisture: 16, foreign_matter: 1.2 },
    qualityDefs: paddyQualityParams,
    deductionRules: paddyDeductions,
    finalStatus: "disputed",
    ack: { method: "QR_ACK", label: "Basavaraju M. (Reviewed with Dispute)" },
    dispute: {
      code: "DSP-2026-2001",
      component: "moisture",
      disputedAmountPaise: rupeesToPaise(8000),
      description:
        "Moisture recorded as 16% (₹8,000 deduction). Farmer states lot was sun-dried to ~14% and requests re-verification.",
    },
  })

  // Scenario C: Payment Initiated / Pending (Finalized Ragi/Paddy awaiting completion)
  await seedTransactionWithEvents({
    transactionCode: "FT-2026-1003",
    verificationToken: "demo-payment-pending-c",
    demoLabel: "Scenario C: Payment Initiated / Pending",
    farmerId: puttaraju.id,
    orgId: govOrg.id,
    centreId: mandyaCentre.id,
    cropId: paddy.id,
    varietyId: sonaVariety?.id ?? null,
    policyVersionId: paddyPv.id,
    policyVersionNumber: 1,
    ratePerQuintalPaise: rupeesToPaise(2300),
    grossKg: 4080,
    tareKg: 80,
    qualityReadings: { moisture: 13.5, foreign_matter: 1.0 },
    qualityDefs: paddyQualityParams,
    deductionRules: paddyDeductions,
    finalStatus: "finalized",
    ack: { method: "SIMULATED_OTP", label: "Puttaraju S. (Simulated OTP)" },
    payment: {
      code: "PAY-2026-1003",
      amountPaise: 9_060_000, // 40 qtl * 2300 = 92,000 - (40 * 35 = 1,400) = ₹90,600
      method: "govt_fto",
      status: "initiated",
      ref: "SIM-FTO-99210",
    },
  })

  // Unused variable guard if needed later
  void ragiVariety

  // Seed Bag QR Tags & Per-Bag Weights if transaction_bags table exists
  const { error: bagTableCheckErr } = await supabase
    .from("transaction_bags")
    .select("id")
    .limit(1)
  if (!bagTableCheckErr) {
    console.log("Seeding Bag QR Tags & Per-Bag Weights...")
    const bagSeedPlans = [
      {
        txnCode: "FT-2026-1001",
        prefix: "BAG-10",
        bagCount: 10,
        grossEachKg: 510,
        tareEachKg: 10,
        netEachKg: 500,
      },
      {
        txnCode: "FT-2026-1002",
        prefix: "BAG-20",
        bagCount: 10,
        grossEachKg: 1020,
        tareEachKg: 20,
        netEachKg: 1000,
      },
      {
        txnCode: "FT-2026-1003",
        prefix: "BAG-30",
        bagCount: 8,
        grossEachKg: 510,
        tareEachKg: 10,
        netEachKg: 500,
      },
    ]

    for (const plan of bagSeedPlans) {
      const { data: txnRow } = await supabase
        .from("procurement_transactions")
        .select("id")
        .eq("transaction_code", plan.txnCode)
        .maybeSingle()
      if (!txnRow) continue

      const { count: existingCount } = await supabase
        .from("transaction_bags")
        .select("id", { count: "exact", head: true })
        .eq("transaction_id", txnRow.id)
      if ((existingCount ?? 0) > 0) continue

      const bagRows = Array.from({ length: plan.bagCount }, (_, idx) => ({
        transaction_id: txnRow.id,
        bag_code: `${plan.prefix}${String(idx + 1).padStart(2, "0")}`,
        sequence_no: idx + 1,
        gross_kg: plan.grossEachKg,
        tare_kg: plan.tareEachKg,
        net_kg: plan.netEachKg,
        weighed_at: new Date().toISOString(),
        weighed_by: operatorId,
        tagged_by: operatorId,
      }))
      await supabase.from("transaction_bags").insert(bagRows)
    }
  }

  // Seed Grievances if table exists
  const { error: grvCheckErr } = await supabase
    .from("grievances")
    .select("id")
    .limit(1)
  if (!grvCheckErr) {
    console.log("Seeding Sample Grievances (Farmer & Staff)...")
    const seedGrievances = [
      {
        grievanceCode: "GRV-2026-4001",
        trackingToken: "track-grv-farmer-4001",
        reporterType: "farmer",
        reporterProfileId: farmerProfileId,
        farmerId: basavaraju.id,
        orgId: govOrg.id,
        centreId: mandyaCentre.id,
        category: "slot_queue_issue",
        priority: "high",
        subject: "Token wait time exceeded 5 hours at Mandya gate",
        description:
          "Arrived at 6:30 AM with Paddy lot; token counter opened late at 11:15 AM without schedule notice.",
        status: "under_investigation",
        escalationLevel: 1,
        slaDueAt: computeSlaDueAt("slot_queue_issue", "high").toISOString(),
        publicReply:
          "Centre Manager acknowledged token counter delay and added an afternoon counter window.",
      },
      {
        grievanceCode: "GRV-2026-4002",
        trackingToken: "track-grv-buyer-4002",
        reporterType: "centre_manager",
        reporterProfileId: managerId,
        farmerId: null,
        orgId: pvtOrg.id,
        centreId: mysuruCentre.id,
        category: "equipment_calibration",
        priority: "normal",
        subject: "Platform Scale A annual recalibration certificate pending",
        description:
          "Submitted updated Legal Metrology calibration invoice for Mill Platform Scale A; awaiting verification update.",
        status: "submitted",
        escalationLevel: 2,
        slaDueAt: computeSlaDueAt(
          "equipment_calibration",
          "normal"
        ).toISOString(),
        publicReply: null,
      },
    ]

    for (const g of seedGrievances) {
      const { data: existingGrv } = await supabase
        .from("grievances")
        .select("id")
        .eq("grievance_code", g.grievanceCode)
        .maybeSingle()

      if (existingGrv) continue

      const { data: createdGrv, error: gErr } = await supabase
        .from("grievances")
        .insert({
          grievance_code: g.grievanceCode,
          tracking_token: g.trackingToken,
          reporter_type: g.reporterType,
          reporter_profile_id: g.reporterProfileId,
          farmer_id: g.farmerId,
          organization_id: g.orgId,
          centre_id: g.centreId,
          category: g.category,
          priority: g.priority,
          subject: g.subject,
          description: g.description,
          status: g.status,
          escalation_level: g.escalationLevel,
          sla_due_at: g.slaDueAt,
        })
        .select("id")
        .single()
      if (gErr || !createdGrv) throw gErr

      if (g.publicReply) {
        await supabase.from("grievance_messages").insert({
          grievance_id: createdGrv.id,
          author_profile_id: managerId,
          author_role: "centre_manager",
          message_text: g.publicReply,
          is_internal: false,
        })
      }

      const createdAt = new Date().toISOString()
      const canonical = buildCanonicalEventEnvelope({
        transactionId: createdGrv.id,
        sequenceNo: 1,
        eventType: "GRIEVANCE_SUBMITTED",
        actorId: g.reporterProfileId,
        actorRole: g.reporterType,
        createdAt,
        payload: {
          grievanceCode: g.grievanceCode,
          category: g.category,
          escalationLevel: g.escalationLevel,
        },
      })
      await supabase.from("grievance_events").insert({
        grievance_id: createdGrv.id,
        sequence_no: 1,
        event_type: "GRIEVANCE_SUBMITTED",
        actor_id: g.reporterProfileId,
        actor_role: g.reporterType,
        payload_canonical_json: canonical,
        prev_hash: GENESIS_HASH,
        event_hash: computeEventHash(GENESIS_HASH, canonical),
        created_at: createdAt,
      })
    }
  }

  console.log("Seed completed successfully!")
}

main().catch((err) => {
  console.error("Seed failed:", err)
  process.exit(1)
})
