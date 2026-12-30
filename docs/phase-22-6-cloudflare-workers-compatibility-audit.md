# Phase 22.6 — Cloudflare Workers Compatibility & Deployment Readiness Audit

**Date:** 2026-12-29  
**Project:** Little Canada  
**Audit Mode:** Strictly read-only (no source, schema, migrations, env, deps, Wrangler files, or Git state modified)  
**Target Infrastructure:** Cloudflare Workers Free (100k req/day, 10 ms CPU/invocation, 128 MB RAM, ~3 MB compressed script limit) + Supabase PostgreSQL Free (500 MB) + Cloudflare R2

---

## 1. Executive Summary

The Little Canada codebase is **very close** to Cloudflare Workers compatibility — its R2 adapter (Phase 22.4), database indexes (Phase 21), caching strategy (Phase 20), and browser-side WebP compression (Phase 22.5) are already well aligned with edge constraints.

However, **four concrete deployment blockers (`P0`)** must be resolved before deploying to Cloudflare Workers Free:
1. **`argon2` native C++ addon** (`src/features/auth/password.ts`) — **INCOMPATIBLE** with `workerd`.
2. **Missing Cloudflare deployment config** — no `wrangler.toml`/`wrangler.jsonc`, `open-next.config.ts`, `@opennextjs/cloudflare`, or `nodejs_compat` flag.
3. **Runtime `node:fs` (`existsSync`) calls in homepage Server Components** (`src/app/(public)/page.tsx`, `src/features/public-site/components/featured-menu-section.tsx`) — will fail or return `false` on Workers where no project filesystem exists.
4. **Node.js global `pg.Pool` reuse pattern** (`src/lib/db/prisma.ts`) — needs Hyperdrive / per-request pool lifecycle adjustment for Workers.

---

## 2. Exact Installed Package Versions (from `package.json`)

| Package | Installed Version | Workers Status |
|---|---|---|
| `next` | `16.4.6` | **CONDITIONAL** (requires `@opennextjs/cloudflare` + aligned patch) |
| `react` / `react-dom` | `19.3.0` | **COMPATIBLE** |
| `@prisma/client` / `prisma` | `^7.10.1` | **CONDITIONAL** (requires `nodejs_compat` + Hyperdrive/pooler) |
| `@prisma/adapter-pg` | `^7.10.1` | **CONDITIONAL** (requires `nodejs_compat` + Hyperdrive/pooler) |
| `pg` | `^8.23.1` | **CONDITIONAL** (requires `nodejs_compat` + per-request pool) |
| `argon2` | `^0.45.2` | **INCOMPATIBLE** (native C++ addon `.node` binary) |
| `@getbrevo/brevo` | `^6.5.0` | **UNVERIFIED** (test in `wrangler dev` / `workerd`) |
| `qrcode` | `^1.5.4` | **UNVERIFIED** (used in client/server QR gen; test in bundle) |
| `zod` | `^4.6.7` | **COMPATIBLE** |
| `swagger-ui-dist` | `^5.36.0` | **CONDITIONAL** (check Workers Free 3 MB compressed bundle limit) |
| `typescript` | `^5` | Dev/build-time only |

---

## 3. Official Documentation References

- **OpenNext Cloudflare Adapter (`@opennextjs/cloudflare`):** Supports Next.js 16 App Router, Server Components, Route Handlers, and `cacheComponents` with R2/KV/D1 bindings in `open-next.config.ts`. Keep Next.js and adapter patch versions aligned to avoid streaming bugs.
- **Cloudflare Workers + Prisma 7 + `@prisma/adapter-pg` + Hyperdrive:** Officially supported on **Workers Free** (Hyperdrive is included on the Free plan). Requires `nodejs_compat` flag and per-request `new Pool({ connectionString: env.DB.connectionString })` with `ctx.waitUntil(pool.end())`.
- **Cloudflare Workers Web Crypto & PBKDF2:** `crypto.subtle` is native and fast, **but `workerd` caps PBKDF2 iterations at 100,000** (higher values throw `NotSupportedError`).

---

## 4. Detailed Findings by Audit Area

### A. Next.js & OpenNext Adapter
- **Status:** **CONDITIONAL** (`P0` missing config)
- `next.config.ts` enables `cacheComponents: true` and `partialPrefetching: true`.
- OpenNext Cloudflare supports Next.js 16, **but requires** `@opennextjs/cloudflare`, `open-next.config.ts`, `wrangler.jsonc`/`wrangler.toml`, and `nodejs_compat` flag.
- Verify streaming `<Suspense>` boundaries and `cacheComponents` behavior specifically in `wrangler dev` before production launch.

