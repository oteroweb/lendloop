import type { ActorContext, UserRole } from "./types";

export class AuthorizationError extends Error {
  readonly code: "UNAUTHENTICATED" | "FORBIDDEN";

  constructor(code: "UNAUTHENTICATED" | "FORBIDDEN", message: string) {
    super(message);
    this.name = "AuthorizationError";
    this.code = code;
  }
}

export interface IdentityClaims {
  subject?: string;
  email?: string;
  role?: unknown;
  publicMetadata?: { role?: unknown };
  metadata?: { role?: unknown };
}

/**
 * Resolves the authoritative role server-side from Clerk JWT claims,
 * optional Convex admin-email allowlist, and persisted DB role.
 * Never trusts client-supplied role parameters.
 */
export function resolveServerRole(params: {
  identity: IdentityClaims | null;
  storedRole?: UserRole | null;
  adminEmailsCsv?: string;
}): UserRole {
  const { identity, storedRole, adminEmailsCsv } = params;
  if (!identity) return "user";

  const claimRole =
    identity.role ?? identity.publicMetadata?.role ?? identity.metadata?.role;
  if (claimRole === "admin") {
    return "admin";
  }

  if (identity.email && adminEmailsCsv) {
    const allowlist = adminEmailsCsv
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (allowlist.includes(identity.email.trim().toLowerCase())) {
      return "admin";
    }
  }

  if (storedRole === "admin") {
    return "admin";
  }

  return "user";
}

export function requireAuthenticated(
  actor: ActorContext | null | undefined
): ActorContext {
  if (!actor || !actor.userId) {
    throw new AuthorizationError(
      "UNAUTHENTICATED",
      "Authentication required to perform this action."
    );
  }
  return actor;
}

export function requireAdmin(actor: ActorContext | null | undefined): ActorContext {
  const authed = requireAuthenticated(actor);
  if (authed.role !== "admin") {
    throw new AuthorizationError(
      "FORBIDDEN",
      "Admin role is required to perform this action."
    );
  }
  return authed;
}

export function canEditListing(actor: ActorContext, ownerId: string): boolean {
  return actor.userId === ownerId;
}

export function assertCanEditListing(
  actor: ActorContext | null | undefined,
  ownerId: string
): void {
  const authed = requireAuthenticated(actor);
  if (!canEditListing(authed, ownerId)) {
    throw new AuthorizationError(
      "FORBIDDEN",
      "Only the listing owner can edit this tool."
    );
  }
}

export function canDeleteListing(actor: ActorContext, ownerId: string): boolean {
  return actor.role === "admin" || actor.userId === ownerId;
}

export function assertCanDeleteListing(
  actor: ActorContext | null | undefined,
  ownerId: string
): void {
  const authed = requireAuthenticated(actor);
  if (!canDeleteListing(authed, ownerId)) {
    throw new AuthorizationError(
      "FORBIDDEN",
      "You can only delete your own listings unless you are an admin."
    );
  }
}

export function assertCanManageIncomingRequest(
  actor: ActorContext | null | undefined,
  lenderId: string
): void {
  const authed = requireAuthenticated(actor);
  if (authed.userId !== lenderId) {
    throw new AuthorizationError(
      "FORBIDDEN",
      "Only the tool owner can approve, decline, or mark this loan returned."
    );
  }
}

export function assertCanCancelBorrowRequest(
  actor: ActorContext | null | undefined,
  borrowerId: string
): void {
  const authed = requireAuthenticated(actor);
  if (authed.userId !== borrowerId) {
    throw new AuthorizationError(
      "FORBIDDEN",
      "Only the borrower can cancel their own pending request."
    );
  }
}
