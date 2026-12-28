/**
 * Bidirectional HMAC-SHA256 signing and verification for Convex <-> n8n webhooks.
 * Uses Web Crypto API (crypto.subtle) so it runs identically in Convex V8 runtime,
 * Node.js, and Vitest without Node-only imports.
 */

export const SIGNATURE_HEADER = "x-lendloop-signature";
export const TIMESTAMP_HEADER = "x-lendloop-timestamp";
export const EVENT_ID_HEADER = "x-lendloop-event-id";
export const DEFAULT_MAX_SKEW_SECONDS = 300; // 5 minutes replay protection window

const encoder = new TextEncoder();

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Constant-time string comparison over UTF-8 bytes to prevent timing attacks.
 */
export function timingSafeEqualStrings(a: string, b: string): boolean {
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

export function buildSignedMessage(timestampSec: string, payload: string): string {
  return `${timestampSec}.${payload}`;
}

export async function signPayload(params: {
  secret: string;
  payload: string;
  timestampSec?: number;
}): Promise<{ signature: string; timestamp: string }> {
  if (!params.secret) {
    throw new Error("HMAC secret is required for signing.");
  }
  const timestamp = String(
    params.timestampSec ?? Math.floor(Date.now() / 1000)
  );
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(params.secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const message = buildSignedMessage(timestamp, params.payload);
  const sigBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(message)
  );
  return {
    signature: `sha256=${bytesToHex(new Uint8Array(sigBuffer))}`,
    timestamp
  };
}

export interface VerifyHmacResult {
  valid: boolean;
  reason?:
    | "missing_secret"
    | "missing_headers"
    | "invalid_timestamp"
    | "timestamp_out_of_window"
    | "signature_mismatch";
}

export async function verifySignedPayload(params: {
  secret: string;
  payload: string;
  signature: string | null | undefined;
  timestamp: string | null | undefined;
  nowSec?: number;
  maxSkewSeconds?: number;
}): Promise<VerifyHmacResult> {
  if (!params.secret) {
    return { valid: false, reason: "missing_secret" };
  }
  if (!params.signature || !params.timestamp) {
    return { valid: false, reason: "missing_headers" };
  }

  const parsedTs = Number(params.timestamp);
  if (!Number.isFinite(parsedTs) || !/^\d+$/.test(params.timestamp.trim())) {
    return { valid: false, reason: "invalid_timestamp" };
  }

  const nowSec = params.nowSec ?? Math.floor(Date.now() / 1000);
  const maxSkew = params.maxSkewSeconds ?? DEFAULT_MAX_SKEW_SECONDS;
  if (Math.abs(nowSec - parsedTs) > maxSkew) {
    return { valid: false, reason: "timestamp_out_of_window" };
  }

  const expected = await signPayload({
    secret: params.secret,
    payload: params.payload,
    timestampSec: parsedTs
  });

  if (!timingSafeEqualStrings(expected.signature, params.signature.trim())) {
    return { valid: false, reason: "signature_mismatch" };
  }

  return { valid: true };
}
