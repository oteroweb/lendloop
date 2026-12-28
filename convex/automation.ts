import { v } from "convex/values";
import {
  internalAction,
  internalMutation,
  internalQuery,
  query
} from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import {
  automationEventStatusValidator,
  automationEventTypeValidator
} from "./schema";
import {
  EVENT_ID_HEADER,
  SIGNATURE_HEADER,
  TIMESTAMP_HEADER,
  signPayload
} from "./lib/hmac";
import { findOverdueLoans } from "./lib/loans";
import { getAuthenticatedUser } from "./users";
import { requireAdmin } from "./lib/rbac";

/**
 * Dispatches an HMAC-SHA256 signed webhook to n8n Workflow 1 (Request Notification).
 * Data minimization: sends only the minimal fields required for the notification.
 */
export const dispatchRequestNotification = internalAction({
  args: {
    eventId: v.string(),
    loanId: v.string(),
    status: v.string(),
    toolName: v.string(),
    recipientName: v.string(),
    recipientEmail: v.string(),
    counterpartyName: v.string(),
    startDate: v.string(),
    endDate: v.string()
  },
  handler: async (_ctx, args) => {
    const webhookUrl = process.env.N8N_REQUEST_WEBHOOK_URL;
    const secret = process.env.LENDLOOP_HMAC_SECRET;

    if (!webhookUrl || !secret) {
      return {
        dispatched: false,
        reason: "n8n_webhook_or_hmac_secret_not_configured"
      };
    }

    const payload = JSON.stringify({
      eventId: args.eventId,
      loanId: args.loanId,
      status: args.status,
      toolName: args.toolName,
      recipientName: args.recipientName,
      recipientEmail: args.recipientEmail,
      counterpartyName: args.counterpartyName,
      startDate: args.startDate,
      endDate: args.endDate
    });

    const { signature, timestamp } = await signPayload({ secret, payload });

    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        [SIGNATURE_HEADER]: signature,
        [TIMESTAMP_HEADER]: timestamp,
        [EVENT_ID_HEADER]: args.eventId
      },
      body: payload
    });

    if (!response.ok) {
      throw new Error(
        `n8n webhook returned HTTP ${response.status} for event ${args.eventId}`
      );
    }

    return { dispatched: true, status: response.status };
  }
});

export const getOverdueLoansInternal = internalQuery({
  args: {
    todayIso: v.string()
  },
  handler: async (ctx, args) => {
    const approvedLoans = await ctx.db
      .query("loans")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .collect();

    const candidates = await Promise.all(
      approvedLoans.map(async (loan) => {
        const [tool, borrower] = await Promise.all([
          ctx.db.get(loan.toolId),
          ctx.db.get(loan.borrowerId)
        ]);
        return {
          id: String(loan._id),
          status: loan.status,
          endDate: loan.endDate,
          toolName: tool?.name ?? "Tool",
          borrowerName: borrower?.name ?? "Borrower",
          borrowerEmail: borrower?.email ?? ""
        };
      })
    );

    return findOverdueLoans(candidates, args.todayIso);
  }
});

/**
 * Idempotent write-back used by n8n workflows (notifications, overdue reminders,
 * and error handler). Duplicate idempotency keys are safely acknowledged without
 * creating duplicate database rows or overwriting loan activity.
 */
export const recordAutomationEvent = internalMutation({
  args: {
    idempotencyKey: v.string(),
    loanId: v.optional(v.string()),
    eventType: automationEventTypeValidator,
    status: automationEventStatusValidator,
    workflowName: v.string(),
    executionId: v.optional(v.string()),
    summary: v.string()
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_idempotencyKey", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey)
      )
      .unique();

    if (existing) {
      return { ok: true, duplicate: true, eventId: existing._id };
    }

    const now = Date.now();
    const typedLoanId = args.loanId ? (args.loanId as Id<"loans">) : undefined;

    const eventId = await ctx.db.insert("automationEvents", {
      idempotencyKey: args.idempotencyKey,
      loanId: typedLoanId,
      eventType: args.eventType,
      status: args.status,
      workflowName: args.workflowName,
      executionId: args.executionId,
      summary: args.summary,
      recordedAt: now
    });

    if (typedLoanId) {
      const loan = await ctx.db.get(typedLoanId);
      if (loan) {
        await ctx.db.patch(typedLoanId, {
          lastAutomationEvent: {
            eventType: args.eventType,
            status: args.status,
            summary: args.summary,
            recordedAt: now
          }
        });
      }
    }

    return { ok: true, duplicate: false, eventId };
  }
});

export const listRecentEventsAdmin = query({
  args: {},
  handler: async (ctx) => {
    const { actor } = await getAuthenticatedUser(ctx);
    requireAdmin(actor);

    const events = await ctx.db.query("automationEvents").collect();
    return events.sort((a, b) => b.recordedAt - a.recordedAt).slice(0, 50);
  }
});
