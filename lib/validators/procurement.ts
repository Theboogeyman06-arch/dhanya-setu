import { z } from "zod"

export const RegisterFarmerSchema = z.object({
  fullName: z.string().trim().min(2, "Farmer name is required"),
  village: z.string().trim().min(2, "Village is required"),
  taluk: z.string().trim().min(2, "Taluk is required"),
  district: z.string().trim().min(2, "District is required"),
  identityRefType: z.enum(["FRUITS", "MOBILE", "COOP_REF", "ASSISTED"]),
  identityRefInput: z
    .string()
    .trim()
    .min(4, "Provide at least 4 characters or last 4 digits"),
  identityVerifiedStatus: z.enum(["unverified_entry", "assisted_checked"]),
})

export const PublishPolicyVersionSchema = z.object({
  policyId: z.string().uuid(),
  ratePerQuintalRupees: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, "Enter a valid INR rate (e.g. 2400)"),
  notesEn: z.string().trim().min(3, "Change notes are required"),
})

export const InitiateTransactionSchema = z.object({
  farmerId: z.string().uuid("Select a farmer"),
  centreId: z.string().uuid("Select a procurement centre"),
  cropId: z.string().uuid("Select a crop"),
  varietyId: z.string().uuid().optional().or(z.literal("")),
  policyVersionId: z.string().uuid("Select an active procurement policy"),
  bagCodes: z
    .array(z.string().trim().min(3))
    .min(1, "At least one bag QR tag is required"),
})

export const RecordBagWeightSchema = z
  .object({
    transactionId: z.string().uuid(),
    bagId: z.string().uuid(),
    grossKg: z.coerce.number().positive("Bag weight must be > 0"),
    tareKg: z.coerce.number().min(0, "Empty bag weight cannot be negative"),
  })
  .refine((data) => data.grossKg > data.tareKg, {
    message: "Bag weight must be greater than empty bag weight",
    path: ["tareKg"],
  })

export const AddTransactionBagSchema = z.object({
  transactionId: z.string().uuid(),
  bagCode: z.string().trim().min(3, "Enter a valid bag QR code"),
})

export const RecordWeightSchema = z
  .object({
    transactionId: z.string().uuid(),
    grossKg: z.coerce.number().positive("Gross weight must be > 0"),
    tareKg: z.coerce.number().min(0, "Tare weight cannot be negative"),
    acceptedKg: z.coerce
      .number()
      .positive("Accepted weight must be > 0")
      .optional(),
    deviceId: z.string().uuid().optional().or(z.literal("")),
  })
  .refine((data) => data.grossKg > data.tareKg, {
    message: "Gross weight must be greater than tare weight",
    path: ["tareKg"],
  })
  .refine(
    (data) =>
      data.acceptedKg === undefined ||
      data.acceptedKg <= data.grossKg - data.tareKg,
    {
      message: "Accepted weight cannot exceed net weight",
      path: ["acceptedKg"],
    }
  )

export const AcknowledgeTransactionSchema = z.object({
  transactionId: z.string().uuid(),
  method: z.enum(["SIMULATED_OTP", "EXPLICIT_CONFIRM", "QR_ACK", "ASSISTED"]),
  acknowledgedByLabel: z.string().trim().min(2),
  notes: z.string().trim().optional(),
})

export const RaiseDisputeSchema = z.object({
  component: z.enum([
    "weight",
    "moisture",
    "quality",
    "deduction",
    "rate",
    "payment",
  ]),
  disputedAmountRupees: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, "Enter a valid disputed INR amount"),
  description: z
    .string()
    .trim()
    .min(10, "Describe the issue clearly (at least 10 characters)"),
})

export const ResolveDisputeSchema = z.object({
  disputeId: z.string().uuid(),
  decision: z.enum([
    "under_review",
    "upheld",
    "rejected",
    "partially_resolved",
  ]),
  approvedAdjustmentRupees: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, "Enter valid INR amount")
    .default("0"),
  resolutionNotes: z.string().trim().min(5, "Resolution notes are required"),
})

export const RecordPaymentSchema = z.object({
  transactionId: z.string().uuid(),
  amountRupees: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, "Enter valid INR payment amount"),
  method: z.enum(["cash", "bank_transfer", "upi", "govt_fto"]),
  referenceNo: z.string().trim().min(3, "Payment reference is required"),
  notes: z.string().trim().optional(),
})

export const ReconcilePaymentSchema = z.object({
  paymentId: z.string().uuid(),
  status: z.enum(["completed", "failed", "reversed"]),
  reconciliationNotes: z.string().trim().min(3, "Confirmation note required"),
})

export const FormalAdjustmentSchema = z.object({
  transactionId: z.string().uuid(),
  moistureValue: z.coerce.number().min(0).max(100),
  reason: z
    .string()
    .trim()
    .min(5, "Provide a clear reason for the formal adjustment"),
})
