export const TOOL_CATEGORIES = [
  "power-tools",
  "garden",
  "kitchen",
  "camping",
  "automotive",
  "other"
] as const;

export type ToolCategory = (typeof TOOL_CATEGORIES)[number];

export const TOOL_CONDITIONS = ["new", "like-new", "good", "fair"] as const;
export type ToolCondition = (typeof TOOL_CONDITIONS)[number];

export const USER_ROLES = ["user", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const LOAN_STATUSES = [
  "pending",
  "approved",
  "declined",
  "returned",
  "cancelled"
] as const;
export type LoanStatus = (typeof LOAN_STATUSES)[number];

export const AUTOMATION_EVENT_TYPES = [
  "request_notification",
  "overdue_reminder",
  "automation_error"
] as const;
export type AutomationEventType = (typeof AUTOMATION_EVENT_TYPES)[number];

export const AUTOMATION_EVENT_STATUSES = [
  "queued",
  "delivered",
  "failed"
] as const;
export type AutomationEventStatus = (typeof AUTOMATION_EVENT_STATUSES)[number];

export interface PublicToolSummary {
  id: string;
  name: string;
  category: ToolCategory;
}

export interface ActorContext {
  userId: string;
  role: UserRole;
}
