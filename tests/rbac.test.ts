import { describe, expect, it } from "vitest";
import {
  AuthorizationError,
  assertCanCancelBorrowRequest,
  assertCanDeleteListing,
  assertCanEditListing,
  assertCanManageIncomingRequest,
  requireAdmin,
  resolveServerRole
} from "@convex/lib/rbac";

describe("Server-side RBAC enforcement", () => {
  const userA = { userId: "user_a", role: "user" as const };
  const userB = { userId: "user_b", role: "user" as const };
  const admin = { userId: "admin_1", role: "admin" as const };

  it("resolves role from Clerk JWT claims, admin allowlist, or persisted role", () => {
    expect(resolveServerRole({ identity: null })).toBe("user");
    expect(
      resolveServerRole({
        identity: { subject: "s1", role: "admin" }
      })
    ).toBe("admin");
    expect(
      resolveServerRole({
        identity: { subject: "s2", publicMetadata: { role: "admin" } }
      })
    ).toBe("admin");
    expect(
      resolveServerRole({
        identity: { subject: "s3", email: "Boss@LendLoop.Local" },
        adminEmailsCsv: "other@x.com, boss@lendloop.local"
      })
    ).toBe("admin");
    expect(
      resolveServerRole({
        identity: { subject: "s4", email: "member@lendloop.local" },
        storedRole: "user",
        adminEmailsCsv: "boss@lendloop.local"
      })
    ).toBe("user");
  });

  it("allows only admins on requireAdmin", () => {
    expect(requireAdmin(admin)).toEqual(admin);
    expect(() => requireAdmin(userA)).toThrow(AuthorizationError);
    expect(() => requireAdmin(null)).toThrow(AuthorizationError);
  });

  it("enforces owner-only editing of listings", () => {
    expect(() => assertCanEditListing(userA, "user_a")).not.toThrow();
    expect(() => assertCanEditListing(userB, "user_a")).toThrow(
      AuthorizationError
    );
    expect(() => assertCanEditListing(admin, "user_a")).toThrow(
      AuthorizationError
    );
  });

  it("allows owner OR admin to delete a listing, but forbids other users", () => {
    expect(() => assertCanDeleteListing(userA, "user_a")).not.toThrow();
    expect(() => assertCanDeleteListing(admin, "user_a")).not.toThrow();
    expect(() => assertCanDeleteListing(userB, "user_a")).toThrow(
      AuthorizationError
    );
  });

  it("enforces lender-only incoming request transitions and borrower-only cancellation", () => {
    expect(() => assertCanManageIncomingRequest(userA, "user_a")).not.toThrow();
    expect(() => assertCanManageIncomingRequest(userB, "user_a")).toThrow(
      AuthorizationError
    );

    expect(() => assertCanCancelBorrowRequest(userB, "user_b")).not.toThrow();
    expect(() => assertCanCancelBorrowRequest(userA, "user_b")).toThrow(
      AuthorizationError
    );
  });
});
