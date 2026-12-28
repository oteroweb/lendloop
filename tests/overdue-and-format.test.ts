import { describe, expect, it } from "vitest";
import { findOverdueLoans } from "@convex/lib/loans";
import {
  formatAutomationActivityLabel,
  formatRelativeTime
} from "@convex/lib/format";

describe("Overdue loan calculation & relative activity formatting", () => {
  it("selects only approved loans strictly past due date and sorts by daysOverdue desc", () => {
    const overdue = findOverdueLoans(
      [
        {
          id: "l1",
          status: "approved",
          endDate: "2026-12-25",
          toolName: "Cordless Drill",
          borrowerName: "Alex",
          borrowerEmail: "alex@example.com"
        },
        {
          id: "l2",
          status: "approved",
          endDate: "2026-12-28",
          toolName: "Ladder",
          borrowerName: "Sam",
          borrowerEmail: "sam@example.com"
        },
        {
          id: "l3",
          status: "returned",
          endDate: "2026-12-20",
          toolName: "Wrench Set",
          borrowerName: "Pat",
          borrowerEmail: "pat@example.com"
        },
        {
          id: "l4",
          status: "approved",
          endDate: "2026-12-22",
          toolName: "Pressure Washer",
          borrowerName: "Morgan",
          borrowerEmail: "morgan@example.com"
        }
      ],
      "2026-12-28"
    );

    expect(overdue).toEqual([
      {
        loanId: "l4",
        toolName: "Pressure Washer",
        borrowerName: "Morgan",
        borrowerEmail: "morgan@example.com",
        dueDate: "2026-12-22",
        daysOverdue: 6
      },
      {
        loanId: "l1",
        toolName: "Cordless Drill",
        borrowerName: "Alex",
        borrowerEmail: "alex@example.com",
        dueDate: "2026-12-25",
        daysOverdue: 3
      }
    ]);
  });

  it("formats relative timestamps and automation activity badges cleanly", () => {
    const now = Date.UTC(2026, 11, 28, 12, 0, 0);
    expect(formatRelativeTime(now - 20_000, now)).toBe("just now");
    expect(formatRelativeTime(now - 5 * 60_000, now)).toBe("5 minutes ago");
    expect(formatRelativeTime(now - 2 * 24 * 3600_000, now)).toBe("2 days ago");

    expect(
      formatAutomationActivityLabel({
        eventType: "overdue_reminder",
        status: "delivered",
        recordedAt: now - 2 * 24 * 3600_000,
        nowMs: now
      })
    ).toBe("Reminder sent 2 days ago");

    expect(
      formatAutomationActivityLabel({
        eventType: "request_notification",
        status: "delivered",
        recordedAt: now - 15 * 60_000,
        nowMs: now
      })
    ).toBe("Notification delivered 15 minutes ago");

    expect(
      formatAutomationActivityLabel({
        eventType: "automation_error",
        status: "failed",
        recordedAt: now - 3600_000,
        nowMs: now
      })
    ).toBe("Automation error logged 1 hour ago");
  });
});
