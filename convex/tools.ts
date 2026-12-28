import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { categoryValidator, conditionValidator } from "./schema";
import { getAuthenticatedUser } from "./users";
import { projectPublicAvailableTools } from "./lib/projection";
import {
  assertCanDeleteListing,
  assertCanEditListing,
  requireAdmin
} from "./lib/rbac";

/**
 * PUBLIC (unauthenticated) read-only query for the landing page `/`.
 * Data minimization: returns ONLY { id, name, category } for available tools.
 * Strictly NO owner IDs, owner names, emails, or internal fields.
 */
export const listPublicAvailable = query({
  args: {},
  handler: async (ctx) => {
    const available = await ctx.db
      .query("tools")
      .withIndex("by_available", (q) => q.eq("isAvailable", true))
      .collect();

    return projectPublicAvailableTools(
      available.map((t) => ({
        _id: String(t._id),
        name: t.name,
        category: t.category,
        isAvailable: t.isAvailable
      }))
    );
  }
});

/**
 * Authenticated board view: returns all tools with availability,
 * owner display name, and Trusted Lender badge.
 */
export const listAll = query({
  args: {
    category: v.optional(categoryValidator)
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx);

    const tools = args.category
      ? await ctx.db
          .query("tools")
          .withIndex("by_category", (q) => q.eq("category", args.category!))
          .collect()
      : await ctx.db.query("tools").collect();

    const owners = new Map<string, { name: string; trustedLender: boolean }>();
    for (const tool of tools) {
      const key = String(tool.ownerId);
      if (!owners.has(key)) {
        const owner = await ctx.db.get(tool.ownerId);
        owners.set(key, {
          name: owner?.name ?? "Neighbor",
          trustedLender: owner?.trustedLender ?? false
        });
      }
    }

    return tools
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((tool) => {
        const owner = owners.get(String(tool.ownerId));
        return {
          _id: tool._id,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          isAvailable: tool.isAvailable,
          ownerId: tool.ownerId,
          ownerName: owner?.name ?? "Neighbor",
          ownerTrustedLender: owner?.trustedLender ?? false,
          isMine: String(tool.ownerId) === String(user._id),
          createdAt: tool.createdAt
        };
      });
  }
});

export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const { user } = await getAuthenticatedUser(ctx);

    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .collect();

    return tools.sort((a, b) => b.createdAt - a.createdAt);
  }
});

export const create = mutation({
  args: {
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string()
  },
  handler: async (ctx, args) => {
    const { user } = await getAuthenticatedUser(ctx);

    const name = args.name.trim();
    const description = args.description.trim();
    if (name.length < 2 || name.length > 80) {
      throw new Error("Tool name must be between 2 and 80 characters.");
    }
    if (description.length < 4 || description.length > 400) {
      throw new Error("Description must be between 4 and 400 characters.");
    }

    const now = Date.now();
    return await ctx.db.insert("tools", {
      name,
      category: args.category,
      condition: args.condition,
      description,
      ownerId: user._id,
      isAvailable: true,
      createdAt: now,
      updatedAt: now
    });
  }
});

export const update = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string()
  },
  handler: async (ctx, args) => {
    const { actor } = await getAuthenticatedUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) throw new Error("Tool not found.");

    assertCanEditListing(actor, String(tool.ownerId));

    const name = args.name.trim();
    const description = args.description.trim();
    if (name.length < 2 || name.length > 80) {
      throw new Error("Tool name must be between 2 and 80 characters.");
    }
    if (description.length < 4 || description.length > 400) {
      throw new Error("Description must be between 4 and 400 characters.");
    }

    await ctx.db.patch(tool._id, {
      name,
      category: args.category,
      condition: args.condition,
      description,
      updatedAt: Date.now()
    });

    return { ok: true };
  }
});

export const remove = mutation({
  args: {
    toolId: v.id("tools")
  },
  handler: async (ctx, args) => {
    const { actor } = await getAuthenticatedUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) throw new Error("Tool not found.");

    assertCanDeleteListing(actor, String(tool.ownerId));

    const activeLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
      .collect();
    const hasApproved = activeLoans.some((l) => l.status === "approved");
    if (hasApproved && actor.role !== "admin") {
      throw new Error(
        "Cannot delete a tool while it has an active approved loan. Mark it returned first."
      );
    }

    await ctx.db.delete(tool._id);
    return { ok: true };
  }
});

export const adminRemove = mutation({
  args: {
    toolId: v.id("tools")
  },
  handler: async (ctx, args) => {
    const { actor } = await getAuthenticatedUser(ctx);
    requireAdmin(actor);

    const tool = await ctx.db.get(args.toolId);
    if (!tool) throw new Error("Tool not found.");

    await ctx.db.delete(tool._id);
    return { ok: true };
  }
});
