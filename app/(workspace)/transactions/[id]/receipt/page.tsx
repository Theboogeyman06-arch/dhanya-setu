import { headers } from "next/headers"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon, WheatIcon } from "lucide-react"
import QRCode from "qrcode"

import { LanguageSwitcher } from "@/components/shared/language-switcher"
import type { ProvenanceType } from "@/components/shared/provenance-badge"
import { PrintReceiptButton } from "@/components/transactions/print-receipt-button"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { requireAuth } from "@/lib/auth/session"
import { formatINR } from "@/lib/engine/money"
import { formatWeightDisplay } from "@/lib/engine/weight"
import { getServerI18n } from "@/lib/i18n/server"
import { createClient } from "@/lib/supabase/server"

export default async function TransactionReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const [{ id }, , { locale, t }, supabase, reqHeaders] = await Promise.all([
    params,
    requireAuth(),
    getServerI18n(),
    createClient(),
    headers(),
  ])

  const [{ data: txn }, { data: bagsData }] = await Promise.all([
    supabase
      .from("procurement_transactions")
      .select(
        `
      *,
      farmers ( farmer_code, full_name, village, taluk, district ),
      organizations ( name, name_kn, buyer_category ),
      procurement_centres ( centre_code, name, name_kn, address ),
      crops ( name_en, name_kn ),
      crop_varieties ( name_en, name_kn ),
      policy_versions (
        version_number,
        rate_per_quintal_paise,
        procurement_policies ( title_en, title_kn, is_demo_sample )
      ),
      weight_measurements ( * ),
      quality_assessments ( * ),
      transaction_deductions ( * ),
      farmer_acknowledgements ( * ),
      payments ( status, amount_paise )
    `
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("transaction_bags")
      .select("bag_code, sequence_no, gross_kg, tare_kg, net_kg")
      .eq("transaction_id", id)
      .order("sequence_no", { ascending: true }),
  ])

  if (!txn) {
    notFound()
  }

  const bags = bagsData ?? []

  const host = reqHeaders.get("x-forwarded-host") ?? reqHeaders.get("host") ?? "localhost:3000"
  const proto = reqHeaders.get("x-forwarded-proto") ?? "http"
  const verifyUrl = `${proto}://${host}/verify/${txn.verification_token}`
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 168,
    margin: 1,
  })

  const farmer = txn.farmers as unknown as {
    farmer_code: string
    full_name: string
    village: string
    taluk: string
    district: string
  } | null
  const org = txn.organizations as unknown as {
    name: string
    name_kn: string | null
  } | null
  const centre = txn.procurement_centres as unknown as {
    centre_code: string
    name: string
    name_kn: string | null
    address: string
  } | null
  const crop = txn.crops as unknown as {
    name_en: string
    name_kn: string
  } | null
  const variety = txn.crop_varieties as unknown as {
    name_en: string
    name_kn: string
  } | null
  const pv = txn.policy_versions as unknown as {
    version_number: number
    rate_per_quintal_paise: number
    procurement_policies: {
      title_en: string
      title_kn: string
      is_demo_sample: boolean
    } | null
  }

  const activeWeight = (
    txn.weight_measurements as unknown as Array<{
      gross_kg: number
      tare_kg: number
      net_kg: number
      accepted_kg: number
      provenance: ProvenanceType
      is_active: boolean
    }>
  )?.find((w) => w.is_active)

  const activeQuality = (
    (txn.quality_assessments as unknown as Array<{
      parameter_code: string
      parameter_name_en: string
      parameter_name_kn: string
      measured_value: number
      unit: string
      threshold_value: number
      provenance: ProvenanceType
      is_active: boolean
    }>) ?? []
  ).filter((q) => q.is_active)

  const activeDeductions = (
    (txn.transaction_deductions as unknown as Array<{
      id: string
      entry_kind: string
      label_en: string
      label_kn: string
      amount_paise: number
      calculation_basis: string
      is_active: boolean
    }>) ?? []
  ).filter((d) => d.is_active)

  const acks = (
    (txn.farmer_acknowledgements as unknown as Array<{
      method: string
      acknowledged_at: string
    }>) ?? []
  )
  const payments = (
    (txn.payments as unknown as Array<{
      status: string
      amount_paise: number
    }>) ?? []
  )

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5 py-4">
      {/* Toolbar hidden on print */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3">
        <Button
          variant="ghost"
          size="sm"
          render={<Link href={`/transactions/${txn.id}`} />}
          nativeButton={false}
        >
          <ArrowLeftIcon data-icon="inline-start" />
          {t.transactions.backToTxn}
        </Button>
        <div className="flex items-center gap-3">
          <LanguageSwitcher locale={locale} />
          <PrintReceiptButton label={t.common.printReceipt} />
        </div>
      </div>

      {/* Printable Receipt Sheet */}
      <section className="flex flex-col gap-4 rounded-xl border bg-white p-6 text-black shadow-xs">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <WheatIcon className="size-5" />
              <span className="text-lg font-bold">{t.brand.name}</span>
            </div>
            <h1 className="text-base font-semibold">
              {t.transparency.receiptTitle}
            </h1>
            <p className="font-mono text-xs">{txn.transaction_code}</p>
            <p className="text-xs text-neutral-600">
              {new Date(txn.created_at).toLocaleString("en-IN")}
            </p>
          </div>

          <div className="flex flex-col items-center gap-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrDataUrl}
              alt={`Verify ${txn.transaction_code}`}
              className="size-28 rounded border p-1"
            />
            <span className="font-mono text-[10px] text-neutral-600">
              {t.transparency.scanToVerify}
            </span>
          </div>
        </div>

        <Separator />

        <div className="grid gap-3 text-xs sm:grid-cols-2">
          <div>
            <div className="font-semibold text-neutral-600">
              {t.transparency.buyerCentreHeading}
            </div>
            <div className="font-medium">
              {locale === "kn" && org?.name_kn ? org.name_kn : org?.name}
            </div>
            <div>
              {locale === "kn" && centre?.name_kn
                ? centre.name_kn
                : centre?.name}{" "}
              ({centre?.centre_code})
            </div>
            <div className="text-neutral-600">{centre?.address}</div>
          </div>

          <div>
            <div className="font-semibold text-neutral-600">
              {t.transparency.farmerRefHeading}
            </div>
            <div className="font-medium">{farmer?.full_name}</div>
            <div className="font-mono">{farmer?.farmer_code}</div>
            <div className="text-neutral-600">
              {farmer?.village}, {farmer?.taluk}, {farmer?.district}
            </div>
          </div>
        </div>

        <Separator />

        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <div>
            <div className="text-neutral-600">{t.transactions.selectCrop}</div>
            <div className="font-semibold">
              {locale === "kn" ? crop?.name_kn : crop?.name_en}
              {variety
                ? ` · ${locale === "kn" ? variety.name_kn : variety.name_en}`
                : ""}
            </div>
          </div>
          <div>
            <div className="text-neutral-600">{t.policies.ratePerQuintal}</div>
            <div className="font-mono font-semibold">
              {formatINR(Number(pv.rate_per_quintal_paise))}
            </div>
          </div>
          <div>
            <div className="text-neutral-600">{t.policies.version}</div>
            <div className="font-mono">v{pv.version_number}</div>
          </div>
          <div>
            <div className="text-neutral-600">{t.common.statusCol}</div>
            <div className="font-medium">
              {t.statuses[txn.status as keyof typeof t.statuses] ?? txn.status}
            </div>
          </div>
        </div>

        {activeWeight ? (
          <div className="grid grid-cols-3 gap-2 rounded border p-2 text-xs">
            <div>
              <div className="text-neutral-600">
                {t.transactions.grossWeightKg}
              </div>
              <div className="font-mono font-semibold">
                {formatWeightDisplay(Number(activeWeight.gross_kg)).kgText}
              </div>
            </div>
            <div>
              <div className="text-neutral-600">
                {t.transactions.tareWeightKg}
              </div>
              <div className="font-mono font-semibold">
                {formatWeightDisplay(Number(activeWeight.tare_kg)).kgText}
              </div>
            </div>
            <div>
              <div className="text-neutral-600">
                {t.transactions.netWeightKg}
              </div>
              <div className="font-mono font-bold">
                {formatWeightDisplay(Number(activeWeight.net_kg)).kgText} (
                {formatWeightDisplay(Number(activeWeight.net_kg)).quintalsText})
              </div>
            </div>
          </div>
        ) : null}

        {bags.length > 0 ? (
          <div className="flex flex-col gap-1.5 text-xs">
            <div className="font-semibold text-neutral-600">
              {t.bags.bagWeightsHeading} ({bags.length})
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {bags.map((bag) => (
                <div
                  key={bag.bag_code}
                  className="flex justify-between rounded border px-2 py-1 font-mono text-[11px]"
                >
                  <span>
                    #{bag.sequence_no} {bag.bag_code}
                  </span>
                  <span>
                    {bag.net_kg !== null
                      ? `${bag.net_kg}${t.common.kilograms}`
                      : "—"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {activeQuality.length > 0 ? (
          <div className="flex flex-col gap-1 text-xs">
            <div className="font-semibold text-neutral-600">
              {t.transactions.step3Title} (
              {t.provenance[activeQuality[0].provenance]})
            </div>
            {activeQuality.map((q) => (
              <div key={q.parameter_code} className="flex justify-between">
                <span>
                  {locale === "kn" ? q.parameter_name_kn : q.parameter_name_en}{" "}
                  ({t.transactions.thresholdPrefix} ≤ {q.threshold_value}
                  {q.unit})
                </span>
                <span className="font-mono font-semibold">
                  {q.measured_value}
                  {q.unit}
                </span>
              </div>
            ))}
          </div>
        ) : null}

        <Separator />

        <div className="flex flex-col gap-1.5 text-xs">
          <div className="flex justify-between font-medium">
            <span>{t.transactions.grossValue}</span>
            <span className="font-mono">
              {formatINR(Number(txn.gross_value_paise))}
            </span>
          </div>
          {activeDeductions.map((d) => (
            <div key={d.id} className="flex justify-between gap-2">
              <span>
                {locale === "kn" ? d.label_kn : d.label_en} (
                {d.calculation_basis})
              </span>
              <span className="font-mono">
                {d.entry_kind === "bonus" ? "+" : "−"}
                {formatINR(Number(d.amount_paise))}
              </span>
            </div>
          ))}
          <Separator />
          <div className="flex justify-between text-sm font-bold">
            <span>{t.transactions.netPayable}</span>
            <span className="font-mono">
              {formatINR(Number(txn.net_payable_paise))}
            </span>
          </div>
        </div>

        <Separator />

        <div className="flex flex-wrap justify-between gap-2 text-[11px] text-neutral-600">
          <span>
            {t.transparency.acknowledgementLabel}:{" "}
            {acks.length > 0
              ? `${t.transparency.recordedTitle} (${acks[0].method})`
              : t.transparency.pendingReview}
          </span>
          <span>
            {t.transparency.paymentLabel}:{" "}
            {payments.length > 0
              ? payments
                  .map(
                    (p) =>
                      t.statuses[p.status as keyof typeof t.statuses] ??
                      p.status
                  )
                  .join(", ")
              : t.transparency.notInitiated}
          </span>
        </div>

        <div className="font-mono text-[10px] text-neutral-500">
          {t.transactions.publicVerifyLink}: /verify/{txn.verification_token}
        </div>
      </section>
    </div>
  )
}
