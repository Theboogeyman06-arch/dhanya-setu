import { z } from "zod"

export const GRIEVANCE_CATEGORIES = [
  "procurement_denial",
  "slot_queue_issue",
  "weighing_measurement",
  "payment_delay",
  "receipt_missing",
  "identity_fruits_issue",
  "equipment_calibration",
  "settlement_gateway",
  "verification_appeal",
  "staff_conduct",
  "other",
] as const

export const SubmitGrievanceSchema = z.object({
  category: z.enum(GRIEVANCE_CATEGORIES),
  priority: z.enum(["normal", "high", "urgent"]).default("normal"),
  subject: z.string().trim().min(5, "Enter a brief summary (min 5 characters)"),
  description: z
    .string()
    .trim()
    .min(12, "Describe the issue clearly (min 12 characters)"),
  centreId: z.string().uuid().optional().or(z.literal("")),
  transactionId: z.string().uuid().optional().or(z.literal("")),
})

export const TriageGrievanceSchema = z.object({
  grievanceId: z.string().uuid(),
  status: z.enum([
    "acknowledged",
    "under_investigation",
    "action_taken",
    "resolved",
    "closed",
  ]),
  atrSummary: z.string().trim().optional(),
  publicNote: z.string().trim().optional(),
})

export const GrievanceMessageSchema = z.object({
  grievanceId: z.string().uuid(),
  messageText: z.string().trim().min(2, "Message cannot be empty"),
  isInternal: z.boolean().default(false),
})

export const GrievanceFeedbackSchema = z.object({
  grievanceId: z.string().uuid(),
  actionType: z.enum(["rate", "reopen"]),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  reopenReason: z.string().trim().optional(),
})

export const FarmerLookupSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(4, "Enter your 10-digit mobile number or Farmer Code"),
})

export const FarmerOtpVerifySchema = z.object({
  challengeId: z.string().uuid(),
  otp: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit OTP code"),
})

export const FarmerPasswordLoginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(4, "Enter your mobile number, Farmer Code, or email"),
  password: z.string().min(6, "Password must be at least 6 characters"),
})
