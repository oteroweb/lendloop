import { describe, expect, it } from "vitest";
import {
  LoanValidationError,
  assertCanCreateBorrowRequest,
  assertCanTransitionLoan,
  rangesOverlap,
  validateDateRange
} from "@convex/lib/loans";

describe("Loan lifecycle & date validation", () => {
  it("validates ISO date ranges and rejects invalid or reversed ranges", () => {
    expect(() => validateDateRange("2026-12-28", "2026-12-30")).not.toThrow();
    expect(() => validateDateRange("2026-12-30", "2026-12-28")).toThrow(
      LoanValidationError
    );
    expect(() => validateDateRange("2026-02-30", "2026-03-02")).toThrow(
      LoanValidationError
    );
    expect(() => validateDateRange("2026-01-01", "2026-06-01")).toThrow(
      LoanValidationError
    );
  });

  it("prevents borrowing your own tool", () => {
    expect(() =>
      assertCanCreateBorrowRequest({
        borrowerId: "u1",
        lenderId: "u1",
        startDate: "2026-12-28",
        endDate: "2026-12-29"
      })
    ).toThrow(LoanValidationError);

    expect(() =>
      assertCanCreateBorrowRequest({
        borrowerId: "u2",
        lenderId: "u1",
        startDate: "2026-12-28",
        endDate: "2026-12-29"
      })
    ).not.toThrow();
  });

  it("detects overlapping date ranges accurately", () => {
    expect(
      rangesOverlap("2026-12-20", "2026-12-25", "2026-12-25", "2026-12-28")
    ).toBe(true);
    expect(
      rangesOverlap("2026-12-20", "2026-12-24", "2026-12-25", "2026-12-28")
    ).toBe(false);
  });

  it("enforces valid loan state transitions and blocks overlapping approvals", () => {
    expect(() =>
      assertCanTransitionLoan({
        currentStatus: "pending",
        targetStatus: "approved",
        overlappingApprovedExists: false
      })
    ).not.toThrow();

    expect(() =>
      assertCanTransitionLoan({
        currentStatus: "pending",
        targetStatus: "approved",
        overlappingApprovedExists: true
      })
    ).toThrow(LoanValidationError);

    expect(() =>
      assertCanTransitionLoan({
        currentStatus: "approved",
        targetStatus: "returned"
      })
    ).not.toThrow();

    expect(() =>
      assertCanTransitionLoan({
        currentStatus: "declined",
        targetStatus: "approved"
      })
    ).toThrow(LoanValidationError);

    expect(() =>
      assertCanTransitionLoan({
        currentStatus: "returned",
        targetStatus: "returned"
      })
    ).toThrow(LoanValidationError);
  });
});
