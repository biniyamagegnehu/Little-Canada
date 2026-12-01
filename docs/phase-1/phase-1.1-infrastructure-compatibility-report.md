# Phase 1.1 — Infrastructure Compatibility Assessment

**Project:** Little Canada (QR-Based Table Ordering & Kitchen Management System)  
**Architecture:** Modular Monolith (Next.js App Router)  
**Date:** 2026-12-01  
**Status:** Assessment Complete (No infrastructure packages installed or database changes made)

---

## 1. Existing Project Version Information

Inspected directly from `package.json`, `npm ls --depth=0`, `next.config.ts`, `tsconfig.json`, and `src/lib/config/env.ts`:

| Component | Installed / Configured Value | Notes |
|---|---|---|
| **Node.js** | `v24.22.0` | Exceeds Node.js 20+ requirement |
| **npm** | `11.19.1` | — |
| **Next.js** | `16.4.6` | App Router, Turbopack |
| **React / React DOM** | `19.3.0` | — |
| **TypeScript** | `5.9.3` | `strict: true`, `@/*` -> `./src/*` |
| **Tailwind CSS** | `4.3.3` | `@tailwindcss/turbopack@4.3.3` |
| **Zod** | `4.6.7` | Used in `src/lib/config/env.ts` and `src/lib/validations/common.ts` |
| **ESLint** | `9.39.5` | `eslint-config-next@16.4.6` |

### Relevant Existing Configuration
- **`next.config.ts`:**
  - `cacheComponents: true`
  - `partialPrefetching: true`
  - `turbopack.rules` configured for `@tailwindcss/turbopack` on `*.css`.
- **`src/lib/config/env.ts`:**
  - Validates `NEXT_PUBLIC_APP_URL` (`publicEnv`) and server-only variables (`NODE_ENV`, `DATABASE_URL`, `AUTH_SECRET`, `R2_*`) via `getServerEnv()`.
  - Uses `process.env` and guards against client-side execution with `typeof window !== "undefined"`.
- **Architecture:** Modular monolith under `src/features/` (`auth`, `menu`, `tables`, `table-sessions`, `orders`, `kitchen`, `payments`), thin routes in `src/app/`, and shared helpers in `src/lib/`.

---

## 2. Cloudflare Deployment Options & Comparison

Next.js applications can target Cloudflare Workers through two primary paths:

| Criterion | OpenNext Cloudflare Adapter (`@opennextjs/cloudflare`) | Cloudflare `vinext` |
|---|---|---|
| **Mechanism** | Adapts standard `next build` output to run on Cloudflare Workers (`workerd`) with `nodejs_compat`. | Replaces the Next.js compiler/bundler toolchain with Vite to target Cloudflare Workers natively. |
| **Maturity / Status** | Production-oriented adapter actively maintained for Next.js 15 and Next.js 16. | **Beta** / newer Vite-based reimplementation of the Next.js API surface. |
| **Next.js 16 Support** | Supports Next.js 16 minor/patch releases, App Router, RSC, Server Actions, Route Handlers, and ISR. | Supports App Router, RSC, Server Actions, and Route Handlers via Vite shims; some Next.js-specific features (e.g., cache components) may differ. |
| **Toolchain Impact** | Preserves standard Next.js (`next dev`, `next build`, `next.config.ts`, Turbopack). | Replaces Next.js bundler with Vite; requires running `npx vinext check` and `npx vinext init`. |
| **Node.js & Prisma Fit** | Uses `nodejs_compat` to run Node.js-compatible libraries (including `@prisma/adapter-pg` + `pg`). | Also runs on `workerd`, but any edge-case differences in Vite bundling vs Next.js serverexternals add debugging surface. |
| **Risk for Commercial Pilot** | **Lower** — standard Next.js behavior locally and straightforward rollback/portability to any Node host if needed. | **Higher** — beta status and custom Vite reimplementation increase risk of subtle incompatibilities during pilot delivery. |

