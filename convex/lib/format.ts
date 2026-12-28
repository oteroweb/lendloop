import type { AutomationEventStatus, AutomationEventType } from "./types";

/**
 * Formats a timestamp relative to `nowMs` in clean human-readable English,
 * e.g. "just now", "12 minutes ago", "3 hours ago", "2 days ago".
 */
export function formatRelativeTime(timestampMs: number, nowMs: number = Date.now()): string {
  const diffMs = Math.max(0, nowMs - timestampMs);
  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 60) return "just now";

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return minutes === 1 ? "1 minute ago" : `${minutes} minutes ago`;
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  }

  const days = Math.floor(hours / 24);
  if (days < 30) {
    return days === 1 ? "1 day ago" : `${days} days ago`;
  }

  const months = Math.floor(days / 30);
  return months === 1 ? "1 month ago" : `${months} months ago`;
}

export function formatAutomationActivityLabel(params: {
  eventType: AutomationEventType;
  status: AutomationEventStatus;
  recordedAt: number;
  nowMs?: number;
}): string {
  const rel = formatRelativeTime(params.recordedAt, params.nowMs);
  if (params.status === "failed" || params.eventType === "automation_error") {
    return `Automation error logged ${rel}`;
  }
  if (params.eventType === "overdue_reminder") {
    return params.status === "delivered"
      ? `Reminder sent ${rel}`
      : `Reminder queued ${rel}`;
  }
  return params.status === "delivered"
    ? `Notification delivered ${rel}`
    : `Notification queued ${rel}`;
}
