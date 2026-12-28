import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const workflowsDir = path.resolve(process.cwd(), "n8n/workflows");
const files = [
  "01-request-notification.json",
  "02-overdue-reminders.json",
  "03-error-handler.json"
];

interface N8nNode {
  id: string;
  name: string;
  type: string;
  retryOnFail?: boolean;
  maxTries?: number;
  waitBetweenTries?: number;
}

interface N8nWorkflow {
  id: string;
  name: string;
  settings?: {
    errorWorkflow?: string;
  };
  nodes: N8nNode[];
  connections: Record<string, unknown>;
}

function loadWorkflow(file: string): { raw: string; parsed: N8nWorkflow } {
  const raw = fs.readFileSync(path.join(workflowsDir, file), "utf8");
  return { raw, parsed: JSON.parse(raw) as N8nWorkflow };
}

describe("n8n workflow JSON integrity & zero-secret hygiene", () => {
  it("parses all 3 workflows with valid nodes, connections, and retry policies", () => {
    for (const file of files) {
      const { parsed } = loadWorkflow(file);
      expect(parsed.id).toBeTruthy();
      expect(parsed.nodes.length).toBeGreaterThanOrEqual(4);
      expect(Object.keys(parsed.connections).length).toBeGreaterThan(0);

      const httpNodes = parsed.nodes.filter(
        (n) => n.type === "n8n-nodes-base.httpRequest"
      );
      expect(httpNodes.length).toBeGreaterThan(0);
      for (const node of httpNodes) {
        expect(node.retryOnFail).toBe(true);
        expect(node.maxTries).toBeGreaterThanOrEqual(3);
        expect(node.waitBetweenTries).toBeGreaterThanOrEqual(1000);
      }
    }
  });

  it("wires workflows 01 and 02 to the dedicated error handler workflow", () => {
    const w1 = loadWorkflow("01-request-notification.json").parsed;
    const w2 = loadWorkflow("02-overdue-reminders.json").parsed;
    const w3 = loadWorkflow("03-error-handler.json").parsed;

    expect(w3.id).toBe("lendloop-error-handler");
    expect(
      w3.nodes.some((n) => n.type === "n8n-nodes-base.errorTrigger")
    ).toBe(true);
    expect(w1.settings?.errorWorkflow).toBe(w3.id);
    expect(w2.settings?.errorWorkflow).toBe(w3.id);
  });

  it("contains zero hardcoded secrets, API keys, or real tokens", () => {
    const forbiddenPatterns = [
      /sk_live_[a-zA-Z0-9]+/,
      /sk_test_[a-zA-Z0-9]+/,
      /pk_live_[a-zA-Z0-9]+/,
      /Bearer\s+[a-zA-Z0-9._-]{12,}/,
      /ghp_[a-zA-Z0-9]+/,
      /xoxb-[a-zA-Z0-9-]+/
    ];

    for (const file of files) {
      const { raw } = loadWorkflow(file);
      expect(raw).toContain("$env.LENDLOOP_HMAC_SECRET");
      for (const pattern of forbiddenPatterns) {
        expect(raw).not.toMatch(pattern);
      }
    }
  });
});