---

## 3. Recommended Deployment Approach & Justification

**Recommendation:** **Retain standard Next.js 16 and adopt the OpenNext Cloudflare Adapter (`@opennextjs/cloudflare`)** when ready to deploy to Cloudflare Workers.

**Justification:**
1. **Commercial Pilot Stability:** Little Canada is a commercial café pilot where predictable behavior and low operational risk matter more than experimental build-speed gains.
2. **Zero Lock-in / Easy Portability:** Keeping standard Next.js preserves `next dev`, `next build`, and standard hosting portability (Cloudflare Workers via OpenNext, or any Node.js/container host as a fallback).
3. **Full App Router & Route Handler Support:** OpenNext executes Next.js using Cloudflare's `nodejs_compat` runtime rather than the restricted Edge-only runtime, supporting RSCs, Route Handlers, and Server Actions.
4. **Reversibility:** Should `vinext` reach full GA maturity later, migrating from standard Next.js remains an option without rewriting application code.

---

## 4. Prisma & PostgreSQL Compatibility Findings

### Verified Compatibility (Official Documentation)
- **Raw TCP in Workers:** Cloudflare Workers run on `workerd` (V8 isolates), not full Node.js. Raw TCP sockets are **not** available unless the `nodejs_compat` compatibility flag is enabled in Wrangler (`compatibility_date` `2024-09-23` or later).
- **Prisma Driver Adapter Required:** Standard Prisma binary/library engines rely on native binaries or full Node.js OS APIs that do not run in `workerd`. On Cloudflare Workers, Prisma must use a **driver adapter** — specifically `@prisma/adapter-pg` with `pg` (and `nodejs_compat` enabled), or Cloudflare Hyperdrive.
- **Per-Request Lifecycle (Critical):** Caching a `pg.Pool` or `PrismaClient` at module/global scope across requests in Cloudflare Workers can trigger the runtime error:
  > `"Cannot perform I/O on behalf of a different request"`
  
  In Workers, `pg.Pool` and `PrismaClient` should be instantiated **per request** (or bound to the request context) and cleaned up via `ctx.waitUntil(pool.end())` (or equivalent cleanup).
- **Cloudflare Hyperdrive (Optional Optimization):** Hyperdrive provides edge-side TCP connection pooling to origin PostgreSQL (such as Supabase), making per-request `Pool` creation lightweight and reducing TLS/TCP handshake latency.

### Items Requiring a Practical Spike / Test
- **Next.js 16 `cacheComponents` & `partialPrefetching`:** Our `next.config.ts` currently enables `cacheComponents: true` and `partialPrefetching: true`. We must verify during the deployment setup phase how `@opennextjs/cloudflare` handles these Next.js 16 flags.
- **Worker Bundle Size:** Prisma client + `@prisma/adapter-pg` + `pg` must fit within Cloudflare Workers' bundle size limits (3 MB on Free, 10 MB on Paid). Tree-shaking and bundle size should be checked once Prisma is installed.
- **TypeScript Global Type Collisions:** Installing `@cloudflare/workers-types` alongside Next.js 16 DOM/Node types can cause `Request`/`Response` type conflicts; isolate Worker env types in a dedicated `cloudflare-env.d.ts` via `npx wrangler types`.

---

## 5. Supabase Connection Strategy

Supabase uses **Supavisor** for connection pooling and exposes different endpoints/ports for different workloads:

| Use Case | Supabase Connection Type | Port | Key Parameters / Notes |
|---|---|---|---|
| **Cloudflare Workers Runtime (Production)** | **Transaction Pooler** (Supavisor) | `6543` | Must include `?pgbouncer=true` so Prisma disables prepared statements, which are incompatible with transaction-mode pooling. |
| **Database Migrations (`prisma migrate`)** | **Direct Connection** (or Session Pooler if IPv4-only) | `5432` | **Never** run `prisma migrate` or `prisma db push` through the `:6543` transaction pooler. Migrations require session-level state/locks. |
| **Local Development** | **Direct Connection** (local PostgreSQL or dev Supabase) | `5432` | Supports `prisma migrate dev`, shadow databases, and interactive debugging without pooler constraints. |

