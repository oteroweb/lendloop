import type { LoanStatus } from "./types";

export class LoanValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LoanValidationError";
  }
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function parseIsoDateToUtcMs(dateStr: string): number {
  if (!ISO_DATE_RE.test(dateStr)) {
    throw new LoanValidationError(
      `Invalid date format "${dateStr}". Expected YYYY-MM-DD.`
    );
  }
  const [y, m, d] = dateStr.split("-").map(Number);
  const ms = Date.UTC(y, m - 1, d);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    throw new LoanValidationError(`Invalid calendar date "${dateStr}".`);
  }
  return ms;
}

export function validateDateRange(startDate: string, endDate: string): void {
  const startMs = parseIsoDateToUtcMs(startDate);
  const endMs = parseIsoDateToUtcMs(endDate);
  if (endMs < startMs) {
    throw new LoanValidationError(
      "End date must be on or after the start date."
    );
  }
  const maxDays = 60;
  const diffDays = (endMs - startMs) / (24 * 60 * 60 * 1000);
  if (diffDays > maxDays) {
    throw new LoanValidationError(
      `Borrow duration cannot exceed ${maxDays} days.`
    );
  }
}

export function rangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  const aS = parseIsoDateToUtcMs(aStart);
  const aE = parseIsoDateToUtcMs(aEnd);
  const bS = parseIsoDateToUtcMs(bStart);
  const bE = parseIsoDateToUtcMs(bEnd);
  return aS <= bE && bS <= aE;
}

export function assertCanCreateBorrowRequest(params: {
  borrowerId: string;
  lenderId: string;
  startDate: string;
  endDate: string;
}): void {
  if (params.borrowerId === params.lenderId) {
    throw new LoanValidationError("You cannot borrow your own tool.");
  }
  validateDateRange(params.startDate, params.endDate);
}

export function assertCanTransitionLoan(params: {
  currentStatus: LoanStatus;
  targetStatus: LoanStatus;
  overlappingApprovedExists?: boolean;
}): void {
  const { currentStatus, targetStatus, overlappingApprovedExists } = params;

  const allowed: Record<LoanStatus, LoanStatus[]> = {
    pending: ["approved", "declined", "cancelled"],
    approved: ["returned"],
    declined: [],
    returned: [],
    cancelled: []
  };

  if (!allowed[currentStatus].includes(targetStatus)) {
    throw new LoanValidationError(
      `Cannot transition loan from "${currentStatus}" to "${targetStatus}".`
    );
  }

  if (targetStatus === "approved" && overlappingApprovedExists) {
    throw new LoanValidationError(
      "This tool already has an overlapping approved loan for those dates."
    );
  }
}

export interface OverdueCandidate {
  id: string;
  status: LoanStatus;
  endDate: string;
  toolName: string;
  borrowerName: string;
  borrowerEmail: string;
}

export interface OverdueLoanSummary {
  loanId: string;
  toolName: string;
  borrowerName: string;
  borrowerEmail: string;
  dueDate: string;
  daysOverdue: number;
}

/**
 * Returns approved loans whose endDate is strictly before `todayIso` (YYYY-MM-DD).
 * Data minimization: returns only minimal fields needed for a reminder.
 */
export function findOverdueLoans(
  loans: OverdueCandidate[],
  todayIso: string
): OverdueLoanSummary[] {
  const todayMs = parseIsoDateToUtcMs(todayIso);
  const dayMs = 24 * 60 * 60 * 1000;

  return loans
    .filter((loan) => loan.status === "approved")
    .map((loan) => {
      const dueMs = parseIsoDateToUtcMs(loan.endDate);
      const daysOverdue = Math.floor((todayMs - dueMs) / dayMs);
      return {
        loanId: loan.id,
        toolName: loan.toolName,
        borrowerName: loan.borrowerName,
        borrowerEmail: loan.borrowerEmail,
        dueDate: loan.endDate,
        daysOverdue
      };
    })
    .filter((item) => item.daysOverdue > 0)
    .sort((a, b) => b.daysOverdue - a.daysOverdue);
}
