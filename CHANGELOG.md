# Changelog

All notable changes to **LendLoop** are documented in this file.

## v1.0.0 — 2026-12-28

### Files Created
- **Project & Infra:** `package.json`, `tsconfig.json`, `next.config.ts`, `tailwind.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `.gitignore`, `.env.example`, `docker-compose.yml`, `scripts/mock-notifier.mjs`
- **Convex Backend:** `convex/auth.config.ts`, `convex/schema.ts`, `convex/users.ts`, `convex/tools.ts`, `convex/loans.ts`, `convex/automation.ts`, `convex/http.ts`, `convex/_generated/{api,dataModel,server}.{d.ts,js}`
- **Pure Domain & Security Helpers:** `convex/lib/types.ts`, `convex/lib/projection.ts`, `convex/lib/rbac.ts`, `convex/lib/loans.ts`, `convex/lib/hmac.ts`, `convex/lib/idempotency.ts`, `convex/lib/format.ts`
- **n8n Workflows:** `n8n/workflows/01-request-notification.json`, `n8n/workflows/02-overdue-reminders.json`, `n8n/workflows/03-error-handler.json`
- **Next.js App Router UI:** `src/middleware.ts`, `src/lib/constants.ts`, `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/dashboard/page.tsx`, `src/app/sign-in/[[...sign-in]]/page.tsx`, `src/app/sign-up/[[...sign-up]]/page.tsx`, `src/components/{Providers,PublicBoard,DashboardClient,ToolFormModal,BorrowRequestModal,AutomationBadge}.tsx`
- **QA Test Suite:** `tests/{public-projection,rbac,loans-lifecycle,hmac,idempotency,overdue-and-format,n8n-workflows,mock-notifier}.test.ts`
- **Documentation:** `README.md`, `CHANGELOG.md`

### What Was Built
- Full neighborhood tool-lending board (**LendLoop** — *"Borrow what you need. Lend what you don't."*) using Next.js App Router, TypeScript, Tailwind CSS, Clerk, Convex, and self-hosted n8n.
- Privacy-minimized public landing page (`/`) exposing only tool `name` and `category` via `tools.listPublicAvailable`.
- Authenticated dashboard (`/dashboard`) with **All Tools**, **My Listings**, **My Requests**, **Incoming Requests**, and **Admin Panel** views, including live automation activity badges per loan.
- Strict server-side RBAC (`admin` vs `user`) enforced inside Convex queries and mutations.
- Bidirectional HMAC-SHA256 webhook signing with 5-minute replay protection, constant-time signature comparison, and idempotent write-backs across 3 exported n8n workflows (request notifications, daily overdue reminders, and error handler) plus a local `mock-notifier` service in `docker-compose.yml`.

### QA Executed & Verified
- `npm run typecheck` (`tsc --noEmit`): **PASS** (0 errors)
- `npm test` (Vitest): **PASS — 8/8 test files, 24/24 tests passing**:
  - Public tool projection strips all owner/PII fields (2 tests)
  - Server-side RBAC rules for `user` vs `admin` (5 tests)
  - Loan lifecycle, date range & overlap validation (4 tests)
  - Bidirectional HMAC-SHA256 signing, tamper & replay protection (5 tests)
  - Idempotent write-backs & deterministic keys (2 tests)
  - Overdue loan calculation & relative automation activity labels (2 tests)
  - n8n workflow JSON integrity, retry policies, error-workflow linkage & zero-secret audit (3 tests)
  - Local `mock-notifier` HTTP server live smoke test (1 test)
- `npm run build` (`next build`): **PASS** (compiled cleanly and generated 5/5 pages without requiring live Clerk/Convex secrets)
- `docker-compose.yml` YAML syntax validation: **PASS** (`n8n` and `mock-notifier` services validated)