### Environment Variable Pattern for Prisma + Supabase
- `DATABASE_URL`: Pooled transaction URL (`:6543/...?pgbouncer=true`) used by the application runtime.
- `DIRECT_URL`: Direct session URL (`:5432/...`) configured in Prisma's datasource/config for CLI migrations (`prisma migrate deploy` / `prisma migrate dev`).

*(Note: `src/lib/config/env.ts` currently defines `DATABASE_URL` as optional for Phase 0. When adding `DIRECT_URL` in Phase 1.2, keep `DIRECT_URL` optional at runtime so the deployed Worker only requires `DATABASE_URL`.)*

---

## 6. Local Development Database Strategy

1. **Primary Recommendation (Local Docker PostgreSQL or Local Postgres):** Running a local PostgreSQL instance (e.g., via Docker Compose) gives fast, offline-capable `prisma migrate dev` cycles, zero risk to shared/cloud data, and clean reset/seed workflows.
2. **Alternative (Dedicated Supabase Dev Project):** If Docker is not used locally, provision a separate Supabase development project (never point local `prisma migrate dev` at production) and use its Direct Connection (`:5432`) in `.env.local`.
3. **Runtime Parity:** Locally, `next dev` runs on Node.js (`v24.22.0`). Using `@prisma/adapter-pg` + `pg` locally as well ensures the same Prisma driver adapter code path runs in both local development and Cloudflare Workers production.

---

## 7. Future Cloudflare R2 Integration Approach

For product/menu images (staff-uploaded):

1. **Public Read Path:** Serve menu item images from a public R2 custom domain or `R2_PUBLIC_URL` (already reserved in `.env.example` and `src/lib/config/env.ts`).
2. **Upload Path (Two Viable Options):**
   - **Option A — Server-Side Upload via R2 Worker Binding (Simpler for small admin uploads):** Inside a staff-authenticated Next.js Route Handler or Server Action, access the R2 bucket binding via OpenNext's `getCloudflareContext()` (`env.R2_BUCKET.put(key, buffer, { httpMetadata: { contentType } })`). Requires no S3 signing keys, but files pass through the Worker (subject to Worker request size/memory limits).
   - **Option B — Presigned URL Direct Upload (Recommended for larger files / scalability):** Note that Cloudflare's native R2 Worker binding **does not** generate presigned URLs directly. Use `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` pointing to `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com` (`region: "auto"`) with `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` to issue a short-lived `PUT` URL from a staff-only Route Handler, then upload directly from the browser to R2.
3. **Local Development:** Option B works identically in local `next dev` without needing `wrangler` bindings, using the R2 S3-compatible endpoint and credentials in `.env.local`.

---

## 8. Required Dependencies & Configuration (Future Steps)

Do **not** install these in Phase 1.1; listed here for planning subsequent steps:

### Phase 1.2+ (Database & Prisma)
- **Dependencies:** `@prisma/client`, `@prisma/adapter-pg`, `pg`
- **Dev Dependencies:** `prisma`, `@types/pg`
- **Env Vars:** `DATABASE_URL` (pooled `:6543?pgbouncer=true` in prod, direct locally), `DIRECT_URL` (direct `:5432` for migrations)

### Deployment Step (Cloudflare Workers via OpenNext)
- **Dev Dependencies:** `@opennextjs/cloudflare`, `wrangler`
- **Config Files:** `open-next.config.ts`, `wrangler.jsonc` (with `"compatibility_flags": ["nodejs_compat"]` and `"compatibility_date": "2024-09-23"` or newer)
- **Environment Handling:** Local `.env.local` for `next dev`; Cloudflare Worker secrets/vars (`npx wrangler secret put ...`) for production.

