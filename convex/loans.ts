import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { getAuthenticatedUser } from "./users";
import {
  assertCanCancelBorrowRequest,
  assertCanManageIncomingRequest,
  requireAdmin
} from "./lib/rbac";
import {
  assertCanCreateBorrowRequest,
  assertCanTransitionLoan,
  rangesOverlap
} from "./lib/loans";

export const createRequest = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
    note: v.optional(v.string())
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) throw new Error("Tool not found.");

    assertCanCreateBorrowRequest({
      borrowerId: String(user._id),
      lenderId: String(tool.ownerId),
      startDate: args.startDate,
      endDate: args.endDate
    });

    const lender = await ctx.db.get(tool.ownerId);
    const now = Date.now();
    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      lenderId: tool.ownerId,
      borrowerId: user._id,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "pending",
      note: args.note?.trim() || undefined,
      createdAt: now,
      updatedAt: now
    });

    await ctx.scheduler.runAfter(
      0,
      internal.automation.dispatchRequestNotification,
      {
        eventId: `evt_${loanId}_pending_${now}`,
        loanId: String(loanId),
        status: "pending",
        toolName: tool.name,
        recipientName: lender?.name ?? "Lender",
        recipientEmail: lender?.email ?? "",
        counterpartyName: user.name,
        startDate: args.startDate,
        endDate: args.endDate
      }
    );

    return loanId;
  }
});

export const approve = mutation({
  args: {
    loanId: v.id("loans")
  },
  handler: async (ctx, args) => {
    const { actor, user: lender } = await getAuthenticatedUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) throw new Error("Loan request not found.");

    assertCanManageIncomingRequest(actor, String(loan.lenderId));

    const toolLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", loan.toolId))
      .collect();

    const overlappingApprovedExists = toolLoans.some(
      (other) =>
        other._id !== loan._id &&
        other.status === "approved" &&
        rangesOverlap(
          loan.startDate,
          loan.endDate,
          other.startDate,
          other.endDate
        )
    );

    assertCanTransitionLoan({
      currentStatus: loan.status,
      targetStatus: "approved",
      overlappingApprovedExists
    });

    const now = Date.now();
    await ctx.db.patch(loan._id, { status: "approved", updatedAt: now });
    await ctx.db.patch(loan.toolId, { isAvailable: false, updatedAt: now });

    const [tool, borrower] = await Promise.all([
      ctx.db.get(loan.toolId),
      ctx.db.get(loan.borrowerId)
    ]);

    await ctx.scheduler.runAfter(
      0,
      internal.automation.dispatchRequestNotification,
      {
        eventId: `evt_${loan._id}_approved_${now}`,
        loanId: String(loan._id),
        status: "approved",
        toolName: tool?.name ?? "Tool",
        recipientName: borrower?.name ?? "Borrower",
        recipientEmail: borrower?.email ?? "",
        counterpartyName: lender.name,
        startDate: loan.startDate,
        endDate: loan.endDate
      }
    );

    return { ok: true };
  }
});

export const decline = mutation({
  args: {
    loanId: v.id("loans")
  },
  handler: async (ctx, args) => {
    const { actor, user: lender } = await getAuthenticatedUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) throw new Error("Loan request not found.");

    assertCanManageIncomingRequest(actor, String(loan.lenderId));
    assertCanTransitionLoan({
      currentStatus: loan.status,
      targetStatus: "declined"
    });

    const now = Date.now();
    await ctx.db.patch(loan._id, { status: "declined", updatedAt: now });

    const [tool, borrower] = await Promise.all([
      ctx.db.get(loan.toolId),
      ctx.db.get(loan.borrowerId)
    ]);

    await ctx.scheduler.runAfter(
      0,
      internal.automation.dispatchRequestNotification,
      {
        eventId: `evt_${loan._id}_declined_${now}`,
        loanId: String(loan._id),
        status: "declined",
        toolName: tool?.name ?? "Tool",
        recipientName: borrower?.name ?? "Borrower",
        recipientEmail: borrower?.email ?? "",
        counterpartyName: lender.name,
        startDate: loan.startDate,
        endDate: loan.endDate
      }
    );

    return { ok: true };
  }
});

