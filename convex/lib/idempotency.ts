import type { AutomationEventStatus, AutomationEventType } from "./types";

export function buildRequestNotificationKey(
  loanId: string,
  status: string,
  eventId: string
): string {
  return `req:${loanId}:${status}:${eventId}`;
}

export function buildOverdueReminderKey(
  loanId: string,
  dateIso: string
): string {
  return `overdue:${loanId}:${dateIso}`;
}

export function buildAutomationErrorKey(
  workflowName: string,
  executionId: string
): string {
  return `err:${workflowName}:${executionId}`;
}

export interface StoredAutomationEvent {
  idempotencyKey: string;
  loanId?: string;
  eventType: AutomationEventType;
  status: AutomationEventStatus;
  summary: string;
  recordedAt: number;
}

/**
 * Pure idempotent write-back helper used by both Convex mutations and unit tests.
 * If `idempotencyKey` already exists in `existingKeys`, returns `duplicate: true`
 * without creating a second event.
 */
export function evaluateIdempotentWrite(
  existingKeys: Set<string>,
  event: StoredAutomationEvent
): { accepted: boolean; duplicate: boolean; event: StoredAutomationEvent } {
  if (existingKeys.has(event.idempotencyKey)) {
    return { accepted: false, duplicate: true, event };
  }
  existingKeys.add(event.idempotencyKey);
  return { accepted: true, duplicate: false, event };
}