### B. Prisma & PostgreSQL Connectivity
- **Status:** **CONDITIONAL** (`P1` lifecycle adjustment)
- Current `src/lib/db/prisma.ts` caches a global `pg.Pool` (`max: 5`) across calls — ideal for long-lived Node.js servers, **not** safe across Cloudflare Workers request isolate lifecycles (sockets cannot safely persist across requests).
- **Recommended architecture:** Use **Cloudflare Hyperdrive** (included on Workers Free) pointing to Supabase PostgreSQL (Transaction Pooler / direct URL per Hyperdrive docs), with `nodejs_compat` and per-request pool lifecycle + `ctx.waitUntil(pool.end())`.

### C. Argon2id & Authentication Compatibility
- **Status:** **INCOMPATIBLE** (`P0` **Deployment Blocker**)
- `src/features/auth/password.ts` imports `argon2` (`^0.45.2`), which relies on a compiled native C++ `.node` addon that **cannot load in Cloudflare Workers (`workerd`)**.
- Furthermore, Argon2id (`memoryCost: 19_456` / 19 MiB) can exceed the **10 ms CPU/invocation** Free-plan limit even if ported to WASM.
- **Options (do NOT weaken security silently):**
  1. Offload authentication/password verification to an external service (e.g., Supabase Auth / tiny Node.js auth microservice).
  2. Migrate to Web Crypto `PBKDF2` (SHA-256, max **100,000 iterations** on Workers) with documented security trade-off — note that existing `$argon2id$` hashes would require a one-time reset/rehash transition.
  3. Re-evaluate upgrading to Workers Paid only if Argon2id WASM is strictly required on-Worker.
- Session creation/validation (`createHash`, `randomBytes` in `src/features/auth/session.ts`) **is compatible** with `nodejs_compat`.

### D. Cloudflare R2 Integration
- **Status:** **COMPATIBLE** (`P1` manual bucket provisioning + live test)
- `src/features/menu/storage/r2-product-image-storage.ts` uses pure Web Crypto `crypto.subtle` SigV4 + `fetch` — zero AWS SDK dependency, minimal CPU, fully Workers-compatible.
- R2 credentials remain strictly server-only (`src/lib/config/env.ts`).
- Note: `local-product-image-storage.ts` is statically imported by `product-image-storage.ts`; it is never invoked in production (`NODE_ENV === "production"` selects R2), **but** requires `nodejs_compat` or dynamic import separation so the bundler doesn't fail on `node:fs/promises`.

### E. Node.js Built-in APIs Found in `src/`

| File | Import | Runs at Request Time? | Workers Status |
|---|---|---|---|
| `src/features/auth/password.ts` | `argon2` | Yes (login, reset, staff create) | **INCOMPATIBLE (P0)** |
| `src/app/(public)/page.tsx` | `node:fs` (`existsSync`), `node:path` | Yes (public homepage!) | **INCOMPATIBLE (P0)** — replace with static config/boolean |
| `src/features/public-site/components/featured-menu-section.tsx` | `node:fs` (`existsSync`), `node:path` | Yes (public homepage!) | **INCOMPATIBLE (P0)** — replace with static config |
| `src/features/menu/storage/local-product-image-storage.ts` | `node:fs/promises`, `node:path`, `node:crypto` | Dev/test only | **CONDITIONAL (P1)** — separate via dynamic import or `nodejs_compat` |
| `src/lib/db/prisma.ts` | `pg` | Yes (all DB routes) | **CONDITIONAL (P1)** — needs `nodejs_compat` + Hyperdrive |
| `src/features/auth/session.ts`, `password-reset.ts`, `orders/idempotency.ts`, `orders/tracking.ts`, `payments/service.ts`, `tables/qr.ts` | `node:crypto` | Yes | **COMPATIBLE** with `nodejs_compat` |
| `src/features/auth/email.ts` | `@getbrevo/brevo` | Yes (forgot password) | **UNVERIFIED (P2)** — test in `wrangler dev` |

### F. CPU, Memory, & Free-Tier Limits
- **Requests/day:** ~16.7k–22.7k/day for 100–150 customers (**~17–23%** of 100,000/day limit) — **COMPATIBLE**.
- **Database storage (500 MB):** ~1.5–4.3 years modeled headroom — **COMPATIBLE**.
- **Worker CPU (10 ms/invocation):** Normal cached reads, tracking polls, and incremental kitchen polls are lightweight; **password hashing** and **cold starts / large SSR / OpenAPI bundle** require real runtime profiling (`wrangler dev` + deployed Worker logs).
- **Script bundle size (~3 MB compressed Free limit):** Check total bundle size after adding OpenNext (`swagger-ui-dist` and Prisma client should be verified).

