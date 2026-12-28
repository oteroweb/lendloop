# LendLoop

> **"Borrow what you need. Lend what you don't."**

A neighborhood tool-lending board built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Clerk**, **Convex**, and self-hosted **n8n** workflow automation.

---

## Architecture

```mermaid
flowchart LR
    U[Browser / Neighbor] --> Next[Next.js App Router + Tailwind]
    Next <--> Clerk[Clerk Auth & JWT]
    Next <--> Convex[Convex Realtime DB & Functions]
    Convex -- "HMAC-SHA256 Signed Webhook\n(X-LendLoop-Signature + Timestamp)" --> N8N1[n8n Workflow 01:\nRequest Notification]
    N8N2[n8n Workflow 02:\nDaily Overdue Cron] -- "HMAC-SHA256 Signed GET\n/api/n8n/overdue-loans" --> Convex
    N8N1 -- "Minimal-field POST" --> Sink[Notification Sink\nlocal mock-notifier / Slack / SMTP]
    N8N2 -- "Minimal-field POST" --> Sink
    N8N1 -- "Idempotent HMAC POST\n/api/n8n/notification-status" --> Convex
    N8N2 -- "Idempotent HMAC POST\n/api/n8n/reminder-status" --> Convex
    N8N1 -. "On Error" .-> N8N3[n8n Workflow 03:\nError Handler]
    N8N2 -. "On Error" .-> N8N3
    N8N3 -- "Sanitized Alert" --> Sink
    N8N3 -- "Idempotent HMAC POST\n/api/n8n/automation-error" --> Convex
```

### Key Features
- **Privacy-first public board (`/`):** Displays available tools with **name and category only** via a dedicated public Convex query (`tools.listPublicAvailable`). Owner IDs, names, emails, and descriptions are strictly stripped at the projection layer.
- **Authenticated neighborhood workspace (`/dashboard`):**
  - **All Tools:** Availability status (`Available` / `Borrowed`), category filter, `Trusted Lender` badge, and borrow request modal.
  - **My Listings:** Create, edit, and delete your own tools.
  - **My Requests:** Track your borrow requests, cancel pending requests, and view **recent automation activity** (e.g., `"Reminder sent 2 days ago"`, `"Notification delivered 15 minutes ago"`).
  - **Incoming Requests:** Approve, decline, or mark loans returned with live automation activity badges.
  - **Admin Panel (`admin` role only):** View all loans across the neighborhood, remove any listing, toggle `"Trusted Lender"` on any member, and inspect recent automation/error events.
- **Server-side RBAC in Convex:** Roles (`admin` and `user`) are resolved exclusively server-side from Clerk JWT claims, optional `LENDLOOP_ADMIN_EMAILS` allowlist, and the persisted `users` table—never trusting client parameters.
- **Hardened n8n Automation (`n8n/workflows/`):**
  1. `01-request-notification.json`: Triggered via HMAC-signed webhook when a borrow request is created or changes status (`pending`, `approved`, `declined`, `returned`). Verifies signature + 5-minute replay window, sends minimal-field notification, and writes delivery status back to Convex idempotently.
  2. `02-overdue-reminders.json`: Runs daily at `09:00 UTC`, fetches overdue loans from `GET /api/n8n/overdue-loans` using HMAC-SHA256, dispatches minimal-field reminders, and records status via `POST /api/n8n/reminder-status` using deterministic idempotency keys (`overdue:<loanId>:<YYYY-MM-DD>`).
  3. `03-error-handler.json`: Dedicated `Error Trigger` workflow wired to Workflows 01 & 02 so failures never happen silently—logs sanitized metadata (no secrets), alerts the error sink, and posts an idempotent failure event to Convex (`POST /api/n8n/automation-error`).

---

## Local Setup

