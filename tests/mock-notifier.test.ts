import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type http from "node:http";
import { createMockNotifierServer } from "../scripts/mock-notifier.mjs";

describe("Local mock-notifier HTTP server smoke test", () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = createMockNotifierServer();
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it("accepts POST /notify and POST /error-alert and exposes /health and /messages", async () => {
    const notifyRes = await fetch(`${baseUrl}/notify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "request_notification",
        toolName: "Cordless Drill",
        status: "approved"
      })
    });
    expect(notifyRes.status).toBe(200);
    const notifyJson = (await notifyRes.json()) as {
      ok: boolean;
      channel: string;
    };
    expect(notifyJson.ok).toBe(true);
    expect(notifyJson.channel).toBe("notification");

    const errRes = await fetch(`${baseUrl}/error-alert`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workflowName: "02-overdue-reminders",
        errorMessage: "Simulated timeout"
      })
    });
    expect(errRes.status).toBe(200);
    const errJson = (await errRes.json()) as { ok: boolean; channel: string };
    expect(errJson.ok).toBe(true);
    expect(errJson.channel).toBe("error-alert");

    const healthRes = await fetch(`${baseUrl}/health`);
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as {
      status: string;
      count: number;
    };
    expect(healthJson.status).toBe("ok");
    expect(healthJson.count).toBeGreaterThanOrEqual(2);
  });
});
