import { v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import {
  AuthorizationError,
  requireAdmin,
  resolveServerRole,
  type IdentityClaims
} from "./lib/rbac";
import type { ActorContext } from "./lib/types";

export async function getAuthenticatedUser(
  ctx: QueryCtx | MutationCtx
): Promise<{ user: Doc<"users">; actor: ActorContext }> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new AuthorizationError(
      "UNAUTHENTICATED",
      "You must be signed in to access this resource."
    );
  }

  const user = await ctx.db
    .query("users")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
    .unique();

  if (!user) {
    throw new AuthorizationError(
      "UNAUTHENTICATED",
      "User profile is still syncing. Please retry in a moment."
    );
  }

  const effectiveRole = resolveServerRole({
    identity: identity as unknown as IdentityClaims,
    storedRole: user.role,
    adminEmailsCsv: process.env.LENDLOOP_ADMIN_EMAILS
  });

  return {
    user,
    actor: {
      userId: String(user._id),
      role: effectiveRole
    }
  };
}

/**
 * Upserts the signed-in Clerk user into Convex's `users` table.
 * Role is derived strictly server-side from Clerk JWT claims / allowlist.
 */
export const ensureCurrentUser = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new AuthorizationError("UNAUTHENTICATED", "Sign in required.");
    }

    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
      .unique();

    const role = resolveServerRole({
      identity: identity as unknown as IdentityClaims,
      storedRole: existing?.role ?? null,
      adminEmailsCsv: process.env.LENDLOOP_ADMIN_EMAILS
    });

    const name =
      identity.name ||
      identity.nickname ||
      identity.email?.split("@")[0] ||
      "Neighbor";
    const email = identity.email || "";

    if (existing) {
      if (
        existing.name !== name ||
        existing.email !== email ||
        existing.role !== role
      ) {
        await ctx.db.patch(existing._id, { name, email, role });
      }
      return existing._id;
    }

    return await ctx.db.insert("users", {
      clerkId: identity.subject,
      name,
      email,
      role,
      trustedLender: false,
      createdAt: Date.now()
    });
  }
});

export const getMe = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;

    const user = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
      .unique();

    if (!user) return null;

    const role = resolveServerRole({
      identity: identity as unknown as IdentityClaims,
      storedRole: user.role,
      adminEmailsCsv: process.env.LENDLOOP_ADMIN_EMAILS
    });

    return {
      _id: user._id,
      name: user.name,
      email: user.email,
      role,
      trustedLender: user.trustedLender
    };
  }
});

export const listLendersAdmin = query({
  args: {},
  handler: async (ctx) => {
    const { actor } = await getAuthenticatedUser(ctx);
    requireAdmin(actor);

    const users = await ctx.db.query("users").collect();
    const tools = await ctx.db.query("tools").collect();

    const counts = new Map<string, number>();
    for (const tool of tools) {
      const key = String(tool.ownerId);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    return users.map((u) => ({
      _id: u._id,
      name: u.name,
      email: u.email,
      role: u.role,
      trustedLender: u.trustedLender,
      toolCount: counts.get(String(u._id)) ?? 0
    }));
  }
});

export const setTrustedLender = mutation({
  args: {
    userId: v.id("users"),
    trustedLender: v.boolean()
  },
  handler: async (ctx, args) => {
    const { actor } = await getAuthenticatedUser(ctx);
    requireAdmin(actor);

    const target = await ctx.db.get(args.userId as Id<"users">);
    if (!target) {
      throw new Error("Target user not found.");
    }

    await ctx.db.patch(target._id, {
      trustedLender: args.trustedLender
    });

    return { ok: true, userId: target._id, trustedLender: args.trustedLender };
  }
});
