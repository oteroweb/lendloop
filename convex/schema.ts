import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const categoryValidator = v.union(
  v.literal("power-tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("automotive"),
  v.literal("other")
);

export const conditionValidator = v.union(
  v.literal("new"),
  v.literal("like-new"),
  v.literal("good"),
  v.literal("fair")
);

export const roleValidator = v.union(v.literal("user"), v.literal("admin"));

export const loanStatusValidator = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("returned"),
  v.literal("cancelled")
);

export const automationEventTypeValidator = v.union(
  v.literal("request_notification"),
  v.literal("overdue_reminder"),
  v.literal("automation_error")
);

export const automationEventStatusValidator = v.union(
  v.literal("queued"),
  v.literal("delivered"),
  v.literal("failed")
);

export default defineSchema({
  users: defineTable({
    clerkId: v.string(),
    name: v.string(),
    email: v.string(),
    role: roleValidator,
    trustedLender: v.boolean(),
    createdAt: v.number()
  })
    .index("by_clerkId", ["clerkId"])
    .index("by_email", ["email"]),

  tools: defineTable({
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
    ownerId: v.id("users"),
    isAvailable: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number()
  })
    .index("by_owner", ["ownerId"])
    .index("by_available", ["isAvailable"])
    .index("by_category", ["category"]),

  loans: defineTable({
    toolId: v.id("tools"),
    lenderId: v.id("users"),
    borrowerId: v.id("users"),
    startDate: v.string(), // YYYY-MM-DD
    endDate: v.string(), // YYYY-MM-DD
    status: loanStatusValidator,
    note: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
    returnedAt: v.optional(v.number()),
    lastAutomationEvent: v.optional(
      v.object({
        eventType: automationEventTypeValidator,
        status: automationEventStatusValidator,
        summary: v.string(),
        recordedAt: v.number()
      })
    )
  })
    .index("by_tool", ["toolId"])
    .index("by_lender", ["lenderId"])
    .index("by_borrower", ["borrowerId"])
    .index("by_status", ["status"]),

  automationEvents: defineTable({
    idempotencyKey: v.string(),
    loanId: v.optional(v.id("loans")),
    eventType: automationEventTypeValidator,
    status: automationEventStatusValidator,
    workflowName: v.string(),
    executionId: v.optional(v.string()),
    summary: v.string(),
    recordedAt: v.number()
  })
    .index("by_idempotencyKey", ["idempotencyKey"])
    .index("by_loan", ["loanId"])
});