export const markReturned = mutation({
  args: {
    loanId: v.id("loans")
  },
  handler: async (ctx, args) => {
    const { actor, user: lender } = await getAuthenticatedUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) throw new Error("Loan request not found.");

    assertCanManageIncomingRequest(actor, String(loan.lenderId));
    assertCanTransitionLoan({
      currentStatus: loan.status,
      targetStatus: "returned"
    });

    const now = Date.now();
    await ctx.db.patch(loan._id, {
      status: "returned",
      returnedAt: now,
      updatedAt: now
    });

    const remainingApproved = (
      await ctx.db
        .query("loans")
        .withIndex("by_tool", (q) => q.eq("toolId", loan.toolId))
        .collect()
    ).some((other) => other._id !== loan._id && other.status === "approved");

    if (!remainingApproved) {
      await ctx.db.patch(loan.toolId, { isAvailable: true, updatedAt: now });
    }

    const [tool, borrower] = await Promise.all([
      ctx.db.get(loan.toolId),
      ctx.db.get(loan.borrowerId)
    ]);

    await ctx.scheduler.runAfter(
      0,
      internal.automation.dispatchRequestNotification,
      {
        eventId: `evt_${loan._id}_returned_${now}`,
        loanId: String(loan._id),
        status: "returned",
        toolName: tool?.name ?? "Tool",
        recipientName: borrower?.name ?? "Borrower",
        recipientEmail: borrower?.email ?? "",
        counterpartyName: lender.name,
        startDate: loan.startDate,
        endDate: loan.endDate
      }
    );

    return { ok: true };
  }
});

export const cancelRequest = mutation({
  args: {
    loanId: v.id("loans")
  },
  handler: async (ctx, args) => {
    const { actor } = await getAuthenticatedUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) throw new Error("Loan request not found.");

    assertCanCancelBorrowRequest(actor, String(loan.borrowerId));
    assertCanTransitionLoan({
      currentStatus: loan.status,
      targetStatus: "cancelled"
    });

    await ctx.db.patch(loan._id, {
      status: "cancelled",
      updatedAt: Date.now()
    });
    return { ok: true };
  }
});

export const listMyRequests = query({
  args: {},
  handler: async (ctx) => {
    const { user } = await getAuthenticatedUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .collect();

    return Promise.all(
      loans
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(async (loan) => {
          const [tool, lender] = await Promise.all([
            ctx.db.get(loan.toolId),
            ctx.db.get(loan.lenderId)
          ]);
          return {
            _id: loan._id,
            toolId: loan.toolId,
            toolName: tool?.name ?? "Removed tool",
            toolCategory: tool?.category ?? "other",
            lenderName: lender?.name ?? "Neighbor",
            lenderTrusted: lender?.trustedLender ?? false,
            startDate: loan.startDate,
            endDate: loan.endDate,
            status: loan.status,
            note: loan.note,
            createdAt: loan.createdAt,
            lastAutomationEvent: loan.lastAutomationEvent ?? null
          };
        })
    );
  }
});

export const listIncomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const { user } = await getAuthenticatedUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_lender", (q) => q.eq("lenderId", user._id))
      .collect();

    return Promise.all(
      loans
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(async (loan) => {
          const [tool, borrower] = await Promise.all([
            ctx.db.get(loan.toolId),
            ctx.db.get(loan.borrowerId)
          ]);
          return {
            _id: loan._id,
            toolId: loan.toolId,
            toolName: tool?.name ?? "Removed tool",
            borrowerName: borrower?.name ?? "Neighbor",
            startDate: loan.startDate,
            endDate: loan.endDate,
            status: loan.status,
            note: loan.note,
            createdAt: loan.createdAt,
            lastAutomationEvent: loan.lastAutomationEvent ?? null
          };
        })
    );
  }
});

export const listAllAdmin = query({
  args: {},
  handler: async (ctx) => {
    const { actor } = await getAuthenticatedUser(ctx);
    requireAdmin(actor);

    const loans = await ctx.db.query("loans").collect();
    return Promise.all(
      loans
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(async (loan) => {
          const [tool, lender, borrower] = await Promise.all([
            ctx.db.get(loan.toolId),
            ctx.db.get(loan.lenderId),
            ctx.db.get(loan.borrowerId)
          ]);
          return {
            _id: loan._id,
            toolId: loan.toolId,
            toolName: tool?.name ?? "Removed tool",
            lenderName: lender?.name ?? "Unknown",
            borrowerName: borrower?.name ?? "Unknown",
            startDate: loan.startDate,
            endDate: loan.endDate,
            status: loan.status,
            createdAt: loan.createdAt,
            lastAutomationEvent: loan.lastAutomationEvent ?? null
          };
        })
    );
  }
});