### Future Media Step (Cloudflare R2)
- **Option A:** `wrangler.jsonc` `r2_buckets` binding + `getCloudflareContext()` from `@opennextjs/cloudflare`.
- **Option B:** `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` + existing `R2_*` env vars in `src/lib/config/env.ts`.

---

## 9. Identified Risks & Limitations

| Risk / Limitation | Severity | Mitigation |
|---|---|---|
| **`pg.Pool` / `PrismaClient` cached globally in Workers** causing `"Cannot perform I/O on behalf of a different request"` | High | Instantiate `Pool` and `PrismaClient` per request in Worker runtime and close via `ctx.waitUntil(pool.end())` (or pair with Hyperdrive). |
| **Running migrations against Supabase `:6543` transaction pooler** | High | Always configure `DIRECT_URL` (`:5432`) for Prisma CLI migrations; reserve `:6543?pgbouncer=true` strictly for runtime queries. |
| **Next.js 16 `cacheComponents` / `partialPrefetching` with OpenNext** *(requires practical test)* | Medium | Test an early OpenNext preview build (`opennextjs-cloudflare build` / `preview`) before building full feature UIs. |
| **Worker bundle size limits** *(requires practical test)* | Medium | Monitor bundle size after adding Prisma + `pg` + `zod`; avoid heavy server-side dependencies. |
| **TypeScript global type conflicts** between DOM and `@cloudflare/workers-types` | Low | Generate types with `npx wrangler types` into a scoped declaration file rather than polluting `tsconfig.json` `types`. |

---

## 10. Recommended Implementation Sequence for Phase 1

1. **Phase 1.2 — Database & Prisma Setup:**
   - Install `prisma`, `@prisma/client`, `@prisma/adapter-pg`, `pg`, and `@types/pg`.
   - Initialize Prisma (`prisma/schema.prisma`), configure `DATABASE_URL` + `DIRECT_URL`, and update `src/lib/config/env.ts` and `.env.example`.
   - Create a clean `src/lib/db/prisma.ts` client factory compatible with both local Node.js and per-request Workers execution.
2. **Phase 1.3 — Core Domain Schema & Initial Migration:**
   - Design and migrate core tables (menu categories/items, café tables, table sessions, orders, order items, payments, staff users) against local PostgreSQL / dev Supabase direct connection.
3. **Phase 1.4 — Seed Data & Health Verification:**
   - Add a repeatable seed script for initial café menu & tables and verify database connectivity via a minimal `/api/health` check.
4. **Early Deployment Spike (before Phase 2+):**
   - Add `@opennextjs/cloudflare` + `wrangler.jsonc` (`nodejs_compat`) and run a preview deploy to Cloudflare Workers + Supabase transaction pooler (`:6543?pgbouncer=true`) to validate bundle size, `cacheComponents`, and per-request Prisma execution early.

---

## References (Official Documentation)

- Cloudflare Workers — Next.js Framework Guide & OpenNext: https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/
- Cloudflare Workers — `nodejs_compat` & Compatibility Flags: https://developers.cloudflare.com/workers/configuration/compatibility-flags/#nodejs-compatibility-flag
- OpenNext Cloudflare Adapter: https://opennext.js.org/cloudflare
- Cloudflare Hyperdrive + Prisma (`Cannot perform I/O on behalf of a different request` fix): https://developers.cloudflare.com/hyperdrive/examples/prisma/
- Prisma — Cloudflare Workers Deployment & Driver Adapters: https://www.prisma.io/docs/orm/prisma-client/deployment/edge/deploy-to-cloudflare
- Supabase — Connecting with Prisma & Transaction Pooler (`pgbouncer=true`): https://supabase.com/docs/guides/database/prisma
- Cloudflare R2 — Presigned URLs & S3 API Compatibility: https://developers.cloudflare.com/r2/api/s3/presigned-urls/