### G. Caching & Application Behavior
- **Status:** **CONDITIONAL** (`P1`)
- `"use cache"` + `cacheTag` + `revalidateTag(..., { expire: 0 })` requires configuring OpenNext's **Incremental Cache** (R2/KV) and **Tag Cache** in `open-next.config.ts`.
- `/api/orders/track/[token]`, `/api/kitchen/orders`, and `/api/admin/reports` already apply `Cache-Control: no-store, no-cache, must-revalidate, private`.
- Risk of caching private data is low because authenticated routes and `getCurrentUser()` are uncached across requests.

### H. Missing Deployment Configuration
Currently missing from repository:
- `wrangler.jsonc` / `wrangler.toml` (with `compatibility_flags: ["nodejs_compat"]`, Hyperdrive binding, R2/KV cache bindings)
- `open-next.config.ts`
- `@opennextjs/cloudflare` & `wrangler` devDependencies
- Build/deploy scripts in `package.json`

**Configuration placement:**
- **Cloudflare Secrets (encrypted):** `AUTH_SECRET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `BREVO_API_KEY`
- **Plain Env Vars:** `NEXT_PUBLIC_APP_URL`, `BUSINESS_TIMEZONE`, `R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`
- **Cloudflare Bindings:** Hyperdrive `DB` (Supabase Postgres), optional R2/KV for OpenNext incremental cache

---

## 5. Final Decision Matrix

| Area | Compatibility | Priority | Required Action |
|---|---|---|---|
| Next.js (`16.4.6`) | **CONDITIONAL** | P0 | Install & configure `@opennextjs/cloudflare`; test streaming/`cacheComponents` |
| OpenNext adapter | **CONDITIONAL** | P0 | Add `open-next.config.ts`, `wrangler.jsonc`, and `nodejs_compat` |
| Prisma (`7.10.1`) | **CONDITIONAL** | P1 | Switch Workers runtime path to Hyperdrive + per-request pool lifecycle |
| PostgreSQL driver (`pg`) | **CONDITIONAL** | P1 | Enable `nodejs_compat` + Hyperdrive binding |
| Supabase connectivity | **CONDITIONAL** | P1 | Connect Hyperdrive to Supabase PostgreSQL |
| Argon2id (`0.45.2`) | **INCOMPATIBLE** | **P0** | Replace/offload native `argon2` (off-Worker auth or Web Crypto PBKDF2 ≤100k) |
| R2 storage adapter | **COMPATIBLE** | P1 | Provision real R2 bucket/secrets; keep `local-product-image-storage.ts` isolated |
| Node.js APIs | **CONDITIONAL** | P0/P1 | Remove `node:fs` `existsSync` from homepage & `featured-menu-section.tsx` |
| Caching | **CONDITIONAL** | P1 | Configure OpenNext incremental/tag cache bindings |
| CPU / memory | **UNVERIFIED** | P1 | Profile real bundle size, cold start, and CPU time in deployed Worker |

---

## 6. Direct Answers to Decision Questions

1. **Can the current app run on Cloudflare Workers without major architectural changes?**  
   Almost — the overall Next.js + Prisma 7 + R2 design fits, **except** for `argon2` (native binary) and the two `node:fs` `existsSync` calls on the homepage.
2. **What is the biggest deployment blocker?**  
   **`argon2` (`^0.45.2`)** native C++ addon in `src/features/auth/password.ts`, plus the missing OpenNext/Wrangler configuration.
3. **Can the current authentication system remain secure?**  
   Yes — sessions, SHA-256 token hashes, CSRF checks, and RBAC are all compatible. Only password hashing needs a Workers-compatible solution (off-Worker auth preserves Argon2id; Web Crypto PBKDF2 ≤100k iterations fits on-Worker with documented trade-offs).
4. **Is Hyperdrive necessary?**  
   Strongly recommended (and **included on Workers Free**) to pool PostgreSQL connections reliably across ephemeral Workers isolates without exhausting Supabase connections.
5. **Can the existing R2 adapter be retained?**  
   **Yes** — it already uses pure Web Crypto SigV4 + `fetch` with zero AWS SDK dependency.
6. **Which changes are absolutely necessary before deployment?**  
   Resolve `argon2`, remove `node:fs` `existsSync` from homepage components, configure OpenNext + Wrangler + `nodejs_compat`, wire Hyperdrive for Prisma, and provision R2 bucket + secrets.
7. **Which changes are unnecessary for 100–120 customers/day?**  
   WebSockets, deleting orders after 7 days, Redis, paid queues, and rewriting the R2 adapter.
8. **What should be implemented first, and why?**  
   **1)** Decide the password-hashing strategy (off-Worker auth vs. Web Crypto PBKDF2), **2)** remove `node:fs` calls from homepage Server Components, **3)** add `@opennextjs/cloudflare` + `wrangler.jsonc` + Hyperdrive binding and run `wrangler dev` to verify real bundle size, Brevo SDK, and CPU time.
