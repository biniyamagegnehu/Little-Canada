# Phase 22.7 — Supabase Auth Feasibility & Architecture Audit

**Date:** 2026-12-29  
**Project:** Little Canada  
**Audit Mode:** Strictly read-only (no source, schema, migrations, env, dependencies, or Git state modified)  
**Target Stack:** Cloudflare Workers Free + Next.js App Router + Supabase PostgreSQL + Cloudflare R2

---

## 1. Executive Summary

**Final Decision: GO** — **Supabase Auth is strongly viable** and resolves the `argon2` Cloudflare Workers blocker (`P0`) with **zero extra servers**, **zero monthly cost** (50,000 MAU free tier vs. a handful of staff accounts), and **minimal migration risk**.

The key architectural advantage for Little Canada is that **customers do not log in** (they use anonymous QR ordering). Only internal staff (`ADMIN`, `STAFF`, `KITCHEN`) authenticate. By using Supabase Auth **strictly server-side** for credential verification and password management — while **retaining** Little Canada's existing `lc_staff_session` HttpOnly cookie, PostgreSQL `StaffSession` table, `User` roles/status, `assertSameOrigin` CSRF checks, and `AuditLog` history — the app eliminates the native `argon2` binary **without** sacrificing HttpOnly cookies, instant session revocation, or RBAC guarantees.

---

## 2. Existing Authentication Architecture & Relevant Files

| File | Current Responsibility |
|---|---|
| `src/features/auth/password.ts` | Native `argon2` (`argon2id`, 19 MiB, timeCost 2, parallelism 1) — **Workers blocker** |
| `src/features/auth/auth.ts` | `authenticateStaffCredentials()`, per-request `getCurrentUser()`, `requireRole()`, `requireRequestRole()` |
| `src/features/auth/session.ts` | CSPRNG 256-bit tokens, SHA-256 hashes, DB-backed `StaffSession` create/validate/revoke |
| `src/features/auth/cookies.ts` | `lc_staff_session` cookie (`httpOnly: true`, `sameSite: "lax"`, `secure` in prod, 12h TTL) |
| `src/features/auth/csrf.ts` | `assertSameOrigin()` checking `Origin` vs. `Host` / `NEXT_PUBLIC_APP_URL` |
| `src/features/auth/password-reset.ts` | Single-use SHA-256 reset tokens, pre-hash token check (Phase 19), bounded rate limiter |
| `src/features/auth/email.ts` | Brevo transactional email for ADMIN password reset |
| `src/features/staff-management/service.ts` | ADMIN CRUD for `STAFF`/`KITCHEN` accounts, activation/deactivation, password resets, `AuditLog` |
| `src/features/account-settings/service.ts` | Authenticated user email & password change with current-password re-verification |
| `prisma/schema.prisma` | `User`, `StaffSession`, `PasswordResetToken`, `AuditLog` |

---

## 3. Supabase Auth Compatibility Findings

### Password Security
- Supabase Auth natively hashes and verifies passwords using **bcrypt** (`$2a$`/`$2b$`/`$2y$`).
- Existing `$argon2id$` hashes **cannot** be directly imported into Supabase Auth's `auth.users.encrypted_password` column.
- **Security trade-off:** Bcrypt is industry-standard and widely trusted, though not memory-hard like Argon2id. Because Supabase Auth executes hashing on Supabase's managed servers (not inside Cloudflare Workers), it adds **zero CPU/RAM load** to the 10 ms Workers budget.

### Sessions & Cookies (Critical Design Choice)
- Standard `@supabase/ssr` browser-client integration **conflicts with blanket `httpOnly: true` cookies** (the browser client needs to read session cookies via `document.cookie`).
- **Recommended pattern for Little Canada:** Do **NOT** use `createBrowserClient` at all. Call Supabase Auth **server-side only** during login, password change, password reset, and staff creation — then continue issuing Little Canada's own `httpOnly: true` `lc_staff_session` cookie backed by PostgreSQL `StaffSession`.
- This preserves:
  - `httpOnly: true`, `sameSite: "lax"`, `secure: true` cookie security.
  - Instant server-side revocation on logout, role change, password change, or deactivation.
  - Existing `assertSameOrigin()` CSRF protections.

### Roles & Staff Account Management
- Keep `ADMIN`, `STAFF`, `KITCHEN`, and `isActive` authoritative in **PostgreSQL `users`** (never trust frontend metadata).
- Map each `User` row to Supabase Auth via a nullable unique `supabaseAuthUserId String? @unique` column (to be added in a future migration, not now).
- Preserve all ADMIN workflows using Supabase Auth Admin API (server-side service role key only):
  - **Create staff:** Create in Supabase Auth (`email_confirm: true`) + create `users` row + `AuditLog`.
  - **Deactivate staff:** Set `users.isActive = false` + revoke all `StaffSession` rows + ban user in Supabase Auth + `AuditLog`.
  - **Change password / reset password:** Update password via Supabase Auth Admin API + revoke all `StaffSession` rows + `AuditLog`.
  - **Change email:** Verify current password via Supabase Auth `signInWithPassword` + update email in both Supabase Auth and `users` + `AuditLog`.

