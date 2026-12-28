import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import {
  SIGNATURE_HEADER,
  TIMESTAMP_HEADER,
  verifySignedPayload
} from "./lib/hmac";
import {
  buildAutomationErrorKey,
  buildOverdueReminderKey,
  buildRequestNotificationKey
} from "./lib/idempotency";

const http = httpRouter();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

async function authenticateN8nRequest(
  request: Request,
  rawPayload: string
): Promise<Response | null> {
  const secret = process.env.LENDLOOP_HMAC_SECRET || "";
  const result = await verifySignedPayload({
    secret,
    payload: rawPayload,
    signature: request.headers.get(SIGNATURE_HEADER),
    timestamp: request.headers.get(TIMESTAMP_HEADER)
  });

  if (!result.valid) {
    return jsonResponse(
      { ok: false, error: "Unauthorized", reason: result.reason },
      401
    );
  }
  return null;
}

/**
 * GET /api/n8n/overdue-loans
 * Authenticated with HMAC-SHA256 over the request path + query string (e.g. "/api/n8n/overdue-loans").
 */
http.route({
  path: "/api/n8n/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const canonicalPayload = `${url.pathname}${url.search}`;
    const authErr = await authenticateN8nRequest(request, canonicalPayload);
    if (authErr) return authErr;

    const todayIso =
      url.searchParams.get("date") || new Date().toISOString().slice(0, 10);
    const overdue = await ctx.runQuery(
      internal.automation.getOverdueLoansInternal,
      { todayIso }
    );

    return jsonResponse({
      ok: true,
      date: todayIso,
      count: overdue.length,
      loans: overdue
    });
  })
});

/**
 * POST /api/n8n/notification-status
 * Idempotent delivery write-back from Workflow 1 (Request Notification).
 */
http.route({
  path: "/api/n8n/notification-status",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();
    const authErr = await authenticateN8nRequest(request, rawBody);
    if (authErr) return authErr;

    let body: {
      idempotencyKey?: string;
      eventId?: string;
      loanId?: string;
      loanStatus?: string;
      deliveryStatus?: "delivered" | "failed";
      workflowName?: string;
      executionId?: string;
      summary?: string;
    };
    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ ok: false, error: "Invalid JSON" }, 400);
    }

    if (!body.loanId || !body.eventId) {
      return jsonResponse(
        { ok: false, error: "loanId and eventId are required" },
        400
      );
    }

    const idempotencyKey =
      body.idempotencyKey ||
      buildRequestNotificationKey(
        body.loanId,
        body.loanStatus || "updated",
        body.eventId
      );

    const result = await ctx.runMutation(
      internal.automation.recordAutomationEvent,
      {
        idempotencyKey,
        loanId: body.loanId,
        eventType: "request_notification",
        status: body.deliveryStatus === "failed" ? "failed" : "delivered",
        workflowName: body.workflowName || "01-request-notification",
        executionId: body.executionId,
        summary:
          body.summary ||
          `Notification ${body.deliveryStatus || "delivered"} for ${body.loanStatus || "update"}`
      }
    );

    return jsonResponse(result, 200);
  })
});

/**
 * POST /api/n8n/reminder-status
 * Idempotent overdue reminder write-back from Workflow 2 (Overdue Reminders).
 */
http.route({
  path: "/api/n8n/reminder-status",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();
    const authErr = await authenticateN8nRequest(request, rawBody);
    if (authErr) return authErr;

    let body: {
      idempotencyKey?: string;
      loanId?: string;
      date?: string;
      deliveryStatus?: "delivered" | "failed";
      workflowName?: string;
      executionId?: string;
      summary?: string;
    };
    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ ok: false, error: "Invalid JSON" }, 400);
    }

    if (!body.loanId) {
      return jsonResponse({ ok: false, error: "loanId is required" }, 400);
    }

    const dateIso = body.date || new Date().toISOString().slice(0, 10);
    const idempotencyKey =
      body.idempotencyKey || buildOverdueReminderKey(body.loanId, dateIso);

    const result = await ctx.runMutation(
      internal.automation.recordAutomationEvent,
      {
        idempotencyKey,
        loanId: body.loanId,
        eventType: "overdue_reminder",
        status: body.deliveryStatus === "failed" ? "failed" : "delivered",
        workflowName: body.workflowName || "02-overdue-reminders",
        executionId: body.executionId,
        summary: body.summary || `Overdue reminder sent (${dateIso})`
      }
    );

    return jsonResponse(result, 200);
  })
});

/**
 * POST /api/n8n/automation-error
 * Idempotent failure telemetry write-back from Workflow 3 (Error Handler).
 */
http.route({
  path: "/api/n8n/automation-error",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();
    const authErr = await authenticateN8nRequest(request, rawBody);
    if (authErr) return authErr;

    let body: {
      idempotencyKey?: string;
      workflowName?: string;
      executionId?: string;
      failedNode?: string;
      errorMessage?: string;
      loanId?: string;
    };
    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ ok: false, error: "Invalid JSON" }, 400);
    }

    const workflowName = body.workflowName || "unknown-workflow";
    const executionId = body.executionId || `exec_${Date.now()}`;
    const idempotencyKey =
      body.idempotencyKey ||
      buildAutomationErrorKey(workflowName, executionId);

    const result = await ctx.runMutation(
      internal.automation.recordAutomationEvent,
      {
        idempotencyKey,
        loanId: body.loanId,
        eventType: "automation_error",
        status: "failed",
        workflowName,
        executionId,
        summary: `Failed in ${body.failedNode || "node"}: ${(body.errorMessage || "Unknown error").slice(0, 180)}`
      }
    );

    return jsonResponse(result, 200);
  })
});

export default http;
