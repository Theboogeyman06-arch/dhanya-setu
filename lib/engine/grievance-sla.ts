export type GrievanceCategory =
  | "procurement_denial"
  | "slot_queue_issue"
  | "weighing_measurement"
  | "payment_delay"
  | "receipt_missing"
  | "identity_fruits_issue"
  | "equipment_calibration"
  | "settlement_gateway"
  | "verification_appeal"
  | "staff_conduct"
  | "other"

export type GrievancePriority = "normal" | "high" | "urgent"

export const GRIEVANCE_CATEGORY_SPECS: Record<
  GrievanceCategory,
  {
    slaWorkingDays: number
    initialEscalationLevel: 1 | 2
    audience: "farmer" | "staff" | "both"
  }
> = {
  procurement_denial: {
    slaWorkingDays: 3,
    initialEscalationLevel: 1,
    audience: "farmer",
  },
  slot_queue_issue: {
    slaWorkingDays: 3,
    initialEscalationLevel: 1,
    audience: "farmer",
  },
  weighing_measurement: {
    slaWorkingDays: 5,
    initialEscalationLevel: 1,
    audience: "farmer",
  },
  payment_delay: {
    slaWorkingDays: 10,
    initialEscalationLevel: 1,
    audience: "farmer",
  },
  receipt_missing: {
    slaWorkingDays: 3,
    initialEscalationLevel: 1,
    audience: "farmer",
  },
  identity_fruits_issue: {
    slaWorkingDays: 5,
    initialEscalationLevel: 1,
    audience: "both",
  },
  equipment_calibration: {
    slaWorkingDays: 3,
    initialEscalationLevel: 2,
    audience: "staff",
  },
  settlement_gateway: {
    slaWorkingDays: 10,
    initialEscalationLevel: 2,
    audience: "staff",
  },
  verification_appeal: {
    slaWorkingDays: 5,
    initialEscalationLevel: 2,
    audience: "staff",
  },
  staff_conduct: {
    slaWorkingDays: 5,
    initialEscalationLevel: 2,
    audience: "both",
  },
  other: {
    slaWorkingDays: 7,
    initialEscalationLevel: 1,
    audience: "both",
  },
}

/**
 * Computes SLA due date skipping Sundays (Karnataka APMC/office calendar baseline).
 */
export function computeSlaDueAt(
  category: GrievanceCategory,
  priority: GrievancePriority = "normal",
  fromDate: Date = new Date()
): Date {
  const spec = GRIEVANCE_CATEGORY_SPECS[category]
  let workingDays = spec.slaWorkingDays
  if (priority === "urgent") {
    workingDays = Math.max(1, Math.floor(workingDays / 2))
  } else if (priority === "high") {
    workingDays = Math.max(2, workingDays - 1)
  }

  const cursor = new Date(fromDate.getTime())
  let added = 0
  while (added < workingDays) {
    cursor.setUTCDate(cursor.getUTCDate() + 1)
    if (cursor.getUTCDay() !== 0) {
      added += 1
    }
  }
  return cursor
}

export function getInitialEscalationLevel(category: GrievanceCategory): 1 | 2 {
  return GRIEVANCE_CATEGORY_SPECS[category].initialEscalationLevel
}

export function isGrievanceSlaBreached(
  slaDueAtIso: string,
  status: string,
  now: Date = new Date()
): boolean {
  if (["resolved", "closed"].includes(status)) {
    return false
  }
  return now.getTime() > new Date(slaDueAtIso).getTime()
}
