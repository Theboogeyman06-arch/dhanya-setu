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
})

export const RecordWeightSchema = z
  .object({
    transactionId: z.string().uuid(),
    grossKg: z.coerce.number().positive("Gross weight must be > 0"),
    tareKg: z.coerce.number().min(0, "Tare weight cannot be negative"),
    acceptedKg: z.coerce.number().positive("Accepted weight must be > 0").optional(),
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
