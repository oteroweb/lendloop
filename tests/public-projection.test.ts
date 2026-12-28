import { describe, expect, it } from "vitest";
import {
  projectPublicAvailableTools,
  toPublicToolSummary
} from "@convex/lib/projection";

describe("Public tool projection (data minimization)", () => {
  it("exposes strictly id, name, and category with zero owner fields", () => {
    const raw = {
      _id: "tool_123",
      name: "Makita Circular Saw",
      category: "power-tools" as const,
      condition: "good",
      description: "Private neighborhood note",
      isAvailable: true,
      ownerId: "user_secret_1",
      ownerEmail: "owner@example.com",
      ownerName: "Jane Neighbor"
    };

    const projected = toPublicToolSummary(raw);
    expect(projected).toEqual({
      id: "tool_123",
      name: "Makita Circular Saw",
      category: "power-tools"
    });
    expect(Object.keys(projected).sort()).toEqual(["category", "id", "name"]);
    expect("ownerId" in projected).toBe(false);
    expect("ownerEmail" in projected).toBe(false);
    expect("ownerName" in projected).toBe(false);
    expect("description" in projected).toBe(false);
  });

  it("filters out borrowed / unavailable tools from public listing", () => {
    const result = projectPublicAvailableTools([
      {
        _id: "t1",
        name: "Pressure Washer",
        category: "garden",
        isAvailable: true,
        ownerId: "u1",
        ownerEmail: "a@b.com"
      },
      {
        _id: "t2",
        name: "Camping Tent",
        category: "camping",
        isAvailable: false,
        ownerId: "u2",
        ownerEmail: "c@d.com"
      }
    ]);

    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      id: "t1",
      name: "Pressure Washer",
      category: "garden"
    });
  });
});
