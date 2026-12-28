#!/usr/bin/env node
/**
 * Lightweight local notification & error-alert webhook sink for LendLoop.
 * Receives minimal-field notification payloads from n8n workflows and logs
 * structured JSON lines without requiring external Slack/SMTP credentials.
 */
import http from "node:http";

const PORT = Number(process.env.MOCK_NOTIFIER_PORT || 4010);
const received = [];

export function createMockNotifierServer() {
  return http.createServer((req, res) => {
    const url = req.url || "/";
    const method = req.method || "GET";

    if (method === "GET" && url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok", count: received.length }));
      return;
    }

    if (method === "GET" && url === "/messages") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ messages: received.slice(-50) }));
      return;
    }

    if (method === "POST" && (url === "/notify" || url === "/error-alert")) {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
        if (body.length > 64 * 1024) {
          req.destroy();
        }
      });
      req.on("end", () => {
        let parsed = null;
        try {
          parsed = body ? JSON.parse(body) : {};
        } catch {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "Invalid JSON payload" }));
          return;
        }

        const entry = {
          id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          channel: url === "/error-alert" ? "error-alert" : "notification",
          receivedAt: new Date().toISOString(),
          payload: parsed
        };
        received.push(entry);
        if (received.length > 200) received.shift();

        console.log(JSON.stringify({ service: "lendloop-mock-notifier", ...entry }));
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, id: entry.id, channel: entry.channel }));
      });
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: "Not found" }));
  });
}

// Start server only when executed directly
const isDirectRun =
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/"));

if (isDirectRun) {
  const server = createMockNotifierServer();
  server.listen(PORT, "0.0.0.0", () => {
    console.log(
      JSON.stringify({
        service: "lendloop-mock-notifier",
        event: "listening",
        port: PORT,
        endpoints: ["POST /notify", "POST /error-alert", "GET /messages", "GET /health"]
      })
    );
  });
}
