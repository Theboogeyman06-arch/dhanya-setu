import { describe, expect, it } from "vitest"

import {
  computeSlaDueAt,
  getInitialEscalationLevel,
  isGrievanceSlaBreached,
} from "../grievance-sla"

describe("grievance SLA & escalation routing", () => {
  it("routes staff_conduct and verification_appeal directly to Level 2", () => {
    expect(getInitialEscalationLevel("staff_conduct")).toBe(2)
    expect(getInitialEscalationLevel("verification_appeal")).toBe(2)
    expect(getInitialEscalationLevel("payment_delay")).toBe(1)
    expect(getInitialEscalationLevel("procurement_denial")).toBe(1)
  })

  it("computes working-day SLA deadlines skipping Sundays", () => {
    // Saturday 2026-12-12 -> +3 working days skips Sunday Dec 13 -> Mon 14, Tue 15, Wed 16
    const start = new Date("2026-12-12T10:00:00.000Z")
    const due = computeSlaDueAt("procurement_denial", "normal", start)
    expect(due.toISOString().slice(0, 10)).toBe("2026-12-16")
  })

  it("shortens SLA for urgent priority and flags overdue tickets", () => {
    const start = new Date("2026-12-14T10:00:00.000Z")
    const urgentDue = computeSlaDueAt("payment_delay", "urgent", start) // 10 -> 5 working days
    const normalDue = computeSlaDueAt("payment_delay", "normal", start)
    expect(urgentDue.getTime()).toBeLessThan(normalDue.getTime())

    expect(
      isGrievanceSlaBreached(
        "2026-12-10T00:00:00.000Z",
        "under_investigation",
        new Date("2026-12-14T00:00:00.000Z")
      )
    ).toBe(true)
    expect(
      isGrievanceSlaBreached(
        "2026-12-10T00:00:00.000Z",
        "resolved",
        new Date("2026-12-14T00:00:00.000Z")
      )
    ).toBe(false)
  })
})
