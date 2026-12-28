import { describe, expect, it } from "vitest";
import {
  buildAutomationErrorKey,
  buildOverdueReminderKey,
  buildRequestNotificationKey,
  evaluateIdempotentWrite
} from "@convex/lib/idempotency";

describe("Idempotent automation write-backs", () => {
  it("builds deterministic keys for notifications, overdue reminders, and errors", () => {
    expect(buildRequestNotificationKey("loan_1", "approved", "evt_9")).toBe(
      "req:loan_1:approved:evt_9"
    );
    expect(buildOverdueReminderKey("loan_1", "2026-12-28")).toBe(
      "overdue:loan_1:2026-12-28"
    );
    expect(buildAutomationErrorKey("02-overdue-reminders", "exec_77")).toBe(
      "err:02-overdue-reminders:exec_77"
    );
  });

  it("accepts first write and marks retries with the same key as duplicate", () => {
    const store = new Set<string>();
    const key = buildOverdueReminderKey("loan_1", "2026-12-28");

    const first = evaluateIdempotentWrite(store, {
      idempotencyKey: key,
      loanId: "loan_1",
      eventType: "overdue_reminder",
      status: "delivered",
      summary: "Overdue reminder sent",
      recordedAt: 1000
    });

    const retry = evaluateIdempotentWrite(store, {
      idempotencyKey: key,
      loanId: "loan_1",
      eventType: "overdue_reminder",
      status: "delivered",
      summary: "Overdue reminder sent",
      recordedAt: 2000
    });

    expect(first.accepted).toBe(true);
    expect(first.duplicate).toBe(false);
    expect(retry.accepted).toBe(false);
    expect(retry.duplicate).toBe(true);
    expect(store.size).toBe(1);
  });
});
