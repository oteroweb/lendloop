import { describe, expect, it } from "vitest";
import {
  signPayload,
  timingSafeEqualStrings,
  verifySignedPayload
} from "@convex/lib/hmac";

describe("Bidirectional HMAC-SHA256 webhook security", () => {
  const secret = "test-only-hmac-secret-for-vitest-0123456789abcdef";
  const payload = JSON.stringify({ loanId: "loan_42", status: "approved" });

  it("signs and verifies a valid payload within the replay window", async () => {
    const nowSec = 1766930000;
    const { signature, timestamp } = await signPayload({
      secret,
      payload,
      timestampSec: nowSec
    });

    const verified = await verifySignedPayload({
      secret,
      payload,
      signature,
      timestamp,
      nowSec: nowSec + 45
    });

    expect(verified).toEqual({ valid: true });
  });

  it("rejects tampered payloads", async () => {
    const nowSec = 1766930000;
    const { signature, timestamp } = await signPayload({
      secret,
      payload,
      timestampSec: nowSec
    });

    const verified = await verifySignedPayload({
      secret,
      payload: JSON.stringify({ loanId: "loan_42", status: "returned" }),
      signature,
      timestamp,
      nowSec: nowSec + 10
    });

    expect(verified).toEqual({ valid: false, reason: "signature_mismatch" });
  });

  it("rejects stale timestamps (replay attack protection)", async () => {
    const nowSec = 1766930000;
    const { signature, timestamp } = await signPayload({
      secret,
      payload,
      timestampSec: nowSec - 600
    });

    const verified = await verifySignedPayload({
      secret,
      payload,
      signature,
      timestamp,
      nowSec
    });

    expect(verified).toEqual({
      valid: false,
      reason: "timestamp_out_of_window"
    });
  });

  it("rejects wrong secret and missing headers", async () => {
    const nowSec = 1766930000;
    const { signature, timestamp } = await signPayload({
      secret,
      payload,
      timestampSec: nowSec
    });

    const wrongSecret = await verifySignedPayload({
      secret: "different-secret",
      payload,
      signature,
      timestamp,
      nowSec
    });
    expect(wrongSecret).toEqual({ valid: false, reason: "signature_mismatch" });

    const missingHeaders = await verifySignedPayload({
      secret,
      payload,
      signature: null,
      timestamp: null,
      nowSec
    });
    expect(missingHeaders).toEqual({ valid: false, reason: "missing_headers" });
  });

  it("performs constant-time string comparison", () => {
    expect(timingSafeEqualStrings("sha256=abc", "sha256=abc")).toBe(true);
    expect(timingSafeEqualStrings("sha256=abc", "sha256=abd")).toBe(false);
    expect(timingSafeEqualStrings("short", "longer")).toBe(false);
  });
});
