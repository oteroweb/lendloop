"use client";

import React from "react";
import { Bell, AlertTriangle, Clock } from "lucide-react";
import { formatAutomationActivityLabel } from "@convex/lib/format";
import type {
  AutomationEventStatus,
  AutomationEventType
} from "@convex/lib/types";

export interface LastAutomationEvent {
  eventType: AutomationEventType;
  status: AutomationEventStatus;
  summary: string;
  recordedAt: number;
}

export function AutomationBadge({
  event
}: {
  event: LastAutomationEvent | null | undefined;
}) {
  if (!event) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-slate-400">
        <Clock className="w-3.5 h-3.5" />
        No automation activity yet
      </span>
    );
  }

  const label = formatAutomationActivityLabel({
    eventType: event.eventType,
    status: event.status,
    recordedAt: event.recordedAt
  });

  const isError =
    event.status === "failed" || event.eventType === "automation_error";

  return (
    <span
      title={event.summary}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        isError
          ? "border-rose-200 bg-rose-50 text-rose-700"
          : "border-emerald-200 bg-emerald-50 text-emerald-800"
      }`}
    >
      {isError ? (
        <AlertTriangle className="w-3.5 h-3.5" />
      ) : (
        <Bell className="w-3.5 h-3.5" />
      )}
      {label}
    </span>
  );
}