---

## 4. Comparison of Options A, B, and C

| Criterion | Option A: Supabase Auth (Server-Side) | Option B: Separate Node.js Auth Service | Option C: Workers PBKDF2 (≤100k) |
|---|---|---|---|
| **Password security** | Strong (managed **bcrypt**) | Strongest (**Argon2id**) | Moderate (**PBKDF2 capped at 100k** on Workers — below OWASP 600k recommendation) |
| **Workers compatibility** | **Full** (`fetch`-based Web APIs, zero native deps) | Full (HTTP call) | Full (Web Crypto `crypto.subtle`) |
| **Implementation complexity** | **Low–Medium** (single small adapter) | High (2nd service, deploy, TLS, monitoring) | Low (1 file rewrite) |
| **Ongoing cost** | **$0** (50,000 MAU free tier) | $0–$7+/mo + extra ops burden | **$0** |
| **Session management** | Preserves existing `StaffSession` + HttpOnly cookies | Preserves existing | Preserves existing |
| **Staff management / reset** | Supported via Admin API | Existing code | Existing code |
| **Migration risk** | **Low** (only a handful of staff accounts reset once) | Low | Medium (must reset/rehash all `$argon2id$` hashes) |
| **Long-term maintenance** | **Minimal** (already using Supabase) | Highest (extra host to patch) | Low, but weaker hashing ceiling |

---

## 5. Cloudflare Workers Compatibility

- **Supabase JS / Auth REST API:** Built on standard Web `fetch`; fully compatible with Cloudflare Workers and `@opennextjs/cloudflare`.
- **Service-role key:** Must be stored strictly as a **Cloudflare Worker Secret** (never `NEXT_PUBLIC_*`, never sent to browser).
- **Keep existing server-side `getCurrentUser()`** reading `lc_staff_session` — no middleware token-refresh churn required!
- **Free tier caveat:** Supabase Free pauses projects after 7 days of *zero* traffic (unlikely for an active café open daily; easily mitigated with normal usage or uptime monitoring).

---

## 6. Proposed Phased Migration Plan (Not Implemented Yet)

1. **Schema prep:** Add nullable unique `supabaseAuthUserId` to `User` (`prisma/schema.prisma`) and make `passwordHash` nullable for transitioned accounts.
2. **Server-only helper:** Create `src/features/auth/supabase-auth.ts` wrapping `signInWithPassword` and Admin API calls (`createUser`, `updateUserById`, `deleteUser`) using pure `fetch` or `@supabase/supabase-js` (server-only).
3. **Provision staff accounts:** Create matching Supabase Auth users for existing staff (`ADMIN`, `STAFF`, `KITCHEN`) and link `supabaseAuthUserId`. Existing staff set a password via a one-time reset link (or ADMIN-assigned temporary password).
4. **Switch auth routes:** Route login, account password/email change, forgot-password completion, and staff-management create/reset/deactivate through `supabase-auth.ts`, keeping `StaffSession`, `lc_staff_session`, `assertSameOrigin`, RBAC, and `AuditLog` unchanged.
5. **Remove native `argon2`:** Uninstall `argon2` only after all staff accounts are verified working on Supabase Auth.
6. **Rollback strategy:** Keep `passwordHash` column and rollback commit ready until production login/reset/management are smoke-tested.

---

## 7. Unresolved Questions & Assumptions

- Exact count of real production staff accounts (assumed small, e.g., 3–20).
- Whether Brevo continues sending ADMIN forgot-password emails using our existing single-use reset token flow (recommended: **keep Brevo + our reset token flow** and call Supabase Admin `updateUserById` on completion so UX and security don't change).
- Whether production Supabase project is already created.

---

## 8. Official Documentation References

- Supabase Auth Password Hashing (bcrypt): https://supabase.com/docs/guides/auth
- Supabase SSR & Next.js App Router: https://supabase.com/docs/guides/auth/server-side/nextjs
- Supabase Pricing & Free Tier MAU (50,000 MAU): https://supabase.com/pricing
- Cloudflare Workers PBKDF2 100,000-iteration limit: https://developers.cloudflare.com/workers/runtime-apis/web-crypto/

---

## 9. Final Decision

**GO** — **Option A (Server-Side Supabase Auth)** cleanly eliminates the `argon2` Workers blocker while preserving HttpOnly cookies, instant session revocation, CSRF protections, PostgreSQL RBAC, Brevo password resets, and `AuditLog` continuity at **$0 additional cost**.