### Prerequisites
- Node.js 20+ (tested on Node 24)
- Docker & Docker Compose (for self-hosted `n8n` and `mock-notifier`)
- Free [Clerk](https://dashboard.clerk.com) application (with a `convex` JWT template)
- Free [Convex](https://dashboard.convex.dev) deployment

### 1. Install Dependencies & Configure Environment
```bash
git clone https://github.com/oteroweb/lendloop.git
cd lendloop
npm install
cp .env.example .env.local
```

Generate a shared 256-bit HMAC secret for Convex ↔ n8n:
```bash
openssl rand -hex 32
```

Fill in `.env.local` (and `.env` for Docker Compose) with your Clerk keys, Convex URLs, and `LENDLOOP_HMAC_SECRET`.

### 2. Start Convex Backend
```bash
npx convex dev
```

Set the required Convex environment variables in your deployment:
```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN "https://your-instance.clerk.accounts.dev"
npx convex env set LENDLOOP_HMAC_SECRET "<your-64-hex-secret>"
npx convex env set N8N_REQUEST_WEBHOOK_URL "http://localhost:5678/webhook/lendloop-request-event"
npx convex env set LENDLOOP_ADMIN_EMAILS "admin@yourdomain.com"
```

### 3. Start n8n & Local Mock Notifier via Docker Compose
```bash
docker compose up -d
```
- **n8n UI:** [http://localhost:5678](http://localhost:5678)
- **Mock Notifier:** [http://localhost:4010/health](http://localhost:4010/health) and [http://localhost:4010/messages](http://localhost:4010/messages)
- Import the 3 workflow JSON files from `./n8n/workflows/` (mounted read-only at `/workflows` inside the container):
  1. `03-error-handler.json` (import & activate first)
  2. `01-request-notification.json` (verify Error Workflow points to `03-error-handler`, then activate)
  3. `02-overdue-reminders.json` (verify Error Workflow points to `03-error-handler`, then activate)

### 4. Run Next.js App & QA Suite
```bash
npm run dev        # http://localhost:3000
npm run typecheck  # TypeScript strict check
npm test           # Vitest suite (24 tests across 8 suites)
npm run build      # Production Next.js build
```

---

## Environment Variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Next.js | Clerk frontend publishable key |
| `CLERK_SECRET_KEY` | Next.js | Clerk server secret key for middleware |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex | Clerk JWT issuer domain (`convex/auth.config.ts`) |
| `NEXT_PUBLIC_CONVEX_URL` | Next.js | Convex deployment URL |
| `CONVEX_SITE_URL` | n8n | Convex HTTP actions base URL (`*.convex.site`) |
| `LENDLOOP_HMAC_SECRET` | Convex & n8n | Shared secret for bidirectional HMAC-SHA256 signing |
| `N8N_REQUEST_WEBHOOK_URL` | Convex | Target n8n webhook URL for Workflow 01 |
| `N8N_NOTIFICATION_WEBHOOK_URL` | n8n | Downstream notification endpoint (defaults to `mock-notifier`) |
| `N8N_ERROR_ALERT_WEBHOOK_URL` | n8n | Downstream error-alert endpoint (defaults to `mock-notifier`) |
| `LENDLOOP_ADMIN_EMAILS` | Convex | Optional comma-separated emails granted `admin` role |

---

## Security & Data-Minimization Decisions

1. **Public Query Projection (`convex/lib/projection.ts`):** `tools.listPublicAvailable` explicitly maps each available tool to `{ id, name, category }` so accidental schema additions can never leak PII to unauthenticated visitors.
2. **Defense-in-Depth RBAC (`convex/lib/rbac.ts`):** Every mutation and privileged query verifies Clerk identity server-side and asserts ownership or `admin` role inside Convex functions—UI tabs/buttons are convenience only.
3. **Bidirectional HMAC-SHA256 + Replay Protection (`convex/lib/hmac.ts`):** Every Convex ↔ n8n call signs `"${timestamp}.${rawPayload}"` with SHA-256 HMAC, verifies with constant-time comparison (`timingSafeEqualStrings`), and enforces a ±5-minute timestamp window.
4. **Idempotent Write-Backs (`convex/lib/idempotency.ts` + `automationEvents.by_idempotencyKey`):** Deterministic keys (`req:<loanId>:<status>:<eventId>`, `overdue:<loanId>:<YYYY-MM-DD>`, `err:<workflow>:<execId>`) guarantee that n8n retries (`maxTries: 3`, `waitBetweenTries: 2000`) never duplicate notifications, reminders, or error records.
5. **Zero Hardcoded Secrets:** All workflow JSON files reference `$env.*` exclusively; `.env*` files are gitignored and covered by automated regex checks in `tests/n8n-workflows.test.ts`.

---

## What I Would Change for Production

1. **Managed / Queue-Mode n8n Topology:** Run n8n in queue mode backed by **PostgreSQL** and **Redis** (with separate webhook and worker replicas) behind TLS/HTTPS, rather than single-container SQLite.
2. **Secret Management & Rotation:** Store `LENDLOOP_HMAC_SECRET` and notification provider credentials in AWS Secrets Manager / Vault with dual-key rotation support (`current` + `previous` secret window during key rollovers) and n8n encrypted credentials instead of plain env vars.
3. **Clerk Webhook Sync + Custom JWT Claims:** Add a verified Svix/Clerk webhook (`user.updated`, `user.deleted`) to keep Convex `users` synchronized in real time, and manage `admin` roles exclusively via Clerk Organization Roles / `publicMetadata` embedded in the `convex` JWT template (removing the email-allowlist fallback).
4. **Rate Limiting & Abuse Protection:** Add per-user rate limits on `loans.createRequest` and `tools.create`, plus WAF/IP allowlisting or mTLS on `/api/n8n/*` endpoints.
5. **Real Notification Channels & Delivery Tracking:** Replace `mock-notifier` with Resend/Postmark (transactional email) and/or Slack/SMS with user notification preferences, bounce handling, and dead-letter queue replay.
6. **Observability, Audit Trail & DR:** Ship structured JSON logs and traces to Sentry/Datadog, retain an immutable admin audit log for listing removals and `Trusted Lender` toggles, add Playwright E2E tests against a staging Clerk/Convex environment in GitHub Actions CI, and configure scheduled Convex backups.
